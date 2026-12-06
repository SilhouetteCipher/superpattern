# Static dev server with caching disabled, so edits always show up on reload.
# Also hosts the 3D mapping API: STEP in, pattern projected, STEP out. The CAD work runs in step3d.py under
# the project venv (OpenCascade), one subprocess per request, so this file stays standard-library only.
import hashlib, http.server, json, os, re, shutil, subprocess, sys, tempfile, time, uuid

ROOT = os.path.dirname(os.path.abspath(__file__))
VENV_PY = os.path.join(ROOT, '.venv', 'bin', 'python')
WORKER = os.path.join(ROOT, 'step3d.py')
CACHE = os.path.join(tempfile.gettempdir(), 'superpattern-3d')
MAX_UPLOAD = 200 * 1024 * 1024
SETUP_HINT = 'The 3D kernel is not installed. In the superpattern folder run:  uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements-3d.txt'
HEX = re.compile(r'^[0-9a-f]{8,64}$')
FILES = {'combined.step', 'body.step', 'inlay.step'}


def prune():
    """Drop cached uploads and results older than two days."""
    if not os.path.isdir(CACHE):
        return
    cutoff = time.time() - 2 * 86400
    for name in os.listdir(CACHE):
        p = os.path.join(CACHE, name)
        try:
            if os.path.getmtime(p) < cutoff:
                shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
        except OSError:
            pass


def worker(*args):
    if not os.path.exists(VENV_PY):
        return {'ok': False, 'error': SETUP_HINT}
    try:
        r = subprocess.run([VENV_PY, WORKER, *args], capture_output=True, timeout=900, cwd=ROOT)
    except subprocess.TimeoutExpired:
        return {'ok': False, 'error': 'The CAD kernel took over 15 minutes and was stopped — try a simpler pattern or a coarser curve tolerance'}
    try:
        return json.loads(r.stdout)
    except ValueError:
        tail = r.stderr.decode('utf-8', 'replace').strip().splitlines()[-3:]
        if 'No module named' in ' '.join(tail):
            return {'ok': False, 'error': SETUP_HINT}
        return {'ok': False, 'error': 'The CAD kernel crashed' + (': ' + ' | '.join(tail) if tail else '')}


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, obj, code=200):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > MAX_UPLOAD:
            return None
        return self.rfile.read(n)

    def do_POST(self):
        path = self.path.split('?')[0]
        if path == '/api/3d/load':
            data = self.body()
            if not data:
                return self.reply({'ok': False, 'error': 'Empty or oversized upload'}, 400)
            os.makedirs(CACHE, exist_ok=True)
            sid = hashlib.sha1(data).hexdigest()[:20]
            with open(os.path.join(CACHE, sid + '.step'), 'wb') as f:
                f.write(data)
            res = worker('info', os.path.join(CACHE, sid + '.step'))
            res['id'] = sid
            return self.reply(res)
        if path == '/api/3d/build':
            try:
                req = json.loads(self.body() or b'')
                sid = req.get('id', '')
            except (ValueError, AttributeError):
                return self.reply({'ok': False, 'error': 'Bad request'}, 400)
            step = os.path.join(CACHE, str(sid) + '.step')
            if not HEX.match(str(sid)) or not os.path.exists(step):
                return self.reply({'ok': False, 'error': 'The STEP body is no longer cached — load it again'}, 400)
            os.utime(step)
            req['step'] = step
            job = uuid.uuid4().hex[:16]
            out = os.path.join(CACHE, 'job-' + job)
            os.makedirs(out)
            with open(os.path.join(out, 'request.json'), 'w') as f:
                json.dump(req, f)
            res = worker('build', os.path.join(out, 'request.json'), out)
            res['job'] = job
            return self.reply(res)
        self.send_error(404)

    def do_GET(self):
        path = self.path.split('?')[0]
        if path == '/api/3d/status':
            return self.reply({'ok': os.path.exists(VENV_PY), 'hint': SETUP_HINT})
        m = re.match(r'^/api/3d/file/([0-9a-f]{16})/([a-z]+\.step)$', path)
        if m and m.group(2) in FILES:
            p = os.path.join(CACHE, 'job-' + m.group(1), m.group(2))
            if not os.path.exists(p):
                return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type', 'model/step')
            self.send_header('Content-Length', str(os.path.getsize(p)))
            self.end_headers()
            with open(p, 'rb') as f:
                shutil.copyfileobj(f, self.wfile)
            return
        if path.startswith('/api/'):
            return self.send_error(404)
        super().do_GET()


if __name__ == '__main__':
    os.chdir(ROOT)
    prune()
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
    http.server.ThreadingHTTPServer(('', port), Handler).serve_forever()

# 3D mapping worker: projects a Super Pattern outline onto a STEP body with OpenCascade (OCP).
#
#   python step3d.py info  <body.step>            -> JSON: bounds, projection frames, flat faces, preview mesh
#   python step3d.py build <request.json> <out/>  -> JSON: stats + preview meshes; writes body/inlay/combined .step
#
# Run with the project venv (see README: "3D mapping"). serve.py spawns this per request, so a kernel crash
# never takes the server down.
#
# Geometry: the pattern is drawn on a plane just outside the body and extruded straight through it along the
# projection axis. Cut-out = body − tool. Inlay = body ∩ tool (the accent part) and body − tool (the body
# part); both come from one intersection pass, so the two parts meet on the same surfaces with no gap.
import base64, json, math, os, sys, time

import numpy as np
from OCP.BOPAlgo import BOPAlgo_PaveFiller
from OCP.BRep import BRep_Builder, BRep_Tool
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepAlgoAPI import BRepAlgoAPI_Common, BRepAlgoAPI_Cut
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepBuilderAPI import (BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeFace, BRepBuilderAPI_MakeVertex,
                                BRepBuilderAPI_MakeWire, BRepBuilderAPI_Transform)
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.collections import Array1_gp_Pnt, List_TopoDS_Shape
from OCP.BRepGProp import BRepGProp
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepOffsetAPI import BRepOffsetAPI_MakeOffset
from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism
from OCP.BRepTools import BRepTools
from OCP.Bnd import Bnd_Box
from OCP.Geom import Geom_BezierCurve
from OCP.GeomAbs import GeomAbs_Arc, GeomAbs_Plane
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_RetDone
from OCP.Interface import Interface_Static
from OCP.Quantity import Quantity_Color, Quantity_TOC_RGB
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.STEPControl import STEPControl_AsIs, STEPControl_Reader, STEPControl_Writer
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDocStd import TDocStd_Document
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED, TopAbs_SOLID, TopAbs_WIRE
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS, TopoDS_Compound
from OCP.XCAFApp import XCAFApp_Application
from OCP.XCAFDoc import XCAFDoc_ColorSurf, XCAFDoc_DocumentTool
from OCP.gp import gp_Ax3, gp_Dir, gp_Pln, gp_Pnt, gp_Trsf, gp_Vec

DIRS = {'+x': (1, 0, 0), '-x': (-1, 0, 0), '+y': (0, 1, 0), '-y': (0, -1, 0), '+z': (0, 0, 1), '-z': (0, 0, -1)}
OUT = 1.0  # mm the tool starts outside the body, so its cap never lies in a body face


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- frames
def frame(key):
    """n = outward normal of the side being patterned; (u, up) = right/up as seen looking at that side."""
    n = np.array(DIRS[key], float)
    up = np.array((0, 1, 0) if n[2] else (0, 0, 1), float)
    u = np.cross(up, n)
    return n, u, up


def explore(shape, kind):
    e = TopExp_Explorer(shape, kind)
    while e.More():
        yield e.Current()
        e.Next()


def bbox(shape):
    b = Bnd_Box()
    BRepBndLib.AddOptimal_s(shape, b, False, False)
    a, c = b.CornerMin(), b.CornerMax()
    return np.array([[a.X(), a.Y(), a.Z()], [c.X(), c.Y(), c.Z()]])


def extents(bb, fr):
    """Bounds of an axis-aligned box in frame coords: (u0, u1, v0, v1, t0, t1)."""
    n, u, up = fr
    corners = np.array([[bb[i][0], bb[j][1], bb[k][2]] for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    out = []
    for ax in (u, up, n):
        d = corners @ ax
        out += [float(d.min()), float(d.max())]
    return out


def volume(shape):
    g = GProp_GProps()
    BRepGProp.VolumeProperties_s(shape, g)
    return g.Mass()


def area(shape):
    g = GProp_GProps()
    BRepGProp.SurfaceProperties_s(shape, g)
    return g.Mass()


def compound(shapes):
    c = TopoDS_Compound()
    b = BRep_Builder()
    b.MakeCompound(c)
    for s in shapes:
        b.Add(c, s)
    return c


def load_step(path):
    r = STEPControl_Reader()
    if r.ReadFile(path) != IFSelect_RetDone:
        raise RuntimeError('Could not read the STEP file')
    r.TransferRoots()
    shape = r.OneShape()
    solids = list(explore(shape, TopAbs_SOLID))
    if not solids:
        raise RuntimeError('The STEP file has no solid bodies (surfaces only?)')
    return solids[0] if len(solids) == 1 else compound(solids), len(solids)


def flat_face(body, n):
    """Largest planar face whose outward normal is n. Returns (face, t) or (None, None)."""
    best, best_a, best_t = None, 0, None
    for f in explore(body, TopAbs_FACE):
        f = TopoDS.Face(f)
        ad = BRepAdaptor_Surface(f)
        if ad.GetType() != GeomAbs_Plane:
            continue
        pl = ad.Plane()
        d = pl.Axis().Direction()
        nn = np.array([d.X(), d.Y(), d.Z()]) * (-1 if f.Orientation() == TopAbs_REVERSED else 1)
        if nn @ n < 0.99999:
            continue
        a = area(f)
        if a > best_a:
            loc = pl.Location()
            best, best_a, best_t = f, a, float(np.array([loc.X(), loc.Y(), loc.Z()]) @ n)
    return best, best_t


# ---------------------------------------------------------------- mesh for the browser preview
def mesh(shape, defl=0.05, ang=0.3):
    BRepMesh_IncrementalMesh(shape, defl, False, ang, True)
    P, N, I = [], [], []
    base = 0
    for f in explore(shape, TopAbs_FACE):
        f = TopoDS.Face(f)
        loc = TopLoc_Location()
        tri = BRep_Tool.Triangulation_s(f, loc)
        if tri is None:
            continue
        tr = loc.Transformation()
        nn, nt = tri.NbNodes(), tri.NbTriangles()
        p = np.empty((nn, 3))
        for i in range(nn):
            q = tri.Node(i + 1).Transformed(tr)
            p[i] = (q.X(), q.Y(), q.Z())
        t = np.empty((nt, 3), np.int64)
        for i in range(nt):
            tt = tri.Triangle(i + 1)
            t[i] = (tt.Value(1) - 1, tt.Value(2) - 1, tt.Value(3) - 1)
        if f.Orientation() == TopAbs_REVERSED:
            t = t[:, ::-1]
        # Area-weighted normals, smooth within a face and crisp across face boundaries.
        fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        vn = np.zeros((nn, 3))
        for k in range(3):
            np.add.at(vn, t[:, k], fn)
        ln = np.linalg.norm(vn, axis=1)
        vn /= np.where(ln > 0, ln, 1)[:, None]
        P.append(p); N.append(vn); I.append(t + base)
        base += nn
    if not P:
        return {'tris': 0, 'pos': '', 'nor': '', 'idx': ''}
    enc = lambda a, t: base64.b64encode(np.ascontiguousarray(a, t).tobytes()).decode()
    I = np.concatenate(I)
    return {'tris': int(len(I)), 'pos': enc(np.concatenate(P), np.float32), 'nor': enc(np.concatenate(N), np.float32), 'idx': enc(I, np.uint32)}


# ---------------------------------------------------------------- info
def info(path):
    t0 = time.time()
    body, nsolids = load_step(path)
    bb = bbox(body)
    dirs = {}
    for key in DIRS:
        fr = frame(key)
        d = {'n': fr[0].tolist(), 'u': fr[1].tolist(), 'up': fr[2].tolist(), 'ext': extents(bb, fr), 'face': None}
        f, t = flat_face(body, fr[0])
        if f is not None:
            e = extents(bbox(f), fr)
            d['face'] = {'t': t, 'area': area(f), 'ext': e[:4]}
        dirs[key] = d
    return {'ok': True, 'solids': nsolids, 'bbox': bb.tolist(), 'volume': volume(body), 'dirs': dirs,
            'mesh': mesh(body), 'ms': round((time.time() - t0) * 1000)}


# ---------------------------------------------------------------- pattern -> faces
def loop_area(L):
    """Signed area of a loop given as [x0,y0, (c1x,c1y,c2x,c2y,x,y)*] using its control polygon."""
    pts = np.asarray(L, float).reshape(-1, 2)
    x, y = pts[:, 0], pts[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def reverse_loop(L):
    pts = np.asarray(L, float).reshape(-1, 2)[::-1]
    return pts.reshape(-1)


def make_wire(L, to3d, ccw):
    """Closed wire of cubic Bézier edges from plane-coord loop L, forced counter-clockwise (about n) or clockwise.
    One edge per Bézier on purpose: merging smooth runs into long spline edges gives lighter files, but the
    booleans then silently miss pockets (caught by the volume check in build())."""
    if (loop_area(L) > 0) != ccw:
        L = reverse_loop(L)
    pts = np.asarray(L, float).reshape(-1, 2)
    nseg = (len(pts) - 1) // 3
    if nseg < 1:
        raise RuntimeError('empty loop')
    P = [gp_Pnt(*to3d(p)) for p in pts]
    V = [BRepBuilderAPI_MakeVertex(P[k * 3]).Vertex() for k in range(nseg)]
    V.append(V[0])  # close exactly: the last point is the first
    mw = BRepBuilderAPI_MakeWire()
    for k in range(nseg):
        a = Array1_gp_Pnt(1, 4)
        a.SetValue(1, BRep_Tool.Pnt_s(V[k]))
        a.SetValue(2, P[k * 3 + 1])
        a.SetValue(3, P[k * 3 + 2])
        a.SetValue(4, BRep_Tool.Pnt_s(V[k + 1]))
        mw.Add(BRepBuilderAPI_MakeEdge(Geom_BezierCurve(a), V[k], V[k + 1]).Edge())
    if not mw.IsDone():
        raise RuntimeError('wire failed')
    return mw.Wire()


def pattern_faces(shapes, xf, origin, fr, t):
    """Planar faces (outer + holes) for every pattern shape, on the plane at height t along n."""
    n, u, up = fr
    s, rot = xf['s'], math.radians(xf['rot'])
    c, si = math.cos(rot) * s, math.sin(rot) * s
    pcx, pcy, ox, oy = xf['pcx'], xf['pcy'], xf['ox'], xf['oy']
    cu, cv = origin

    def plane(L):  # pattern coords (y down) -> plane coords (a along u, b along up)
        p = np.asarray(L, float).reshape(-1, 2) - (pcx, pcy)
        qx = c * p[:, 0] - si * p[:, 1] + ox
        qy = si * p[:, 0] + c * p[:, 1] + oy
        return np.stack([cu + qx, cv - qy], 1).reshape(-1)

    to3d = lambda p: tuple(p[0] * u + p[1] * up + t * n)
    o = t * n
    pln = gp_Pln(gp_Ax3(gp_Pnt(*o), gp_Dir(*n), gp_Dir(*u)))
    faces, bad = [], 0
    for sh in shapes:
        try:
            mf = BRepBuilderAPI_MakeFace(pln, make_wire(plane(sh['outer']), to3d, True), True)
            for h in sh.get('holes', []):
                mf.Add(make_wire(plane(h), to3d, False))
            if not mf.IsDone():
                raise RuntimeError('face failed')
            faces.append(mf.Face())
        except Exception as e:  # one malformed loop should not sink the whole build
            bad += 1
            log('skipped shape:', e)
    return faces, bad


def bool_op(cls, obj, tool, pf=None, fuzzy=0.0):
    if pf is not None:
        op = cls(obj, tool, pf)
    else:
        op = cls()
        a, b = List_TopoDS_Shape(), List_TopoDS_Shape()
        a.Append(obj); b.Append(tool)
        op.SetArguments(a); op.SetTools(b)
        op.SetRunParallel(True)
        if fuzzy:
            op.SetFuzzyValue(fuzzy)
        op.Build()
    if not op.IsDone() or op.Shape().IsNull():
        raise RuntimeError(f'{cls.__name__} failed')
    return op.Shape()


def pave(obj, tool, fuzzy=0.0):
    """One intersection pass shared by the cut and the common, so both parts get the very same split."""
    ls = List_TopoDS_Shape()
    ls.Append(obj); ls.Append(tool)
    pf = BOPAlgo_PaveFiller()
    pf.SetArguments(ls)
    pf.SetRunParallel(True)
    if fuzzy:
        pf.SetFuzzyValue(fuzzy)
    pf.Perform()
    if pf.HasErrors():
        raise RuntimeError('intersection failed')
    return pf


def moved(shape, vec):
    tr = gp_Trsf()
    tr.SetTranslation(gp_Vec(*vec))
    return BRepBuilderAPI_Transform(shape, tr, True).Shape()


def offset_loop(wire, d):
    """A closed planar wire grown (d > 0) or shrunk (d < 0) in its plane. Returns faces, possibly none."""
    solo = BRepBuilderAPI_MakeFace(wire, True).Face()  # finite face whichever way the wire winds
    mo = BRepOffsetAPI_MakeOffset()
    mo.Init(solo, GeomAbs_Arc)
    mo.SetApprox(True)  # spline edges are approximated by arcs; the plain algorithm silently returns nothing
    mo.Perform(d)
    if not mo.IsDone() or mo.Shape().IsNull():
        return []
    return [BRepBuilderAPI_MakeFace(TopoDS.Wire(w), True).Face() for w in explore(mo.Shape(), TopAbs_WIRE)]


def region_face(face, margin):
    """The target face pulled back from all its edges by `margin` (outer edge in, holes out)."""
    if margin <= 1e-6:
        return face
    outer = BRepTools.OuterWire_s(face)
    keep = offset_loop(outer, -margin)
    if not keep:
        raise RuntimeError('Margin leaves nothing of the face')
    reg = keep[0] if len(keep) == 1 else compound(keep)
    for w in explore(face, TopAbs_WIRE):
        if w.IsSame(outer):
            continue
        grown = offset_loop(TopoDS.Wire(w), margin)
        if not grown:
            raise RuntimeError('margin offset failed on a hole of the face')
        for g in grown:
            reg = bool_op(BRepAlgoAPI_Cut, reg, g)
    if not list(explore(reg, TopAbs_FACE)):
        raise RuntimeError('Margin leaves nothing of the face')
    return reg


def solids_of(shape):
    return [s for s in explore(shape, TopAbs_SOLID)]


def write_step(path, parts):
    """parts: [(name, shape, (r, g, b))]. Named, coloured top-level shapes in one AP214 file, units mm."""
    app = XCAFApp_Application.GetApplication_s()
    doc = TDocStd_Document(TCollection_ExtendedString('XmlOcaf'))
    app.InitDocument(doc)
    st = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    ct = XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
    for name, shape, rgb in parts:
        lab = st.AddShape(shape, False)
        TDataStd_Name.Set_s(lab, TCollection_ExtendedString(name))
        ct.SetColor(lab, Quantity_Color(*rgb, Quantity_TOC_RGB), XCAFDoc_ColorSurf)
    Interface_Static.SetCVal_s('write.step.unit', 'MM')
    Interface_Static.SetIVal_s('write.surfacecurve.mode', 0)  # no parametric curve copies: about half the file size
    w = STEPCAFControl_Writer()
    w.SetNameMode(True)
    w.SetColorMode(True)
    if not w.Transfer(doc, STEPControl_AsIs):
        raise RuntimeError('STEP transfer failed')
    if w.Write(path) != IFSelect_RetDone:
        raise RuntimeError('STEP write failed')


# ---------------------------------------------------------------- build
def build(req, outdir):
    T = {}
    t0 = time.time()

    def lap(k):
        nonlocal t0
        T[k] = round((time.time() - t0) * 1000)
        t0 = time.time()

    body, nsolids = load_step(req['step'])
    fr = frame(req['dir'])
    n = fr[0]
    ext = extents(bbox(body), fr)
    t_lo, t_hi = ext[4], ext[5]
    mode, region = req['mode'], req['region']          # cut | inlay ; face | all
    through = mode == 'cut' and req.get('through', False)
    depth = float(req.get('depth', 0.6))
    fuzzy = float(req.get('fuzzy', 0))
    v0 = volume(body)
    warn = []

    target = t_face = None
    if region == 'face':
        target, t_face = flat_face(body, n)
        if target is None:
            raise RuntimeError('No flat face points that way — use "Whole side" or pick another direction')
    t_draw = t_face if region == 'face' else t_hi + OUT

    faces, bad = pattern_faces(req['shapes'], req['xf'], req['origin'], fr, t_draw)
    if bad:
        warn.append(f'{bad} malformed pattern shapes skipped')
    if not faces:
        raise RuntimeError('The pattern has no shapes to project')
    lap('pattern')

    if region == 'face':
        regc = region_face(target, float(req.get('margin', 0)))
        pat = compound(faces)
        clipped = bool_op(BRepAlgoAPI_Cut if req.get('invert') else BRepAlgoAPI_Common, regc if req.get('invert') else pat,
                          pat if req.get('invert') else regc)
        faces = [TopoDS.Face(f) for f in explore(clipped, TopAbs_FACE)]
        if not faces:
            raise RuntimeError('The pattern misses the target face — check scale and offset')
        sketch = moved(compound(faces), n * OUT)
        length = (t_face + OUT - t_lo + OUT) if through else depth + OUT
        tool = BRepPrimAPI_MakePrism(sketch, gp_Vec(*(-n * length))).Shape()
    else:
        tool = BRepPrimAPI_MakePrism(compound(faces), gp_Vec(*(-n * (t_hi - t_lo + 2 * OUT)))).Shape()
        if not through:
            # Follow the surface: keep only the top `depth` of every tool, by carving away a copy of the body
            # pushed `depth` inwards.
            tool = bool_op(BRepAlgoAPI_Cut, tool, moved(body, -n * depth), fuzzy=fuzzy)
            if not solids_of(tool):
                raise RuntimeError('The pattern misses the body — check scale and offset')
    lap('tool')

    pf = pave(body, tool, fuzzy)
    lap('intersect')
    new_body = bool_op(BRepAlgoAPI_Cut, body, tool, pf)
    inlay = bool_op(BRepAlgoAPI_Common, body, tool, pf) if mode == 'inlay' else None
    lap('boolean')

    os.makedirs(outdir, exist_ok=True)
    stats = {'bodySolids': len(solids_of(new_body)), 'bodyVolume': volume(new_body), 'origVolume': v0,
             'bodyValid': bool(BRepCheck_Analyzer(new_body).IsValid()), 'shapes': len(faces)}
    if stats['bodySolids'] == 0:
        raise RuntimeError('Nothing left of the body after the cut')
    if stats['bodySolids'] > nsolids and req.get('dropLoose', True):
        # A through-cut ring leaves its centre floating; keep the real body, drop the crumbs.
        parts = sorted(solids_of(new_body), key=volume, reverse=True)
        big = volume(parts[0])
        keep = [p for i, p in enumerate(parts) if i < nsolids or volume(p) > big * 0.05]
        if len(keep) < len(parts):
            warn.append(f'{len(parts) - len(keep)} loose pieces cut free by the pattern were removed')
            new_body = keep[0] if len(keep) == 1 else compound(keep)
            stats.update(bodySolids=len(keep), bodyVolume=volume(new_body))
    if stats['bodySolids'] > nsolids:
        warn.append(f"the body is now {stats['bodySolids']} separate pieces — the pattern cuts it apart")
    if abs(stats['bodyVolume'] - v0) < 1e-6:
        raise RuntimeError('The pattern did not touch the body — check direction, scale and offset')
    out = {'ok': True, 'mode': mode, 'files': {}}
    BODY, ACCENT = (0.82, 0.82, 0.80), (1.0, 0.42, 0.24)
    if inlay is not None:
        stats.update(inlaySolids=len(solids_of(inlay)), inlayVolume=volume(inlay), inlayValid=bool(BRepCheck_Analyzer(inlay).IsValid()))
        if stats['inlaySolids'] == 0:
            raise RuntimeError('The inlay came out empty')
        gap = abs(stats['bodyVolume'] + stats['inlayVolume'] - v0)
        stats['volumeError'] = gap
        if gap > max(1e-3, v0 * 1e-6):
            warn.append(f'body + inlay do not add up to the original ({gap:.2f} mm³ missing or doubled) — some pockets may be wrong; try a slightly different scale, shift or tolerance')
        write_step(os.path.join(outdir, 'combined.step'), [('body', new_body, BODY), ('inlay', inlay, ACCENT)])
        write_step(os.path.join(outdir, 'body.step'), [('body', new_body, BODY)])
        write_step(os.path.join(outdir, 'inlay.step'), [('inlay', inlay, ACCENT)])
        out['files'] = {'combined': 'combined.step', 'body': 'body.step', 'inlay': 'inlay.step'}
    else:
        write_step(os.path.join(outdir, 'body.step'), [('body', new_body, BODY)])
        out['files'] = {'body': 'body.step'}
    if not stats['bodyValid'] or stats.get('inlayValid') is False:
        warn.append('the kernel flags the result as not fully valid — inspect it in CAD before printing')
    lap('write')
    out['meshes'] = {'body': mesh(new_body)}
    if inlay is not None:
        out['meshes']['inlay'] = mesh(inlay)
    lap('mesh')
    out.update(stats=stats, warn=warn, timing=T)
    return out


def main():
    # OpenCascade chats on stdout (STEP writer statistics); keep the real stdout for the JSON reply only.
    real = os.fdopen(os.dup(1), 'w')
    os.dup2(2, 1)
    try:
        if sys.argv[1] == 'info':
            res = info(sys.argv[2])
        elif sys.argv[1] == 'build':
            with open(sys.argv[2]) as f:
                res = build(json.load(f), sys.argv[3])
        else:
            raise RuntimeError('usage: step3d.py info <step> | build <request.json> <outdir>')
    except Exception as e:
        log(repr(e))
        res = {'ok': False, 'error': str(e) or e.__class__.__name__}
    real.write(json.dumps(res))
    real.flush()


if __name__ == '__main__':
    main()

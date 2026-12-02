"""Rebuild building massing from LiDAR: split each OSM footprint into roof segments (wings, towers, steps),
classify each roof (flat / hip / gable / dome), find chimneys and rooftop plant, and read each roof's colour
from USGS NAIP orthoimagery. Writes campus.json key 'lm'.
Usage: python3 lidar_massing.py grids.npz campus.json naip.jpg"""
import json, math, sys
import numpy as np
from scipy import ndimage
from matplotlib.path import Path
from skimage import measure
from shapely.geometry import Polygon, MultiPolygon
from shapely.validation import make_valid
from shapely.geometry.polygon import orient
from PIL import Image

G = np.load(sys.argv[1]); CJ = sys.argv[2]; NAIP = sys.argv[3]
W, H, MINX, MINY = int(G['W']), int(G['H']), float(G['MINX']), float(G['MINY'])
# ground model (same as lidar_features.py)
gsum, gcnt = G['gsum'], G['gcnt']
dtm = np.where(gcnt > 0, gsum / np.maximum(gcnt, 1), np.nan)
idx = ndimage.distance_transform_edt(np.isnan(dtm), return_distances=False, return_indices=True)
dtm = ndimage.gaussian_filter(dtm[tuple(idx)], 2.0)
def nd(a):
    a = a.astype(np.float64); a[a < -1e8] = np.nan; return a - dtm
NB, NU = nd(G['bmax']), nd(G['umax'])
HB = np.where(np.isnan(NB), np.where(NU > 2.5, NU, np.nan), NB)

# NAIP georeference (scripts/naip.py: EPSG:4326, square-degree pixels, origin at the NW corner of the bbox)
LON0, LAT0 = -88.2272, 40.1074
KX = math.cos(math.radians(LAT0)) * 111320.0; KY = 111035.0
BW, BN = -88.2400, 40.1170; DPP = 0.0115 / 3000
IMG = np.asarray(Image.open(NAIP).convert('RGB')).astype(np.float32) / 255
def naip_px(x, y):
    lon = LON0 + x / KX; lat = LAT0 + y / KY
    return (lon - BW) / DPP, (BN - lat) / DPP

def dec(a):
    o = []; x = y = 0
    for i in range(0, len(a), 2):
        x += a[i]; y += a[i + 1]; o.append((x / 10, y / 10))
    return o
def enc(pts):
    o = []; px = py = 0
    for x, y in pts:
        X, Y = int(round(x * 10)), int(round(y * 10)); o += [X - px, Y - py]; px, py = X, Y
    return o

def roof_colour(poly):
    """Median roof colour inside the polygon (shrunk), ignoring tree canopy that overhangs the roof."""
    p = poly.buffer(-1.2)
    if p.is_empty or p.area < 4: p = poly.buffer(-0.4)
    if p.is_empty: return None
    x0, y0, x1, y1 = p.bounds
    xs = np.arange(x0, x1, 0.45); ys = np.arange(y0, y1, 0.45)
    if len(xs) == 0 or len(ys) == 0: return None
    gx, gy = np.meshgrid(xs, ys); pts = np.c_[gx.ravel(), gy.ravel()]
    rings = [p] if isinstance(p, Polygon) else list(p.geoms)
    ins = np.zeros(len(pts), bool)
    for r in rings:
        ins |= Path(np.asarray(r.exterior.coords)).contains_points(pts)
    pts = pts[ins]
    if len(pts) < 6: return None
    px, py = naip_px(pts[:, 0], pts[:, 1]); px = np.clip(px.astype(int), 0, IMG.shape[1] - 1); py = np.clip(py.astype(int), 0, IMG.shape[0] - 1)
    c = IMG[py, px]
    veg = (c[:, 1] > c[:, 0] * 1.05) & (c[:, 1] > c[:, 2] * 1.18)
    if (~veg).sum() > len(c) * 0.25: c = c[~veg]
    lum = c.mean(1)
    keep = (lum > np.percentile(lum, 15)) & (lum < np.percentile(lum, 92))  # drop deep shadow and glare
    if keep.sum() > 5: c = c[keep]
    m = np.median(c, 0)
    return '#%02x%02x%02x' % tuple(int(round(v * 255)) for v in m)

def colour_at(cells_x, cells_y):
    px, py = naip_px(np.asarray(cells_x), np.asarray(cells_y))
    px = np.clip(px.astype(int), 0, IMG.shape[1] - 1); py = np.clip(py.astype(int), 0, IMG.shape[0] - 1)
    m = np.median(IMG[py, px], 0)
    return '#%02x%02x%02x' % tuple(int(round(v * 255)) for v in m)

def segment(h, mask, T=1.4):
    """Union-find over 4-neighbours inside the mask, joining cells whose heights differ by less than T."""
    hh, ww = h.shape; par = np.arange(hh * ww)
    def find(a):
        r = a
        while par[r] != r: r = par[r]
        while par[a] != r: par[a], a = r, par[a]
        return r
    for dj, di in ((0, 1), (1, 0)):
        a = mask[:hh - dj, :ww - di] & mask[dj:, di:] & (np.abs(h[:hh - dj, :ww - di] - h[dj:, di:]) < T)
        js, is_ = np.nonzero(a)
        for j, i in zip(js, is_):
            ra, rb = find(j * ww + i), find((j + dj) * ww + i + di)
            if ra != rb: par[rb] = ra
    lab = np.full((hh, ww), -1)
    for j, i in zip(*np.nonzero(mask)): lab[j, i] = find(j * ww + i)
    return lab

def to_polys(m, i0, j0):
    """Binary cell mask -> shapely polygon(s) in local metres (x east, y north)."""
    up = np.pad(np.kron(m, np.ones((2, 2))), 1)
    cs = measure.find_contours(up.astype(float), 0.5)
    polys = []
    for c in cs:
        if len(c) < 4: continue
        # contour coords are (row, col) in the upsampled padded grid; cell (j,i) spans [i, i+1] metres
        xs = (c[:, 1] - 1) / 2 + i0 + MINX; ys = (c[:, 0] - 1) / 2 + j0 + MINY
        p = Polygon(np.c_[xs, ys])
        if not p.is_valid: p = make_valid(p)
        if p.area > 0.5: polys.append(p)
    if not polys: return None
    # nested contours are holes: union of outer minus inner via symmetric difference
    out = polys[0]
    for p in polys[1:]: out = out.symmetric_difference(p)
    return out

d = json.load(open(CJ))
yy, xx = np.mgrid[0:H, 0:W]
RH = np.zeros((H, W), np.float32)   # smoothed roof height (m above ground) for pitched/curved segments
RHseg = np.zeros((H, W), np.int32)  # owner segment id (for dilation)
LM = []; nseg = nfeat = nused = 0
partC = []; partR = []
for b in d['b']:
    if b[4] & 1:
        r = dec(b[8][0]); partC.append((sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))); partR.append(r)
for bi, b in enumerate(d['b']):
    flags = b[4]
    if flags & 3:  # building:part pieces keep their OSM modelling; hidden outlines are covered by parts
        LM.append(None); continue
    ring = dec(b[8][0]); holes = [dec(hh) for hh in b[8][1:]]
    inner = [partR[k] for k, c in enumerate(partC) if Path(ring).contains_point(c)]
    # outlines that contain building:parts: keep massing only for the area the parts do not cover (e.g. Altgeld minus its tower)
    part_area = sum(abs(Polygon(r).area) for r in inner) if inner else 0
    try:
        foot = make_valid(Polygon(ring, holes))
    except Exception:
        LM.append(None); continue
    if foot.area < 40:
        LM.append(None); continue
    xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
    i0, i1 = max(0, int(min(xs) - MINX) - 1), min(W - 1, int(max(xs) - MINX) + 2)
    j0, j1 = max(0, int(min(ys) - MINY) - 1), min(H - 1, int(max(ys) - MINY) + 2)
    sx, sy = xx[j0:j1 + 1, i0:i1 + 1] + 0.5 + MINX, yy[j0:j1 + 1, i0:i1 + 1] + 0.5 + MINY
    P = np.c_[sx.ravel(), sy.ravel()]
    ins = Path(ring).contains_points(P)
    for hl in holes: ins &= ~Path(hl).contains_points(P)
    for r in inner: ins &= ~Path(r).contains_points(P)
    mask = ins.reshape(sx.shape)
    if inner and part_area > 0.5 * foot.area:
        LM.append(None); continue
    if mask.sum() < 30:
        LM.append(None); continue
    h = HB[j0:j1 + 1, i0:i1 + 1].copy()
    valid = mask & ~np.isnan(h) & (h > 1.5)
    if valid.sum() < 0.55 * mask.sum():
        LM.append(None); continue
    # fill gaps (and the outside, so the median filter does not drag edges down) from the nearest valid cell
    ii = ndimage.distance_transform_edt(~valid, return_distances=False, return_indices=True)
    h = h[tuple(ii)]
    h = ndimage.median_filter(h, size=3)
    lab = segment(h, mask)
    # small segments: chimneys / plant / cupolas become features if they stand proud; then merge into a neighbour
    feats = []
    for it in range(4):
        ids, counts = np.unique(lab[lab >= 0], return_counts=True)
        small = [(k, c) for k, c in zip(ids, counts) if c < 18]
        if not small: break
        for k, c in small:
            m = lab == k
            if not m.any(): continue
            ring1 = ndimage.binary_dilation(m) & ~m & (lab >= 0)
            if not ring1.any():
                continue
            hk = np.median(h[m]); hn = np.median(h[ring1])
            if it == 0 and hk > hn + 1.2 and c <= 14:
                cj, ci = np.nonzero(m)
                cx = ci.mean() + i0 + MINX + 0.5; cy = cj.mean() + j0 + MINY + 0.5
                wx = ci.max() - ci.min() + 1; wy = cj.max() - cj.min() + 1
                feats.append([round(cx, 1), round(cy, 1), int(wx), int(wy), round(float(hk), 1), round(float(hn), 1), colour_at(ci + i0 + MINX + 0.5, cj + j0 + MINY + 0.5)])
            nb_lab = lab[ring1]; vals, cnt = np.unique(nb_lab[nb_lab != k], return_counts=True)
            if len(vals): lab[m] = vals[np.argmax(cnt)]
    parts = []
    ids = [k for k in np.unique(lab[lab >= 0])]
    total = mask.sum()
    for k in sorted(ids, key=lambda k: np.median(h[lab == k])):
        m = lab == k
        if m.sum() < 18: continue
        hv = h[m]
        p5, p50, p95, p98 = np.percentile(hv, [5, 50, 95, 98])
        cj, ci = np.nonzero(m)
        X = ci.astype(float); Y = cj.astype(float)
        # principal axis
        cx, cy = X.mean(), Y.mean(); cov = np.cov(np.c_[X - cx, Y - cy].T) if len(X) > 2 else np.eye(2)
        ev, evec = np.linalg.eigh(cov); ax = evec[:, 1]; ang = math.atan2(ax[1], ax[0])
        u = (X - cx) * ax[0] + (Y - cy) * ax[1]; v = -(X - cx) * ax[1] + (Y - cy) * ax[0]
        rng = p95 - p5
        typ = 0; eave = float(p50); top = float(p50)
        if rng > 1.6 and m.sum() >= 30:
            edge = m & ~ndimage.binary_erosion(m)
            he = h[edge] if edge.sum() >= 6 else hv
            eave = float(min(np.percentile(hv, 10), np.percentile(he, 25))); top = float(p98)
            # dome: compact, peak near the middle, height falling with radius
            rr = np.hypot(X - cx, Y - cy); rmax = rr.max() + 0.5
            compact = m.sum() / (math.pi * rmax * rmax)
            corr_r = np.corrcoef(rr, hv)[0, 1] if hv.std() > 0 else 0
            corr_v = np.corrcoef(np.abs(v), hv)[0, 1] if hv.std() > 0 else 0
            if compact > 0.62 and corr_r < -0.7 and m.sum() > 150: typ = 3
            else:
                ul = np.abs(u) / (np.abs(u).max() + 1e-6)
                ends = hv[ul > 0.85]; mid = hv[ul < 0.5]
                hip = len(ends) > 3 and len(mid) > 3 and (np.median(ends) - eave) < 0.55 * (np.median(mid) - eave)
                typ = 1 if hip or corr_v > -0.25 else 2
                if corr_v > -0.25 and corr_r > -0.3: typ = 1  # irregular pitched: hip-like over the polygon
        if typ != 0:
            # smooth inside the segment only (normalised convolution) and paint into the global raster
            mf = m.astype(np.float64)
            hs = ndimage.gaussian_filter(np.where(m, h, 0) * 1.0, 0.7) / np.maximum(ndimage.gaussian_filter(mf, 0.7), 1e-6)
            # at the outline keep the low (eave) side: smoothing would otherwise lift the edge and hide the roof behind tall walls
            edge = m & ~ndimage.binary_erosion(m)
            lo = ndimage.grey_erosion(np.where(m, h, 999.0), size=3)
            hs = np.where(edge, np.minimum(hs, lo), hs)
            hs = np.clip(hs, eave, top)
            sub = RH[j0:j1 + 1, i0:i1 + 1]; sid = RHseg[j0:j1 + 1, i0:i1 + 1]
            sub[m] = hs[m]; sid[m] = nseg + 1
            typ = 5
        poly = to_polys(m, i0, j0)
        if poly is None: continue
        poly = poly.buffer(0.55, join_style=2).intersection(foot).simplify(0.6, preserve_topology=True)
        polys = [poly] if isinstance(poly, Polygon) else [g for g in getattr(poly, 'geoms', []) if isinstance(g, Polygon)]
        col = roof_colour(poly if isinstance(poly, (Polygon, MultiPolygon)) else foot)
        for pg in polys:
            pg = orient(make_valid(pg).buffer(0), 1.0) if isinstance(make_valid(pg).buffer(0), Polygon) else pg
            if not isinstance(pg, Polygon) or pg.area < 10 or not pg.is_valid: continue
            ext = list(pg.exterior.coords)[:-1]
            hl = [enc(list(r.coords)[:-1]) for r in pg.interiors if Polygon(r).area > 6]
            parts.append([[enc(ext)] + hl, int(round(eave * 10)), int(round(top * 10)), typ, int(round(math.degrees(ang))), col])
            nseg += 1
    if not parts:
        LM.append(None); continue
    nused += 1; nfeat += len(feats)
    LM.append([parts, feats])
# dilate the raster two cells outward (nearest owner) so bilinear sampling at outlines stays on the roof
from PIL import Image as _I
own = RH > 0
for it in range(2):
    ii = ndimage.distance_transform_edt(~own, return_distances=False, return_indices=True)
    grow = ndimage.binary_dilation(own) & ~own
    RH[grow] = RH[tuple(ii)][grow]; own = own | grow
q = np.clip(np.round(RH / 0.25), 0, 255).astype(np.uint8)
import os
_I.fromarray(q[::-1]).save(os.path.join(os.path.dirname(CJ), 'roofh.png'), optimize=True)   # row 0 = north edge
d.setdefault('lidar', {})['roofh'] = {'minx': MINX, 'miny': MINY, 'w': W, 'h': H, 'scale': 0.25}
d['lm'] = LM
d.setdefault('lidar', {})['massing'] = {'buildings': nused, 'segments': nseg, 'features': nfeat}
json.dump(d, open(CJ, 'w'), separators=(',', ':'))
print('buildings', nused, 'segments', nseg, 'features', nfeat)

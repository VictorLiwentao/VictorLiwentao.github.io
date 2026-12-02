"""Turn LiDAR grids into per-building heights/roof types and an individual-tree map, and merge them into campus.json.
Usage: python3 lidar_features.py grids.npz stats.json campus.json"""
import json, math, sys
import numpy as np
from scipy import ndimage
from matplotlib.path import Path

G = np.load(sys.argv[1]); ST = json.load(open(sys.argv[2])); CJ = sys.argv[3]
W, H, MINX, MINY = int(G['W']), int(G['H']), float(G['MINX']), float(G['MINY'])
gsum, gcnt = G['gsum'], G['gcnt']
# --- ground model: mean ground return per cell, holes filled by nearest neighbour, lightly smoothed
dtm = np.where(gcnt > 0, gsum / np.maximum(gcnt, 1), np.nan)
miss = np.isnan(dtm)
idx = ndimage.distance_transform_edt(miss, return_distances=False, return_indices=True)
dtm = dtm[tuple(idx)]
dtm = ndimage.gaussian_filter(dtm, 2.0)
def nd(a):
    a = a.astype(np.float64); a[a < -1e8] = np.nan; return a - dtm
nb = nd(G['bmax']); nv = nd(G['vmax']); nu = nd(G['umax'])
print('ground z range', np.nanmin(dtm), np.nanmax(dtm))

d = json.load(open(CJ))
def dec(a):
    o = []; x = y = 0
    for i in range(0, len(a), 2):
        x += a[i]; y += a[i + 1]; o.append((x / 10, y / 10))
    return o

# --- buildings
yy, xx = np.mgrid[0:H, 0:W]
bmask = np.zeros((H, W), bool)
LH = []
measured = 0
for bi, b in enumerate(d['b']):
    ring = dec(b[8][0])
    xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
    i0, i1 = max(0, int(min(xs) - MINX)), min(W - 1, int(max(xs) - MINX) + 1)
    j0, j1 = max(0, int(min(ys) - MINY)), min(H - 1, int(max(ys) - MINY) + 1)
    if i1 <= i0 or j1 <= j0:
        LH.append(None); continue
    sx, sy = xx[j0:j1 + 1, i0:i1 + 1] + 0.5 + MINX, yy[j0:j1 + 1, i0:i1 + 1] + 0.5 + MINY
    inside = Path(ring).contains_points(np.c_[sx.ravel(), sy.ravel()]).reshape(sx.shape)
    for hole in b[8][1:]:
        inside &= ~Path(dec(hole)).contains_points(np.c_[sx.ravel(), sy.ravel()]).reshape(sx.shape)
    if not (b[4] & 1):
        bmask[j0:j1 + 1, i0:i1 + 1] |= inside
    cells = inside.sum()
    if cells < 4:
        LH.append(None); continue
    vb = nb[j0:j1 + 1, i0:i1 + 1][inside]; vb = vb[~np.isnan(vb)]
    src = 'b'
    if len(vb) < cells * 0.25:
        vb = np.fmax(nb, nu)[j0:j1 + 1, i0:i1 + 1][inside]; vb = vb[~np.isnan(vb)]; src = 'u'
    vb = vb[(vb > 1.5) & (vb < 150)]
    if len(vb) < max(4, cells * 0.15):
        LH.append(None); continue
    p20, p50, p75, p92, p98 = np.percentile(vb, [20, 50, 75, 92, 98])
    spread = p98 - p20
    pitched = 1 if (2.0 < spread < 9 and cells < 3500 and (p50 - p20) > 0.8) else 0
    top = p98 if pitched else p92
    eave = p20 if pitched else p92
    LH.append([int(round(top * 10)), int(round(eave * 10)), pitched, int(round(p50 * 10))])
    measured += 1
d['lh'] = LH
print('buildings measured', measured, 'of', len(d['b']))

# --- trees: canopy height model from vegetation returns, outside buildings
chm = np.nan_to_num(nv, nan=0.0)
chm[bmask] = 0
chm[chm > 45] = 0
chm = ndimage.gaussian_filter(chm, 1.0)
mx = ndimage.maximum_filter(chm, size=7)
peaks = (chm == mx) & (chm > 4.5)
# suppress peaks too close to a taller one (variable window for big trees)
mx2 = ndimage.maximum_filter(chm, size=11)
peaks &= ~((chm > 14) & (chm < mx2))
pj, pi = np.nonzero(peaks)
order = np.argsort(-chm[pj, pi])
taken = np.zeros((H, W), bool)
trees = []
ang = np.linspace(0, 2 * math.pi, 16, endpoint=False)
for k in order:
    j, i = pj[k], pi[k]
    if taken[j, i]:
        continue
    h = float(chm[j, i])
    rs = []
    for a in ang:
        r = 1.0
        while r < 14:
            x = int(i + math.cos(a) * r); y = int(j + math.sin(a) * r)
            if x < 0 or y < 0 or x >= W or y >= H or chm[y, x] < h * 0.45:
                break
            r += 0.7
        rs.append(r)
    rad = float(np.clip(np.median(rs), 1.5, 13))
    rr = max(2, int(rad * 0.6))
    taken[max(0, j - rr):j + rr + 1, max(0, i - rr):i + rr + 1] = True
    trees.append([int(round((i + 0.5 + MINX) * 10)), int(round((j + 0.5 + MINY) * 10)), int(round(h * 10)), int(round(rad * 10))])
d['ltrees'] = [v for t in trees for v in t]
print('trees detected', len(trees))
canopy = float((chm > 3).mean())
d['lidar'] = {'dataset': ST['dataset'], 'points': ST['points_read'], 'campus_points': ST['points_in_campus'], 'trees': len(trees), 'buildings': measured, 'canopy_pct': round(canopy * 100, 1)}
json.dump(d, open(CJ, 'w'), separators=(',', ':'))
print(d['lidar'])

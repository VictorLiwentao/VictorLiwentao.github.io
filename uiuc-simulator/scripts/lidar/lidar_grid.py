"""Download USGS 3DEP LiDAR (EPT) for campus and rasterize it into 1 m grids.
Usage: python3 lidar_grid.py DATASET MAXDEPTH OUTDIR"""
import json, math, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, laspy

N, MAXD, OUT = sys.argv[1], int(sys.argv[2]), sys.argv[3]
base = f'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{N}/'
os.makedirs(os.path.join(OUT, 'laz'), exist_ok=True)
sel = json.load(open(f'{N}.sel.json'))
keys = [k for k, v in sel.items() if int(k.split('-')[0]) <= MAXD and v > 0]
print('nodes', len(keys), 'points (node totals)', sum(sel[k] for k in keys), flush=True)

def dl(k):
    p = os.path.join(OUT, 'laz', k + '.laz')
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return p
    for t in range(3):
        try:
            data = urllib.request.urlopen(base + f'ept-data/{k}.laz', timeout=120).read()
            open(p, 'wb').write(data); return p
        except Exception as e:
            time.sleep(2)
    return None

t0 = time.time()
with ThreadPoolExecutor(16) as ex:
    paths = [p for p in ex.map(dl, keys) if p]
print('downloaded', len(paths), 'in', round(time.time() - t0), 's', 'MB', round(sum(os.path.getsize(p) for p in paths) / 1e6), flush=True)

LON0, LAT0 = -88.2272, 40.1074
KX = math.cos(math.radians(LAT0)) * 111320.0; KY = 111035.0
R = 20037508.342789244
MINX, MINY = (-88.2400 - LON0) * KX, (40.0950 - LAT0) * KY
MAXX, MAXY = (-88.2170 - LON0) * KX, (40.1170 - LAT0) * KY
W = int(math.ceil(MAXX - MINX)); H = int(math.ceil(MAXY - MINY))
print('grid', W, H, flush=True)
gsum = np.zeros(W * H, np.float64); gcnt = np.zeros(W * H, np.int32)
bmax = np.full(W * H, -1e9, np.float32); vmax = np.full(W * H, -1e9, np.float32); umax = np.full(W * H, -1e9, np.float32)
vcnt = np.zeros(W * H, np.int32); bcnt = np.zeros(W * H, np.int32); allc = np.zeros(W * H, np.int32)
total = 0; inside = 0; cls_hist = np.zeros(256, np.int64)
for n, p in enumerate(paths):
    try:
        f = laspy.read(p)
    except Exception as e:
        print('bad', p, e); continue
    x = np.asarray(f.x); y = np.asarray(f.y); z = np.asarray(f.z, np.float32); c = np.asarray(f.classification)
    total += len(x)
    lon = x / R * 180.0; lat = np.degrees(np.arctan(np.sinh(y * math.pi / R)))
    lx = (lon - LON0) * KX - MINX; ly = (lat - LAT0) * KY - MINY
    m = (lx >= 0) & (lx < W) & (ly >= 0) & (ly < H) & (c != 7) & (c != 18)
    lx, ly, z, c = lx[m], ly[m], z[m], c[m]
    inside += len(lx)
    cls_hist += np.bincount(c, minlength=256)
    idx = ly.astype(np.int64) * W + lx.astype(np.int64)
    np.add.at(allc, idx, 1)
    g = c == 2
    np.add.at(gsum, idx[g], z[g]); np.add.at(gcnt, idx[g], 1)
    b = c == 6
    np.maximum.at(bmax, idx[b], z[b]); np.add.at(bcnt, idx[b], 1)
    v = (c >= 3) & (c <= 5)
    np.maximum.at(vmax, idx[v], z[v]); np.add.at(vcnt, idx[v], 1)
    u = c == 1
    np.maximum.at(umax, idx[u], z[u])
    if n % 100 == 0:
        print(n, '/', len(paths), 'points', total, 'inside', inside, round(time.time() - t0), 's', flush=True)
np.savez_compressed(os.path.join(OUT, 'grids.npz'), W=W, H=H, MINX=MINX, MINY=MINY, gsum=gsum.reshape(H, W), gcnt=gcnt.reshape(H, W),
                    bmax=bmax.reshape(H, W), vmax=vmax.reshape(H, W), umax=umax.reshape(H, W), vcnt=vcnt.reshape(H, W), bcnt=bcnt.reshape(H, W), allc=allc.reshape(H, W))
json.dump({'dataset': N, 'maxdepth': MAXD, 'tiles': len(paths), 'points_read': int(total), 'points_in_campus': int(inside),
           'classes': {str(i): int(v) for i, v in enumerate(cls_hist) if v}}, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
print('done', total, inside, round(time.time() - t0), 's', flush=True)

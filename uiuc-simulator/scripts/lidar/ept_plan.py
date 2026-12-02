import json, math, urllib.request, os, ssl, sys
N = sys.argv[1]
base = f'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{N}/'
ept = json.load(open(f'{N}.ept.json'))
B = ept['bounds']
R = 20037508.342789244
def merc(lon, lat): return lon * R / 180, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R / math.pi
x0, y0 = merc(-88.2400, 40.0950); x1, y1 = merc(-88.2170, 40.1170)
print('bbox merc', x0, y0, x1, y1)
def get(url):
    return json.loads(urllib.request.urlopen(url, timeout=60).read())
hier = {}
def load_h(key):
    h = get(base + f'ept-hierarchy/{key}.json'); return h
root = load_h('0-0-0-0')
todo = dict(root)
# hierarchy may have -1 entries meaning sub-hierarchy file
nodes = {}
def bounds_of(key):
    d, x, y, z = map(int, key.split('-')); s = (B[3] - B[0]) / (2 ** d)
    return B[0] + x * s, B[1] + y * s, B[2] + z * s, B[0] + (x + 1) * s, B[1] + (y + 1) * s, B[2] + (z + 1) * s
def overlaps(key):
    a = bounds_of(key); return not (a[3] < x0 or a[0] > x1 or a[4] < y0 or a[1] > y1)
stack = [k for k in root]
allh = dict(root)
while stack:
    k = stack.pop()
    if not overlaps(k): continue
    c = allh[k]
    if c == -1:
        sub = load_h(k); allh.update(sub); stack += [kk for kk in sub if kk != k]; continue
    nodes[k] = c
    # children are in allh already if present
for k in list(allh):
    pass
# children of overlapping nodes: iterate again over all known keys
sel = {k: v for k, v in allh.items() if v != -1 and overlaps(k)}
bydepth = {}
for k, v in sel.items():
    d = int(k.split('-')[0]); bydepth.setdefault(d, [0, 0]); bydepth[d][0] += 1; bydepth[d][1] += v
cum = 0
for d in sorted(bydepth):
    cum += bydepth[d][1]; s = (B[3] - B[0]) / 2 ** d
    print('depth', d, 'nodes', bydepth[d][0], 'points', bydepth[d][1], 'cum', cum, 'cell', round(s))
json.dump(sel, open(f'{N}.sel.json', 'w'))

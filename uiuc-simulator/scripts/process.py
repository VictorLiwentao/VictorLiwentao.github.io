"""Turn raw OSM tiles into a compact campus.json for the Illinois Simulator."""
import json, glob, sys, math, re, heapq, collections

SRC = sys.argv[1]
OUT = sys.argv[2]
LON0, LAT0 = -88.2272, 40.1074
KX = math.cos(math.radians(LAT0)) * 111320.0
KY = 111035.0
BW, BS, BE, BN = -88.2400, 40.0950, -88.2170, 40.1170


def proj(lon, lat):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)

MINX, MINY = proj(BW, BS)
MAXX, MAXY = proj(BE, BN)
M = 30  # clip margin in metres

nodes, ways, rels = {}, {}, {}
for f in sorted(glob.glob(SRC + '/tile_*.json')):
    for e in json.load(open(f))['elements']:
        t = e['type']
        if t == 'node':
            nodes[e['id']] = e
        elif t == 'way':
            ways[e['id']] = e
        else:
            rels[e['id']] = e

P = {nid: proj(n['lon'], n['lat']) for nid, n in nodes.items()}


def wcoords(w):
    return [P[n] for n in w['nodes'] if n in P]


def inside_bounds(x, y, m=0):
    return MINX - m <= x <= MAXX + m and MINY - m <= y <= MAXY + m


def area(r):
    a = 0.0
    for i in range(len(r)):
        x1, y1 = r[i]; x2, y2 = r[(i + 1) % len(r)]
        a += x1 * y2 - x2 * y1
    return a / 2


def centroid(r):
    a = area(r)
    if abs(a) < 1e-6:
        return (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
    cx = cy = 0.0
    for i in range(len(r)):
        x1, y1 = r[i]; x2, y2 = r[(i + 1) % len(r)]
        c = x1 * y2 - x2 * y1
        cx += (x1 + x2) * c; cy += (y1 + y2) * c
    return (cx / (6 * a), cy / (6 * a))


def pip(pt, r):
    x, y = pt; c = False
    j = len(r) - 1
    for i in range(len(r)):
        xi, yi = r[i]; xj, yj = r[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi:
            c = not c
        j = i
    return c


def dp(pts, tol):
    if len(pts) < 3:
        return pts
    def rec(a, b):
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy) or 1e-9
        best, bi = -1, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            d = abs(dy * x - dx * y + x2 * y1 - y2 * x1) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            return rec(a, bi)[:-1] + rec(bi, b)
        return [pts[a], pts[b]]
    return rec(0, len(pts) - 1)


def ring_clean(r, tol):
    if len(r) > 1 and r[0] == r[-1]:
        r = r[:-1]
    if len(r) < 3:
        return None
    # simplify closed ring: split at farthest point
    i0 = max(range(len(r)), key=lambda i: (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2)
    a = dp(r[:i0 + 1], tol); b = dp(r[i0:] + [r[0]], tol)
    out = a[:-1] + b[:-1]
    return out if len(out) >= 3 else None


def assemble(member_ways):
    """Join way coordinate lists into closed rings."""
    segs = [list(w['nodes']) for w in member_ways if len(w['nodes']) > 1]
    rings = []
    while segs:
        cur = segs.pop(0)
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == cur[-1]:
                    cur += s[1:]
                elif s[-1] == cur[-1]:
                    cur += s[::-1][1:]
                elif s[-1] == cur[0]:
                    cur = s + cur[1:]
                elif s[0] == cur[0]:
                    cur = s[::-1] + cur[1:]
                else:
                    continue
                segs.pop(i); changed = True
                break
        if cur[0] == cur[-1] and len(cur) >= 4:
            pts = [P[n] for n in cur if n in P]
            if len(pts) >= 4:
                rings.append(pts)
    return rings


def polygons_of(e):
    """Return list of (outer, [holes]) for a closed way or multipolygon relation."""
    if e['type'] == 'way':
        if len(e['nodes']) < 4 or e['nodes'][0] != e['nodes'][-1]:
            return []
        return [(wcoords(e), [])]
    outers = assemble([ways[m['ref']] for m in e['members'] if m['type'] == 'way' and m['role'] in ('outer', '') and m['ref'] in ways])
    inners = assemble([ways[m['ref']] for m in e['members'] if m['type'] == 'way' and m['role'] == 'inner' and m['ref'] in ways])
    res = []
    for o in outers:
        hs = [i for i in inners if pip(i[0], o)]
        res.append((o, hs))
    return res


def num(v):
    if v is None:
        return None
    s = str(v).strip().lower()
    try:
        if "'" in s:
            m = re.match(r"([\d.]+)'\s*([\d.]+)?", s)
            ft = float(m.group(1)); inch = float(m.group(2) or 0)
            return ft * 0.3048 + inch * 0.0254
        m = re.match(r"([\d.]+)", s)
        return float(m.group(1)) if m else None
    except Exception:
        return None


def enc_ring(r, tol=0.25):
    """Delta-encode a ring/polyline in decimetres."""
    out = []; px = py = 0
    for x, y in r:
        ix, iy = int(round(x * 10)), int(round(y * 10))
        out += [ix - px, iy - py]; px, py = ix, iy
    return out

# ---------------------------------------------------------------- buildings
BTYPES = ['yes', 'university', 'apartments', 'house', 'dormitory', 'garage', 'retail', 'commercial', 'church',
          'roof', 'stadium', 'parking', 'greenhouse', 'school', 'office', 'public', 'grandstand', 'industrial', 'part']
ROOFS = ['flat', 'gabled', 'hipped', 'pyramidal', 'dome', 'round', 'mansard', 'skillion']
names = []
name_idx = {}


def nidx(n):
    if not n:
        return -1
    if n not in name_idx:
        name_idx[n] = len(names); names.append(n)
    return name_idx[n]


def btype(t):
    b = t.get('building', 'yes')
    if 'building:part' in t and 'building' not in t:
        return 'part'
    m = {'detached': 'house', 'residential': 'apartments', 'residential;house': 'house', 'semidetached_house': 'house',
         'terrace': 'apartments', 'garages': 'garage', 'carport': 'roof', 'shed': 'garage', 'hotel': 'apartments',
         'chapel': 'church', 'cathedral': 'church', 'temple': 'church', 'mosque': 'church', 'synagogue': 'church',
         'kindergarten': 'school', 'college': 'school', 'hospital': 'office', 'civic': 'public', 'government': 'public',
         'service': 'garage', 'warehouse': 'industrial', 'transportation': 'public', 'sports_centre': 'public',
         'sports_hall': 'public', 'construction': 'yes', 'bunker': 'garage', 'shelter': 'roof', 'parking': 'parking'}
    b = m.get(b, b)
    return b if b in BTYPES else 'yes'


def bheight(t, typ, a):
    h = num(t.get('height'))
    lv = num(t.get('building:levels'))
    rl = num(t.get('roof:levels')) or 0
    if h is None and lv is not None:
        per = 4.2 if typ in ('university', 'public', 'church', 'school') else 3.3
        h = lv * per + rl * 2.0 + (0.6 if lv > 0 else 0)
    if h is None or h <= 0:
        a = abs(a)
        if typ == 'university' or typ == 'public' or typ == 'school':
            h = 7 if a < 300 else 15 if a < 2500 else 19
        elif typ == 'house':
            h = 7.5
        elif typ == 'garage':
            h = 3.2
        elif typ == 'roof':
            h = 4.0
        elif typ == 'apartments':
            h = 11 if a < 800 else 16
        elif typ == 'dormitory':
            h = 18
        elif typ == 'stadium' or typ == 'grandstand':
            h = 18
        elif typ == 'church':
            h = 14
        elif typ == 'greenhouse':
            h = 4.5
        elif typ == 'parking':
            h = 13
        elif typ == 'retail' or typ == 'commercial':
            h = 6 if a < 600 else 10
        elif typ == 'part':
            h = 8
        else:
            h = 4 if a < 60 else 7 if a < 400 else 11
    mh = num(t.get('min_height'))
    if mh is None:
        ml = num(t.get('building:min_level'))
        if ml:
            per = 4.2 if typ in ('university', 'public', 'church', 'school', 'part') else 3.3
            mh = ml * per
    if typ == 'roof' and mh is None:
        mh = max(0.0, h - 0.8)
    mh = mh or 0.0
    if mh >= h:
        h = mh + 1
    return h, mh

blds = []
for e in list(ways.values()) + list(rels.values()):
    t = e.get('tags', {})
    isb = 'building' in t and t['building'] not in ('no',)
    isp = 'building:part' in t and t['building:part'] not in ('no',)
    if not (isb or isp):
        continue
    if e['type'] == 'relation' and t.get('type') not in ('multipolygon', 'building'):
        continue
    if t.get('location') == 'underground' or t.get('building') == 'underground':
        continue
    for outer, holes in polygons_of(e):
        if len(outer) < 4:
            continue
        c = centroid(outer)
        if not inside_bounds(*c):
            continue
        a = area(outer)
        if abs(a) < 6:
            continue
        typ = btype(t) if not isp or isb else 'part'
        h, mh = bheight(t, typ, a)
        o = ring_clean(outer, 0.25)
        if not o:
            continue
        if area(o) < 0:
            o = o[::-1]
        hs = []
        for hh in holes:
            hr = ring_clean(hh, 0.25)
            if hr and abs(area(hr)) > 4:
                if area(hr) > 0:
                    hr = hr[::-1]
                hs.append(hr)
        roof = t.get('roof:shape', 'flat')
        roof = roof if roof in ROOFS else 'flat'
        col = t.get('building:colour') or t.get('colour')
        mat = t.get('building:material', '')
        blds.append(dict(id=e['id'], part=isp and not isb, typ=typ, h=h, mh=mh, roof=roof, col=col, mat=mat,
                         name=t.get('name'), rings=[o] + hs, a=abs(area(o)), c=centroid(o), hasroof='roof:shape' in t))

# hide outlines mostly covered by parts
outlines = [b for b in blds if not b['part']]
parts = [b for b in blds if b['part']]
cover = collections.defaultdict(float)
for p in parts:
    for b in outlines:
        if pip(p['c'], b['rings'][0]):
            cover[id(b)] += p['a']
            p['owner'] = b
            break
for b in outlines:
    b['hide'] = cover[id(b)] / b['a'] > 0.55
for p in parts:
    if 'owner' in p and not p['name']:
        p['name'] = p['owner']['name']

B = []
for b in blds:
    flags = (1 if b['part'] else 0) | (2 if b.get('hide') else 0) | (4 if b['hasroof'] else 0)
    mat = {'brick': 1, 'glass': 2, 'concrete': 3, 'stone': 4, 'copper': 5}.get(b['mat'], 0)
    B.append([int(round(b['h'] * 10)), int(round(b['mh'] * 10)), BTYPES.index(b['typ']), nidx(b['name']), flags,
              ROOFS.index(b['roof']), mat, b['col'] or '', [enc_ring(r) for r in b['rings']]])

# ---------------------------------------------------------------- areas
AREA_KIND = []


def akind(t):
    lu = t.get('landuse'); le = t.get('leisure'); na = t.get('natural'); am = t.get('amenity'); hw = t.get('highway')
    if na == 'water' or t.get('waterway') == 'riverbank':
        return 'water'
    if le == 'swimming_pool' and t.get('indoor') != 'yes' and t.get('location') != 'indoor':
        return 'pool'
    if le == 'track':
        return 'track'
    if le == 'pitch':
        return 'pitch'
    if lu in ('farmland', 'farmyard', 'orchard', 'allotments') or t.get('crop'):
        return 'farm'
    if na in ('wood',) or lu == 'forest':
        return 'wood'
    if na in ('shrubbery', 'scrub'):
        return 'shrub'
    if lu == 'flowerbed':
        return 'flower'
    if lu in ('grass', 'meadow', 'village_green', 'recreation_ground', 'cemetery') or le in ('park', 'garden', 'common', 'dog_park') or na in ('grassland', 'heath'):
        return 'grass'
    if am == 'parking' and t.get('parking') not in ('underground', 'multi-storey', 'rooftop') and 'building' not in t:
        return 'parking'
    if (hw in ('pedestrian', 'footway') and t.get('area') == 'yes') or t.get('place') == 'square' or t.get('area:highway') in ('pedestrian', 'footway'):
        return 'plaza'
    if t.get('man_made') == 'courtyard':
        return 'plaza'
    if lu == 'construction':
        return 'construction'
    if lu in ('retail', 'commercial') or am in ('school',):
        return 'paved'
    if le == 'playground':
        return 'playground'
    return None

KINDS = ['water', 'pool', 'track', 'pitch', 'farm', 'wood', 'shrub', 'flower', 'grass', 'parking', 'plaza', 'construction', 'paved', 'playground']
A = []
for e in list(ways.values()) + list(rels.values()):
    t = e.get('tags', {})
    if 'building' in t and t.get('amenity') != 'parking':
        continue
    k = akind(t)
    if not k:
        continue
    if e['type'] == 'relation' and t.get('type') not in ('multipolygon', 'boundary'):
        continue
    for outer, holes in polygons_of(e):
        o = ring_clean(outer, 0.6)
        if not o:
            continue
        c = centroid(o)
        if not inside_bounds(*c, 400):
            continue
        hs = [ring_clean(h, 0.6) for h in holes]
        hs = [h for h in hs if h]
        extra = [nidx(t.get('name'))] if t.get('name') else []
        sp = t.get('sport', '')
        A.append([KINDS.index(k), [enc_ring(r) for r in [o] + hs], nidx(t.get('name')), sp, abs(area(o))])

# sort: big first so small detail draws on top
A.sort(key=lambda a: -a[4])
A = [a[:4] for a in A]

# ---------------------------------------------------------------- line graphs
ROADW = {'motorway': 16, 'trunk': 14, 'primary': 13, 'secondary': 12, 'tertiary': 10, 'primary_link': 8,
         'secondary_link': 8, 'tertiary_link': 7, 'residential': 8, 'unclassified': 7, 'living_street': 6,
         'busway': 7, 'service': 4.5, 'track': 3}
PATHW = {'footway': 2.0, 'pedestrian': 4.5, 'path': 1.8, 'cycleway': 2.6, 'steps': 2.2, 'bridleway': 2}


def road_class(t):
    hw = t.get('highway')
    if hw in ROADW and t.get('area') != 'yes':
        if hw == 'service':
            s = t.get('service')
            if s in ('driveway', 'drive-through'):
                return 'driveway', 3.2
            if s == 'parking_aisle':
                return 'aisle', 5.0
            return 'service', 4.5
        return hw, ROADW[hw]
    return None


def path_class(t):
    hw = t.get('highway')
    if hw in PATHW and t.get('area') != 'yes':
        if t.get('indoor') == 'yes' or t.get('tunnel') in ('yes', 'building_passage') and t.get('layer', '0') not in ('0',):
            return None
        lvl = t.get('level')
        if lvl not in (None, '0', '0;1', '-1;0'):
            return None
        kind = hw
        if hw == 'footway' and t.get('footway') == 'sidewalk':
            kind = 'sidewalk'
        if hw == 'footway' and t.get('footway') == 'crossing':
            kind = 'crossing'
        return kind, PATHW[hw] if kind != 'sidewalk' else 1.8
    return None


def build_graph(classify):
    ws = []
    use = collections.Counter()
    for w in ways.values():
        t = w.get('tags', {})
        c = classify(t)
        if not c:
            continue
        nd = [n for n in w['nodes'] if n in P]
        if len(nd) < 2:
            continue
        if not any(inside_bounds(*P[n], M) for n in nd):
            continue
        ws.append((w, c, nd))
        for i, n in enumerate(nd):
            use[n] += 2 if i in (0, len(nd) - 1) else 1
    jn = {}
    edges = []
    for w, c, nd in ws:
        cur = [nd[0]]
        for n in nd[1:]:
            cur.append(n)
            if use[n] > 1 and n != nd[-1]:
                edges.append((cur, c, w)); cur = [n]
        if len(cur) > 1:
            edges.append((cur, c, w))
    out_nodes = []
    E = []
    for nl, c, w in edges:
        pts = [P[n] for n in nl]
        # clip: drop edges fully outside
        if not any(inside_bounds(x, y, M) for x, y in pts):
            continue
        for end in (nl[0], nl[-1]):
            if end not in jn:
                jn[end] = len(out_nodes); out_nodes.append(P[end])
        sp = dp(pts, 0.4)
        E.append((jn[nl[0]], jn[nl[-1]], c, sp, w.get('tags', {}).get('name')))
    return out_nodes, E

RN, RE = build_graph(road_class)
PN, PE = build_graph(path_class)
RK = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link',
      'residential', 'unclassified', 'living_street', 'busway', 'service', 'track', 'driveway', 'aisle']
PK = ['footway', 'sidewalk', 'crossing', 'pedestrian', 'path', 'cycleway', 'steps', 'bridleway']
road_names = {}
R = [[a, b, RK.index(c[0]), int(c[1] * 10), nidx(nm), enc_ring(sp)] for a, b, c, sp, nm in RE]
PT = [[a, b, PK.index(c[0]), int(c[1] * 10), enc_ring(sp)] for a, b, c, sp, nm in PE]

# ---------------------------------------------------------------- bus loop (full node graph of bus-able roads)
G = collections.defaultdict(list)
for w in ways.values():
    t = w.get('tags', {})
    if t.get('highway') not in ('primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'busway', 'primary_link', 'secondary_link', 'tertiary_link'):
        continue
    nd = [n for n in w['nodes'] if n in P]
    ow = t.get('oneway') == 'yes'
    for a, b in zip(nd, nd[1:]):
        d = math.dist(P[a], P[b])
        G[a].append((b, d))
        if not ow:
            G[b].append((a, d))
gnodes = [n for n in G if inside_bounds(*P[n], 10)]


def nearest(pt):
    return min(gnodes, key=lambda n: (P[n][0] - pt[0]) ** 2 + (P[n][1] - pt[1]) ** 2)


def sp_path(a, b):
    dist = {a: 0}; prev = {}; pq = [(0, a)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == b:
            break
        if d > dist.get(u, 1e18):
            continue
        for v, w in G[u]:
            if not inside_bounds(*P[v], 60):
                continue
            nd = d + w
            if nd < dist.get(v, 1e18):
                dist[v] = nd; prev[v] = u; heapq.heappush(pq, (nd, v))
    if b not in dist:
        return None
    path = [b]
    while path[-1] != a:
        path.append(prev[path[-1]])
    return path[::-1]

stop_nodes = collections.defaultdict(list)
for n in nodes.values():
    t = n.get('tags', {})
    if t.get('highway') == 'bus_stop' and t.get('name'):
        stop_nodes[t['name']].append(P[n['id']])
LOOP = [('Illini Union', 'Illini Union'), ('Wright & Healey', 'Engineering Campus'), ('University & Wright', 'University & Wright'),
        ('University & Goodwin', 'Siebel / Beckman'), ('Krannert Center', 'Krannert Center'), ('Goodwin & Gregory', 'Goodwin & Gregory'),
        ('Pennsylvania & Goodwin', 'South Campus (PAR)'), ('Fourth & Peabody', 'ARC'), ('First & Stadium', 'Memorial Stadium'),
        ('Gregory at Ikenberry Commons', 'Ikenberry Commons'), ('Gregory at Library', 'Main Library'), ('Green & Fourth', 'Campustown')]
stops_out = []
loop_pts = []
snap = []
for nm, label in LOOP:
    pts = stop_nodes.get(nm)
    if not pts:
        print('missing stop', nm); continue
    cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
    snap.append((nearest((cx, cy)), label, (cx, cy)))
full = []
stop_idx = []
for i in range(len(snap)):
    a = snap[i][0]; b = snap[(i + 1) % len(snap)][0]
    pth = sp_path(a, b)
    if not pth:
        print('no path', snap[i][1], '->', snap[(i + 1) % len(snap)][1]); continue
    stop_idx.append(len(full))
    full += pth[:-1]
fpts = [P[n] for n in full] + [P[full[0]]]
fcum = [0]
for a, b in zip(fpts, fpts[1:]):
    fcum.append(fcum[-1] + math.dist(a, b))
loop = dp(fpts[:-1], 0.6) + [fpts[0]]
cum = [fcum[-1]]
BUS = {'loop': enc_ring(loop), 'stops': []}
for (nid, label, pos), si in zip(snap, stop_idx):
    BUS['stops'].append([label, round(pos[0], 1), round(pos[1], 1), round(fcum[si], 1)])
print('bus loop length m', round(cum[-1]))

# ---------------------------------------------------------------- points
trees = []; lamps = []; benches = []; cross = []; stops = []; art = []; food = []; flags = []; bikes = []; fount = []; picnic = []
road_dir = {}
for w in ways.values():
    t = w.get('tags', {})
    if t.get('highway') in ROADW:
        nd = [n for n in w['nodes'] if n in P]
        for i, n in enumerate(nd):
            a = P[nd[max(0, i - 1)]]; b = P[nd[min(len(nd) - 1, i + 1)]]
            road_dir[n] = math.atan2(b[1] - a[1], b[0] - a[0])
for n in nodes.values():
    t = n.get('tags', {})
    if not t:
        continue
    x, y = P[n['id']]
    if not inside_bounds(x, y):
        continue
    xi, yi = int(round(x * 10)), int(round(y * 10))
    if t.get('natural') == 'tree':
        trees += [xi, yi]
    elif t.get('highway') == 'street_lamp':
        lamps += [xi, yi]
    elif t.get('amenity') == 'bench' or t.get('leisure') == 'picnic_table':
        (benches if t.get('amenity') == 'bench' else picnic).extend([xi, yi])
    elif t.get('highway') == 'crossing' and n['id'] in road_dir and t.get('crossing') != 'unmarked' and t.get('crossing:markings', 'yes') != 'no':
        cross += [xi, yi, int(round(road_dir[n['id']] * 100))]
    elif t.get('highway') == 'bus_stop' and t.get('name'):
        stops.append([t['name'], xi, yi])
    elif t.get('tourism') == 'artwork' or t.get('historic') in ('memorial', 'monument'):
        art.append([t.get('name') or '', xi, yi, t.get('artist_name', ''), t.get('artwork_type', t.get('historic', '')), t.get('start_date', '')[:4]])
    elif t.get('amenity') in ('restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'ice_cream') and t.get('name'):
        food.append([t['name'], xi, yi, t['amenity']])
    elif t.get('man_made') == 'flagpole':
        flags += [xi, yi]
    elif t.get('amenity') == 'bicycle_parking':
        bikes += [xi, yi, int(round(road_dir.get(n['id'], 0) * 100))]
    elif t.get('amenity') == 'fountain':
        fount += [xi, yi]
# tree rows and polygon POIs
for w in ways.values():
    t = w.get('tags', {})
    pts = wcoords(w)
    if len(pts) < 2:
        continue
    if t.get('natural') == 'tree_row':
        for a, b in zip(pts, pts[1:]):
            L = math.dist(a, b); k = max(1, int(L / 9))
            for i in range(k):
                x = a[0] + (b[0] - a[0]) * i / k; y = a[1] + (b[1] - a[1]) * i / k
                if inside_bounds(x, y):
                    trees += [int(round(x * 10)), int(round(y * 10))]
    if t.get('amenity') in ('restaurant', 'fast_food', 'cafe', 'bar', 'pub') and t.get('name') and w['nodes'][0] == w['nodes'][-1]:
        c = centroid(pts)
        if inside_bounds(*c):
            food.append([t['name'], int(round(c[0] * 10)), int(round(c[1] * 10)), t['amenity']])
    if (t.get('historic') == 'monument' or t.get('tourism') == 'artwork') and t.get('name') and w['nodes'][0] == w['nodes'][-1]:
        c = centroid(pts)
        if inside_bounds(*c):
            # orientation from longest edge
            best = max(zip(pts, pts[1:]), key=lambda ab: math.dist(*ab))
            ang = math.atan2(best[1][1] - best[0][1], best[1][0] - best[0][0])
            art.append([t['name'], int(round(c[0] * 10)), int(round(c[1] * 10)), t.get('artist_name', ''), 'monument', t.get('start_date', '')[:4], int(ang * 100)])

# water lines (open channels only)
WL = []
for w in ways.values():
    t = w.get('tags', {})
    if t.get('waterway') in ('stream', 'canal', 'ditch', 'river') and t.get('tunnel') is None and t.get('layer', '0') in ('0',):
        pts = wcoords(w)
        if len(pts) > 1 and any(inside_bounds(x, y, M) for x, y in pts):
            WL.append([int((6 if t['waterway'] in ('canal', 'river') else 4.5) * 10), enc_ring(dp(pts, 0.5))])
# hedges & walls
BAR = []
for w in ways.values():
    t = w.get('tags', {})
    k = {'hedge': 0, 'wall': 1, 'retaining_wall': 1}.get(t.get('barrier'))
    if k is None:
        continue
    pts = wcoords(w)
    if len(pts) > 1 and any(inside_bounds(x, y) for x, y in pts):
        BAR.append([k, enc_ring(dp(pts, 0.3))])

out = dict(origin=[LON0, LAT0], bounds=[round(MINX), round(MINY), round(MAXX), round(MAXY)], btypes=BTYPES, roofs=ROOFS,
           kinds=KINDS, rkinds=RK, pkinds=PK, names=names, b=B, a=A, rn=[[int(round(x * 10)), int(round(y * 10))] for x, y in RN],
           r=R, pn=[[int(round(x * 10)), int(round(y * 10))] for x, y in PN], p=PT, wl=WL, bar=BAR, trees=trees, lamps=lamps,
           benches=benches, picnic=picnic, cross=cross, stops=stops, art=art, food=food, flags=flags, bikes=bikes, fount=fount, bus=BUS)
s = json.dumps(out, separators=(',', ':'))
open(OUT, 'w').write(s)
print('buildings', len(B), 'areas', len(A), 'roads', len(R), 'paths', len(PT), 'trees', len(trees) // 2, 'lamps', len(lamps) // 2,
      'cross', len(cross) // 3, 'food', len(food), 'art', len(art), 'size KB', len(s) // 1024)

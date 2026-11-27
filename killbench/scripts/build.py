#!/usr/bin/env python3
"""Build killbench/index.html and data/killbench.csv from data/killbench.json.

Two tracks: `per_year` (deaths per year) and `total` (deaths over a stated period).
Each row has lo/hi and optionally pt. Rows are ranked by pt if given, else by the
single value, else by the geometric midpoint of the range.
"""
import csv, json, math, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
data = json.loads((root / "data" / "killbench.json").read_text(encoding="utf-8"))

def rank(rows):
    for e in rows:
        e["sort"] = e.get("pt", e["lo"] if e["lo"] == e["hi"] else math.sqrt(e["lo"] * e["hi"]))
    rows.sort(key=lambda e: (-e["sort"], not e.get("floor", False)))
    for i, e in enumerate(rows, 1):
        e["rank"] = i
    return rows

for track in ("per_year", "total"):
    rank(data[track])

with open(root / "data" / "killbench.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["track", "rank", "id", "entry", "measure", "type", "deaths", "low", "high", "lower_bound", "period", "source", "source_url"])
    for track in ("per_year", "total"):
        for e in data[track]:
            w.writerow([track, e["rank"], e["id"], e["name"], e["measure"], e["type"], round(e["sort"], 2),
                        round(e["lo"], 2), round(e["hi"], 2), "yes" if e.get("floor") else "", e["period"],
                        e["refs"][0]["label"], e["refs"][0]["url"]])

# ---- trend in cumulative deaths attributed to AI systems -------------------
# Least-squares line through log2(cumulative count) at each dated incident.
import datetime, random

def dec_year(iso):
    d = datetime.date.fromisoformat(iso)
    start = datetime.date(d.year, 1, 1)
    return d.year + (d - start).days / (366 if d.year % 4 == 0 else 365)

def ols(pts):
    n = len(pts); mx = sum(p[0] for p in pts) / n; my = sum(p[1] for p in pts) / n
    sxx = sum((p[0] - mx) ** 2 for p in pts)
    b = sum((p[0] - mx) * (p[1] - my) for p in pts) / sxx
    return my - b * mx, b

inc = sorted(data["incidents"], key=lambda i: i["date"])
cum, pts = 0, []
for i in inc:
    cum += i["deaths"]; i["t"] = round(dec_year(i["date"]), 4); i["cum"] = cum
    pts.append((i["t"], math.log2(cum)))
a0, b0 = ols(pts)
rng = random.Random(7)
grid = [2016 + k * 0.5 for k in range(0, 31)]  # 2016 .. 2031
fits = []
for _ in range(2000):
    sample = [rng.choice(pts) for _ in pts]
    if len({p[0] for p in sample}) > 2:
        fits.append(ols(sample))
def pct(vals, q):
    vals = sorted(vals); return vals[min(len(vals) - 1, int(q * len(vals)))]
cars = next(e for e in data["per_year"] if e["id"] == "cars")["sort"]
data["trend"] = {
    "intercept": a0, "slope": b0, "doubling_years": 1 / b0,
    "doubling_lo": 1 / pct([f[1] for f in fits], 0.975), "doubling_hi": 1 / pct([f[1] for f in fits], 0.025),
    "band": [[t, pct([f[0] + f[1] * t for f in fits], 0.025), pct([f[0] + f[1] * t for f in fits], 0.975)] for t in grid],
    "cars_year": (math.log2(cars) - a0) / b0,
    "last_t": inc[-1]["t"], "n": len(inc),
}
print("trend: doubling %.2f yr (%.2f-%.2f), reaches one year of road deaths in %.0f" % (
    data["trend"]["doubling_years"], data["trend"]["doubling_lo"], data["trend"]["doubling_hi"], data["trend"]["cars_year"]))

tpl = (root / "scripts" / "template.html").read_text(encoding="utf-8")
assert "/*__DATA__*/" in tpl
blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
(root / "index.html").write_text(tpl.replace("/*__DATA__*/", blob), encoding="utf-8")
for track in ("per_year", "total"):
    print(track)
    for e in data[track]:
        print(f'  {e["rank"]:>2} {e["name"]:<18} {e["sort"]:>15,.1f}  {e["lo"]:>15,.1f} {e["hi"]:>15,.1f}')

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

tpl = (root / "scripts" / "template.html").read_text(encoding="utf-8")
assert "/*__DATA__*/" in tpl
blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
(root / "index.html").write_text(tpl.replace("/*__DATA__*/", blob), encoding="utf-8")
for track in ("per_year", "total"):
    print(track)
    for e in data[track]:
        print(f'  {e["rank"]:>2} {e["name"]:<18} {e["sort"]:>15,.1f}  {e["lo"]:>15,.1f} {e["hi"]:>15,.1f}')

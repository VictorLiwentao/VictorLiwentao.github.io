# KillBench

Many people say AI is going to kill us all, and put a number on it. KillBench counts the deaths attributed to AI systems so far and ranks them against everything else that kills people, per year and in total. It also charts the stated P(doom) estimates the count sits beside.

Live at <https://victorliwentao.github.io/killbench/>.

## Two tracks

- **Deaths per year**: causes that are still killing people, ranked on the latest annual estimate.
- **Total deaths**: counts over a stated period, which is where finished episodes such as a famine or a pandemic belong. Link straight to it with `#total`.

Both tracks drive the same page: a figure that draws every entry as a circle with area proportional to its deaths, and a leaderboard with a log or linear plot, the source for each row, and notes behind each row. The per-year track also shows a live count since the page was opened. A separate table lists confirmed and alleged deaths for each AI system.

## Charts

- **Stated P(doom)**: the probability each listed person has given that AI causes human extinction or something comparably bad, as listed on Wikipedia, with the median and mean from the 2023 survey of AI researchers. Shown for context; not scored.
- **Cumulative deaths attributed to AI systems**: the running total after each dated incident on a log axis, with a least-squares trend, its doubling time and a bootstrap band. The fit is computed in `scripts/build.py`.
- **Deaths attributed, by AI system**: confirmed and alleged deaths per system.
- **Deaths per year against total deaths**: the entries scored on both tracks, on log axes.

## Ranking

- A row is ranked by its central estimate if the source gives one, else by its single value, else by the geometric midpoint of its range.
- A death is attributed to AI when the primary tracker lists it as confirmed (an official finding) or alleged (a lawsuit, an open investigation, or two news organisations).

## Files

- `data/killbench.json`: both tracks, the AI systems table and every reference. Edit this to change the site.
- `data/killbench.csv`: both leaderboards, written by the build script.
- `scripts/build.py`: ranks each track, then writes `index.html` and the CSV. Run `python3 scripts/build.py`.
- `scripts/template.html`: the page.
- `fonts/`: Archivo (SIL Open Font License 1.1), self-hosted.

## Adding a row

Add an object to `per_year` or `total` in `data/killbench.json` with `lo` and `hi` (equal for a single estimate), an optional `pt` for a central estimate, a `period`, a `source` and at least one entry in `refs`, then run the build script.

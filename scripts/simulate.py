#!/usr/bin/env python3
"""How often does the best of 100 projects survive a group round, and how often
does the cut end level? Quality is invented and every judge sees it with noise."""
import random

random.seed(1)
RUNS = 3000


def group(n, seen_each, points):
    quality = [random.gauss(0, 1) for _ in range(n)]
    score, seen = [0] * n, [0] * n
    offsets, order = random.sample(range(n), seen_each), random.sample(range(n), n)
    for judge in range(n):
        mine = [x for x in (order[(judge + o) % n] for o in offsets) if x != judge]
        for x in mine:
            seen[x] += 1
        for pt, x in zip(points, sorted(mine, key=lambda x: -(quality[x] + random.gauss(0, 1)))):
            score[x] += pt
    average = sum(points) / seen_each
    rate = [round((score[x] + 2 * average) / (seen[x] + 2), 9) for x in range(n)]
    rank = sorted(range(n), key=lambda x: (-rate[x], random.random()))
    return quality.index(max(quality)) in rank[:10], rate[rank[9]] == rate[rank[10]]


for seen_each, points in ((5, (1, 1)), (9, (1, 1, 1)), (9, (3, 2, 1)), (20, (3, 2, 1))):
    runs = [group(100, seen_each, points) for _ in range(RUNS)]
    best, tie = (100 * sum(r[i] for r in runs) / RUNS for i in (0, 1))
    print(f"{seen_each} projects each, points {points}: the best one passes {best:.0f}%, the cut ends level {tie:.0f}%")

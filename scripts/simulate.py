#!/usr/bin/env python3
"""How often does the best of 100 projects reach the final, and how often does a
cut need a runoff? Quality is invented and every judge sees it with noise.

It compares what the contract does (each judge votes for three of nine, without
order, and the projects level at the cut play runoffs) with other ways of voting.
"""
import random

random.seed(1)
RUNS, N, SEATS = 3000, 100, 10


def ballot(quality, mine, points):
    """A judge's favourites among the projects they were given, best first."""
    return zip(points, sorted(mine, key=lambda x: -(quality[x] + random.gauss(0, 1))))


def vote(quality, judges, projects, seen_each, points):
    """One ballot: returns the score of each project, as the contract's rate does."""
    score, seen = dict.fromkeys(projects, 0), dict.fromkeys(projects, 0)
    for judge in judges:
        rivals = [x for x in projects if x != judge]
        mine = rivals if len(projects) <= SEATS else random.sample(rivals, min(seen_each, len(rivals)))
        for x in mine:
            seen[x] += 1
        for pt, x in ballot(quality, mine, points):
            score[x] += pt
    average = sum(points) / seen_each
    return {x: round((score[x] + 2 * average) / (seen[x] + 2), 9) for x in projects}


def hackathon(seen_each, points, runoffs):
    quality = [random.gauss(0, 1) for _ in range(N)]
    best, everyone = quality.index(max(quality)), range(N)
    through, alive, seats, needed = [], list(everyone), SEATS, 0
    for tie in range(runoffs + 1):
        # in a runoff the tied projects' own cats sit out, and a judge votes for as many as there are seats
        judges = everyone if tie == 0 else [j for j in everyone if j not in alive]
        rate = vote(quality, judges, alive, seen_each, points if tie == 0 else points[:min(len(points), seats)])
        rank = sorted(alive, key=lambda x: -rate[x])
        line = rate[rank[seats - 1]]
        above = [x for x in rank if rate[x] > line]
        level = [x for x in rank if rate[x] == line]
        if len(above) + len(level) == seats:
            return best in through + above + level, needed
        through, alive, seats, needed = through + above, level, seats - len(above), tie + 1
    random.shuffle(alive)  # still level after the last runoff: a draw
    return best in through + alive[:seats], needed


for name, seen_each, points, runoffs in (
        ("two of five, no runoffs", 5, (1, 1), 0),
        ("three of nine, no runoffs", 9, (1, 1, 1), 0),
        ("three of nine and runoffs (the contract)", 9, (1, 1, 1), 3),
        ("ranking three of nine: 3, 2 and 1 points, and runoffs", 9, (3, 2, 1), 3)):
    runs = [hackathon(seen_each, points, runoffs) for _ in range(RUNS)]
    best = 100 * sum(r[0] for r in runs) / RUNS
    tied = 100 * sum(r[1] > 0 for r in runs) / RUNS
    print(f"{name}: the best project reaches the final {best:.0f}% of the time, {tied:.0f}% of the cuts need a runoff")

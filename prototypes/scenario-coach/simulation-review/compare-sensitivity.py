"""Provider-free method comparison, including the teaching workbook economics."""
import json
import math
import sys
from pathlib import Path
from statistics import correlation
from importlib import import_module

reference = import_module("teaching-reference")


def ranks(values):
    ordered = sorted(range(len(values)), key=values.__getitem__)
    result = [0.] * len(values)
    start = 0
    while start < len(values):
        end = start + 1
        while end < len(values) and values[ordered[end]] == values[ordered[start]]:
            end += 1
        for index in ordered[start:end]:
            result[index] = (start + end - 1) / 2
        start = end
    return result


def compare(evaluate, rows, bands, baseline):
    outcome = ranks([evaluate(*row) for row in rows])
    findings = []
    for i, (low, high) in enumerate(bands):
        x = ranks([row[i] for row in rows])
        values = [evaluate(*(baseline[:i] + [low + (high-low)*j/64] + baseline[i+1:])) for j in range(65)]
        findings.append({"rho": correlation(x, outcome) if min(outcome) < max(outcome) else None,
                         "oatSpread": max(values)-min(values)})
    return findings


def profit(n, demand, price, material, overhead):
    volume = min((70+n)*10000, 700000*(1+demand))
    return (volume-700000)*(250*(1+price)-150*(1+material))-n*720000*(1+overhead)+4000000*(1+overhead)*overhead


specs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
cases = {}
for spec in specs:
    random = reference.generator(spec["seed"])
    parameters = spec["parameters"]
    rows = []
    for _ in range(spec["draws"]):
        row = []
        for i, params in enumerate(parameters):
            if i == 1 and spec["useNormalForPrice"]:
                row.append(.02 + .005*math.sqrt(-2*math.log1p(-next(random)))*math.cos(math.tau*next(random)))
            else:
                row.append(reference.triangle(next(random), *params))
        rows.append(row)
    bands = [(a, b) for a, _, b in parameters]
    if spec["useNormalForPrice"]:
        bands[1] = (.02-.005*1.2815515655, .02+.005*1.2815515655)
    for alternative in spec["alternatives"]:
        n = alternative["value"]
        cases[f'{spec["file"]}: {n}'] = compare(lambda *x: profit(n,*x), rows, bands, [p[1] for p in parameters])

random = reference.generator(123456)
rows = [[2*next(random)-1, 2*next(random)-1] for _ in range(5000)]
for name, formula in {
    "monotonic nonlinear": lambda x,y: x**3+.1*y,
    "non-monotonic": lambda x,y: x*x+.1*y,
    "pure interaction at center": lambda x,y: x*y,
}.items():
    cases[name] = compare(formula, rows, [(-1,1)]*2, [0,0])
print(json.dumps(cases, indent=2))

"""Prepare isolated evaluator copies of the two Phase 0 teaching models and an independent reference."""
import argparse
import hashlib
import json
import math
from pathlib import Path
from statistics import fmean
from xml.dom import minidom
from zipfile import ZipFile

MODELS = (
    (
        "Simulation Module Machine Decision Options Simulation Model offcie hours 2026 fall part 6.xlsx",
        "fa8be4d38864770652e580febc168ce07f4ceac0cf1d800782ba7bb0238f499a",
        "machine-options-evaluator-demo",
        [1, 2, 3],
        750_000,
    ),
    (
        "Simulation Module Simulation Uncertain Variables Model.xlsx",
        "7b0de66dbd4eda8099dca085c2bd1bcc70aec1eda4da028a840201fbb0dd649f",
        "uncertain-inputs-evaluator-demo",
        [1, 4, 6],
        500_000,
    ),
)
MASK = (1 << 32) - 1
DRAW_COUNT = 5_000
SEED = 123_456


def generator(seed):
    """Independent integer implementation of the documented seed-to-uniform sequence."""
    state = seed
    while True:
        state = (state + 0x6D2B79F5) & MASK
        word = ((state ^ (state >> 15)) * (state | 1)) & MASK
        word ^= (word + ((word ^ (word >> 7)) * (word | 61))) & MASK
        yield ((word ^ (word >> 14)) & MASK) / (1 << 32)


def triangle(u, a, m, b):
    if u < (m - a) / (b - a):
        return a + math.sqrt(u * (b - a) * (m - a))
    return b - math.sqrt((1 - u) * (b - a) * (b - m))


def linear_percentile(sorted_values, percent):
    rank = percent * (len(sorted_values) - 1)
    i = int(rank)
    return sorted_values[i] + (sorted_values[math.ceil(rank)] - sorted_values[i]) * (rank - i)


def prepare_model(src, dst, expected_hash, decision_values, target, use_normal):
    if hashlib.sha256(src.read_bytes()).hexdigest() != expected_hash:
        raise ValueError(f"Teaching source differs from verified revision: {src.name}")
    if dst.resolve() == src.resolve():
        raise ValueError("Choose an output path distinct from the teaching workbook.")
    sheet_path = "xl/worksheets/sheet1.xml"
    with ZipFile(src) as original:
        sheet = minidom.parseString(original.read(sheet_path))
        cells = {node.getAttribute("r"): node for node in sheet.getElementsByTagName("c")}

        def value(address):
            return float(cells[address].getElementsByTagName("v")[0].firstChild.data)

        parameters = [tuple(value(f"{col}{row}") for col in "CED") for row in range(8, 12)]
        for address in ("B8", "B9", "B10", "B11", "C43"):
            for formula in cells[address].getElementsByTagName("f"):
                formula.parentNode.removeChild(formula)
        for address in ("C47", "C48"):
            node = cells[address].getElementsByTagName("f")[0]
            operand, separator, wrapper = node.firstChild.data.rpartition("+")
            if not separator or wrapper.strip().lower() != "_xll.psioutput()":
                raise ValueError(f"Unexpected output marker at {address}")
            for attr in tuple(node.attributes.keys()):
                node.removeAttribute(attr)
            node.firstChild.data = operand.strip()
        for address in ("C52", "D52", "C53", "D53", "C57"):
            if address in cells:
                cell = cells[address]
                if any("_xll." in node.firstChild.data.lower() for node in cell.getElementsByTagName("f")):
                    cell.parentNode.removeChild(cell)
        # Solver formula removal invalidates the original Excel dependency chain.
        # Excel can rebuild it from the preserved formulas on normal open.
        updates = {sheet_path: sheet.toxml(encoding="utf-8")}
        for filename, tag, attribute in (
            ("[Content_Types].xml", "Override", "PartName"),
            ("xl/_rels/workbook.xml.rels", "Relationship", "Target"),
        ):
            doc = minidom.parseString(original.read(filename))
            for node in list(doc.getElementsByTagName(tag)):
                if node.getAttribute(attribute).rsplit("/", 1)[-1] == "calcChain.xml":
                    node.parentNode.removeChild(node)
            updates[filename] = doc.toxml(encoding="utf-8")
        with ZipFile(dst, "x") as copy:
            for part in original.infolist():
                if part.filename != "xl/calcChain.xml":
                    copy.writestr(part, updates.get(part.filename, original.read(part)))

        year_demand, year_price, year_material = (value(addr) for addr in ("B16", "B18", "B29"))
        baseline_machines, capacity = (value(addr) for addr in ("B22", "B23"))
        machine_cost, other_fixed = (value(addr) for addr in ("B33", "B35"))

    random = generator(SEED)
    outcomes = {n: [] for n in decision_values}
    for _ in range(DRAW_COUNT):
        draw = []
        for i, params in enumerate(parameters):
            if i == 1 and use_normal:
                draw.append(.02 + .005 * math.sqrt(-2 * math.log1p(-next(random))) * math.cos(math.tau * next(random)))
            else:
                draw.append(triangle(next(random), *params))
        demand, price, material, overhead = draw
        projected_demand = year_demand * (1 + demand)
        baseline_volume = min(baseline_machines * capacity, projected_demand)
        unit_margin = year_price * (1 + price) - year_material * (1 + material)
        # Both workbooks apply overhead to C35 and then apply it again in the comparator D35.
        comparator_extra_cost = other_fixed * (1 + overhead) * overhead
        for n, records in outcomes.items():
            volume = min((baseline_machines + n) * capacity, projected_demand)
            records.append((volume - baseline_volume) * unit_margin - n * machine_cost * (1 + overhead) + comparator_extra_cost)

    return {
        "file": dst.name, "target": target, "parameters": parameters, "useNormalForPrice": use_normal,
        "draws": DRAW_COUNT, "seed": SEED,
        "alternatives": [{
            "value": n, "mean": fmean(values),
            "range80": [linear_percentile(sorted(values), p) for p in (.1, .9)],
            "range95": [linear_percentile(sorted(values), p) for p in (.025, .975)],
            "maxProbability": sum(x >= target for x in values) / DRAW_COUNT,
            "minProbability": sum(x <= target for x in values) / DRAW_COUNT,
        } for n, values in outcomes.items()],
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source_dir", type=Path)
    parser.add_argument("output_dir", type=Path)
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True, exist_ok=True)
    results = [
        prepare_model(args.source_dir / original, args.output_dir / (name + ".xlsx"), sha, limits, target, idx == 1)
        for idx, (original, sha, name, limits, target) in enumerate(MODELS)
    ]
    (args.output_dir / "independent-reference.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

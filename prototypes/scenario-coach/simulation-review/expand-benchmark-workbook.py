"""Create a larger evaluator fixture with additional cached, independent economics formulas."""
from pathlib import Path
from sys import argv
from zipfile import ZipFile
from xml.dom import minidom

source, destination = map(Path, argv[1:])
part = "xl/worksheets/sheet1.xml"
with ZipFile(source) as original:
    doc = minidom.parseString(original.read(part))
    sheet = doc.getElementsByTagName("sheetData")[0]
    value = next(c for c in doc.getElementsByTagName("c") if c.getAttribute("r") == "B8")
    demand = float(value.getElementsByTagName("v")[0].firstChild.data)
    last = max(int(row.getAttribute("r")) for row in sheet.getElementsByTagName("row"))
    for number in range(last + 1, last + 101):
        row = doc.createElement("row")
        row.setAttribute("r", str(number))
        sheet.appendChild(row)
        for column in "ABCDE":
            cell = doc.createElement("c")
            cell.setAttribute("r", column + str(number))
            row.appendChild(cell)
            for tag, data in (("f", f"$B$8*{number}"), ("v", repr(demand * number))):
                node = doc.createElement(tag)
                node.appendChild(doc.createTextNode(data))
                cell.appendChild(node)
    dimension = doc.getElementsByTagName("dimension")
    if dimension:
        first, end = dimension[0].getAttribute("ref").split(":")
        end_column = "".join(char for char in end if char.isalpha())
        dimension[0].setAttribute("ref", f"{first}:{end_column}{last + 100}")
    with ZipFile(destination, "x") as expanded:
        for entry in original.infolist():
            expanded.writestr(entry, doc.toxml(encoding="utf-8") if entry.filename == part else original.read(entry))

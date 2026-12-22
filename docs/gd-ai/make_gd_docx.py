#!/usr/bin/env python3
"""Build a Word file of GD entries.
Usage: python3 make_gd_docx.py entries.json out.docx
entries.json = {"title": "रो0आम कार्यलेख 10.06.2025" (optional),
                "entries": [{"time": "10.40" (optional), "heading": "आमद मजरूबा व रवानगी एक्सरे हेतु", "body": ["para 1", "para 2"]}, ...]}
Layout as in the office files: Letter page, Kokila 22 pt, justified, a heading line "HH.MM heading", then the body."""
import json, sys
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Pt, Cm

FONT, SIZE = "Kokila", 22


def para(doc, text, bold=False, align=WD_ALIGN_PARAGRAPH.JUSTIFY, size=SIZE):
    p = doc.add_paragraph()
    p.alignment = align
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(text)
    r.bold = bold
    r.font.name = FONT
    r.font.size = Pt(size)
    rpr = r._element.get_or_add_rPr()
    rpr.get_or_add_rFonts().set(qn("w:cs"), FONT)
    rpr.rFonts.set(qn("w:eastAsia"), FONT)
    return p


def main(src, out):
    data = json.load(open(src, encoding="utf-8"))
    doc = Document()
    s = doc.sections[0]
    s.page_width, s.page_height = Cm(21.59), Cm(27.94)
    s.left_margin = s.right_margin = Cm(2.54)
    s.top_margin = s.bottom_margin = Cm(1.5)
    if data.get("title"):
        para(doc, data["title"], bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, size=18)
    for e in data["entries"]:
        para(doc, f'{e["time"]} {e["heading"]}'.strip() if e.get("time") else e["heading"])
        body = e["body"] if isinstance(e["body"], list) else [e["body"]]
        for b in body:
            para(doc, b)
    doc.save(out)
    print("Saved", out)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

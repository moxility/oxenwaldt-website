"""Generate polished résumé downloads from src/data/resume.json.

Writes the .docx and resume-manifest.json. It does NOT write the PDF, although
the manifest lists it among the outputs: that file is exported by hand from the
.docx. So running this after editing the source leaves a fresh Word file, a
manifest vouching for the new source, and a PDF still carrying the old one.
Re-export it, and let "npm run apps:check-resume" confirm both downloads agree
with src/data/resume.json before anything is published.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src" / "data" / "resume.json"
OUTPUT_DIR = ROOT / "public" / "resume"
OUTPUT_DOCX = OUTPUT_DIR / "Magnus-Oxenwaldt-Executive-Resume.docx"
MANIFEST = OUTPUT_DIR / "resume-manifest.json"
# Declared in the manifest and published, but exported by hand: see the module
# docstring. Named once so the manifest and the reminder below cannot disagree.
PDF_NAME = "Magnus-Oxenwaldt-Executive-Resume.pdf"

NAVY, COPPER, MUTED, PALE, RULE = "111E36", "A25525", "5F6878", "F5F1E9", "DDD7CB"


def shade(cell, fill: str) -> None:
    props = cell._tc.get_or_add_tcPr()
    node = props.find(qn("w:shd")) or OxmlElement("w:shd")
    if node.getparent() is None:
        props.append(node)
    node.set(qn("w:fill"), fill)


def cell_margins(cell, top=70, start=90, bottom=70, end=90) -> None:
    props = cell._tc.get_or_add_tcPr()
    margins = props.first_child_found_in("w:tcMar")
    if margins is None:
        margins = OxmlElement("w:tcMar")
        props.append(margins)
    for side, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = margins.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            margins.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def paragraph_border(paragraph, edge: str, color: str, size="8", space="4") -> None:
    props = paragraph._p.get_or_add_pPr()
    borders = props.find(qn("w:pBdr"))
    if borders is None:
        borders = OxmlElement("w:pBdr")
        props.append(borders)
    node = OxmlElement(f"w:{edge}")
    node.set(qn("w:val"), "single")
    node.set(qn("w:sz"), size)
    node.set(qn("w:space"), space)
    node.set(qn("w:color"), color)
    borders.append(node)


def add_link(paragraph, text: str, url: str, color=COPPER) -> None:
    rel = paragraph.part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), rel)
    run = OxmlElement("w:r")
    props = OxmlElement("w:rPr")
    clr = OxmlElement("w:color")
    clr.set(qn("w:val"), color)
    props.append(clr)
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    props.append(underline)
    run.append(props)
    node = OxmlElement("w:t")
    node.text = text
    run.append(node)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


def add_page_number(paragraph) -> None:
    paragraph.add_run("  |  ")
    run = paragraph.add_run()
    begin, separate, end = (OxmlElement("w:fldChar") for _ in range(3))
    begin.set(qn("w:fldCharType"), "begin")
    separate.set(qn("w:fldCharType"), "separate")
    end.set(qn("w:fldCharType"), "end")
    text = OxmlElement("w:instrText")
    text.set(qn("xml:space"), "preserve")
    text.text = "PAGE"
    run._r.extend((begin, text, separate, end))


def section_heading(doc: Document, text: str, top=9) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(top)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text.upper())
    r.bold = True
    r.font.name = "Aptos"
    r.font.size = Pt(9)
    r.font.color.rgb = RGBColor.from_string(COPPER)
    r.font.letter_spacing = Pt(1.2)
    paragraph_border(p, "bottom", RULE, size="7", space="5")


def bullet(doc: Document, text: str, compact=True) -> None:
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Cm(0.48)
    p.paragraph_format.first_line_indent = Cm(-0.32)
    p.paragraph_format.space_after = Pt(2.3 if compact else 3.5)
    p.paragraph_format.line_spacing = 1.02
    p.add_run(text)


def company_header(doc: Document, name: str, period: str, subtitle: str | None = None) -> None:
    table = doc.add_table(rows=1, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    # A company's name, its one-line descriptor and its period must not be torn
    # across a page boundary. cantSplit is a ROW property, so unlike keep_with_next
    # it cannot chain one block into the next and drag every company with it.
    trPr = table.rows[0]._tr.get_or_add_trPr()
    trPr.append(OxmlElement('w:cantSplit'))
    table.autofit = False
    table.columns[0].width, table.columns[1].width = Inches(5.55), Inches(1.25)
    left, right = table.rows[0].cells
    for cell in (left, right):
        cell_margins(cell, top=30, start=0, bottom=10, end=0)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
    p = left.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(name)
    r.bold, r.font.size, r.font.color.rgb = True, Pt(12), RGBColor.from_string(NAVY)
    if subtitle:
        p = left.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(subtitle)
        r.italic, r.font.size, r.font.color.rgb = True, Pt(8.5), RGBColor.from_string(MUTED)
    p = right.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(period)
    r.bold, r.font.size, r.font.color.rgb = True, Pt(8.5), RGBColor.from_string(COPPER)
    # Keep the header row with the role lines that follow it. Paired with the
    # last-role rule below, which ends the chain, so it cannot run on into the
    # next company the way a bare keep_with_next did.
    for cell in (left, right):
        for cp in cell.paragraphs:
            cp.paragraph_format.keep_with_next = True


def engagement(doc: Document, item: dict) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(1)
    p.paragraph_format.keep_with_next = True
    paragraph_border(p, "left", COPPER, size="20", space="7")
    r = p.add_run(item["client"])
    r.bold, r.font.size, r.font.color.rgb = True, Pt(11), RGBColor.from_string(NAVY)
    r = p.add_run(f'   {item["period"]}')
    r.bold, r.font.size, r.font.color.rgb = True, Pt(8.2), RGBColor.from_string(COPPER)
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.35)
    p.paragraph_format.space_after = Pt(1)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(item["scale"])
    r.font.size, r.font.color.rgb = Pt(7.8), RGBColor.from_string(MUTED)
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.35)
    p.paragraph_format.space_after = Pt(1)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(item["role"])
    r.bold, r.font.size, r.font.color.rgb = True, Pt(8.6), RGBColor.from_string(COPPER)
    p = doc.add_paragraph(item["description"])
    p.paragraph_format.left_indent = Cm(0.35)
    p.paragraph_format.space_after = Pt(3.5)
    p.paragraph_format.keep_together = True


def strengths(doc: Document, items: list[str]) -> None:
    table = doc.add_table(rows=4, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = table.columns[1].width = Inches(3.35)
    for i, text in enumerate(items):
        cell = table.cell(i // 2, i % 2)
        cell_margins(cell, top=35, start=60, bottom=35, end=80)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run("●  ")
        r.font.size, r.font.color.rgb = Pt(6.2), RGBColor.from_string(COPPER)
        r = p.add_run(text)
        r.bold, r.font.size = True, Pt(8.4)


def earlier_roles(doc: Document, items: list[dict]) -> None:
    table = doc.add_table(rows=0, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = table.columns[1].width = Inches(3.35)
    for idx in range(0, len(items), 2):
        cells = table.add_row().cells
        for col, item in enumerate(items[idx:idx + 2]):
            cell = cells[col]
            shade(cell, PALE)
            cell_margins(cell, top=90, start=130, bottom=90, end=130)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(1)
            r = p.add_run(item["company"])
            r.bold, r.font.size = True, Pt(9.5)
            p = cell.add_paragraph(item["title"])
            p.paragraph_format.space_after = Pt(2)
            p.runs[0].font.size = Pt(8.4)
            p = cell.add_paragraph()
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(item["period"])
            r.bold, r.font.size, r.font.color.rgb = True, Pt(7.6), RGBColor.from_string(COPPER)


def compact_columns(doc: Document, left_title: str, left_items: list[str], right_title: str, right_items: list[str]) -> None:
    table = doc.add_table(rows=1, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = table.columns[1].width = Inches(3.35)
    for cell, title, items in ((table.cell(0, 0), left_title, left_items), (table.cell(0, 1), right_title, right_items)):
        cell_margins(cell, top=30, start=0, bottom=20, end=120)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(3)
        r = p.add_run(title)
        r.bold, r.font.size = True, Pt(9.5)
        for item in items:
            p = cell.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.3)
            p.paragraph_format.first_line_indent = Cm(-0.3)
            p.paragraph_format.space_after = Pt(2)
            r = p.add_run("●  ")
            r.font.size, r.font.color.rgb = Pt(5.5), RGBColor.from_string(COPPER)
            p.add_run(item).font.size = Pt(8.3)


def configure_styles(doc: Document) -> None:
    normal = doc.styles["Normal"]
    normal.font.name = "Aptos"
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Aptos")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Aptos")
    normal.font.size = Pt(9.1)
    normal.font.color.rgb = RGBColor.from_string(NAVY)
    normal.paragraph_format.space_after = Pt(4)
    normal.paragraph_format.line_spacing = 1.05
    bullet_style = doc.styles["List Bullet"]
    bullet_style.font.name = "Aptos"
    bullet_style.font.size = Pt(8.9)
    bullet_style.font.color.rgb = RGBColor.from_string(NAVY)


def build_document(data: dict) -> Document:
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin, sec.bottom_margin = Cm(1.3), Cm(1.25)
    sec.left_margin = sec.right_margin = Cm(1.55)
    configure_styles(doc)
    person = data["person"]

    bar = doc.add_table(rows=1, cols=1)
    shade(bar.cell(0, 0), COPPER)
    cell_margins(bar.cell(0, 0), top=25, start=0, bottom=25, end=0)
    header = doc.add_table(rows=1, cols=2)
    header.alignment, header.autofit = WD_TABLE_ALIGNMENT.CENTER, False
    header.columns[0].width, header.columns[1].width = Inches(5.2), Inches(1.55)
    left, right = header.rows[0].cells
    for cell in (left, right):
        cell_margins(cell, top=95, start=0, bottom=70, end=0)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    p = left.paragraphs[0]
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run("EXECUTIVE RESUME")
    r.bold, r.font.size, r.font.color.rgb = True, Pt(8), RGBColor.from_string(COPPER)
    r.font.letter_spacing = Pt(1.4)
    p = left.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(person["name"])
    r.font.name, r.font.size, r.bold, r.font.color.rgb = "Georgia", Pt(29), True, RGBColor.from_string(NAVY)
    r._element.rPr.rFonts.set(qn("w:ascii"), "Georgia")
    r._element.rPr.rFonts.set(qn("w:hAnsi"), "Georgia")
    p = left.add_paragraph()
    p.paragraph_format.space_after = Pt(5)
    r = p.add_run(person["headline"])
    r.bold, r.font.size, r.font.color.rgb = True, Pt(11.2), RGBColor.from_string(COPPER)
    p = left.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.add_run(f'{person["location"]} · {person["citizenship"]}\n')
    add_link(p, person["email"], f'mailto:{person["email"]}', NAVY)
    p.add_run("  ·  ")
    add_link(p, "LinkedIn", person["linkedin"], NAVY)
    p.add_run("  ·  ")
    add_link(p, "Book a meeting", f'mailto:{person["email"]}?subject=Executive%20conversation%20with%20Magnus%20Oxenwaldt')
    portrait = ROOT / "public" / person["portrait"].lstrip("/")
    p = right.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    shape = p.add_run().add_picture(str(portrait), width=Inches(1.48), height=Inches(1.72))
    shape._inline.docPr.set("descr", "Portrait of Magnus Oxenwaldt")

    section_heading(doc, "Executive profile", top=3)
    p = doc.add_paragraph(data["profile"])
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.08
    p.runs[0].font.size = Pt(9.4)
    strengths(doc, data["strengths"])
    section_heading(doc, "Leadership experience", top=7)
    for item in data["experience"]:
        company_header(doc, item["company"], item["period"], item["location"])
        for ri, role in enumerate(item["roles"]):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.35)
            p.paragraph_format.space_after = Pt(2)
            # The last role of a company with no bullets must NOT keep with the next
            # block: that block is the following company's header, and chaining them
            # welds every bullet-less company into one unbreakable run.
            last_role = ri == len(item["roles"]) - 1
            p.paragraph_format.keep_with_next = bool(item["bullets"]) or not last_role
            paragraph_border(p, "left", COPPER, size="18", space="7")
            r = p.add_run(role["title"])
            r.bold, r.font.size = True, Pt(8.9)
            r = p.add_run(f'  {role["period"]}')
            r.font.size, r.font.color.rgb = Pt(7.9), RGBColor.from_string(MUTED)
        for text in item["bullets"]:
            bullet(doc, text)

    # No hard page break here: it ended the page early and left the remainder
    # blank whenever Leadership experience overflowed. A top margin gives the
    # heading its air and lets the engagements flow up behind that overflow.
    section_heading(doc, "Selected transformation engagements", top=14)
    p = doc.add_paragraph("Executive advisory and delivery across large Nordic and global organisations.")
    p.paragraph_format.space_after = Pt(4)
    p.runs[0].italic, p.runs[0].font.color.rgb = True, RGBColor.from_string(MUTED)
    for item in data["engagements"]:
        engagement(doc, item)

    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
    if data["earlierLeadership"]:
        section_heading(doc, "Earlier executive leadership", top=0)
        earlier_roles(doc, data["earlierLeadership"])
        section_heading(doc, "Expertise", top=7)
    else:
        section_heading(doc, "Expertise", top=0)
    compact_columns(doc, "Business transformation", data["business"], "Technology and delivery", data["technology"])
    section_heading(doc, "Partnerships and ecosystem leadership", top=6)
    for item in data["partnerships"]:
        bullet(doc, item, compact=False)
    section_heading(doc, "Credentials", top=6)
    if data["certifications"]:
        compact_columns(doc, "Certifications", data["certifications"], "Education and languages", [*data["education"], *data["languages"]])
    else:
        compact_columns(doc, "Education", data["education"], "Languages", data["languages"])
    section_heading(doc, "Thought leadership", top=6)
    for item in data["thoughtLeadership"]:
        bullet(doc, item)
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent, p.paragraph_format.first_line_indent = Cm(0.48), Cm(-0.32)
    p.add_run("Future Bytes: executive conversations with leaders from Microsoft and the wider AI ecosystem. ")
    add_link(p, "Explore Future Bytes", data["futureBytes"]["url"])
    p.add_run("  ·  ")
    add_link(p, "Speaking profile", person["speaking"])

    box = doc.add_table(rows=1, cols=1)
    cell = box.cell(0, 0)
    shade(cell, PALE)
    cell_margins(cell, top=100, start=140, bottom=100, end=140)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run("START A CONVERSATION")
    r.bold, r.font.size, r.font.color.rgb = True, Pt(8), RGBColor.from_string(COPPER)
    p = cell.add_paragraph("Book a conversation, email Magnus directly or connect on LinkedIn.")
    p.paragraph_format.space_after = Pt(3)
    p = cell.add_paragraph()
    add_link(p, "Book a meeting", f'mailto:{person["email"]}?subject=Executive%20conversation%20with%20Magnus%20Oxenwaldt')
    p.add_run("  ·  ")
    add_link(p, "Email Magnus", f'mailto:{person["email"]}')
    p.add_run("  ·  ")
    add_link(p, "LinkedIn", person["linkedin"])

    for section in doc.sections:
        p = section.footer.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.text = "Magnus Oxenwaldt  ·  Executive Resume"
        add_page_number(p)
        for run in p.runs:
            run.font.size, run.font.color.rgb = Pt(7.3), RGBColor.from_string(MUTED)
    core = doc.core_properties
    core.title, core.subject, core.author = "Magnus Oxenwaldt Executive Resume", "Business and AI Transformation Executive", "Magnus Oxenwaldt"
    core.keywords = "business transformation, AI transformation, frontier advisor, commercial leadership, enterprise architecture"
    core.comments = "Generated from src/data/resume.json"
    return doc


def main() -> None:
    source_bytes = SOURCE.read_bytes()
    data = json.loads(source_bytes)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    build_document(data).save(OUTPUT_DOCX)
    manifest = {
        "source": "src/data/resume.json",
        "sourceSha256": hashlib.sha256(source_bytes).hexdigest(),
        "generatedFrom": data["lastUpdated"],
        "outputs": [OUTPUT_DOCX.name, PDF_NAME],
    }
    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(OUTPUT_DOCX)
    print(
        "NOTE: the PDF is NOT written here. Re-export\n"
        f"  {OUTPUT_DIR / PDF_NAME}\n"
        "from the .docx above, or the site serves a PDF that disagrees with the Word\n"
        "file and with the resume page. Then run: npm run apps:check-resume"
    )


if __name__ == "__main__":
    main()

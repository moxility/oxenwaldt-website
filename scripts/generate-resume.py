"""Generate the web resume downloads from src/data/resume.json."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION_START
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src" / "data" / "resume.json"
OUTPUT_DIR = ROOT / "public" / "resume"
OUTPUT_DOCX = OUTPUT_DIR / "Magnus-Oxenwaldt-Executive-Resume.docx"
MANIFEST = OUTPUT_DIR / "resume-manifest.json"

NAVY = "0F1F3A"
COPPER = "A25525"
MUTED = "5B6478"
LIGHT = "E7E3DA"


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=70, start=90, bottom=70, end=90) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for margin, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{margin}"))
        if node is None:
            node = OxmlElement(f"w:{margin}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_repeat_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def keep_with_next(paragraph) -> None:
    paragraph.paragraph_format.keep_with_next = True


def set_paragraph_rule(paragraph, color: str = LIGHT, size: str = "8", space: str = "5") -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    borders = p_pr.find(qn("w:pBdr"))
    if borders is None:
        borders = OxmlElement("w:pBdr")
        p_pr.append(borders)
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), size)
    bottom.set(qn("w:space"), space)
    bottom.set(qn("w:color"), color)
    borders.append(bottom)


def add_page_number(paragraph) -> None:
    paragraph.add_run("  |  ")
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = "PAGE"
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend((begin, instruction, separate, end))


def add_link(paragraph, text: str, url: str, color: str = COPPER) -> None:
    part = paragraph.part
    rel_id = part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), rel_id)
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


def add_bullet(doc: Document, text: str, compact: bool = True):
    p = doc.add_paragraph(style="List Bullet")
    p.add_run(text)
    p.paragraph_format.left_indent = Inches(0.18)
    p.paragraph_format.first_line_indent = Inches(-0.14)
    p.paragraph_format.space_after = Pt(2 if compact else 3.5)
    p.paragraph_format.line_spacing = 1.0
    return p


def add_section_heading(doc: Document, text: str):
    p = doc.add_paragraph(style="Heading 1")
    p.add_run(text)
    set_paragraph_rule(p)
    keep_with_next(p)
    return p


def add_role_heading(doc: Document, left: str, right: str, subtitle: str | None = None):
    table = doc.add_table(rows=1, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Inches(5.35)
    table.columns[1].width = Inches(1.4)
    table.rows[0].cells[0].width = Inches(5.35)
    table.rows[0].cells[1].width = Inches(1.4)
    set_repeat_table_header(table.rows[0])
    for cell in table.rows[0].cells:
        set_cell_margins(cell, top=0, start=0, bottom=0, end=0)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
    p = table.cell(0, 0).paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    run = p.add_run(left)
    run.bold = True
    run.font.size = Pt(10.5)
    run.font.color.rgb = RGBColor.from_string(NAVY)
    if subtitle:
        p2 = table.cell(0, 0).add_paragraph()
        p2.paragraph_format.space_before = Pt(0)
        p2.paragraph_format.space_after = Pt(0)
        r2 = p2.add_run(subtitle)
        r2.italic = True
        r2.font.size = Pt(9)
        r2.font.color.rgb = RGBColor.from_string(MUTED)
    pr = table.cell(0, 1).paragraphs[0]
    pr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    pr.paragraph_format.space_after = Pt(0)
    rr = pr.add_run(right)
    rr.bold = True
    rr.font.size = Pt(9)
    rr.font.color.rgb = RGBColor.from_string(COPPER)
    return table


def add_role_history(doc: Document, roles: list[dict[str, str]]):
    table = doc.add_table(rows=0, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Inches(5.35)
    table.columns[1].width = Inches(1.4)
    for role in roles:
        cells = table.add_row().cells
        cells[0].width = Inches(5.35)
        cells[1].width = Inches(1.4)
        for cell in cells:
            set_cell_margins(cell, top=0, start=0, bottom=0, end=0)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
        title = cells[0].paragraphs[0]
        title.paragraph_format.space_after = Pt(0)
        title_run = title.add_run(role["title"])
        title_run.font.size = Pt(9)
        title_run.font.color.rgb = RGBColor.from_string(NAVY)
        period = cells[1].paragraphs[0]
        period.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        period.paragraph_format.space_after = Pt(0)
        period_run = period.add_run(role["period"])
        period_run.font.size = Pt(8.6)
        period_run.font.color.rgb = RGBColor.from_string(MUTED)
    return table


def configure_styles(doc: Document) -> None:
    normal = doc.styles["Normal"]
    normal.font.name = "Arial"
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Arial")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Arial")
    normal.font.size = Pt(9.2)
    normal.font.color.rgb = RGBColor.from_string(NAVY)
    normal.paragraph_format.space_after = Pt(4)
    normal.paragraph_format.line_spacing = 1.0

    title = doc.styles["Title"]
    title.font.name = "Georgia"
    title._element.rPr.rFonts.set(qn("w:ascii"), "Georgia")
    title._element.rPr.rFonts.set(qn("w:hAnsi"), "Georgia")
    title.font.size = Pt(26)
    title.font.bold = True
    title.font.color.rgb = RGBColor.from_string(NAVY)
    title.paragraph_format.space_after = Pt(1)

    h1 = doc.styles["Heading 1"]
    h1.font.name = "Arial"
    h1._element.rPr.rFonts.set(qn("w:ascii"), "Arial")
    h1._element.rPr.rFonts.set(qn("w:hAnsi"), "Arial")
    h1.font.size = Pt(10.5)
    h1.font.bold = True
    h1.font.color.rgb = RGBColor.from_string(COPPER)
    h1.paragraph_format.space_before = Pt(6)
    h1.paragraph_format.space_after = Pt(3)
    h1.paragraph_format.keep_with_next = True

    bullet = doc.styles["List Bullet"]
    bullet.font.name = "Arial"
    bullet._element.rPr.rFonts.set(qn("w:ascii"), "Arial")
    bullet._element.rPr.rFonts.set(qn("w:hAnsi"), "Arial")
    bullet.font.size = Pt(9.2)


def build_document(data: dict) -> Document:
    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(1.25)
    section.bottom_margin = Cm(1.15)
    section.left_margin = Cm(1.45)
    section.right_margin = Cm(1.45)
    configure_styles(doc)

    person = data["person"]
    header = doc.add_table(rows=1, cols=2)
    header.alignment = WD_TABLE_ALIGNMENT.CENTER
    header.autofit = False
    header.columns[0].width = Inches(5.7)
    header.columns[1].width = Inches(1.05)
    set_repeat_table_header(header.rows[0])
    left, right = header.rows[0].cells
    for cell in (left, right):
        set_cell_margins(cell, top=0, start=0, bottom=0, end=0)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER

    title = left.paragraphs[0]
    title.paragraph_format.space_after = Pt(1)
    title_run = title.add_run(person["name"])
    title_run.font.name = "Georgia"
    title_run._element.rPr.rFonts.set(qn("w:ascii"), "Georgia")
    title_run._element.rPr.rFonts.set(qn("w:hAnsi"), "Georgia")
    title_run.font.size = Pt(26)
    title_run.font.bold = True
    title_run.font.color.rgb = RGBColor.from_string(NAVY)

    subtitle = left.add_paragraph()
    subtitle.paragraph_format.space_after = Pt(3)
    r = subtitle.add_run(person["headline"])
    r.bold = True
    r.font.size = Pt(12)
    r.font.color.rgb = RGBColor.from_string(COPPER)

    portrait = ROOT / "public" / person["portrait"].lstrip("/")
    picture = right.paragraphs[0]
    picture.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    picture.paragraph_format.space_after = Pt(0)
    shape = picture.add_run().add_picture(str(portrait), width=Inches(0.95), height=Inches(1.0))
    shape._inline.docPr.set("descr", "Portrait of Magnus Oxenwaldt")
    shape._inline.docPr.set("title", "Magnus Oxenwaldt")

    contact = doc.add_paragraph()
    contact.alignment = WD_ALIGN_PARAGRAPH.CENTER
    contact.paragraph_format.space_after = Pt(7)
    contact.add_run(f'{person["location"]} | {person["citizenship"]} | {person["phone"]} | ')
    add_link(contact, person["email"], f'mailto:{person["email"]}', NAVY)
    contact.add_run(" | ")
    add_link(contact, "LinkedIn", person["linkedin"], NAVY)
    contact.add_run(" | ")
    add_link(contact, "oxenwaldt.com", person["website"], NAVY)
    contact.add_run(" | ")
    add_link(
        contact,
        "Book a meeting",
        f'mailto:{person["email"]}?subject=Executive%20conversation%20with%20Magnus%20Oxenwaldt',
        COPPER,
    )

    rule = doc.add_paragraph()
    rule.paragraph_format.space_before = Pt(0)
    rule.paragraph_format.space_after = Pt(2)
    set_paragraph_rule(rule, color=COPPER, size="18", space="1")

    add_section_heading(doc, "Executive Profile")
    p = doc.add_paragraph(data["profile"])
    p.paragraph_format.space_after = Pt(5)

    strengths = doc.add_table(rows=4, cols=2)
    strengths.alignment = WD_TABLE_ALIGNMENT.CENTER
    strengths.autofit = True
    set_repeat_table_header(strengths.rows[0])
    for idx, strength in enumerate(data["strengths"]):
        cell = strengths.cell(idx // 2, idx % 2)
        set_cell_shading(cell, "F6F3EB")
        set_cell_margins(cell)
        para = cell.paragraphs[0]
        para.paragraph_format.space_after = Pt(0)
        run = para.add_run(strength)
        run.bold = True
        run.font.size = Pt(8.7)
        run.font.color.rgb = RGBColor.from_string(NAVY)

    add_section_heading(doc, "Leadership Experience")
    for item in data["experience"]:
        add_role_heading(doc, item["company"], item["period"], item["location"])
        add_role_history(doc, item["roles"])
        for bullet_text in item["bullets"]:
            add_bullet(doc, bullet_text)

    add_section_heading(doc, "Selected Transformation Engagements")
    for item in data["engagements"][:3]:
        add_role_heading(doc, item["client"], item["period"], item["role"])
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_together = True
        p.add_run(item["description"])

    section2 = doc.add_section(WD_SECTION_START.NEW_PAGE)
    section2.page_width = Cm(21)
    section2.page_height = Cm(29.7)
    section2.top_margin = Cm(0.8)
    section2.bottom_margin = Cm(0.75)
    section2.left_margin = Cm(1.45)
    section2.right_margin = Cm(1.45)

    add_section_heading(doc, "Selected Transformation Engagements, continued")
    for item in data["engagements"][3:]:
        add_role_heading(doc, item["client"], item["period"], item["role"])
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_together = True
        p.add_run(item["description"])

    add_section_heading(doc, "Earlier Executive Leadership")
    roles = doc.add_table(rows=1, cols=3)
    roles.alignment = WD_TABLE_ALIGNMENT.CENTER
    roles.style = "Table Grid"
    headers = ("Organisation", "Role", "Period")
    for i, heading in enumerate(headers):
        cell = roles.cell(0, i)
        set_cell_shading(cell, NAVY)
        cell.paragraphs[0].paragraph_format.space_after = Pt(0)
        run = cell.paragraphs[0].add_run(heading)
        run.bold = True
        run.font.color.rgb = RGBColor(255, 255, 255)
        run.font.size = Pt(8.7)
    set_repeat_table_header(roles.rows[0])
    for item in data["earlierLeadership"]:
        cells = roles.add_row().cells
        for cell, value in zip(cells, (item["company"], item["title"], item["period"])):
            set_cell_margins(cell, top=50, start=80, bottom=50, end=80)
            cell.paragraphs[0].paragraph_format.space_after = Pt(0)
            run = cell.paragraphs[0].add_run(value)
            run.font.size = Pt(8.6)

    add_section_heading(doc, "Business Transformation Expertise")
    business = doc.add_table(rows=3, cols=2)
    business.alignment = WD_TABLE_ALIGNMENT.CENTER
    business.autofit = True
    set_repeat_table_header(business.rows[0])
    for idx, item in enumerate(data["business"]):
        cell = business.cell(idx // 2, idx % 2)
        set_cell_shading(cell, "F6F3EB")
        set_cell_margins(cell, top=50, start=80, bottom=50, end=80)
        para = cell.paragraphs[0]
        para.paragraph_format.space_after = Pt(0)
        para.add_run(item)

    add_section_heading(doc, "Technology and Delivery Expertise")
    for item in data["technology"]:
        add_bullet(doc, item)

    add_section_heading(doc, "Partnerships and Ecosystem Leadership")
    for item in data["partnerships"]:
        add_bullet(doc, item)

    credentials = doc.add_table(rows=1, cols=2)
    credentials.alignment = WD_TABLE_ALIGNMENT.CENTER
    credentials.autofit = True
    set_repeat_table_header(credentials.rows[0])
    left, right = credentials.rows[0].cells
    for cell in (left, right):
        set_cell_margins(cell, top=70, start=90, bottom=70, end=90)
        set_cell_shading(cell, "F6F3EB")
    left_title = left.paragraphs[0].add_run("Certifications")
    left_title.bold = True
    left_title.font.color.rgb = RGBColor.from_string(COPPER)
    for item in data["certifications"]:
        p = left.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(1.5)
        p.add_run(item)
    right_title = right.paragraphs[0].add_run("Education and Languages")
    right_title.bold = True
    right_title.font.color.rgb = RGBColor.from_string(COPPER)
    for item in [*data["education"], *data["languages"]]:
        p = right.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(1.5)
        p.add_run(item)

    add_section_heading(doc, "Thought Leadership")
    for item in data["thoughtLeadership"]:
        add_bullet(doc, item)
    p = add_bullet(
        doc,
        "Host and producer of Future Bytes, executive conversations on practical AI, transformation and future work. "
        "Guests include Fredrik Sætre (Microsoft), Paulina Modlitba (MIT Media Lab) and Kacper Nowicki (Nomagic).",
    )
    p.add_run(" ")
    add_link(p, "Future Bytes", data["futureBytes"]["url"])
    p.add_run(" | ")
    add_link(p, "Speaking profile", person["speaking"])

    for sec in doc.sections:
        sec.footer.is_linked_to_previous = False
        fp = sec.footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fp.paragraph_format.space_before = Pt(4)
        fp.text = "Magnus Oxenwaldt | Executive Resume"
        add_page_number(fp)
        run = fp.runs[0]
        run.font.size = Pt(7.5)
        run.font.color.rgb = RGBColor.from_string(MUTED)

    core = doc.core_properties
    core.title = "Magnus Oxenwaldt Executive Resume"
    core.subject = "Business and AI Transformation Executive"
    core.author = "Magnus Oxenwaldt"
    core.keywords = "business transformation, AI transformation, frontier advisor, commercial leadership, enterprise architecture, executive advisory"
    core.comments = "Generated from src/data/resume.json"
    return doc


def main() -> None:
    source_bytes = SOURCE.read_bytes()
    data = json.loads(source_bytes)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = build_document(data)
    doc.save(OUTPUT_DOCX)
    manifest = {
        "source": "src/data/resume.json",
        "sourceSha256": hashlib.sha256(source_bytes).hexdigest(),
        "generatedFrom": data["lastUpdated"],
        "outputs": [OUTPUT_DOCX.name, "Magnus-Oxenwaldt-Executive-Resume.pdf"]
    }
    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(OUTPUT_DOCX)


if __name__ == "__main__":
    main()

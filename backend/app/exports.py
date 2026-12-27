import csv
from io import BytesIO, StringIO
from xml.sax.saxutils import escape
from openpyxl import Workbook, load_workbook
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer

def export(rows, fmt, title):
    headers = list(rows[0]) if rows else []
    if fmt == "csv":
        stream = StringIO(newline="")
        writer = csv.DictWriter(stream, fieldnames=headers)
        if headers:
            writer.writeheader()
            writer.writerows(rows)
        return stream.getvalue().encode("utf-8-sig"), "text/csv"
    if fmt == "xlsx":
        wb = Workbook()
        ws = wb.active
        ws.title = "Report"
        if headers:
            ws.append(headers)
            for row in rows: ws.append([row.get(h) for h in headers])
            ws.freeze_panes = "A2"
            ws.auto_filter.ref = ws.dimensions
            for cell in ws[1]:
                cell.font = __import__("openpyxl").styles.Font(bold=True, color="FFFFFF")
                cell.fill = __import__("openpyxl").styles.PatternFill("solid", fgColor="17344B")
        stream = BytesIO()
        wb.save(stream)
        return stream.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    stream = BytesIO()
    doc = SimpleDocTemplate(stream, pagesize=(842, 595), rightMargin=30, leftMargin=30, topMargin=30, bottomMargin=30)
    styles = getSampleStyleSheet()
    parts = [Paragraph(escape(title), styles["Title"]), Spacer(1, 14)]
    if headers:
        data = [[Paragraph(escape(str(h)), styles["BodyText"]) for h in headers]]
        for row in rows:
            data.append([Paragraph(escape(str(row.get(h, ""))), styles["BodyText"]) for h in headers])
        table = Table(data, repeatRows=1, colWidths=[782/len(headers)]*len(headers))
        table.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),colors.HexColor("#d9e9ed")), ("VALIGN",(0,0),(-1,-1),"TOP"),
                                   ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,colors.HexColor("#f2f6f7")])]))
        parts.append(table)
    else:
        parts.append(Paragraph("No matching records.", styles["BodyText"]))
    doc.build(parts)
    return stream.getvalue(), "application/pdf"

def read_table(content, fmt):
    if fmt == "csv":
        return list(csv.DictReader(StringIO(content.decode("utf-8-sig"))))
    wb = load_workbook(BytesIO(content), read_only=True, data_only=True)
    sheet = wb.active
    iterator = sheet.values
    headers = [str(x or "").strip() for x in next(iterator, [])]
    return [dict(zip(headers, row)) for row in iterator]


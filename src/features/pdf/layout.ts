import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export const A4 = { width: 595.28, height: 841.89 };
export const margin = 40;

export class PdfLayout {
  readonly pdf: PDFDocument;
  readonly bold: PDFFont;
  readonly regular: PDFFont;
  page: PDFPage;
  y: number;
  annex: string;
  recordId: string;

  private constructor(pdf: PDFDocument, bold: PDFFont, regular: PDFFont, annex: string, recordId: string) {
    this.pdf = pdf;
    this.bold = bold;
    this.regular = regular;
    this.annex = annex;
    this.recordId = recordId;
    this.page = pdf.addPage([A4.width, A4.height]);
    this.y = A4.height - margin;
  }

  static async create(annex: string, recordId: string) {
    const pdf = await PDFDocument.create();
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    return new PdfLayout(pdf, bold, regular, annex, recordId);
  }

  ensure(height: number) {
    if (this.y - height >= margin + 26) return;
    this.addFooter();
    this.page = this.pdf.addPage([A4.width, A4.height]);
    this.y = A4.height - margin - 24;
    this.drawHeader();
  }

  drawHeader() {
    this.page.drawText(`ANEXO ${this.annex}`, {
      x: margin,
      y: this.y,
      size: 9,
      font: this.bold,
      color: rgb(0.08, 0.45, 0.42),
    });
    this.page.drawText(`Registro ${this.recordId.slice(0, 8)}`, {
      x: A4.width - margin - 150,
      y: this.y,
      size: 8,
      font: this.regular,
      color: rgb(0.35, 0.35, 0.35),
    });
    this.y -= 16;
  }

  title(text: string, draft = false) {
    const titleLines = this.wrap(text, 68);
    this.ensure(titleLines.length * 19 + (draft ? 38 : 24));
    this.drawHeader();
    titleLines.forEach((line, index) => {
      this.page.drawText(line, { x: margin, y: this.y - index * 19, size: 17, font: this.bold, color: rgb(0.08, 0.20, 0.20) });
    });
    this.y -= titleLines.length * 19;
    if (draft) {
      this.page.drawText("RASCUNHO - DOCUMENTO INCOMPLETO", {
        x: margin,
        y: this.y,
        size: 10,
        font: this.bold,
        color: rgb(0.70, 0.20, 0.10),
      });
      this.y -= 18;
    }
  }

  section(title: string) {
    this.ensure(34);
    this.page.drawRectangle({
      x: margin,
      y: this.y - 16,
      width: A4.width - margin * 2,
      height: 24,
      color: rgb(0.93, 0.96, 0.95),
    });
    this.page.drawText(title, { x: margin + 8, y: this.y - 9, size: 10, font: this.bold, color: rgb(0.08, 0.30, 0.28) });
    this.y -= 30;
  }

  field(label: string, value?: unknown) {
    const text = value === undefined || value === null || String(value).trim() === "" ? "Nao informado" : String(value);
    const lines = this.wrap(`${label}: ${text}`, 88);
    this.ensure(lines.length * 12 + 5);
    for (const line of lines) {
      this.page.drawText(line, { x: margin, y: this.y, size: 9.5, font: this.regular, color: rgb(0.12, 0.12, 0.12) });
      this.y -= 12;
    }
  }

  fieldGrid(fields: Array<[string, unknown]>) {
    const width = (A4.width - margin * 2 - 12) / 2;
    let index = 0;
    while (index < fields.length) {
      const pair = fields.slice(index, index + 2);
      const pairLines = pair.map(([label, value]) => this.wrap(`${label}: ${this.display(value)}`, 50));
      const height = Math.max(...pairLines.map((lines) => lines.length * 11)) + 12;
      this.ensure(height);
      pair.forEach((_pair, column) => {
        const lines = pairLines[column];
        const x = margin + column * (width + 12);
        lines.forEach((line, lineIndex) => {
          this.page.drawText(line, { x, y: this.y - lineIndex * 11, size: 8.5, font: this.regular });
        });
      });
      this.y -= height;
      index += 2;
    }
  }

  table(headers: string[], rows: string[][]) {
    const widths = headers.map(() => (A4.width - margin * 2) / headers.length);
    this.ensure(32);
    this.tableHeader(headers, widths);
    for (const row of rows) {
      const wrapped = row.map((value, index) => this.wrap(this.display(value), Math.floor(widths[index] / 5.1)));
      const height = Math.max(...wrapped.map((lines) => lines.length), 1) * 10 + 8;
      this.ensure(height);
      row.forEach((value, column) => {
        wrapped[column].forEach((line, lineIndex) => {
          this.page.drawText(line, {
            x: margin + widths.slice(0, column).reduce((sum, width) => sum + width, 0) + 4,
            y: this.y - lineIndex * 10,
            size: 8,
            font: this.regular,
          });
        });
      });
      this.page.drawRectangle({
        x: margin,
        y: this.y - height + 4,
        width: A4.width - margin * 2,
        height,
        borderColor: rgb(0.75, 0.75, 0.75),
        borderWidth: 0.5,
      });
      this.y -= height;
    }
  }

    async image(bytes: Uint8Array, caption: string, mimeType: string) {
      let image;
      if (mimeType === "image/png") {
        image = await this.pdf.embedPng(bytes);
      } else if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
        image = await this.pdf.embedJpg(bytes);
      } else {
        return;
      }
      const maxWidth = A4.width - margin * 2;
      const maxHeight = 320;
      const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      this.ensure(height + 34);
      this.page.drawImage(image, { x: margin, y: this.y - height, width, height });
      this.y -= height + 8;
      this.field("Fotografia", caption);
    }

  private tableHeader(headers: string[], widths: number[]) {
    const wrappedHeaders = headers.map((header, index) =>
      this.wrap(header, Math.max(8, Math.floor(widths[index] / 5))),
    );
    const height = Math.max(22, Math.max(...wrappedHeaders.map((lines) => lines.length)) * 10 + 12);
    this.page.drawRectangle({
      x: margin,
      y: this.y - height,
      width: A4.width - margin * 2,
      height,
      color: rgb(0.15, 0.55, 0.50),
    });
    wrappedHeaders.forEach((lines, column) => {
      lines.forEach((line, lineIndex) => {
        this.page.drawText(line, {
          x: margin + widths.slice(0, column).reduce((sum, width) => sum + width, 0) + 4,
          y: this.y - 10 - lineIndex * 10,
          size: 8,
          font: this.bold,
          color: rgb(1, 1, 1),
        });
      });
    });
    this.y -= height;
  }

  finish() {
    this.addFooter();
  }

  private addFooter() {
    const pageNumber = this.pdf.getPageCount();
    this.page.drawLine({ start: { x: margin, y: 28 }, end: { x: A4.width - margin, y: 28 }, thickness: 0.5, color: rgb(0.75, 0.75, 0.75) });
    this.page.drawText(`Pagina ${pageNumber}`, { x: A4.width - margin - 45, y: 16, size: 8, font: this.regular, color: rgb(0.35, 0.35, 0.35) });
  }

  display(value: unknown) {
    return value === undefined || value === null || String(value).trim() === "" ? "Nao informado" : String(value);
  }

  wrap(text: string, maxCharacters: number) {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > maxCharacters && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
}

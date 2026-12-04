import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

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
  private readonly logos: { pillars: PDFImage; government: PDFImage };

  private constructor(
    pdf: PDFDocument,
    bold: PDFFont,
    regular: PDFFont,
    annex: string,
    recordId: string,
    logos: { pillars: PDFImage; government: PDFImage },
  ) {
    this.pdf = pdf;
    this.bold = bold;
    this.regular = regular;
    this.annex = annex;
    this.recordId = recordId;
    this.logos = logos;
    this.page = pdf.addPage([A4.width, A4.height]);
    this.y = A4.height - margin;
  }

  static async create(annex: string, recordId: string) {
    const pdf = await PDFDocument.create();
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const [pillarsResponse, governmentResponse] = await Promise.all([
      fetch("/reports%20logo/logo_pilares_piaui.png"),
      fetch("/reports%20logo/logo_gov_piaui.png"),
    ]);
    if (!pillarsResponse.ok || !governmentResponse.ok) {
      throw new Error("Não foi possível carregar as logos locais para o PDF.");
    }
    const [pillarsBytes, governmentBytes] = await Promise.all([
      pillarsResponse.arrayBuffer(),
      governmentResponse.arrayBuffer(),
    ]);
    const logos = {
      pillars: await pdf.embedPng(new Uint8Array(pillarsBytes)),
      government: await pdf.embedPng(new Uint8Array(governmentBytes)),
    };
    return new PdfLayout(pdf, bold, regular, annex, recordId, logos);
  }

  ensure(height: number) {
    if (this.y - height >= margin + 26) return;
    this.addFooter();
    this.page = this.pdf.addPage([A4.width, A4.height]);
    this.y = A4.height - margin - 24;
    this.drawHeader();
  }

  drawHeader() {
    if (this.pdf.getPageCount() === 1) {
      const logoHeight = 56;
      const gap = 4;
      const pillarsWidth =
        this.logos.pillars.width * (logoHeight / this.logos.pillars.height);
      const governmentWidth =
        this.logos.government.width *
        (logoHeight / this.logos.government.height);
      const totalWidth = pillarsWidth + gap + governmentWidth;
      const startX = (A4.width - totalWidth) / 2;
      const logoY = A4.height - 10 - logoHeight;
      this.page.drawImage(this.logos.pillars, {
        x: startX,
        y: logoY,
        width: pillarsWidth,
        height: logoHeight,
      });
      this.page.drawImage(this.logos.government, {
        x: startX + pillarsWidth + gap,
        y: logoY,
        width: governmentWidth,
        height: logoHeight,
      });
      const annexLabel = `ANEXO ${this.annex}`;
      const annexWidth = this.bold.widthOfTextAtSize(annexLabel, 10);
      this.page.drawText(annexLabel, {
        x: (A4.width - annexWidth) / 2,
        y: A4.height - 78,
        size: 10,
        font: this.bold,
        color: rgb(0.08, 0.45, 0.42),
      });
      this.page.drawText(`Registro ${this.recordId.slice(0, 8)}`, {
        x: A4.width - margin - 105,
        y: A4.height - 60,
        size: 7,
        font: this.regular,
        color: rgb(0.35, 0.35, 0.35),
      });
      this.y = A4.height - 115;
      return;
    }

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
    const titleLines = this.wrapToWidth(
      text,
      A4.width - margin * 2,
      this.bold,
      17,
    );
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

  section(title: string, minimumSpace = 34) {
    this.ensure(minimumSpace);
    this.page.drawRectangle({
      x: margin,
      y: this.y - 24,
      width: A4.width - margin * 2,
      height: 24,
      color: rgb(0.93, 0.96, 0.95),
    });
    this.page.drawText(title, { x: margin + 8, y: this.y - 16, size: 10, font: this.bold, color: rgb(0.08, 0.30, 0.28) });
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
    const headerHeight = this.tableHeaderHeight(headers, widths);
    const wrappedRows = rows.map((row) =>
      row.map((value, index) =>
        this.wrapToWidth(
          this.display(value),
          widths[index] - 8,
          this.regular,
          8,
        ),
      ),
    );
    const rowHeights = wrappedRows.map(
      (row) => Math.max(...row.map((lines) => lines.length), 1) * 10 + 8,
    );
    this.ensure(headerHeight + (rowHeights[0] ?? 0));
    this.tableHeader(headers, widths);
    wrappedRows.forEach((row, rowIndex) => {
      const height = rowHeights[rowIndex];
      if (this.y - height < margin + 26) {
        this.addFooter();
        this.page = this.pdf.addPage([A4.width, A4.height]);
        this.y = A4.height - margin - 24;
        this.drawHeader();
        this.tableHeader(headers, widths);
      }

      const rowTop = this.y;
      this.page.drawRectangle({
        x: margin,
        y: rowTop - height,
        width: A4.width - margin * 2,
        height,
        borderColor: rgb(0.75, 0.75, 0.75),
        borderWidth: 0.5,
      });
      row.forEach((lines, column) => {
        lines.forEach((line, lineIndex) => {
          this.page.drawText(line, {
            x: margin + widths.slice(0, column).reduce((sum, width) => sum + width, 0) + 4,
            y: rowTop - 12 - lineIndex * 10,
            size: 8,
            font: this.regular,
          });
        });
      });
      this.y -= height;
    });
    this.y -= 12;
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
      this.wrapToWidth(header, widths[index] - 8, this.bold, 8),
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

  private tableHeaderHeight(headers: string[], widths: number[]) {
    const wrappedHeaders = headers.map((header, index) =>
      this.wrapToWidth(header, widths[index] - 8, this.bold, 8),
    );
    return Math.max(
      22,
      Math.max(...wrappedHeaders.map((lines) => lines.length)) * 10 + 12,
    );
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

  private wrapToWidth(
    text: string,
    maxWidth: number,
    font: PDFFont,
    fontSize: number,
  ) {
    const lines: string[] = [];
    let line = "";

    for (const word of text.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        line = candidate;
        continue;
      }

      if (line) {
        lines.push(line);
        line = "";
      }

      let chunk = "";
      for (const character of Array.from(word)) {
        if (
          chunk &&
          font.widthOfTextAtSize(`${chunk}${character}`, fontSize) > maxWidth
        ) {
          lines.push(chunk);
          chunk = character;
        } else {
          chunk += character;
        }
      }
      line = chunk;
    }

    if (line) lines.push(line);
    return lines;
  }
}

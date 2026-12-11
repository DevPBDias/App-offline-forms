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
  private readonly headerPages = new Set<PDFPage>();
  private readonly showContinuationAnnex: boolean;

  private constructor(
    pdf: PDFDocument,
    bold: PDFFont,
    regular: PDFFont,
    annex: string,
    recordId: string,
    logos: { pillars: PDFImage; government: PDFImage },
    showContinuationAnnex: boolean,
  ) {
    this.pdf = pdf;
    this.bold = bold;
    this.regular = regular;
    this.annex = annex;
    this.recordId = recordId;
    this.logos = logos;
    this.showContinuationAnnex = showContinuationAnnex;
    this.page = pdf.addPage([A4.width, A4.height]);
    this.y = A4.height - margin;
  }

  static async create(
    annex: string,
    recordId: string,
    options: { showContinuationAnnex?: boolean } = {},
  ) {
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
    return new PdfLayout(
      pdf,
      bold,
      regular,
      annex,
      recordId,
      logos,
      options.showContinuationAnnex ?? true,
    );
  }

  ensure(height: number) {
    if (this.y - height >= margin + 26) return;
    this.newPage();
  }

  newPage() {
    this.addFooter();
    this.page = this.pdf.addPage([A4.width, A4.height]);
    this.y = A4.height - margin - 24;
    this.drawHeader();
  }

  drawHeader() {
    if (this.headerPages.has(this.page)) return;
    this.headerPages.add(this.page);
    if (this.pdf.getPageCount() === 1) {
      const logoHeight = 64;
      const gap = 12;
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
        y: A4.height - 92,
        size: 10,
        font: this.bold,
        color: rgb(0, 0, 0),
      });
      this.y = A4.height - 125;
      return;
    }

    if (this.showContinuationAnnex) {
      this.page.drawText(`ANEXO ${this.annex}`, {
        x: margin,
        y: this.y,
        size: 9,
        font: this.bold,
        color: rgb(0, 0, 0),
      });
      this.y -= 16;
    }
  }

  title(text: string, draft = false, fontSize = 17, black = false) {
    const titleLines = this.wrapToWidth(
      text,
      A4.width - margin * 2,
      this.bold,
      fontSize,
    );
    this.ensure(titleLines.length * (fontSize + 4) + (draft ? 38 : 24));
    this.drawHeader();
    titleLines.forEach((line, index) => {
      const width = this.bold.widthOfTextAtSize(line, fontSize);
      this.page.drawText(line, {
        x: (A4.width - width) / 2,
        y: this.y - index * (fontSize + 4),
        size: fontSize,
        font: this.bold,
        color: black ? rgb(0, 0, 0) : rgb(0.08, 0.20, 0.20),
      });
    });
    this.y -= titleLines.length * (fontSize + 4) + 16;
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

  rightAlignedText(text: string, fontSize = 10) {
    const lines = this.wrapToWidth(
      text,
      A4.width - margin * 2,
      this.regular,
      fontSize,
    );
    const lineHeight = fontSize + 4;
    this.ensure(lines.length * lineHeight + 10);
    lines.forEach((line, index) => {
      const width = this.regular.widthOfTextAtSize(line, fontSize);
      this.page.drawText(line, {
        x: A4.width - margin - width,
        y: this.y - index * lineHeight,
        size: fontSize,
        font: this.regular,
        color: rgb(0, 0, 0),
      });
    });
    this.y -= lines.length * lineHeight + 10;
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

  plainSection(title: string, minimumSpace = 34) {
    this.ensure(minimumSpace);
    const fontSize = 11;
    const width = this.bold.widthOfTextAtSize(title.toUpperCase(), fontSize);
    this.page.drawText(title.toUpperCase(), {
      x: (A4.width - width) / 2,
      y: this.y - 16,
      size: fontSize,
      font: this.bold,
      color: rgb(0, 0, 0),
    });
    const textY = this.y - 16;
    this.page.drawLine({
      start: { x: (A4.width - width) / 2, y: textY - 3 },
      end: { x: (A4.width + width) / 2, y: textY - 3 },
      thickness: 0.8,
      color: rgb(0, 0, 0),
    });
    this.y -= 42;
  }

  leftSection(title: string, minimumSpace = 54) {
    this.ensure(minimumSpace);
    this.page.drawText(title.toUpperCase(), {
      x: margin,
      y: this.y - 16,
      size: 11,
      font: this.bold,
      color: rgb(0, 0, 0),
    });
    this.y -= 32;
  }

  reportDashHeader(title: string) {
    this.ensure(28);
    this.page.drawText(`- ${title}`, {
      x: margin,
      y: this.y,
      size: 11,
      font: this.bold,
      color: rgb(0, 0, 0),
    });
    this.y -= 16;
  }

  verticalSpace(lines = 1) {
    const height = Math.max(0, lines) * 14;
    this.ensure(height);
    this.y -= height;
  }

  field(label: string, value?: unknown) {
    const text = value === undefined || value === null || String(value).trim() === "" ? "Não informado" : String(value);
    const lines = this.wrapToWidth(`${label}: ${text}`, A4.width - margin * 2, this.regular, 9.5);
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
      const pairLines = pair.map(([label, value]) =>
        this.wrapToWidth(
          `${label}: ${this.display(value)}`,
          width - 8,
          this.regular,
          8.5,
        ),
      );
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

  reportInlineFieldRows(rows: Array<Array<[string, unknown]>>) {
    const contentWidth = A4.width - margin * 2;
    const lineHeight = 14;

    for (const fields of rows) {
      type Placement = {
        label: string;
        labelX: number;
        valueX: number;
        valueLines: string[];
      };
      const plannedLines: Placement[][] = [[]];
      let cursor = 0;

      fields.forEach(([label, value], fieldIndex) => {
        const labelText = `${label}:`;
        const labelWidth = this.bold.widthOfTextAtSize(labelText, 11);
        const text = this.display(value);
        const valueWidth = this.regular.widthOfTextAtSize(text, 10);
        const inlineWidth = labelWidth + 4 + valueWidth;
        if (cursor > 0 && cursor + inlineWidth > contentWidth) {
          plannedLines.push([]);
          cursor = 0;
        }

        const currentLine = plannedLines[plannedLines.length - 1];
        const availableValueWidth = contentWidth - cursor - labelWidth - 4;
        if (valueWidth <= availableValueWidth) {
          const labelX = margin + cursor;
          currentLine.push({
            label: labelText,
            labelX,
            valueX: labelX + labelWidth + 4,
            valueLines: [text],
          });
          cursor += inlineWidth + 14;
          return;
        }

        const valueX = margin + cursor + labelWidth + 4;
        const valueLines = this.wrapToWidth(
          text,
          Math.max(24, contentWidth - cursor - labelWidth - 4),
          this.regular,
          10,
        );
        currentLine.push({
          label: labelText,
          labelX: margin + cursor,
          valueX,
          valueLines,
        });
        if (fieldIndex < fields.length - 1) {
          plannedLines.push([]);
          cursor = 0;
        }
      });

      const lines = plannedLines.filter((line) => line.length > 0);
      this.ensure(lines.length * lineHeight + 4);
      lines.forEach((line, lineIndex) => {
        const baseline = this.y - lineIndex * lineHeight;
        line.forEach((placement) => {
          this.page.drawText(placement.label, {
            x: placement.labelX,
            y: baseline,
            size: 11,
            font: this.bold,
            color: rgb(0, 0, 0),
          });
          placement.valueLines.forEach((valueLine, valueLineIndex) => {
            this.page.drawText(valueLine, {
              x: placement.valueX,
              y: baseline - valueLineIndex * lineHeight,
              size: 10,
              font: this.regular,
              color: rgb(0, 0, 0),
            });
          });
        });
      });
      this.y -= lines.length * lineHeight + 6;
    }
    this.y -= 4;
  }

  reportInlineGridRows(rows: Array<Array<[string, unknown]>>, columns: number) {
    const contentWidth = A4.width - margin * 2;
    const cellWidth = contentWidth / columns;
    const lineHeight = 14;

    for (const row of rows) {
      const cells = row.map(([label, value], column) => {
        const labelText = `${label}:`;
        const labelWidth = this.bold.widthOfTextAtSize(labelText, 11);
        const valueLines = this.wrapToWidth(
          this.display(value),
          Math.max(24, cellWidth - labelWidth - 8),
          this.regular,
          10,
        );
        return {
          label: labelText,
          x: margin + column * cellWidth,
          valueX: margin + column * cellWidth + labelWidth + 4,
          valueLines,
        };
      });
      const rowLines = Math.max(
        ...cells.map((cell) => cell.valueLines.length),
        1,
      );
      this.ensure(rowLines * lineHeight + 4);

      cells.forEach((cell) => {
        this.page.drawText(cell.label, {
          x: cell.x,
          y: this.y,
          size: 11,
          font: this.bold,
          color: rgb(0, 0, 0),
        });
        cell.valueLines.forEach((valueLine, lineIndex) => {
          this.page.drawText(valueLine, {
            x: cell.valueX,
            y: this.y - lineIndex * lineHeight,
            size: 10,
            font: this.regular,
            color: rgb(0, 0, 0),
          });
        });
      });
      this.y -= rowLines * lineHeight + 4;
    }
    this.y -= 4;
  }

  identificationGrid(headersAndValues: Array<[string, unknown]>[]) {
    if (headersAndValues.length !== 2) return;
    const width = (A4.width - margin * 2) / 3;
    const headerHeight = 28;
    const valueHeight = 36;

    this.ensure(headerHeight + valueHeight + headerHeight + valueHeight + 12);

    for (let pairIndex = 0; pairIndex < 2; pairIndex++) {
      const row = headersAndValues[pairIndex];
      const headerY = this.y - headerHeight;
      row.forEach((_, column) => {
        const x = margin + column * width;
        const border = rgb(0.35, 0.35, 0.35);
        this.page.drawLine({
          start: { x, y: headerY + headerHeight },
          end: { x: x + width, y: headerY + headerHeight },
          thickness: 0.7,
          color: border,
        });
        this.page.drawLine({
          start: { x, y: headerY },
          end: { x, y: headerY + headerHeight },
          thickness: 0.7,
          color: border,
        });
        if (column === row.length - 1) {
          this.page.drawLine({
            start: { x: x + width, y: headerY },
            end: { x: x + width, y: headerY + headerHeight },
            thickness: 0.7,
            color: border,
          });
        }
      });
      row.forEach(([header], column) => {
        const x = margin + column * width;
        const headerWidth = this.bold.widthOfTextAtSize(header, 11);
        this.page.drawText(header, {
          x: x + (width - headerWidth) / 2,
          y: headerY + 9,
          size: 11,
          font: this.bold,
        });
      });
      this.y -= headerHeight;

      const valueY = this.y - valueHeight;
      row.forEach(([, value], column) => {
        const x = margin + column * width;
        const border = rgb(0.35, 0.35, 0.35);
        this.page.drawLine({
          start: { x, y: valueY },
          end: { x: x + width, y: valueY },
          thickness: 0.7,
          color: border,
        });
        this.page.drawLine({
          start: { x, y: valueY },
          end: { x, y: valueY + valueHeight },
          thickness: 0.7,
          color: border,
        });
        if (column === row.length - 1) {
          this.page.drawLine({
            start: { x: x + width, y: valueY },
            end: { x: x + width, y: valueY + valueHeight },
            thickness: 0.7,
            color: border,
          });
        }
        const lines = this.wrapToWidth(
          this.display(value),
          width - 16,
          this.regular,
          10,
        );
        lines.forEach((line, lineIndex) => {
          const lineWidth = this.regular.widthOfTextAtSize(line, 10);
          this.page.drawText(line, {
            x: x + (width - lineWidth) / 2,
            y: valueY + valueHeight - 15 - lineIndex * 12,
            size: 10,
            font: this.regular,
          });
        });
      });
      this.y -= valueHeight;
    }

    this.y -= 12;
  }

  labelValueBlock(header: string, value: unknown, minimumHeight = 82) {
    this.ensure(minimumHeight);
    const headerHeight = 26;
    const text = this.display(value);
    const lines = this.wrapToWidth(
      text,
      A4.width - margin * 2 - 16,
      this.regular,
      10,
    );
    const height = Math.max(
      minimumHeight,
      headerHeight + 18 + lines.length * 12,
    );

    this.page.drawRectangle({
      x: margin,
      y: this.y - height,
      width: A4.width - margin * 2,
      height,
      borderColor: rgb(0.35, 0.35, 0.35),
      borderWidth: 0.7,
    });
    this.page.drawText(header, {
      x: margin + 8,
      y: this.y - 18,
      size: 11,
      font: this.bold,
    });
    lines.forEach((line, index) => {
      this.page.drawText(line, {
        x: margin + 8,
        y: this.y - headerHeight - 14 - index * 12,
        size: 10,
        font: this.regular,
      });
    });
    this.y -= height + 8;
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
        this.newPage();
        this.tableHeader(headers, widths);
      }

      const rowTop = this.y;
      this.page.drawRectangle({
        x: margin,
        y: rowTop - height,
        width: A4.width - margin * 2,
        height,
        borderColor: rgb(0, 0, 0),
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

  async image(bytes: Uint8Array, mimeType: string) {
    let image;
    if (mimeType === "image/png") {
      image = await this.pdf.embedPng(bytes);
    } else if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
      image = await this.pdf.embedJpg(bytes);
    } else {
      return;
    }
    const maxWidth = A4.width - margin * 2;
    const maxHeight = 210;
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    this.ensure(height + 34);
    this.page.drawImage(image, { x: margin, y: this.y - height, width, height });
    this.y -= height + 8;
  }

  async imageGrid(
    photos: Array<{ bytes: Uint8Array; caption: string; mimeType: string }>,
  ) {
    const gap = 10;
    const columns = 2;
    const width = (A4.width - margin * 2 - gap * (columns - 1)) / columns;
    const maxImageHeight = 170;

    for (let index = 0; index < photos.length; index += columns) {
      const row = photos.slice(index, index + columns);
      const rendered = await Promise.all(
        row.map(async (photo) => {
          let image: PDFImage | undefined;
          try {
            image =
              photo.mimeType === "image/png"
                ? await this.pdf.embedPng(photo.bytes)
                : await this.pdf.embedJpg(photo.bytes);
          } catch {
            return undefined;
          }
          const scale = Math.min(
            (width - 8) / image.width,
            maxImageHeight / image.height,
          );
          return {
            image,
            width: image.width * scale,
            height: image.height * scale,
            caption: photo.caption,
          };
        }),
      );

      const items = rendered.filter(
        (item): item is NonNullable<typeof item> => Boolean(item),
      );
      if (!items.length) continue;
      const rowHeight =
        Math.max(...items.map((item) => item.height)) +
        30 +
        Math.max(
          ...items.map(
            (item) =>
              this.wrapToWidth(item.caption, width - 16, this.regular, 8)
                .length * 9,
          ),
        );

      this.ensure(rowHeight);
      items.forEach((item, column) => {
        const x = margin + column * (width + gap);
        const imageY = this.y - item.height - 8;
        this.page.drawImage(item.image, {
          x: x + (width - item.width) / 2,
          y: imageY,
          width: item.width,
          height: item.height,
        });
        const captionLines = this.wrapToWidth(
          item.caption,
          width - 16,
          this.regular,
          8,
        );
        captionLines.forEach((line, lineIndex) => {
          this.page.drawText(line, {
            x: x + 8,
            y: imageY - 12 - lineIndex * 9,
            size: 8,
            font: this.regular,
          });
        });
      });
      this.y -= rowHeight;
    }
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
      borderColor: rgb(0, 0, 0),
      borderWidth: 0.5,
    });
    wrappedHeaders.forEach((lines, column) => {
      lines.forEach((line, lineIndex) => {
        this.page.drawText(line, {
          x: margin + widths.slice(0, column).reduce((sum, width) => sum + width, 0) + 4,
          y: this.y - 10 - lineIndex * 10,
          size: 8,
          font: this.bold,
          color: rgb(0, 0, 0),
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
    this.page.drawText(`Página ${pageNumber}`, { x: A4.width - margin - 45, y: 16, size: 8, font: this.regular, color: rgb(0.35, 0.35, 0.35) });
  }

  display(value: unknown) {
    return value === undefined || value === null || String(value).trim() === "" ? "Não informado" : String(value);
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

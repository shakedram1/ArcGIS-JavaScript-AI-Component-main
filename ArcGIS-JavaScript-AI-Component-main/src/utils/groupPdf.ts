import { formatMapScale } from "./mapScale";

export interface PdfPageImage {
  jpeg: Uint8Array;
  width: number;
  height: number;
}

/**
 * Minimal multi-page PDF writer: each JPEG fits a landscape A4 page. Text is drawn onto the canvas first (the browser
 * shapes Hebrew/RTL correctly), so no PDF font embedding is needed.
 */
export function jpegsToPdf(pages: PdfPageImage[]): Uint8Array {
  const pageW = 297 * 72 / 25.4;
  const pageH = 210 * 72 / 25.4;
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === "string" ? enc.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const obj = (n: number, body: () => void) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
    body();
    push("\nendobj\n");
  };

  // Object ids: 1 catalog, 2 page tree, then per page i: 3+3i page, 4+3i image, 5+3i content
  const pageId = (i: number) => 3 + 3 * i;
  push("%PDF-1.4\n");
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => {
    const kids = pages.map((_, i) => `${pageId(i)} 0 R`).join(" ");
    push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  });
  pages.forEach((pg, i) => {
    obj(pageId(i), () =>
      push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /XObject << /Im0 ${pageId(i) + 1} 0 R >> >> /Contents ${pageId(i) + 2} 0 R >>`,
      ),
    );
    obj(pageId(i) + 1, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpeg.length} >>\nstream\n`,
      );
      push(pg.jpeg);
      push("\nendstream");
    });
    const scale = Math.min(pageW / pg.width, pageH / pg.height);
    const width = pg.width * scale;
    const height = pg.height * scale;
    const content = `q ${width} 0 0 ${height} ${(pageW - width) / 2} ${(pageH - height) / 2} cm /Im0 Do Q`;
    obj(pageId(i) + 2, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  });

  const total = 3 + 3 * pages.length;
  const xrefAt = length;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let n = 1; n < total; n++) push(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function downloadBytes(bytes: Uint8Array, filename: string, mime = "application/pdf"): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ── Page composers (canvas, RTL) ─────────────────────────────────────────────

const FONT = "Arial, 'Segoe UI', sans-serif";
export const PAGE_W = 1600;
export const PAGE_H = Math.round(PAGE_W * 210 / 297);
/** Width / height of portrait map panels. */
export const CARD_ASPECT = 0.8;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("טעינת צילום המפה נכשלה"));
    img.src = src;
  });
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  return { canvas, ctx };
}

async function toPage(canvas: HTMLCanvasElement): Promise<PdfPageImage> {
  const blob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("יצירת התמונה נכשלה"))), "image/jpeg", 0.92),
  );
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}

/** Draw `img` into the box, scaled to cover it and cropped around the centre. */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

export interface MapCard {
  title: string;
  /** null when the group does not exist in the map */
  screenshotDataUrl: string | null;
}

/** Five-map overview with titled portrait cards, first card on the right. */
export async function composeCardsPage(cards: MapCard[], scale: number): Promise<PdfPageImage> {
  const { canvas, ctx } = makeCanvas(PAGE_W, PAGE_H);
  ctx.fillStyle = "#e1f3fc";
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  const n = Math.max(cards.length, 1);
  const gap = 40;
  const cardW = Math.min(340, Math.floor((PAGE_W - 120 - gap * (n - 1)) / n));
  const cardH = Math.round(cardW / CARD_ASPECT);
  const totalW = cardW * n + gap * (n - 1);
  const left = (PAGE_W - totalW) / 2;
  const top = (PAGE_H - cardH) / 2;

  for (const [i, card] of cards.entries()) {
    const x = left + totalW - cardW - i * (cardW + gap); // RTL: index 0 at the right
    ctx.fillStyle = "#111";
    ctx.textAlign = "center";
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(card.title, x + cardW / 2, top - 44);

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#fff";
    ctx.fillRect(x, top, cardW, cardH);
    ctx.restore();

    if (card.screenshotDataUrl) {
      const img = await loadImage(card.screenshotDataUrl);
      drawCover(ctx, img, x, top, cardW, cardH);
    } else {
      ctx.fillStyle = "#777";
      ctx.font = `22px ${FONT}`;
      ctx.fillText("הקבוצה לא נמצאה במפה", x + cardW / 2, top + cardH / 2);
    }
  }

  ctx.fillStyle = "#1b1b1b";
  ctx.textAlign = "center";
  ctx.font = `22px ${FONT}`;
  ctx.fillText(formatMapScale(scale), PAGE_W / 2, top + cardH + 48);
  return toPage(canvas);
}

export interface TableColumn {
  title: string;
  color: string;
  /** The zone is drawn hatched on the map: hatch the column background too. */
  hatch?: boolean;
}
export interface TableRow {
  label: string;
  /** one entry per column; "\n" separates lines */
  cells: string[];
  /** Underline the cell text like the links in the sketch: "use" in blue, "alert" in maroon. Empty cells ("-") stay plain. */
  link?: "use" | "alert";
}

const LINK_COLORS = { use: "#1f3a93", alert: "#8e2a52" } as const;
const EMPTY_CELL = /^\s*[-—–]?\s*$/;

/** Black text on light fills, white on dark ones. */
function textOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#111";
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum < 0.45 ? "#fff" : "#111";
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const token of para.split(/\s+/).filter(Boolean)) {
      const words: string[] = [];
      let part = "";
      for (const char of token) {
        if (part && ctx.measureText(part + char).width > maxWidth) {
          words.push(part);
          part = "";
        }
        part += char;
      }
      if (part) words.push(part);
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > maxWidth) {
          out.push(line);
          line = word;
        } else {
          line = next;
        }
      }
    }
    out.push(line);
  }
  return out;
}

interface WrappedTableRow {
  label: string[];
  cells: string[][];
  link?: "use" | "alert";
}

export function paginateTableRows(
  rows: WrappedTableRow[],
  availableHeight: number,
  lineHeight: number,
  padding: number,
): WrappedTableRow[][] {
  const maxLines = Math.floor((availableHeight - padding * 2) / lineHeight);
  if (maxLines < 1) throw new Error("אין מספיק מקום לטבלה בעמוד A4");
  const pages: WrappedTableRow[][] = [];
  let page: WrappedTableRow[] = [];
  let used = 0;
  for (const row of rows) {
    const lines = Math.max(row.label.length, ...row.cells.map((cell) => cell.length));
    for (let start = 0; start < lines; start += maxLines) {
      const part = {
        label: row.label.length <= maxLines ? row.label : row.label.slice(start, start + maxLines),
        cells: row.cells.map((cell) => cell.slice(start, start + maxLines)),
        link: row.link,
      };
      const height = Math.max(part.label.length, ...part.cells.map((cell) => cell.length)) * lineHeight + padding * 2;
      if (page.length && used + height > availableHeight) {
        pages.push(page);
        page = [];
        used = 0;
      }
      page.push(part);
      used += height;
    }
  }
  if (page.length || !pages.length) pages.push(page);
  return pages;
}

/** Readable A4 table sections on the right, with a larger zoning map on the left. */
export async function composeTablePages(input: {
  columns: TableColumn[];
  rows: TableRow[];
  topNotes: string[];
  map: { title: string; screenshotDataUrl: string; scale: number };
}): Promise<PdfPageImage[]> {
  const margin = 40;
  const mapW = 540;
  const mapH = mapW / CARD_ASPECT;
  const tableW = PAGE_W - margin * 2 - mapW - 40;
  const labelW = 220;
  const colCount = Math.max(input.columns.length, 1);
  const colW = (tableW - labelW) / colCount;
  const lineH = 28;
  const pad = 12;
  const font = `22px ${FONT}`;

  const probe = makeCanvas(10, 10).ctx;
  probe.font = font;
  const wrappedRows = input.rows.map((row) => ({
    label: wrapLines(probe, row.label, labelW - pad * 2),
    cells: row.cells.map((cell) => wrapLines(probe, cell, colW - pad * 2)),
    link: row.link,
  }));
  probe.font = `bold 26px ${FONT}`;
  const titles = input.columns.map((column) => wrapLines(probe, column.title, colW - pad * 2));
  const headerH = Math.max(2, ...titles.map((lines) => lines.length)) * lineH + pad * 2;
  probe.font = `20px ${FONT}`;
  const notes = input.topNotes.flatMap((note) => wrapLines(probe, note, tableW));
  const tableTop = margin + notes.length * 26 + 20;
  const sections = paginateTableRows(wrappedRows, PAGE_H - margin - tableTop - headerH, lineH, pad);
  const mapImage = await loadImage(input.map.screenshotDataUrl);
  const pages: PdfPageImage[] = [];
  for (const section of sections) {
    const { canvas, ctx } = makeCanvas(PAGE_W, PAGE_H);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    const mapTop = (PAGE_H - mapH) / 2;
    drawCover(ctx, mapImage, margin, mapTop, mapW, mapH);
    ctx.textAlign = "center";
    ctx.fillStyle = "#111";
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(input.map.title, margin + mapW / 2, mapTop - 40);
    ctx.font = `22px ${FONT}`;
    ctx.fillText(formatMapScale(input.map.scale), margin + mapW / 2, mapTop + mapH + 36);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(margin + 12, mapTop + 12, 52, 105);
    ctx.fillStyle = "#111";
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText("N", margin + 38, mapTop + 32);
    ctx.beginPath();
    ctx.moveTo(margin + 38, mapTop + 48);
    ctx.lineTo(margin + 53, mapTop + 104);
    ctx.lineTo(margin + 38, mapTop + 92);
    ctx.lineTo(margin + 23, mapTop + 104);
    ctx.closePath();
    ctx.fill();

    let y = margin + 13;
    ctx.fillStyle = "#222";
    ctx.font = `20px ${FONT}`;
    ctx.textAlign = "right";
    for (const line of notes) {
      ctx.fillText(line, PAGE_W - margin, y);
      y += 26;
    }
    y = tableTop;

    const right = PAGE_W - margin;
    const cellX = (col: number) => right - labelW - (col + 1) * colW; // left edge of zone column `col`

    // Header row
    ctx.fillStyle = "#d9d9d9";
    ctx.fillRect(right - labelW, y, labelW, headerH);
    ctx.fillStyle = "#111";
    ctx.font = `bold 26px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("אזור ייעוד", right - labelW / 2, y + headerH / 2);
    input.columns.forEach((c, i) => {
      ctx.fillStyle = c.color;
      ctx.fillRect(cellX(i), y, colW, headerH);
      ctx.fillStyle = textOn(c.color);
      titles[i].forEach((line, index) => {
        const start = y + (headerH - titles[i].length * lineH) / 2 + lineH / 2;
        ctx.fillText(line, cellX(i) + colW / 2, start + index * lineH);
      });
    });
    y += headerH;

    // Body: text centred in every cell, like the sketch. Link-style rows are underlined.
    ctx.font = font;
    ctx.textAlign = "center";
    const drawCentered = (lines: string[], cx: number, top: number, boxH: number, link?: "use" | "alert") => {
      const start = top + (boxH - lines.length * lineH) / 2 + lineH / 2;
      const underline = !!link && !EMPTY_CELL.test(lines.join("\n"));
      ctx.fillStyle = underline ? LINK_COLORS[link!] : "#111";
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1.5;
      lines.forEach((line, li) => {
        const ly = start + li * lineH;
        ctx.fillText(line, cx, ly);
        if (underline && line) {
          const half = ctx.measureText(line).width / 2;
          ctx.beginPath();
          ctx.moveTo(cx - half, ly + 12);
          ctx.lineTo(cx + half, ly + 12);
          ctx.stroke();
        }
      });
    };
    section.forEach((r) => {
      const h = Math.max(r.label.length, ...r.cells.map((cell) => cell.length)) * lineH + pad * 2;
      ctx.fillStyle = "#f3f3f3";
      ctx.fillRect(right - labelW, y, labelW, h);
      ctx.strokeStyle = "#222";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(right - labelW, y, labelW, h);
      drawCentered(r.label, right - labelW / 2, y, h);
      r.cells.forEach((cell, ci) => {
        ctx.fillStyle = hexToTint(input.columns[ci]?.color ?? "#cccccc", input.columns[ci]?.hatch ? 0.15 : 0.3);
        ctx.fillRect(cellX(ci), y, colW, h);
        if (input.columns[ci]?.hatch) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(cellX(ci), y, colW, h);
          ctx.clip();
          ctx.strokeStyle = input.columns[ci].color;
          ctx.lineWidth = 3;
          for (let d = -h; d < colW; d += 14) {
            ctx.beginPath();
            ctx.moveTo(cellX(ci) + d, y + h);
            ctx.lineTo(cellX(ci) + d + h, y);
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.strokeStyle = "#222";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cellX(ci), y, colW, h);
        drawCentered(cell, cellX(ci) + colW / 2, y, h, r.link);
      });
      y += h;
    });
    const page = await toPage(canvas);
    pages.push(page);
  }
  return pages;
}

function hexToTint(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return `rgba(200,200,200,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

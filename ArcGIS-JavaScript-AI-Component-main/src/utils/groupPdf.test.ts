import assert from "node:assert/strict";
import test from "node:test";
import { jpegsToPdf, paginateTableRows } from "./groupPdf";

test("every PDF page is landscape A4, including tall input images", () => {
  const pdf = jpegsToPdf([
    { jpeg: new Uint8Array(), width: 1600, height: 900 },
    { jpeg: new Uint8Array(), width: 800, height: 2400 },
  ]);
  const text = new TextDecoder().decode(pdf);
  const boxes = [...text.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
  assert.equal(boxes.length, 2);
  for (const box of boxes) {
    assert.ok(Math.abs(Number(box[1]) * 25.4 / 72 - 297) < 0.01);
    assert.ok(Math.abs(Number(box[2]) * 25.4 / 72 - 210) < 0.01);
  }
  const transforms = [...text.matchAll(/q ([\d.]+) 0 0 ([\d.]+) /g)];
  assert.ok(Math.abs(Number(transforms[1][1]) / Number(transforms[1][2]) - 1 / 3) < 0.001);
});

test("table overflow keeps every cell line, repeats labels, and fits without shrinking text", () => {
  const lines = Array.from({ length: 17 }, (_, i) => `line ${i}`);
  const pages = paginateTableRows([
    { label: ["Short"], cells: [["value"]], link: "use" },
    { label: ["Long"], cells: [lines, ["second column"]], link: "alert" },
  ], 100, 10, 5);
  assert.ok(pages.length > 1);
  assert.deepEqual(pages.flat().filter((row) => row.link === "alert").flatMap((row) => row.cells[0]), lines);
  assert.ok(pages.flat().filter((row) => row.link === "alert").every((row) => row.label[0] === "Long"));
  for (const page of pages) {
    const height = page.reduce((sum, row) => sum + Math.max(row.label.length, ...row.cells.map((cell) => cell.length)) * 10 + 10, 0);
    assert.ok(height <= 100);
  }
});

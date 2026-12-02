import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fallbackOgPng, previewText } from "../lib/og-fallback";

describe("link preview", () => {
  it("keeps a naira amount and drops characters that would need another font", () => {
    expect(previewText("Ada's Tailoring")).toBe("Ada's Tailoring");
    expect(previewText("₦15,000.00")).toBe("₦15,000.00");
    expect(previewText("Dress 🎉 today")).toBe("Dress today");
    expect(previewText("   ")).toBe("KoboTill");
  });

  it("draws a fallback PNG when the live image cannot be rendered", () => {
    const png = fallbackOgPng();
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it("ships a font that already contains the naira sign", () => {
    const font = readFileSync(new URL("../assets/fonts/NotoSans-Regular.ttf", import.meta.url));
    expect(font.length).toBeGreaterThan(100_000);
    expect(cmapHas(font, 0x20a6)).toBe(true);
  });
});

function cmapHas(font: Buffer, codePoint: number): boolean {
  const numTables = font.readUInt16BE(4);
  let cmap = -1;
  for (let i = 0; i < numTables; i += 1) {
    const tag = font.toString("ascii", 12 + i * 16, 16 + i * 16);
    if (tag === "cmap") cmap = font.readUInt32BE(12 + i * 16 + 8);
  }
  if (cmap < 0) return false;
  const count = font.readUInt16BE(cmap + 2);
  for (let i = 0; i < count; i += 1) {
    const offset = cmap + font.readUInt32BE(cmap + 8 + i * 8);
    const format = font.readUInt16BE(offset);
    if (format === 4 && format4Has(font, offset, codePoint)) return true;
    if (format === 12 && format12Has(font, offset, codePoint)) return true;
  }
  return false;
}

function format4Has(font: Buffer, offset: number, codePoint: number): boolean {
  const segments = font.readUInt16BE(offset + 6) / 2;
  const end = offset + 14;
  for (let i = 0; i < segments; i += 1) {
    const endCode = font.readUInt16BE(end + i * 2);
    const startCode = font.readUInt16BE(end + segments * 2 + 2 + i * 2);
    if (startCode <= codePoint && codePoint <= endCode) return true;
  }
  return false;
}

function format12Has(font: Buffer, offset: number, codePoint: number): boolean {
  const groups = font.readUInt32BE(offset + 12);
  let low = 0;
  let high = groups - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const start = font.readUInt32BE(offset + 16 + mid * 12);
    const end = font.readUInt32BE(offset + 16 + mid * 12 + 4);
    if (codePoint < start) high = mid - 1;
    else if (codePoint > end) low = mid + 1;
    else return true;
  }
  return false;
}

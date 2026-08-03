import { readFile, stat } from "node:fs/promises";
// Obsidian serves community plugins from app://obsidian.md and Electron blocks
// PDF.js from importing a worker via a file:// URL. Bundle the worker handler
// into main.js so PDF.js can use its supported in-process worker path without
// attempting to load a local resource at runtime.
import "pdfjs-dist/legacy/build/pdf.worker.mjs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface PageLocation {
  page: number;
  x: number;
  y: number;
}

const pageGeometryCache = new Map<string, { key: string; widths: number[]; heights: number[] }>();

export async function locatePdfPosition(
  pdfPath: string,
  absoluteX: number,
  absoluteY: number,
): Promise<PageLocation> {
  return (await locatePdfPositions(pdfPath, [{ x: absoluteX, y: absoluteY }]))[0]!;
}

export async function locatePdfPositions(
  pdfPath: string,
  positions: Array<{ x: number; y: number }>,
): Promise<PageLocation[]> {
  const fileStat = await stat(pdfPath);
  const key = `${fileStat.size}:${fileStat.mtimeMs}`;
  let geometry = pageGeometryCache.get(pdfPath);
  if (!geometry || geometry.key !== key) {
    geometry = await readPageGeometry(pdfPath, key);
    pageGeometryCache.set(pdfPath, geometry);
  }

  return positions.map(({ x, y }) => locateInGeometry(geometry!, x, y));
}

async function readPageGeometry(
  pdfPath: string,
  key: string,
): Promise<{ key: string; widths: number[]; heights: number[] }> {
  const data = new Uint8Array(await readFile(pdfPath));
  const document = await getDocument({ data }).promise;
  try {
    const widths: number[] = [];
    const heights: number[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      widths.push(viewport.width);
      heights.push(viewport.height);
    }
    if (!heights.length) throw new Error(`PDF has no pages: ${pdfPath}`);
    return { key, widths, heights };
  } finally {
    await document.destroy();
  }
}

function locateInGeometry(
  geometry: { widths: number[]; heights: number[] },
  absoluteX: number,
  absoluteY: number,
): PageLocation {
  let accumulatedHeight = 0;
  for (let index = 0; index < geometry.heights.length; index++) {
    const height = geometry.heights[index]!;
    if (absoluteY < accumulatedHeight + height || index === geometry.heights.length - 1) {
      return {
        page: index + 1,
        x: absoluteX + geometry.widths[index]! / 2,
        y: Math.max(0, absoluteY - accumulatedHeight),
      };
    }
    accumulatedHeight += height;
  }
  throw new Error("PDF has no page geometry");
}

import { readFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface PageLocation {
  page: number;
  x: number;
  y: number;
}

export async function locatePdfPosition(
  pdfPath: string,
  absoluteX: number,
  absoluteY: number,
): Promise<PageLocation> {
  const data = new Uint8Array(await readFile(pdfPath));
  const document = await getDocument({ data }).promise;
  try {
    let accumulatedHeight = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      if (absoluteY < accumulatedHeight + viewport.height || pageNumber === document.numPages) {
        return {
          page: pageNumber,
          x: absoluteX + viewport.width / 2,
          y: Math.max(0, absoluteY - accumulatedHeight),
        };
      }
      accumulatedHeight += viewport.height;
    }
    throw new Error(`PDF has no pages: ${pdfPath}`);
  } finally {
    await document.destroy();
  }
}

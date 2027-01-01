import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?worker&url";
GlobalWorkerOptions.workerSrc = worker;

// Never run PDF actions, visit links or load external resources.
export async function reportText(
  file: Blob,
  scan?: (canvas: HTMLCanvasElement) => Promise<string>,
) {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useWorkerFetch: false,
    maxImageSize: 20000000,
    useWasm: false,
    disableFontFace: true,
    useSystemFonts: false,
    isOffscreenCanvasSupported: false,
    verbosity: 0,
  });
  const timeout = setTimeout(() => void task.destroy(), scan ? 90000 : 15000);
  try {
    const doc = await task.promise;
    let raw = "";
    for (let i = 1; i <= Math.min(3, doc.numPages) && raw.length < 12000; i++) {
      const page = await doc.getPage(i);
      if (scan) {
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(3, 2000 / Math.max(base.width, base.height)),
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        try {
          await page.render({ canvas, viewport, annotationMode: 0 }).promise;
          raw += (await scan(canvas)) + "\n";
        } finally {
          canvas.width = 0;
          page.cleanup();
        }
        continue;
      }
      const content = await page.getTextContent();
      for (const item of content.items) {
        if ("str" in item) raw += item.str + (item.hasEOL ? "\n" : " ");
        if (raw.length >= 12000) break;
      }
      raw += "\n";
      page.cleanup();
    }
    return raw.trim().slice(0, 12000);
  } finally {
    clearTimeout(timeout);
    await task.destroy();
  }
}

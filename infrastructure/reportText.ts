import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?worker&url";
GlobalWorkerOptions.workerSrc = worker;

// Text only. Never render PDF actions, visit embedded links or load external resources.
export async function reportText(file: Blob) {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useWorkerFetch: false,
    useWasm: false,
    disableFontFace: true,
    useSystemFonts: false,
    isOffscreenCanvasSupported: false,
    verbosity: 0,
  });
  const timeout = setTimeout(() => void task.destroy(), 15000);
  try {
    const doc = await task.promise;
    let raw = "";
    for (let i = 1; i <= Math.min(3, doc.numPages) && raw.length < 12000; i++) {
      const page = await doc.getPage(i);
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

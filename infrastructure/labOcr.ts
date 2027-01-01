import { createWorker, OEM, PSM, type Worker as Engine } from "tesseract.js";
const root = location.origin + "/semantic/ocr";
let queue = Promise.resolve();
export async function scanReport(
  file: Blob,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const last = queue;
  let release!: () => void;
  queue = new Promise<void>((resolve) => (release = resolve));
  await last;
  let worker: Engine | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancelled = false;
  let rejectJob!: (error: Error) => void;
  const failure = new Promise<never>((_, reject) => {
    rejectJob = reject;
  });
  const stop = () => {
    cancelled = true;
    rejectJob(Error("stopped"));
  };
  const checks: string[] = [];
  const pages: Blob[] = [];
  const scan = async () => {
    const engine = await createWorker(["eng", "chi_tra"], OEM.LSTM_ONLY, {
      corePath: root,
      workerPath: root + "/worker.min.js",
      workerBlobURL: false,
      langPath: root,
      cacheMethod: "none",
      gzip: true,
      errorHandler: stop,
      logger: (m) => {
        if (m.status === "recognizing text")
          progress(Math.round(m.progress * 100));
      },
    });
    worker = engine;
    if (cancelled) {
      await engine.terminate();
      throw Error("stopped");
    }
    await engine.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    async function read(canvas: HTMLCanvasElement) {
      signal.throwIfAborted();
      const first = (await engine.recognize(canvas)).data.text;
      signal.throwIfAborted();
      if (file.type === "application/pdf") {
        const preview = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.92),
        );
        if (preview) pages.push(preview);
      }
      const retry = document.createElement("canvas");
      try {
        retry.width = Math.round(canvas.width * 0.72);
        retry.height = Math.round(canvas.height * 0.72);
        const ctx = retry.getContext("2d")!;
        ctx.filter = "grayscale(100%) contrast(1.45)";
        ctx.drawImage(canvas, 0, 0, retry.width, retry.height);
        checks.push((await engine.recognize(retry)).data.text);
      } finally {
        retry.width = 0;
      }
      return first;
    }
    if (file.type === "application/pdf") {
      const { reportText } = await import("./reportText");
      return reportText(file, read);
    }
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    try {
      const scale = Math.min(2, 2100 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return (await read(canvas)).slice(0, 12000);
    } finally {
      bitmap.close();
      canvas.width = 0;
    }
  };
  try {
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    timer = setTimeout(stop, 95000);
    const text = await Promise.race([failure, scan()]);
    return { text, check: checks.join("\n").slice(0, 12000), pages };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    release();
    await worker?.terminate();
  }
}

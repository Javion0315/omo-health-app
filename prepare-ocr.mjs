// Serve only pinned local artifacts. No CDN or private documents in this directory.
import { mkdir, copyFile } from "node:fs/promises";
const root = "public/semantic/ocr";
await mkdir(root, { recursive: true });
for (const name of ["eng", "chi_tra"])
  await copyFile(
    "node_modules/@tesseract.js-data/" +
      name +
      "/4.0.0_best_int/" +
      name +
      ".traineddata.gz",
    root + "/" + name + ".traineddata.gz",
  );
await copyFile(
  "node_modules/tesseract.js/dist/worker.min.js",
  root + "/worker.min.js",
);
for (const name of [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
])
  await copyFile("node_modules/tesseract.js-core/" + name, root + "/" + name);

import { checkBytes } from "../domain/model";
// Only for explicitly marked everyday photos. Diagnostic images keep original bytes.
export async function smallerPhoto(file: File) {
  if (!["image/jpeg", "image/webp", "image/png"].includes(file.type))
    return file;
  await checkBytes({
    filename: file.name,
    blob: file,
    mimeType: file.type,
    size: file.size,
  });
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > 50000000) throw Error("limit");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("format");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } finally {
    image.close();
  }
}

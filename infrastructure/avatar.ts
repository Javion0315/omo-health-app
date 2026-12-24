import { checkBytes, petSchema } from "../domain/model";
const side = 384;
export async function verifyAvatar(src: string) {
  if (src === "tabby") return;
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    if (image.naturalWidth !== side || image.naturalHeight !== side)
      throw Error();
  } catch {
    throw Error("format");
  }
}
export async function makeAvatar(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("format");
  await checkBytes({
    filename: file.name,
    mimeType: file.type,
    size: file.size,
    blob: file,
  });
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h || w * h > 50000000) throw Error("limit");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("format");
    ctx.fillStyle = "#f8f7f1";
    ctx.fillRect(0, 0, side, side);
    const size = Math.min(w, h);
    ctx.drawImage(
      img,
      (w - size) / 2,
      (h - size) / 2,
      size,
      size,
      0,
      0,
      side,
      side,
    );
    return petSchema.shape.avatar.parse(canvas.toDataURL("image/jpeg", 0.86));
  } finally {
    URL.revokeObjectURL(url);
  }
}

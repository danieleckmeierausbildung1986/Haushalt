// Handyfotos sind oft mehrere MB groß. Vor dem Hochladen auf eine sinnvolle
// Größe verkleinern, damit der Upload auch unterwegs schnell geht.
// Klappt das Verkleinern nicht (z. B. Format nicht lesbar), wird das Original hochgeladen.

export async function shrinkImage(file, maxEdge) {
  if (!maxEdge || !file.type.startsWith("image/") || file.size < 1_000_000) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const hgt = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = hgt;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, w, hgt);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

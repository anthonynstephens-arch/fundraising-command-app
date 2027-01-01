export async function screenshot(file: File) {
  if (
    file.size > 20000000 ||
    !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)
  )
    throw Error();
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const canvas = document.createElement("canvas");
    const ratio = Math.min(1, 2000 / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width * ratio);
    canvas.height = Math.round(img.height * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL("image/jpeg", 0.9);
    if (
      !result.startsWith("data:image/jpeg,") &&
      !result.startsWith("data:image/jpeg;base64,")
    )
      throw Error();
    return result.length < 3000000
      ? result
      : canvas.toDataURL("image/jpeg", 0.65);
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

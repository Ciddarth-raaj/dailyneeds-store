/**
 * Any photo the phone gives (JPEG, PNG, an iPhone's HEIC, a 12-megapixel
 * original) -> a JPEG File of at most `maxEdge` pixels, which is what is
 * checked and kept as the Aadhaar copy. `source` is the decoded image.
 */
function toJpegFile(source, name = "aadhaar.jpg", maxEdge = 2400, quality = 0.9) {
  const w = source.naturalWidth || source.width;
  const h = source.naturalHeight || source.height;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // a transparent PNG must not turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }))
          : reject(new Error("The photo could not be prepared.")),
      "image/jpeg",
      quality
    )
  );
}

export { toJpegFile };

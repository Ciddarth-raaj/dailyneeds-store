/**
 * READ AN AADHAAR NUMBER OFF AN IMAGE - browser only, nothing leaves it.
 *
 * Used by the Aadhaar dialog's step 1 (the photo of the Aadhaar).
 * The image is greyed, contrast-raised and brought to a size OCR reads well;
 * a photocopy's faint print benefits most from that.
 */
function prepareForOcr(source) {
  const w = source.naturalWidth || source.width;
  const h = source.naturalHeight || source.height;
  const longest = Math.max(w, h) || 1;
  const scale = Math.min(2400 / longest, Math.max(1, 1600 / longest));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.filter = "grayscale(1) contrast(1.4)";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The English text on the image (one OCR pass); `util/aadhaarOcrFields.js` reads it. */
async function readAadhaarText(source, onProgress) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (m) => {
      if (onProgress && m && m.status === "recognizing text" && typeof m.progress === "number") {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });
  try {
    const {
      data: { text },
    } = await worker.recognize(prepareForOcr(source));
    return text || "";
  } finally {
    worker.terminate().catch(() => {});
  }
}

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

export { readAadhaarText, prepareForOcr, toJpegFile };

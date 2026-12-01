import { extractAadhaarNumbers } from "./aadhaarOcr";

/**
 * READ AN AADHAAR NUMBER OFF AN IMAGE - browser only, nothing leaves it.
 *
 * Shared by "Read number from card photo" and "Verify from Aadhaar xerox".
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

/** Every checksum-valid Aadhaar number in the image, in the order read. */
async function readAadhaarNumbers(source, onProgress) {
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
    return extractAadhaarNumbers(text);
  } finally {
    worker.terminate().catch(() => {});
  }
}

export { readAadhaarNumbers, prepareForOcr };

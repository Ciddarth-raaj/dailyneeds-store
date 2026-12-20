import { toJpegFile } from "./aadhaarImageRead";

/**
 * A photo from the phone camera -> base64 JPEG (no "data:" prefix) of at most
 * `maxEdge` pixels, small enough to send over store Wi-Fi / mobile data.
 * 1568 px is the largest size the Claude API reads without shrinking it.
 */
export async function photoToBase64Jpeg(file, maxEdge = 1568, quality = 0.85) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("The photo could not be opened - take it again"));
      i.src = url;
    });
    const jpeg = await toJpegFile(img, "photo.jpg", maxEdge, quality);
    const dataUrl = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("The photo could not be read"));
      r.readAsDataURL(jpeg);
    });
    return dataUrl.slice(dataUrl.indexOf(",") + 1);
  } finally {
    URL.revokeObjectURL(url);
  }
}

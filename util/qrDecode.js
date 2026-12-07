/**
 * READ A DENSE QR (THE AADHAAR SECURE QR) FROM A CANVAS - browser only.
 *
 * The Aadhaar Secure QR carries a photo and a signature, so it is one of the
 * densest QR codes in everyday use, and the first scanner here (ZXing alone,
 * on the live video) never picked it up. Three decoders are now tried, best
 * first, and each on a few versions of the picture:
 *
 *   1. BarcodeDetector - the browser's own reader (Chrome on Android and
 *      Mac). Very good at dense codes.
 *   2. ZBar (WebAssembly) - served from /vendor, loaded on first use.
 *   3. ZXing - the original, as the last resort.
 *
 * Every version of the picture is tried with every decoder: the whole
 * frame, the middle of it (where people hold the card), and smaller copies,
 * because a decoder that misses a 4000-pixel photo often reads it at 1500.
 *
 * THEN A CLEANED COPY, FOR XEROXES. A photocopier prints the QR's black
 * squares as speckled dots, and decoders look for solid squares. So the
 * picture is smoothed (to melt the speckle back into squares) and turned
 * into pure black and white against each spot's own surroundings (which
 * also copes with faint toner and uneven light). On a close-up photo of a
 * xerox QR this is what makes the difference; on a whole page photographed
 * from afar the QR is simply too few pixels, and nothing reads it.
 */
const ZBAR_SRC = "/vendor/zbar-wasm-0.11.0/zbar-wasm.js";

let zbarLoading = null;
function loadZbar() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.zbarWasm) return Promise.resolve(window.zbarWasm);
  if (!zbarLoading) {
    zbarLoading = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = ZBAR_SRC;
      s.async = true;
      s.onload = () => resolve(window.zbarWasm || null);
      s.onerror = () => {
        zbarLoading = null;
        resolve(null);
      };
      document.head.appendChild(s);
    });
  }
  return zbarLoading;
}

let detector;
async function nativeDetector() {
  if (detector !== undefined) return detector;
  detector = null;
  try {
    if (typeof window !== "undefined" && "BarcodeDetector" in window) {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes("qr_code")) detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    }
  } catch (err) {
    detector = null;
  }
  return detector;
}

let zxing = null;
async function zxingReader() {
  if (!zxing) {
    const Z = await import("@zxing/library");
    const reader = new Z.MultiFormatReader();
    reader.setHints(
      new Map([
        [Z.DecodeHintType.TRY_HARDER, true],
        [Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.QR_CODE]],
      ])
    );
    zxing = { Z, reader };
  }
  return zxing;
}

function boxBlur(g, w, h, r) {
  if (!r) return g;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const clampX = (x) => (x < 0 ? 0 : x >= w ? w - 1 : x);
  const clampY = (y) => (y < 0 ? 0 : y >= h ? h - 1 : y);
  for (let y = 0; y < h; y += 1) {
    let sum = 0;
    for (let x = -r; x <= r; x += 1) sum += g[y * w + clampX(x)];
    for (let x = 0; x < w; x += 1) {
      tmp[y * w + x] = sum / (2 * r + 1);
      sum += g[y * w + clampX(x + r + 1)] - g[y * w + clampX(x - r)];
    }
  }
  for (let x = 0; x < w; x += 1) {
    let sum = 0;
    for (let y = -r; y <= r; y += 1) sum += tmp[clampY(y) * w + x];
    for (let y = 0; y < h; y += 1) {
      out[y * w + x] = sum / (2 * r + 1);
      sum += tmp[clampY(y + r + 1) * w + x] - tmp[clampY(y - r) * w + x];
    }
  }
  return out;
}

/** Smoothed by `blur`, then black/white against the mean of a `window`-pixel neighbourhood. */
function cleaned(canvas, blur, window, offset) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const g = new Float32Array(w * h);
  for (let i = 0, p = 0; p < g.length; i += 4, p += 1) g[p] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
  const smooth = boxBlur(g, w, h, blur);
  const mean = boxBlur(smooth, w, h, window);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const o = out.getContext("2d", { willReadFrequently: true });
  const bw = o.createImageData(w, h);
  for (let p = 0; p < g.length; p += 1) {
    const v = smooth[p] < mean[p] - offset ? 0 : 255;
    bw.data[p * 4] = v;
    bw.data[p * 4 + 1] = v;
    bw.data[p * 4 + 2] = v;
    bw.data[p * 4 + 3] = 255;
  }
  o.putImageData(bw, 0, 0);
  return out;
}

/** Cleaned copies for a xerox's speckled QR - see the note at the top. */
function* cleanedVariants(source, { quick = false } = {}) {
  const settings = quick
    ? [[1200, 1, 15]]
    : [
        [1200, 1, 15],
        [1200, 0, 25],
        [1600, 1, 15],
        [1600, 2, 25],
        [900, 0, 15],
        [1200, 2, 15],
      ];
  const sized = {};
  for (const [edge, blur, window] of settings) {
    if (!sized[edge]) sized[edge] = variants(source, { only: edge })[0];
    yield cleaned(sized[edge], blur, window, window > 20 ? 8 : 5);
  }
}

/** Versions of the picture to try: the frame, its middle, and smaller copies. */
function variants(source, { quick = false, only = null } = {}) {
  const w = source.width;
  const h = source.height;
  const out = [];
  const make = (sx, sy, sw, sh, maxEdge) => {
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(sw * scale));
    c.height = Math.max(1, Math.round(sh * scale));
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
    out.push(c);
  };
  const side = Math.min(w, h) * 0.8;
  if (only) {
    make(0, 0, w, h, only);
    return out;
  }
  if (quick) {
    make(0, 0, w, h, 2000);
    make((w - side) / 2, (h - side) / 2, side, side, 1600);
    return out;
  }
  for (const edge of [2400, 1600, 1100]) make(0, 0, w, h, edge);
  for (const edge of [1800, 1200]) make((w - side) / 2, (h - side) / 2, side, side, edge);
  return out;
}

async function tryNative(canvas) {
  const d = await nativeDetector();
  if (!d) return null;
  try {
    const found = await d.detect(canvas);
    return found && found[0] && found[0].rawValue ? found[0].rawValue : null;
  } catch (err) {
    return null;
  }
}

async function tryZbar(canvas) {
  const z = await loadZbar();
  if (!z) return null;
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const found = await z.scanImageData(ctx.getImageData(0, 0, canvas.width, canvas.height));
    const qr = (found || []).find((s) => s.typeName === "ZBAR_QRCODE") || (found || [])[0];
    // The Secure QR is ASCII digits; read as Latin-1 so no byte is altered.
    return qr ? qr.decode("latin1") : null;
  } catch (err) {
    return null;
  }
}

async function tryZxing(canvas) {
  try {
    const { Z, reader } = await zxingReader();
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const lum = new Uint8ClampedArray(width * height);
    for (let i = 0, p = 0; p < lum.length; i += 4, p += 1) {
      lum[p] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
    }
    const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(lum, width, height)));
    return reader.decodeWithState(bitmap).getText();
  } catch (err) {
    return null;
  }
}

/**
 * The QR text in `source` (a canvas or an image), or null. `quick` is for
 * live camera frames: fewer versions, so the camera stays responsive.
 */
async function decodeQr(source, { quick = false } = {}) {
  for (const canvas of variants(source, { quick })) {
    const text = (await tryNative(canvas)) || (await tryZbar(canvas)) || (quick ? null : await tryZxing(canvas));
    if (text) return text;
  }
  for (const canvas of cleanedVariants(source, { quick })) {
    const text = (await tryZbar(canvas)) || (await tryNative(canvas));
    if (text) return text;
  }
  return null;
}

/** Warm the decoders up while the user is still pointing the camera. */
function preloadDecoders() {
  nativeDetector();
  loadZbar();
}

/* ------------------------------------------------------------------ PDF */
/*
 * AN e-AADHAAR IS A PDF. UIDAI's download is a one-page PDF, password
 * protected (the first four letters of the name in capitals and the year of
 * birth). pdf.js - served from /vendor like ZBar, loaded on first use - draws
 * its first page onto a canvas, and from there it is just another picture:
 * the QR reader and the Aadhaar-copy check take it unchanged. The page is
 * drawn from the PDF itself, not photographed, so its QR is perfectly sharp.
 */
const PDFJS_DIR = "/vendor/pdfjs-3.11.174";
/** The longer edge of the drawn page. Big enough that the QR - a small part of an A4 page - is sharp. */
const PDF_PAGE_EDGE = 3600;

let pdfjsLoading = null;
function loadPdfjs() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfjsLoading) {
    pdfjsLoading = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = `${PDFJS_DIR}/pdf.min.js`;
      s.async = true;
      s.onload = () => {
        const lib = window.pdfjsLib || null;
        if (lib) lib.GlobalWorkerOptions.workerSrc = `${PDFJS_DIR}/pdf.worker.min.js`;
        resolve(lib);
      };
      s.onerror = () => {
        pdfjsLoading = null;
        resolve(null);
      };
      document.head.appendChild(s);
    });
  }
  return pdfjsLoading;
}

async function isPdf(file) {
  if (!file) return false;
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")) return true;
  try {
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    return String.fromCharCode(...head) === "%PDF-";
  } catch (err) {
    return false;
  }
}

/**
 * The first page of a PDF, drawn onto a canvas.
 *
 * `getPassword(isRetry)` is asked for the password when the PDF has one -
 * again, with `isRetry` true, after a wrong one. Resolving null (the user
 * cancelled) stops with a message saying the password is needed.
 */
async function pdfToCanvas(file, { getPassword = null } = {}) {
  const pdfjs = await loadPdfjs();
  if (!pdfjs) throw new Error("The PDF reader could not be loaded. Check the connection and try again.");
  const data = new Uint8Array(await file.arrayBuffer());

  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  let cancelled = false;
  task.onPassword = async (updatePassword, reason) => {
    const retry = reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD;
    const password = typeof getPassword === "function" ? await getPassword(retry) : null;
    if (password === null || password === undefined || password === "") {
      cancelled = true;
      task.destroy();
      return;
    }
    updatePassword(String(password));
  };

  let doc;
  try {
    doc = await task.promise;
  } catch (err) {
    if (cancelled || (err && err.name === "PasswordException")) {
      throw new Error(
        "This PDF is password protected. For an e-Aadhaar the password is the first 4 letters of the name in CAPITALS followed by the year of birth, e.g. SURE1990."
      );
    }
    throw new Error("That PDF could not be opened.");
  }

  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: PDF_PAGE_EDGE / Math.max(base.width, base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    // A PDF page has no background of its own; the QR reader needs white.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    canvas.fromPdf = true;
    return canvas;
  } finally {
    doc.destroy();
  }
}

/**
 * The QR on a drawn PDF page. The page is an A4 sheet and the QR a small part
 * of it, so after the whole page the page is tried in overlapping pieces,
 * each read at full sharpness - the QR always falls wholly inside one.
 */
async function decodeQrInPage(canvas) {
  const whole = await decodeQr(canvas, { quick: true });
  if (whole) return whole;
  const { width: w, height: h } = canvas;
  for (const [cols, rows] of [
    [2, 2],
    [2, 3],
    [3, 4],
  ]) {
    const tw = Math.round((w / cols) * 1.4);
    const th = Math.round((h / rows) * 1.4);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = Math.min(w - tw, Math.max(0, Math.round((c * w) / cols - (tw - w / cols) / 2)));
        const y = Math.min(h - th, Math.max(0, Math.round((r * h) / rows - (th - h / rows) / 2)));
        const tile = document.createElement("canvas");
        tile.width = Math.min(tw, w);
        tile.height = Math.min(th, h);
        tile.getContext("2d", { willReadFrequently: true }).drawImage(canvas, x, y, tile.width, tile.height, 0, 0, tile.width, tile.height);
        /* eslint-disable no-await-in-loop */
        const text = (await tryNative(tile)) || (await tryZbar(tile)) || (await tryZxing(tile));
        /* eslint-enable no-await-in-loop */
        if (text) return text;
      }
    }
  }
  return decodeQr(canvas);
}

/**
 * A File -> a canvas, for decoding. A photo is drawn as it is; a PDF has its
 * first page drawn (see `pdfToCanvas`, and `getPassword` there).
 */
async function imageFromFile(file, { getPassword = null } = {}) {
  if (await isPdf(file)) return pdfToCanvas(file, { getPassword });
  return photoFromFile(file);
}

function photoFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file is not a photo or PDF that can be read."));
    };
    img.src = url;
  });
}

export { decodeQr, decodeQrInPage, preloadDecoders, imageFromFile };

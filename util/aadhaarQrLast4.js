/**
 * THE LAST FOUR DIGITS IN AN AADHAAR SECURE QR - browser only, best effort.
 *
 * The QR's text is one big number; as bytes it is GZip data whose fields are
 * separated by the byte 255, and the reference id (whose first four digits
 * are the Aadhaar's last four) is the second field - the third when the QR
 * starts with a version marker ("V2"). This lets the screen say "type the
 * number ending 1234" before anything is sent. The server checks the QR's
 * signature and these digits itself; nothing here is trusted.
 *
 * Resolves the four digits, or null when they cannot be read here.
 */
async function aadhaarQrLast4(qrText) {
  try {
    if (typeof DecompressionStream === "undefined" || !/^\d{100,}$/.test(String(qrText || ""))) return null;
    let hex = BigInt(qrText).toString(16);
    if (hex.length % 2) hex = `0${hex}`;
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    const fields = [];
    let start = 0;
    for (let i = 0; i < data.length && fields.length < 4; i += 1) {
      if (data[i] === 255) {
        fields.push(String.fromCharCode(...data.slice(start, i)));
        start = i + 1;
      }
    }
    const reference = /^V\d+$/.test(fields[0] || "") ? fields[2] : fields[1];
    const last4 = String(reference || "").slice(0, 4);
    return /^\d{4}$/.test(last4) ? last4 : null;
  } catch (err) {
    return null;
  }
}

export { aadhaarQrLast4 };

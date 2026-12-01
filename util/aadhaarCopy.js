/**
 * THE AADHAAR COPY - the rules the screens share.
 *
 * A photo (JPG, PNG, WEBP) or a PDF, at most 10 MB. The server judges the
 * file by its bytes and refuses anything else; this says so before the
 * upload rather than after it.
 */
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const ALLOWED_TYPES = ACCEPT.split(",");

/** The one sentence saying what is wrong with `file`, or null when it may be uploaded. */
function aadhaarCopyFileError(file) {
  if (!file) return "Upload the Aadhaar copy. It is compulsory.";
  if (file.type && !ALLOWED_TYPES.includes(file.type)) {
    return "Upload a photo (JPG, PNG, WEBP) or a PDF of the Aadhaar card.";
  }
  if (!file.size) return "The file is empty.";
  if (file.size > MAX_BYTES) return "The file is larger than 10 MB.";
  return null;
}

module.exports = { MAX_BYTES, ACCEPT, aadhaarCopyFileError };

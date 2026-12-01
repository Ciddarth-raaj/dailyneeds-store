/**
 * THE AADHAAR COPY - the rules the screens share.
 *
 * A JPG or PNG photo or scan, at most 10 MB. These are only the quick checks
 * this browser can make; the SERVER then checks that the image actually IS
 * an Aadhaar card (a UIDAI-signed QR, or text that reads as one) and refuses
 * anything else with a reason.
 */
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png";
const ALLOWED_TYPES = ACCEPT.split(",");

/** The one sentence saying what is wrong with `file`, or null when it may be uploaded. */
function aadhaarCopyFileError(file) {
  if (!file) return "Upload the Aadhaar copy. It is compulsory.";
  if (file.type && !ALLOWED_TYPES.includes(file.type)) {
    return "Upload a JPG or PNG photo or scan of the Aadhaar card.";
  }
  if (!file.size) return "The file is empty.";
  if (file.size > MAX_BYTES) return "The file is larger than 10 MB.";
  return null;
}

module.exports = { MAX_BYTES, ACCEPT, aadhaarCopyFileError };

import React, { useRef, useState } from "react";
import { Button, Input, Progress, Stack, Text } from "@chakra-ui/react";
import { extractAadhaarNumbers } from "../../util/aadhaarOcr";

/**
 * "Read number from card": OCR the Aadhaar number off a photo of the card's
 * front, so HR does not have to type twelve digits.
 *
 * IT RUNS IN THE BROWSER. The photo is read by tesseract.js on this device
 * and is never sent to our server; only the recognition engine and its
 * English model are downloaded (from a public CDN) the first time.
 *
 * IT ONLY FILLS IN A NUMBER WHOSE CHECK DIGIT IS RIGHT - see
 * `util/aadhaarOcr.js` - and HR still sees it and can correct it before
 * verifying. The server then cross-checks it against the QR or DigiLocker.
 */

/** Grey, and a sensible size: a phone photo is slow to OCR at full size, a crop too small to read. */
function prepare(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const longest = Math.max(img.naturalWidth, img.naturalHeight) || 1;
      const scale = Math.min(2400 / longest, Math.max(1, 1600 / longest));
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.filter = "grayscale(1) contrast(1.4)";
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file is not an image that can be read."));
    };
    img.src = url;
  });
}

function AadhaarNumberOcr({ onNumber, isDisabled = false }) {
  const input = useRef(null);
  const [progress, setProgress] = useState(null); // null | 0..100
  const [message, setMessage] = useState(null); // { tone, text }

  const read = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setMessage(null);
    setProgress(0);
    let worker = null;
    try {
      const canvas = await prepare(file);
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker("eng", 1, {
        logger: (m) => {
          if (m && m.status === "recognizing text" && typeof m.progress === "number") {
            setProgress(Math.round(m.progress * 100));
          }
        },
      });
      const {
        data: { text },
      } = await worker.recognize(canvas);
      const numbers = extractAadhaarNumbers(text);
      if (numbers.length === 0) {
        setMessage({
          tone: "warning",
          text:
            "No valid Aadhaar number could be read. Photograph the FRONT of the card straight on, in good light - or type the number. (A masked Aadhaar, XXXX XXXX 1234, cannot be read.)",
        });
        return;
      }
      onNumber(numbers[0]);
      setMessage({
        tone: "info",
        text:
          numbers.length > 1
            ? "More than one number was found; the first was filled in. Check it against the card."
            : "Read from the card. Check it against the card before continuing.",
      });
    } catch (err) {
      setMessage({ tone: "warning", text: (err && err.message) || "The card could not be read. Type the number instead." });
    } finally {
      setProgress(null);
      if (worker) worker.terminate().catch(() => {});
    }
  };

  return (
    <Stack spacing={1} mt={2}>
      <Button
        size="xs"
        variant="outline"
        alignSelf="flex-start"
        onClick={() => input.current && input.current.click()}
        isLoading={progress !== null}
        loadingText={progress ? `Reading ${progress}%` : "Reading the card"}
        isDisabled={isDisabled}
      >
        Read number from card photo
      </Button>
      <Input ref={input} type="file" accept="image/*" display="none" onChange={read} />
      {progress !== null ? <Progress size="xs" value={progress} colorScheme="purple" /> : null}
      {message ? (
        <Text fontSize="xs" color={message.tone === "warning" ? "orange.600" : "gray.600"}>
          {message.text}
        </Text>
      ) : null}
    </Stack>
  );
}

export default AadhaarNumberOcr;

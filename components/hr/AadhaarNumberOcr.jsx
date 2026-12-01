import React, { useRef, useState } from "react";
import { Button, Input, Progress, Stack, Text } from "@chakra-ui/react";
import { readAadhaarNumbers } from "../../util/aadhaarImageRead";
import { imageFromFile } from "../../util/qrDecode";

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
    try {
      const numbers = await readAadhaarNumbers(await imageFromFile(file), setProgress);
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

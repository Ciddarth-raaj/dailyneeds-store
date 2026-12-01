import React, { useEffect, useRef, useState } from "react";
import { Alert, AlertIcon, Box, Button, Input, Spinner, Stack, Text } from "@chakra-ui/react";

/**
 * Reads the Aadhaar SECURE QR - the large, dense one - from the camera or
 * from a photo, and hands its text to `onDecoded`. It decides nothing: the
 * text goes to the server, which checks UIDAI's signature.
 *
 * ZXing, in TRY_HARDER mode, because the Secure QR is far denser than an
 * ordinary QR and a quick decoder misses it. Loaded only in the browser,
 * only when this opens.
 *
 * The camera is the back one where there is a choice, and it is always
 * released - on a successful read, on Stop, and when the dialog closes.
 */
function AadhaarQrScanner({ onDecoded, isBusy = false }) {
  const video = useRef(null);
  const controls = useRef(null);
  const fileInput = useRef(null);
  const [mode, setMode] = useState("idle"); // idle | camera | reading
  const [error, setError] = useState(null);

  const stop = () => {
    if (controls.current) {
      try {
        controls.current.stop();
      } catch (err) {
        // already stopped
      }
      controls.current = null;
    }
    setMode("idle");
  };

  useEffect(() => stop, []);

  const reader = async () => {
    const [{ BrowserQRCodeReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([
      import("@zxing/browser"),
      import("@zxing/library"),
    ]);
    const hints = new Map();
    hints.set(DecodeHintType.TRY_HARDER, true);
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
    return new BrowserQRCodeReader(hints, { delayBetweenScanAttempts: 150 });
  };

  const done = (text) => {
    stop();
    onDecoded(text);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("This browser cannot use the camera here. Upload a photo of the QR instead.");
      return;
    }
    setMode("camera");
    try {
      const r = await reader();
      controls.current = await r.decodeFromConstraints(
        { video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } },
        video.current,
        (result) => {
          if (result) done(result.getText());
        }
      );
    } catch (err) {
      stop();
      setError(
        err && err.name === "NotAllowedError"
          ? "Camera permission was refused. Allow the camera, or upload a photo of the QR instead."
          : "The camera could not be started. Upload a photo of the QR instead."
      );
    }
  };

  const fromPhoto = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    stop();
    setError(null);
    setMode("reading");
    const url = URL.createObjectURL(file);
    try {
      const r = await reader();
      const result = await r.decodeFromImageUrl(url);
      done(result.getText());
    } catch (err) {
      setMode("idle");
      setError(
        "No Aadhaar QR could be read from that photo. Take it straight on, close enough that the QR fills most of the picture, in good light."
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <Stack spacing={3}>
      {error ? (
        <Alert status="warning" fontSize="sm">
          <AlertIcon />
          {error}
        </Alert>
      ) : null}

      <Box
        display={mode === "camera" ? "block" : "none"}
        borderRadius="md"
        overflow="hidden"
        bg="black"
        position="relative"
      >
        <video ref={video} style={{ width: "100%", maxHeight: 320, objectFit: "cover" }} muted playsInline />
        <Text position="absolute" bottom={2} left={0} right={0} textAlign="center" color="white" fontSize="xs">
          Hold the large QR steady inside the frame
        </Text>
      </Box>

      {mode === "reading" || isBusy ? (
        <Stack direction="row" align="center" spacing={2}>
          <Spinner size="sm" />
          <Text fontSize="sm">{isBusy ? "Checking the QR with UIDAI's signature..." : "Reading the photo..."}</Text>
        </Stack>
      ) : null}

      <Stack direction="row" spacing={3}>
        {mode === "camera" ? (
          <Button size="sm" variant="outline" onClick={stop}>
            Stop camera
          </Button>
        ) : (
          <Button size="sm" colorScheme="purple" onClick={startCamera} isDisabled={isBusy || mode === "reading"}>
            Scan with camera
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={() => fileInput.current && fileInput.current.click()}
          isDisabled={isBusy || mode === "reading"}
        >
          Upload photo of QR
        </Button>
        <Input ref={fileInput} type="file" accept="image/*" display="none" onChange={fromPhoto} />
      </Stack>
      <Text fontSize="xs" color="gray.600">
        Use the LARGE QR code on the Aadhaar letter, e-Aadhaar print-out or PVC card. The small QR on old Aadhaar
        cards is not signed and cannot be used.
      </Text>
    </Stack>
  );
}

export default AadhaarQrScanner;

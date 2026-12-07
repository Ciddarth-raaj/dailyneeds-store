import React, { useEffect, useRef, useState } from "react";
import { Alert, AlertIcon, Box, Button, Input, Spinner, Stack, Text } from "@chakra-ui/react";
import { decodeQr, decodeQrInPage, preloadDecoders, imageFromFile } from "../../util/qrDecode";
import { usePdfPassword } from "./PdfPasswordPrompt";

/**
 * Reads the Aadhaar SECURE QR - the large, dense one - and hands its text to
 * `onDecoded`. It decides nothing: the server checks UIDAI's signature.
 *
 * THREE WAYS IN, most reliable first:
 *
 *   Take photo     the phone's own camera app, full resolution and focused.
 *                  The most reliable by far for a code this dense.
 *   Upload         a photo or scan already taken, or the e-Aadhaar PDF
 *                  (its page is drawn in the browser, password asked for).
 *   Live camera    frames from the camera at the highest resolution it
 *                  offers. Fine on a phone; a laptop webcam often cannot
 *                  resolve the Aadhaar QR at all, and the screen says so.
 *
 * Decoding is `util/qrDecode.js`: the browser's own barcode reader where it
 * has one, then ZBar, then ZXing. The camera is always released - on a read,
 * on Stop, and when the dialog closes.
 */
const FRAME_INTERVAL_MS = 350;

function AadhaarQrScanner({ onDecoded, isBusy = false }) {
  const video = useRef(null);
  const stream = useRef(null);
  const timer = useRef(null);
  const decoding = useRef(false);
  const photoInput = useRef(null);
  const uploadInput = useRef(null);
  const pdfPassword = usePdfPassword();
  const [mode, setMode] = useState("idle"); // idle | camera | reading
  const [resolution, setResolution] = useState(null);
  const [error, setError] = useState(null);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (stream.current) stream.current.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    decoding.current = false;
    setMode("idle");
  };

  useEffect(() => {
    preloadDecoders();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const done = (text) => {
    stop();
    onDecoded(text);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("This browser cannot use the camera here. Use Take photo or Upload photo instead.");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } },
      });
      stream.current = s;
      const track = s.getVideoTracks()[0];
      try {
        // Keep refocusing as the card moves, where the camera allows it.
        await track.applyConstraints({ advanced: [{ focusMode: "continuous" }] });
      } catch (err) {
        // not supported; fine
      }
      video.current.srcObject = s;
      await video.current.play();
      const settings = track.getSettings ? track.getSettings() : {};
      setResolution(settings.width && settings.height ? { w: settings.width, h: settings.height } : null);
      setMode("camera");

      const frame = document.createElement("canvas");
      timer.current = setInterval(async () => {
        const v = video.current;
        if (decoding.current || !v || !v.videoWidth) return;
        decoding.current = true;
        try {
          frame.width = v.videoWidth;
          frame.height = v.videoHeight;
          frame.getContext("2d").drawImage(v, 0, 0);
          const text = await decodeQr(frame, { quick: true });
          if (text && stream.current) done(text);
        } finally {
          decoding.current = false;
        }
      }, FRAME_INTERVAL_MS);
    } catch (err) {
      stop();
      setError(
        err && err.name === "NotAllowedError"
          ? "Camera permission was refused. Allow the camera, or use Take photo / Upload photo instead."
          : "The camera could not be started. Use Take photo or Upload photo instead."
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
    try {
      const image = await imageFromFile(file, { getPassword: pdfPassword.ask });
      const text = image.fromPdf ? await decodeQrInPage(image) : await decodeQr(image);
      if (text) {
        done(text);
        return;
      }
      setMode("idle");
      if (image.fromPdf) {
        setError(
          "No QR could be read from that PDF. Use the e-Aadhaar PDF downloaded from UIDAI, or take a photo of the large QR instead."
        );
        return;
      }
      setError(
        "No QR could be read from that photo. Photograph ONLY the QR, close up, so it fills the whole picture - straight on, in good light, in focus (tap the QR on the screen to focus). A photo of the whole page makes the QR too small to read."
      );
    } catch (err) {
      setMode("idle");
      setError((err && err.message) || "That photo could not be read.");
    }
  };

  const lowRes = mode === "camera" && resolution && Math.min(resolution.w, resolution.h) < 1000;
  const disabled = isBusy || mode === "reading";

  return (
    <Stack spacing={3}>
      {error ? (
        <Alert status="warning" fontSize="sm">
          <AlertIcon />
          {error}
        </Alert>
      ) : null}

      <Box display={mode === "camera" ? "block" : "none"} borderRadius="md" overflow="hidden" bg="black" position="relative">
        <video ref={video} style={{ width: "100%", maxHeight: 320, objectFit: "cover" }} muted playsInline />
        <Box
          position="absolute"
          top="10%"
          left="50%"
          transform="translateX(-50%)"
          h="80%"
          style={{ aspectRatio: "1 / 1" }}
          border="2px solid rgba(255,255,255,0.8)"
          borderRadius="md"
          pointerEvents="none"
        />
        <Text position="absolute" bottom={2} left={0} right={0} textAlign="center" color="white" fontSize="xs">
          Fill the square with the large QR and hold steady
        </Text>
      </Box>

      {lowRes ? (
        <Text fontSize="xs" color="orange.600">
          This camera gives only {resolution.w}x{resolution.h}, which is usually too little for the Aadhaar QR. Use Take
          photo on a phone instead.
        </Text>
      ) : null}

      {mode === "reading" || isBusy ? (
        <Stack direction="row" align="center" spacing={2}>
          <Spinner size="sm" />
          <Text fontSize="sm">{isBusy ? "Checking the QR with UIDAI's signature..." : "Reading the QR in the photo..."}</Text>
        </Stack>
      ) : null}

      <Stack direction={{ base: "column", sm: "row" }} spacing={2}>
        <Button size="sm" colorScheme="purple" onClick={() => photoInput.current && photoInput.current.click()} isDisabled={disabled}>
          Take photo of QR
        </Button>
        <Button size="sm" variant="outline" onClick={() => uploadInput.current && uploadInput.current.click()} isDisabled={disabled}>
          Upload photo / PDF
        </Button>
        {mode === "camera" ? (
          <Button size="sm" variant="ghost" onClick={stop}>
            Stop camera
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={startCamera} isDisabled={disabled}>
            Live camera
          </Button>
        )}
        <Input ref={photoInput} type="file" accept="image/*" capture="environment" display="none" onChange={fromPhoto} />
        <Input ref={uploadInput} type="file" accept="image/*,application/pdf,.pdf" display="none" onChange={fromPhoto} />
      </Stack>
      <Text fontSize="xs" color="gray.600">
        Use the LARGE QR on the Aadhaar letter, e-Aadhaar print-out or PVC card, and photograph only the QR, close up and in
        focus. On a laptop, Take photo opens the file picker - photograph the QR with a phone and upload it. The small QR on
        old Aadhaar cards is not signed and cannot be used. An e-Aadhaar PDF can be uploaded as it is.
      </Text>
      {pdfPassword.prompt}
    </Stack>
  );
}

export default AadhaarQrScanner;

import React, { useEffect, useRef, useState } from "react";
import { Box, Button, Flex, Text } from "@chakra-ui/react";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];

/**
 * Back-camera barcode reader. Uses the phone's own BarcodeDetector (Chrome
 * on Android) and falls back to ZXing where that is missing. Calls
 * onDetected(code) once per start; the parent restarts it for the next pack.
 */
export default function BarcodeScanner({ onDetected }) {
  const videoRef = useRef(null);
  const stopRef = useRef(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const [engine, setEngine] = useState("");

  const stop = () => {
    if (stopRef.current) stopRef.current();
    stopRef.current = null;
    setActive(false);
  };

  useEffect(() => stop, []);

  const found = (code) => {
    stop();
    if (navigator.vibrate) navigator.vibrate(80);
    onDetected(String(code));
  };

  const startNative = async () => {
    // eslint-disable-next-line no-undef
    const supported = await window.BarcodeDetector.getSupportedFormats();
    const formats = FORMATS.filter((f) => supported.includes(f));
    if (!formats.length) return false;
    // eslint-disable-next-line no-undef
    const detector = new window.BarcodeDetector({ formats });
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
      audio: false,
    });
    const video = videoRef.current;
    video.srcObject = stream;
    await video.play();
    let stopped = false;
    let timer = null;
    const tick = async () => {
      if (stopped) return;
      try {
        const codes = await detector.detect(video);
        if (codes.length && codes[0].rawValue) return found(codes[0].rawValue);
      } catch (e) {
        // a frame that cannot be read yet; try the next one
      }
      timer = setTimeout(tick, 150);
    };
    stopRef.current = () => {
      stopped = true;
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    };
    tick();
    setEngine("native");
    return true;
  };

  const startZxing = async () => {
    const { BrowserMultiFormatReader } = await import("@zxing/library");
    const reader = new BrowserMultiFormatReader();
    stopRef.current = () => reader.reset();
    await reader.decodeFromConstraints(
      { video: { facingMode: { ideal: "environment" } }, audio: false },
      videoRef.current,
      (result) => {
        if (result) found(result.getText());
      }
    );
    setEngine("zxing");
  };

  const start = async () => {
    setError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("This browser cannot open the camera. Type the barcode below.");
      return;
    }
    setActive(true);
    try {
      const native = "BarcodeDetector" in window && (await startNative());
      if (!native) await startZxing();
    } catch (e) {
      stop();
      setError(
        e && e.name === "NotAllowedError"
          ? "Camera permission was refused. Allow the camera for this site, or type the barcode below."
          : "Could not start the camera. Type the barcode below."
      );
    }
  };

  return (
    <Box>
      <Box
        position="relative"
        bg="black"
        borderRadius="md"
        overflow="hidden"
        h={active ? "260px" : "0"}
        transition="height 0.2s"
      >
        <video ref={videoRef} muted playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        {active && (
          <Box
            position="absolute"
            left="10%"
            right="10%"
            top="45%"
            h="2px"
            bg="red.400"
            boxShadow="0 0 8px red"
            pointerEvents="none"
          />
        )}
      </Box>
      <Flex gap={2} mt={2} align="center">
        {active ? (
          <Button size="lg" w="100%" onClick={stop}>
            Stop camera
          </Button>
        ) : (
          <Button size="lg" w="100%" colorScheme="purple" onClick={start} leftIcon={<i className="fa-solid fa-barcode" />}>
            Scan barcode
          </Button>
        )}
      </Flex>
      {active && (
        <Text fontSize="xs" color="gray.500" mt={1}>
          Hold the barcode inside the frame, in good light{engine === "zxing" ? " (compatibility reader)" : ""}.
        </Text>
      )}
      {error && (
        <Text fontSize="sm" color="red.500" mt={2}>
          {error}
        </Text>
      )}
    </Box>
  );
}

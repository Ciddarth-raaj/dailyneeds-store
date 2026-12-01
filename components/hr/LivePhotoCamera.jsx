import React, { useEffect, useRef, useState } from "react";
import { Alert, AlertIcon, Box, Button, Image, Stack, Text } from "@chakra-ui/react";
import CustomModal from "../CustomModal";

/**
 * A LIVE PHOTO ONLY - the employee's photo, taken here and now with the
 * device's camera.
 *
 * There is deliberately no file picker anywhere: a photo cannot be uploaded
 * from the gallery or from a file, only captured from the camera's live
 * picture inside this window. Works with a phone's front or back camera
 * (switchable) and a laptop's webcam. The camera is released on capture,
 * on close, and when the window goes away.
 *
 * Hands back a JPEG `File` of the captured frame (`onCapture(file)`); the
 * caller resizes it exactly as before, so what is stored does not change.
 */
function LivePhotoCamera({ isOpen, onClose, onCapture, title = "Take photo" }) {
  const video = useRef(null);
  const stream = useRef(null);
  const [facing, setFacing] = useState("user");
  const [shot, setShot] = useState(null); // { file, url } once captured
  const [error, setError] = useState(null);
  const [starting, setStarting] = useState(false);

  const stop = () => {
    if (stream.current) stream.current.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  };

  const start = async (mode) => {
    stop();
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("This browser cannot use the camera here. Open the app in Chrome or Safari over https.");
      return;
    }
    setStarting(true);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 1280 } },
      });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play();
      }
    } catch (err) {
      setError(
        err && err.name === "NotAllowedError"
          ? "Camera permission was refused. Allow the camera for this site in the browser settings, then try again."
          : "The camera could not be started. Check that this device has a camera and no other app is using it."
      );
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    if (isOpen && !shot) start(facing);
    if (!isOpen) {
      stop();
      setShot(null);
      setError(null);
    }
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, facing, shot]);

  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d");
    // The front camera's preview is mirrored for the person in it; the photo
    // is not, so writing reads the right way round.
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("The photo could not be taken. Try again.");
          return;
        }
        stop();
        const file = new File([blob], "live-photo.jpg", { type: "image/jpeg" });
        setShot({ file, url: URL.createObjectURL(blob) });
      },
      "image/jpeg",
      0.92
    );
  };

  const retake = () => {
    if (shot) URL.revokeObjectURL(shot.url);
    setShot(null);
  };

  const use = () => {
    if (!shot) return;
    const { file, url } = shot;
    URL.revokeObjectURL(url);
    setShot(null);
    onCapture(file);
  };

  const close = () => {
    stop();
    if (shot) URL.revokeObjectURL(shot.url);
    setShot(null);
    onClose();
  };

  const body = (
    <Stack spacing={3}>
      {error ? (
        <Alert status="error" fontSize="sm">
          <AlertIcon />
          {error}
        </Alert>
      ) : null}
      <Box bg="black" borderRadius="md" overflow="hidden" position="relative" minH="240px">
        {shot ? (
          <Image src={shot.url} alt="Captured photo" w="100%" />
        ) : (
          <video
            ref={video}
            muted
            playsInline
            style={{
              width: "100%",
              maxHeight: 420,
              objectFit: "cover",
              transform: facing === "user" ? "scaleX(-1)" : "none",
            }}
          />
        )}
      </Box>
      <Text fontSize="xs" color="gray.600">
        {shot
          ? "Check the photo: the face clear, in good light. Retake if needed."
          : "A live photo only - face the camera, in good light, and press Capture."}
      </Text>
    </Stack>
  );

  const footer = (
    <>
      <Button variant="ghost" size="sm" mr={2} onClick={close}>
        Cancel
      </Button>
      {shot ? (
        <>
          <Button size="sm" variant="outline" mr={2} onClick={retake}>
            Retake
          </Button>
          <Button size="sm" colorScheme="purple" onClick={use}>
            Use photo
          </Button>
        </>
      ) : (
        <>
          <Button
            size="sm"
            variant="outline"
            mr={2}
            onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
            isDisabled={starting}
          >
            Switch camera
          </Button>
          <Button size="sm" colorScheme="purple" onClick={capture} isLoading={starting} isDisabled={Boolean(error)}>
            Capture
          </Button>
        </>
      )}
    </>
  );

  return (
    <CustomModal isOpen={isOpen} onClose={close} title={title} footer={footer} size="md" isCentered>
      {body}
    </CustomModal>
  );
}

export default LivePhotoCamera;

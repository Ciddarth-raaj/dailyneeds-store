import React, { useRef, useState } from "react";
import {
  Button,
  Input,
  Checkbox,
  Text,
  Alert,
  AlertIcon,
  Stack,
  FormControl,
  FormLabel,
  FormHelperText,
  Image,
  Box,
  Spinner,
  SimpleGrid,
} from "@chakra-ui/react";
import CustomModal from "../CustomModal";
import HrHelper from "../../helper/hr";
import { aadhaarOutcome } from "../../util/hrStatus";
import AadhaarQrScanner from "./AadhaarQrScanner";
import { imageFromFile, preloadDecoders } from "../../util/qrDecode";
import { toJpegFile } from "../../util/aadhaarImageRead";
import { formatAadhaar } from "../../util/aadhaarOcr";
import { parseAadhaarText, mergeAadhaarFields } from "../../util/aadhaarOcrFields";
import { aadhaarCopyFileError } from "../../util/aadhaarCopy";

/**
 * AADHAAR IN TWO STEPS - used from Add Employee and from the profile.
 *
 *   1. PHOTO OF THE AADHAAR (the card, or the letter / xerox page; a card's
 *      back side may be added for the address). The server checks it IS an
 *      Aadhaar, and it becomes the employee's Aadhaar copy. The server's OCR
 *      (handed back with that check - none runs on the phone) fills the
 *      Aadhaar number and the name, date of birth, gender, parent and
 *      address. If the photo shows a readable QR too, step 2 is done from it.
 *
 *   2. THE QR (a close-up photo, an upload, or the camera).
 *        reads  -> the server checks UIDAI's signature and that the QR's
 *                  last four match the number. HR confirms the QR's photo is
 *                  the person in front of them. VERIFIED, and the details
 *                  are UIDAI's own.
 *        doesn't -> "QR not readable - continue": the details read off the
 *                  photo are PRE-FILLED for HR to check, and the Aadhaar
 *                  stays PENDING until HR checks the original and approves
 *                  it manually (a separate, permission-gated action).
 *
 * The caller is told which: `onVerified(decision, outcome, { copyFile,
 * copyLast4 })` or `onPending({ copyFile, copyLast4, fields })`. Either way
 * the step-1 photo is the Aadhaar copy, so the "compulsory" rule is met.
 *
 * `employeeId` decides the QR endpoint: absent, the onboarding one; present,
 * the existing-employee one (`verify_employee_aadhaar` + branch scope).
 * DigiLocker is not offered.
 *
 * WHAT NEVER LEAVES THIS COMPONENT: the Aadhaar number is held in local state
 * only long enough to POST it. It is never logged, stored or put in a URL, and
 * it is NOT part of what `onPending` hands back - only the last four digits
 * and the details are.
 */
function AadhaarVerifyModal({ isOpen, onClose, onVerified, onPending, employeeName, employeeId = null }) {
  const [step, setStep] = useState("photo"); // photo -> qr -> qrconfirm -> outcome
  const [aadhaar, setAadhaar] = useState("");
  const [consent, setConsent] = useState(false);
  const [copy, setCopy] = useState(null); // { file, last4 } once the server has accepted it
  const [fields, setFields] = useState(null);
  const [photoQr, setPhotoQr] = useState(null);
  const [reading, setReading] = useState(null);
  const [decision, setDecision] = useState(null);
  const [photoMatches, setPhotoMatches] = useState(false);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // Two ways in for each side: the camera itself, or a photo already taken.
  // `capture` is what makes a phone open its camera; without it (and with a
  // narrow `accept`) Android goes straight to the gallery.
  const frontCamera = useRef(null);
  const frontGallery = useRef(null);
  const backCamera = useRef(null);
  const backGallery = useRef(null);

  const reset = () => {
    setStep("photo");
    setAadhaar("");
    setConsent(false);
    setCopy(null);
    setFields(null);
    setPhotoQr(null);
    setReading(null);
    setDecision(null);
    setPhotoMatches(false);
    setNotice(null);
    setError(null);
    setBusy(false);
  };

  const close = () => {
    reset();
    onClose();
  };

  /** The backend's refusals arrive as `{ code, msg }`; show the message it chose. */
  const failed = (res) => res && res.code && res.code !== 200;

  /** The ONE place the number is put into a request. */
  const numberPayload = (digits = aadhaar) => ({
    aadhaar_number: String(digits).replace(/\s/g, ""),
    consent_given: true,
  });

  const typedDigits = () => aadhaar.replace(/\s/g, "");

  const absorb = (text, qr) => {
    const read = parseAadhaarText(text);
    setFields((prev) => mergeAadhaarFields(prev, read));
    if (read.number) setAadhaar((prev) => (prev.replace(/\s/g, "") ? prev : formatAadhaar(read.number)));
    if (qr) setPhotoQr((prev) => prev || qr);
  };

  /** STEP 1: the photo of the Aadhaar. Kept only if the server says it is one. */
  const readFront = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    preloadDecoders();
    setBusy(true);
    setReading("Checking it is an Aadhaar, and reading the number and details...");
    try {
      let image;
      try {
        image = await imageFromFile(file);
      } catch (err) {
        setError("That photo could not be opened. Take it again with Take photo.");
        return;
      }
      // Whatever the phone gave, the copy is a JPEG of a sensible size.
      const jpeg = await toJpegFile(image, file.name || "aadhaar.jpg");
      const local = aadhaarCopyFileError(jpeg);
      if (local) {
        setError(local);
        return;
      }
      // ONE request does it all: the server checks it is an Aadhaar and
      // hands back what it read (the text, and the QR if it found one), so
      // the phone runs no OCR of its own - that was the slow part.
      const check = await HrHelper.checkAadhaarCopy(jpeg).catch(() => null);
      if (!check || failed(check) || !check.ok) {
        setError((check && check.msg) || "This does not look like an Aadhaar card. Take a clear photo of the Aadhaar.");
        return;
      }
      setCopy({ file: jpeg, last4: check.last4 || null });
      absorb(check.ocr_text || "", check.qr_data || null);
      if (check.qr_data) setNotice("The QR was also read from this photo - it will be checked in the next step.");
    } catch (err) {
      setError((err && err.message) || "The photo could not be read.");
    } finally {
      setReading(null);
      setBusy(false);
    }
  };

  /** Optional: a card's back side, for the address (and, on PVC cards, the QR). */
  const readBack = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setBusy(true);
    setReading("Reading the back side...");
    try {
      const image = await imageFromFile(file);
      const jpeg = await toJpegFile(image, file.name || "aadhaar-back.jpg");
      // Read on the server, like the front. Nothing is stored.
      const check = await HrHelper.checkAadhaarCopy(jpeg).catch(() => null);
      if (!check || failed(check) || !check.ok) {
        setNotice("The back side could not be read. That is fine - check the address on the next step.");
        return;
      }
      absorb(check.ocr_text || "", check.qr_data || null);
      if (check.qr_data) setNotice("The QR was read from the back side - it will be checked in the next step.");
    } catch (err) {
      setError((err && err.message) || "The back side could not be read.");
    } finally {
      setReading(null);
      setBusy(false);
    }
  };

  const verifyQr = async (qrText, digits) => {
    setError(null);
    setBusy(true);
    try {
      const payload = { ...numberPayload(digits), qr_data: qrText };
      const res = employeeId
        ? await HrHelper.verifyAadhaarQrForEmployee(employeeId, payload)
        : await HrHelper.verifyAadhaarQr(payload);
      if (failed(res)) {
        setError(res.msg || "The Aadhaar QR could not be verified.");
        setStep("qr");
        return;
      }
      setDecision(res);
      setPhotoMatches(false);
      setStep("qrconfirm");
      // The number has done its job; drop it rather than leaving it in state.
      setAadhaar("");
    } catch (err) {
      setError("Could not reach the server. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  /** From step 1 to step 2 - or straight to the check, when the photo held the QR. */
  const next = () => {
    setError(null);
    if (!consent) {
      setError("The employee's consent is required before an Aadhaar can be recorded.");
      return;
    }
    if (!copy) {
      setError("Take the photo of the Aadhaar first.");
      return;
    }
    if (!/^\d{12}$/.test(typedDigits())) {
      setError("The 12-digit Aadhaar number could not be read. Type it from the Aadhaar.");
      return;
    }
    if (copy.last4 && typedDigits().slice(-4) !== String(copy.last4)) {
      setError(`The number ends ${typedDigits().slice(-4)}, but the Aadhaar photo shows one ending ${copy.last4}. Check the number.`);
      return;
    }
    setNotice(null);
    if (photoQr) {
      verifyQr(photoQr);
      return;
    }
    setStep("qr");
  };

  /** The QR could not be read: carry on with the photo's details, Pending until HR approves. */
  const continueWithoutQr = () => {
    const f = fields || {};
    const pending = {
      copyFile: copy && copy.file,
      copyLast4: copy && copy.last4,
      fields: {
        name: f.name || null,
        dob: f.dob || null,
        gender: f.gender || null,
        address: f.address || null,
        care_of: f.care_of || null,
      },
    };
    reset();
    if (onPending) onPending(pending);
  };

  const outcome = aadhaarOutcome(decision);
  const f = fields || {};
  const detail = (label, value) =>
    value ? (
      <Text fontSize="xs">
        <Text as="span" color="gray.500">
          {label}:{" "}
        </Text>
        {value}
      </Text>
    ) : null;

  const body = (
    <Stack spacing={4}>
      {error ? (
        <Alert status="error" fontSize="sm">
          <AlertIcon />
          {error}
        </Alert>
      ) : null}
      {notice ? (
        <Alert status="info" fontSize="sm">
          <AlertIcon />
          {notice}
        </Alert>
      ) : null}

      {step === "photo" ? (
        <>
          <Checkbox isChecked={consent} onChange={(e) => setConsent(e.target.checked)}>
            <Text fontSize="sm">
              {employeeName ? `${employeeName} has` : "The employee has"} consented to this Aadhaar being recorded and
              verified for employment.
            </Text>
          </Checkbox>

          <Box borderWidth="1px" borderRadius="md" p={3}>
            <Text fontSize="sm" fontWeight="semibold">
              Step 1 - Photo of the Aadhaar
            </Text>
            <Text fontSize="xs" color="gray.600" mb={2}>
              The card&apos;s front, or the whole Aadhaar letter / xerox page - straight on, in good light. It is checked
              to be an Aadhaar and kept as the Aadhaar copy.
            </Text>
            <Stack direction={{ base: "column", sm: "row" }} spacing={2}>
              <Button
                size="sm"
                colorScheme="purple"
                onClick={() => frontCamera.current && frontCamera.current.click()}
                isDisabled={busy}
              >
                {copy ? "Retake photo" : "Take photo"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => frontGallery.current && frontGallery.current.click()}
                isDisabled={busy}
              >
                Choose from gallery
              </Button>
            </Stack>
            {copy ? (
              <Stack direction={{ base: "column", sm: "row" }} spacing={2} mt={2}>
                <Text fontSize="xs" color="gray.600" alignSelf="center">
                  Card back side (optional, for the address):
                </Text>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => backCamera.current && backCamera.current.click()}
                  isDisabled={busy}
                >
                  Take photo
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => backGallery.current && backGallery.current.click()}
                  isDisabled={busy}
                >
                  From gallery
                </Button>
              </Stack>
            ) : null}
            <Input ref={frontCamera} type="file" accept="image/*" capture="environment" display="none" onChange={readFront} />
            <Input ref={frontGallery} type="file" accept="image/*" display="none" onChange={readFront} />
            <Input ref={backCamera} type="file" accept="image/*" capture="environment" display="none" onChange={readBack} />
            <Input ref={backGallery} type="file" accept="image/*" display="none" onChange={readBack} />
            {reading ? (
              <Stack direction="row" align="center" spacing={2} mt={2}>
                <Spinner size="xs" />
                <Text fontSize="xs">{reading}</Text>
              </Stack>
            ) : null}
            {copy ? (
              <Text fontSize="xs" color="green.700" mt={2}>
                Aadhaar copy accepted{copy.last4 ? ` (ending ${copy.last4})` : ""}.
              </Text>
            ) : null}
          </Box>

          {copy ? (
            <>
              <FormControl>
                <FormLabel fontSize="sm">Aadhaar number</FormLabel>
                <Input
                  value={aadhaar}
                  onChange={(e) => setAadhaar(e.target.value)}
                  placeholder="12 digits"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={14}
                />
                <FormHelperText>
                  Read from the photo - check it against the Aadhaar, or type it. It is encrypted and never shown again.
                </FormHelperText>
              </FormControl>
              {f.name || f.dob || f.gender || f.address ? (
                <Box bg="gray.50" borderRadius="md" p={2}>
                  <Text fontSize="xs" fontWeight="semibold" mb={1}>
                    Read from the photo (used only if the QR cannot be read)
                  </Text>
                  <SimpleGrid columns={1} spacing={0}>
                    {detail("Name", f.name)}
                    {detail("Date of birth", f.dob ? f.dob.split("-").reverse().join("/") : null)}
                    {detail("Gender", f.gender)}
                    {detail(f.care_of ? `${f.care_of.relation}/O` : "Parent", f.care_of && f.care_of.name)}
                    {detail("Address", f.address)}
                  </SimpleGrid>
                </Box>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      {step === "qr" ? (
        <>
          <Text fontSize="sm" fontWeight="semibold">
            Step 2 - Scan the QR
          </Text>
          <AadhaarQrScanner onDecoded={(qr) => verifyQr(qr)} isBusy={busy} />
          <Text fontSize="xs" color="gray.600">
            If the QR cannot be read, continue without it: the details read from the photo are filled in for you to
            check, and the Aadhaar stays Pending until HR checks the original and approves it.
          </Text>
        </>
      ) : null}

      {step === "qrconfirm" && decision ? (
        <Stack spacing={3}>
          <Alert status="success" fontSize="sm">
            <AlertIcon />
            Genuine Aadhaar QR - signed by UIDAI, ending {decision.aadhaar_last4}.
          </Alert>
          <Stack direction="row" spacing={4} align="flex-start">
            <Box flexShrink={0} borderWidth="1px" borderRadius="md" overflow="hidden" w="96px" minH="120px" bg="gray.50">
              {decision.qr_photo ? (
                <Image src={decision.qr_photo} alt="Photo from the Aadhaar QR" w="96px" />
              ) : (
                <Text fontSize="xs" p={2} color="gray.500">
                  The photo in this QR could not be shown.
                </Text>
              )}
            </Box>
            <Stack spacing={1} fontSize="sm">
              {(decision.verified_demographics || {}).name ? (
                <Text>
                  <strong>{decision.verified_demographics.name}</strong>
                </Text>
              ) : null}
              {(decision.verified_demographics || {}).date_of_birth ? (
                <Text>DOB: {decision.verified_demographics.date_of_birth.split("-").reverse().join("/")}</Text>
              ) : null}
              {(decision.verified_demographics || {}).gender ? (
                <Text>Gender: {decision.verified_demographics.gender}</Text>
              ) : null}
            </Stack>
          </Stack>
          <Checkbox isChecked={photoMatches} onChange={(e) => setPhotoMatches(e.target.checked)}>
            <Text fontSize="sm">
              I have checked: the photo is {employeeName || "the employee"}, the person in front of me.
            </Text>
          </Checkbox>
          <Text fontSize="xs" color="gray.600">
            The QR proves the card is genuine, not who is holding it. If the photo is not this person, cancel.
          </Text>
        </Stack>
      ) : null}

      {step === "outcome" && outcome ? (
        <Alert
          status={outcome.tone === "success" ? "success" : outcome.tone === "warning" ? "warning" : "error"}
          flexDirection="column"
          alignItems="flex-start"
          fontSize="sm"
        >
          <Stack spacing={1}>
            <Text fontWeight="bold">
              <AlertIcon />
              {outcome.title}
            </Text>
            <Text>{outcome.detail}</Text>
            {decision && decision.aadhaar_last4 ? (
              <Text color="gray.600">Aadhaar ending {decision.aadhaar_last4}</Text>
            ) : null}
          </Stack>
        </Alert>
      ) : null}
    </Stack>
  );

  const footer = (
    <>
      <Button variant="ghost" mr={3} onClick={close} size="sm">
        Cancel
      </Button>
      {step === "photo" ? (
        <Button colorScheme="purple" size="sm" isLoading={busy} onClick={next} isDisabled={!copy}>
          {photoQr ? "Verify with the QR in the photo" : "Next: scan the QR"}
        </Button>
      ) : null}
      {step === "qr" ? (
        <>
          <Button variant="ghost" size="sm" mr={2} onClick={() => setStep("photo")} isDisabled={busy}>
            Back
          </Button>
          <Button colorScheme="purple" variant="outline" size="sm" onClick={continueWithoutQr} isDisabled={busy}>
            QR not readable - continue
          </Button>
        </>
      ) : null}
      {step === "qrconfirm" ? (
        <Button colorScheme="purple" size="sm" isDisabled={!photoMatches} onClick={() => setStep("outcome")}>
          Photo matches - continue
        </Button>
      ) : null}
      {step === "outcome" ? (
        <Button
          colorScheme="purple"
          size="sm"
          onClick={() => {
            const d = decision;
            const extra = { copyFile: copy && copy.file, copyLast4: copy && copy.last4 };
            reset();
            onVerified(d, outcome, extra);
          }}
        >
          {outcome ? outcome.cta : "Continue"}
        </Button>
      ) : null}
    </>
  );

  return (
    <CustomModal isOpen={isOpen} onClose={close} title="Aadhaar" footer={footer} size="md" isCentered>
      {body}
    </CustomModal>
  );
}

export default AadhaarVerifyModal;

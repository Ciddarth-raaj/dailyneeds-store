import React, { useState } from "react";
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
} from "@chakra-ui/react";
import CustomModal from "../CustomModal";
import HrHelper from "../../helper/hr";
import { aadhaarOutcome } from "../../util/hrStatus";
import AadhaarQrScanner from "./AadhaarQrScanner";
import AadhaarNumberOcr from "./AadhaarNumberOcr";
import { decodeQr, imageFromFile, preloadDecoders } from "../../util/qrDecode";
import { readAadhaarNumbers } from "../../util/aadhaarImageRead";
import { formatAadhaar } from "../../util/aadhaarOcr";

/**
 * Aadhaar verification BY THE UIDAI SECURE QR, used from two places:
 *
 *   Add Employee     verify first, then create with the verification attached
 *   Employee profile verify later, then attach to the existing employee_id
 *
 * The two differ only in what happens after a successful verification, so the
 * caller supplies `onVerified(decision)` and this component stays the same.
 * DigiLocker was removed from this screen at the business's request; the QR
 * is checked on our own server against UIDAI's public keys, at no charge.
 *
 *   enter      HR records consent and the Aadhaar number (typed, or read off
 *              the card by OCR)
 *   xerox      ONE close-up photo of the Aadhaar xerox - what usually
 *              arrives. The QR (and the number, if it is in the photo) are
 *              read in the browser, then it goes the QR way below. A QR too
 *              faded to read is said plainly: the xerox can still be
 *              uploaded as the Aadhaar copy.
 *   qr         the large Secure QR from the camera or a photo
 *   qrconfirm  the server has checked UIDAI's signature and that the QR's
 *              last four match the number; HR is shown the QR's photo and
 *              must confirm it is the person in front of them - the QR proves
 *              the card is genuine, not who is holding it
 *   outcome    create / rejoin / already employed
 *
 * `employeeId` decides the endpoint: absent, the onboarding one
 * (`employee_create` + `edit_employee_sensitive`, since the body carries an
 * Aadhaar number); present, the existing-employee one
 * (`verify_employee_aadhaar` + branch scope, PENDING Aadhaars only).
 *
 * WHAT NEVER LEAVES THIS COMPONENT: the Aadhaar number is held in local state
 * only long enough to POST it. It is never logged, stored or put in a URL, and
 * the backend never sends it back - only the last four digits and a decision.
 */
function AadhaarVerifyModal({ isOpen, onClose, onVerified, employeeName, employeeId = null }) {
  const [step, setStep] = useState("enter"); // enter -> (xerox | qr) -> qrconfirm -> outcome
  const [photoMatches, setPhotoMatches] = useState(false);
  const [aadhaar, setAadhaar] = useState("");
  const [consent, setConsent] = useState(false);
  const [decision, setDecision] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const reset = () => {
    setStep("enter");
    setAadhaar("");
    setConsent(false);
    setDecision(null);
    setNotice(null);
    setError(null);
    setBusy(false);
    setPhotoMatches(false);
    setPendingQr(null);
    setXeroxStatus(null);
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

  /** Number and consent first, whichever way the Aadhaar is then verified. */
  const startQr = () => {
    setError(null);
    if (!consent) {
      setError("The employee's consent is required before an Aadhaar can be verified.");
      return;
    }
    if (!/^\d{12}$/.test(aadhaar.replace(/\s/g, ""))) {
      setError("Enter the 12-digit Aadhaar number first.");
      return;
    }
    setStep("qr");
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

  const [xeroxStatus, setXeroxStatus] = useState(null);
  const [pendingQr, setPendingQr] = useState(null);
  const xeroxInput = React.useRef(null);

  /**
   * VERIFY FROM THE AADHAAR XEROX: one image -> the number (OCR) and the QR,
   * read together, then the ordinary QR verification. A number HR has
   * already typed is used as it is; otherwise the one read off the xerox.
   */
  const verifyFromXerox = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    setPendingQr(null);
    if (!consent) {
      setError("The employee's consent is required before an Aadhaar can be verified.");
      return;
    }
    setBusy(true);
    try {
      setXeroxStatus("Reading the QR and the number on the xerox...");
      const image = await imageFromFile(file);
      const typed = aadhaar.replace(/\s/g, "");
      const [qrText, numbers] = await Promise.all([
        decodeQr(image),
        /^\d{12}$/.test(typed) ? Promise.resolve([typed]) : readAadhaarNumbers(image),
      ]);
      const digits = numbers[0] || null;
      if (digits && !typed) setAadhaar(formatAadhaar(digits));
      if (!qrText) {
        setError(
          "The QR on this xerox could not be read. Take the photo CLOSE UP, so the QR fills the whole picture - a photo of the whole page makes it too small. " +
            "If it still cannot be read, upload the xerox as the Aadhaar copy instead - that also meets the requirement."
        );
        return;
      }
      if (!digits) {
        setPendingQr(qrText);
        setNotice("The QR was read, but not the 12-digit number. Type the number above, then click Verify with this QR.");
        return;
      }
      setXeroxStatus("Checking the QR with UIDAI's signature...");
      setBusy(false);
      await verifyQr(qrText, digits);
    } catch (err) {
      setError((err && err.message) || "The xerox could not be read.");
    } finally {
      setXeroxStatus(null);
      setBusy(false);
    }
  };

  const outcome = aadhaarOutcome(decision);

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

      {step === "enter" ? (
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
            <AadhaarNumberOcr onNumber={(digits) => setAadhaar(formatAadhaar(digits))} isDisabled={busy} />
            <FormHelperText>
              It is then checked against the large QR on their Aadhaar. The number is encrypted and never
              shown again - only the last four digits.
            </FormHelperText>
          </FormControl>
          <Checkbox isChecked={consent} onChange={(e) => setConsent(e.target.checked)}>
            <Text fontSize="sm">
              {employeeName ? `${employeeName} has` : "The employee has"} consented to this Aadhaar
              being verified for employment onboarding.
            </Text>
          </Checkbox>
          <Box borderWidth="1px" borderRadius="md" p={3} bg="purple.50">
            <Text fontSize="sm" fontWeight="semibold">
              Have the Aadhaar xerox?
            </Text>
            <Text fontSize="xs" color="gray.600" mb={2}>
              Take or upload one clear photo of the xerox, close enough that the QR fills most of the picture. The
              QR (and the number, if it is in the photo) are read on this device, and the QR is checked with UIDAI.
            </Text>
            <Button
              size="sm"
              colorScheme="purple"
              onClick={() => {
                preloadDecoders();
                if (xeroxInput.current) xeroxInput.current.click();
              }}
              isLoading={busy && Boolean(xeroxStatus)}
              loadingText="Reading the xerox"
            >
              Verify from Aadhaar xerox
            </Button>
            <Input ref={xeroxInput} type="file" accept="image/*" display="none" onChange={verifyFromXerox} />
            {xeroxStatus ? (
              <Text fontSize="xs" color="gray.600" mt={2}>
                {xeroxStatus}
              </Text>
            ) : null}
          </Box>
        </>
      ) : null}

      {step === "qr" ? (
        <AadhaarQrScanner onDecoded={verifyQr} isBusy={busy} />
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
      {step === "enter" && pendingQr ? (
        <Button
          colorScheme="purple"
          size="sm"
          mr={2}
          isLoading={busy}
          onClick={() => {
            if (!/^\d{12}$/.test(aadhaar.replace(/\s/g, ""))) {
              setError("Enter the 12-digit Aadhaar number first.");
              return;
            }
            verifyQr(pendingQr);
          }}
        >
          Verify with this QR
        </Button>
      ) : null}
      {step === "enter" ? (
        <>
          <Button colorScheme="purple" variant="outline" size="sm" onClick={startQr}>
            Scan Aadhaar QR
          </Button>
        </>
      ) : null}
      {step === "qrconfirm" ? (
        <Button
          colorScheme="purple"
          size="sm"
          isDisabled={!photoMatches}
          onClick={() => setStep("outcome")}
        >
          Photo matches - continue
        </Button>
      ) : null}
      {step === "outcome" ? (
        <Button
          colorScheme="purple"
          size="sm"
          onClick={() => {
            const d = decision;
            reset();
            onVerified(d, outcome);
          }}
        >
          {outcome ? outcome.cta : "Continue"}
        </Button>
      ) : null}
    </>
  );

  return (
    <CustomModal isOpen={isOpen} onClose={close} title="Verify Aadhaar" footer={footer} size="md" isCentered>
      {body}
    </CustomModal>
  );
}

export default AadhaarVerifyModal;

import React, { useEffect, useState } from "react";
import { Alert, AlertIcon, Button, Checkbox, FormControl, FormHelperText, FormLabel, Input, Stack, Text } from "@chakra-ui/react";
import CustomModal from "../CustomModal";
import HrHelper from "../../helper/hr";

/**
 * HR'S MANUAL APPROVAL OF A PENDING AADHAAR - for when its QR could not be
 * read (a faded xerox).
 *
 * HR opens the Aadhaar copy on file, checks the ORIGINAL Aadhaar against the
 * employee, enters the number, and approves. The server insists on all of
 * it: `approve_aadhaar_manually`, the branch scope, a PENDING Aadhaar, an
 * Aadhaar copy on file whose last four match the number, and the explicit
 * "original checked" statement. The employee then reads Verified - approved
 * manually, by whom and when - and never as verified by the QR.
 *
 * The number is held here only long enough to POST it, as everywhere else.
 */
function AadhaarManualApproveModal({ isOpen, onClose, onApproved, employeeId, employeeName, canViewCopy }) {
  const [copy, setCopy] = useState(null);
  const [number, setNumber] = useState("");
  const [originalChecked, setOriginalChecked] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen || !employeeId) return;
    setCopy(null);
    HrHelper.getAadhaarCopy(employeeId)
      .then((res) => setCopy(res && (!res.code || res.code === 200) ? res : { on_file: false }))
      .catch(() => setCopy({ on_file: false }));
  }, [isOpen, employeeId]);

  const close = () => {
    setNumber("");
    setOriginalChecked(false);
    setConsent(false);
    setError(null);
    onClose();
  };

  const viewCopy = async () => {
    const win = window.open("", "_blank");
    try {
      const res = await HrHelper.getAadhaarCopyUrl(employeeId);
      if (res && res.url && win) {
        win.opener = null;
        win.location.href = res.url;
      } else {
        if (win) win.close();
        setError((res && res.msg) || "The Aadhaar copy could not be opened.");
      }
    } catch (err) {
      if (win) win.close();
      setError("Could not reach the server.");
    }
  };

  const approve = async () => {
    setError(null);
    const digits = number.replace(/\s/g, "");
    if (!/^\d{12}$/.test(digits)) {
      setError("Enter the 12-digit Aadhaar number from the original.");
      return;
    }
    if (copy && copy.aadhaar_last4 && digits.slice(-4) !== String(copy.aadhaar_last4)) {
      setError(`The Aadhaar copy on file ends ${copy.aadhaar_last4}, but this number ends ${digits.slice(-4)}.`);
      return;
    }
    if (!originalChecked || !consent) {
      setError("Tick both boxes to approve.");
      return;
    }
    setBusy(true);
    try {
      const res = await HrHelper.approveAadhaarManually(employeeId, {
        aadhaar_number: digits,
        consent_given: true,
        original_checked: true,
      });
      if (!res || (res.code && res.code !== 200)) {
        setError((res && res.msg) || "The Aadhaar could not be approved.");
        return;
      }
      setNumber("");
      onApproved(res);
    } catch (err) {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const onFile = copy && copy.on_file;

  const body = (
    <Stack spacing={4} fontSize="sm">
      {error ? (
        <Alert status="error" fontSize="sm">
          <AlertIcon />
          {error}
        </Alert>
      ) : null}
      <Text>
        The QR on {employeeName ? `${employeeName}'s` : "this"} Aadhaar could not be read. Check the ORIGINAL Aadhaar
        against the employee and the copy on file, then approve it. It will show as approved manually by you.
      </Text>
      {copy === null ? (
        <Text color="gray.500">Checking the Aadhaar copy...</Text>
      ) : onFile ? (
        <Stack direction="row" align="center" spacing={3}>
          <Text>
            Aadhaar copy on file{copy.aadhaar_last4 ? `, ending ${copy.aadhaar_last4}` : ""}.
          </Text>
          {canViewCopy ? (
            <Button size="xs" variant="outline" onClick={viewCopy}>
              View copy
            </Button>
          ) : null}
        </Stack>
      ) : (
        <Alert status="warning" fontSize="sm">
          <AlertIcon />
          No Aadhaar copy is on file. Upload it first (Aadhaar Copy section) - approval is checked against it.
        </Alert>
      )}
      <FormControl>
        <FormLabel fontSize="sm">Aadhaar number (from the original)</FormLabel>
        <Input
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder="12 digits"
          inputMode="numeric"
          autoComplete="off"
          maxLength={14}
        />
        <FormHelperText>Encrypted and never shown again - only the last four digits.</FormHelperText>
      </FormControl>
      <Checkbox isChecked={originalChecked} onChange={(e) => setOriginalChecked(e.target.checked)}>
        <Text fontSize="sm">
          I have seen the ORIGINAL Aadhaar. Its photo, name and number match this employee and the copy on file.
        </Text>
      </Checkbox>
      <Checkbox isChecked={consent} onChange={(e) => setConsent(e.target.checked)}>
        <Text fontSize="sm">The employee has consented to this Aadhaar being recorded for employment.</Text>
      </Checkbox>
    </Stack>
  );

  const footer = (
    <>
      <Button variant="ghost" size="sm" mr={3} onClick={close}>
        Cancel
      </Button>
      <Button colorScheme="purple" size="sm" isLoading={busy} onClick={approve} isDisabled={!onFile}>
        Approve Aadhaar
      </Button>
    </>
  );

  return (
    <CustomModal isOpen={isOpen} onClose={close} title="Approve Aadhaar manually" footer={footer} size="md" isCentered>
      {body}
    </CustomModal>
  );
}

export default AadhaarManualApproveModal;

import React, { useEffect, useRef, useState } from "react";
import { Badge, Box, Button, Input, Spinner, Stack, Text } from "@chakra-ui/react";
import HrHelper from "../../../helper/hr";
import { ACCEPT, aadhaarCopyFileError } from "../../../util/aadhaarCopy";
import { displayDate } from "../../../util/displayDate";

/**
 * THE AADHAAR COPY - a scan or photo of the Aadhaar card. A row INSIDE the
 * Aadhaar card on the profile (`AadhaarSection`), not a card of its own.
 *
 * AADHAAR IS COMPULSORY IN ANY ONE OF THREE WAYS: verified by QR scan,
 * verified through DigiLocker, or this copy. So a missing copy is shown in
 * red only when the Aadhaar is NOT verified; once it is, the copy is
 * optional. Whether one is on file is shown to anyone who can see the
 * employee. Uploading needs
 * the right to edit the employee. OPENING the copy needs
 * view_employee_sensitive: the file is private, and "View copy" asks the
 * server for a link that stops working after five minutes, so no permanent
 * URL to the scan ever exists on this page or in the browser's history.
 */
function AadhaarCopySection({ employeeId, canUpload, canView, toast, aadhaarVerified = false, version = 0 }) {
  const [state, setState] = useState("loading"); // loading | ok | denied | error
  const [copy, setCopy] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const input = useRef(null);

  const load = async () => {
    setState("loading");
    try {
      const res = await HrHelper.getAadhaarCopy(employeeId);
      if (res && res.code && res.code !== 200) {
        setState(res.code === 403 ? "denied" : "error");
        return;
      }
      setCopy(res);
      setState("ok");
    } catch (err) {
      const code = err && err.response && err.response.status;
      setState(code === 403 ? "denied" : "error");
    }
  };

  useEffect(() => {
    if (employeeId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId, version]);

  const upload = async (event) => {
    const file = event.target.files && event.target.files[0];
    // Cleared so choosing the SAME file again still fires a change.
    event.target.value = "";
    const problem = aadhaarCopyFileError(file);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      const res = await HrHelper.uploadAadhaarCopy(employeeId, file);
      if (!res || (res.code && res.code !== 200)) {
        setError((res && res.msg) || "The Aadhaar copy could not be uploaded.");
        return;
      }
      setCopy(res);
      setState("ok");
      if (toast) toast({ title: "Aadhaar copy uploaded", status: "success", duration: 3000 });
    } catch (err) {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const view = async () => {
    // Opened synchronously so a popup blocker does not eat it, then pointed
    // at the signed link once the server has issued one.
    const win = window.open("", "_blank");
    try {
      const res = await HrHelper.getAadhaarCopyUrl(employeeId);
      if (!res || !res.url) {
        if (win) win.close();
        setError((res && res.msg) || "The Aadhaar copy could not be opened.");
        return;
      }
      if (win) {
        win.opener = null;
        win.location.href = res.url;
      } else {
        window.location.href = res.url;
      }
    } catch (err) {
      if (win) win.close();
      setError("Could not reach the server.");
    }
  };

  const onFile = state === "ok" && copy && copy.on_file;
  const badge =
    state !== "ok" ? null : onFile ? (
      <Badge colorScheme="green">On file</Badge>
    ) : aadhaarVerified ? (
      <Badge colorScheme="gray">Optional</Badge>
    ) : (
      <Badge colorScheme="red">Missing</Badge>
    );

  return (
    <Box borderTopWidth="1px" pt={3}>
      <Stack direction={{ base: "column", md: "row" }} spacing={3} align={{ base: "flex-start", md: "center" }}>
        <Stack direction="row" spacing={2} align="center" minW="180px">
          <Text fontSize="sm" fontWeight="semibold">
            Aadhaar copy
          </Text>
          {badge}
        </Stack>
        <Box flex="1" fontSize="sm">
          {state === "loading" ? (
            <Spinner size="sm" />
          ) : state === "denied" ? (
            <Text color="gray.600">Not available with your access.</Text>
          ) : state === "error" ? (
            <Text color="orange.600">The Aadhaar copy status could not be loaded.</Text>
          ) : onFile ? (
            <Text>
              Uploaded on <strong>{displayDate(String(copy.uploaded_at || "").slice(0, 10))}</strong>
              {copy.aadhaar_last4 ? `, ending ${copy.aadhaar_last4}` : ""}.
            </Text>
          ) : aadhaarVerified ? (
            <Text color="gray.600">Not uploaded - not required, the Aadhaar is verified.</Text>
          ) : (
            <Text color="red.600" fontWeight="semibold">
              Missing. Use Verify now (photo of the Aadhaar, then its QR), or upload a photo of the Aadhaar.
            </Text>
          )}
          {error ? (
            <Text color="red.600" fontSize="xs" mt={1}>
              {error}
            </Text>
          ) : null}
        </Box>
        <Stack direction="row" spacing={2}>
          {onFile && canView ? (
            <Button size="sm" variant="outline" onClick={view}>
              View copy
            </Button>
          ) : null}
          {canUpload && state === "ok" ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                isLoading={busy}
                loadingText="Checking"
                onClick={() => input.current && input.current.click()}
              >
                {onFile ? "Replace copy" : "Upload copy"}
              </Button>
              <Input ref={input} type="file" accept={ACCEPT} display="none" onChange={upload} />
            </>
          ) : null}
        </Stack>
      </Stack>
    </Box>
  );
}

export default AadhaarCopySection;

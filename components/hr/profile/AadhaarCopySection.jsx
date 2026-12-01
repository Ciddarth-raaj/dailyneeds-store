import React, { useEffect, useRef, useState } from "react";
import { Alert, AlertIcon, Badge, Button, Input, Spinner, Stack, Text } from "@chakra-ui/react";
import { SectionCard } from "./SectionCard";
import HrHelper from "../../../helper/hr";
import { ACCEPT, aadhaarCopyFileError } from "../../../util/aadhaarCopy";
import { displayDate } from "../../../util/displayDate";

/**
 * THE AADHAAR COPY - a scan or photo of the Aadhaar card.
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
    <SectionCard
      title="Aadhaar Copy"
      subtitle="A scan or photo of the Aadhaar card. Compulsory unless the Aadhaar is verified by its QR."
      badge={badge}
    >
      <Stack spacing={3} fontSize="sm">
        {state === "loading" ? (
          <Spinner size="sm" />
        ) : state === "denied" ? (
          <Text color="gray.600">Aadhaar copy status is not available with your access.</Text>
        ) : state === "error" ? (
          <Alert status="warning" fontSize="sm">
            <AlertIcon />
            The Aadhaar copy status could not be loaded.
          </Alert>
        ) : onFile ? (
          <Text>
            Uploaded on <strong>{displayDate(String(copy.uploaded_at || "").slice(0, 10))}</strong>.
          </Text>
        ) : aadhaarVerified ? (
          <Text color="gray.600">Not uploaded. Not required - the Aadhaar is verified.</Text>
        ) : (
          <Alert status="error" fontSize="sm">
            <AlertIcon />
            Aadhaar is not verified and no copy is on file. One is compulsory - verify the Aadhaar by its QR
            (Verify now), or upload a JPG or PNG photo of the Aadhaar card.
          </Alert>
        )}

        {error ? (
          <Text color="red.600" fontSize="xs">
            {error}
          </Text>
        ) : null}

        <Stack direction="row" spacing={3}>
          {onFile && canView ? (
            <Button size="sm" variant="outline" onClick={view}>
              View copy
            </Button>
          ) : null}
          {canUpload && state === "ok" ? (
            <>
              <Button size="sm" colorScheme={onFile || aadhaarVerified ? "gray" : "purple"} isLoading={busy} loadingText="Checking" onClick={() => input.current && input.current.click()}>
                {onFile ? "Replace copy" : "Upload Aadhaar copy"}
              </Button>
              <Input ref={input} type="file" accept={ACCEPT} display="none" onChange={upload} />
            </>
          ) : null}
        </Stack>
        {canUpload && state === "ok" ? (
          <Text fontSize="xs" color="gray.500">
            A JPG or PNG photo or scan of the Aadhaar card, up to 10 MB. It is checked to be an Aadhaar card before it is
            accepted, and stored privately; only people allowed to see sensitive details can open it.
          </Text>
        ) : null}
      </Stack>
    </SectionCard>
  );
}

export default AadhaarCopySection;

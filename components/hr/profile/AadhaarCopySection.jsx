import React, { useEffect, useState } from "react";
import { Badge, Box, Button, Spinner, Stack, Text } from "@chakra-ui/react";
import HrHelper from "../../../helper/hr";
import { displayDate } from "../../../util/displayDate";
import openAadhaarCopy from "../../../util/openAadhaarCopy";

/**
 * THE AADHAAR COPY - a row INSIDE the Aadhaar card on the profile
 * (`AadhaarSection`), showing whether a copy is on file.
 *
 * READ-ONLY. The copy is the photo taken in step 1 of "Verify now", so there
 * is one place to add it, not two: no separate upload here. Missing is red
 * only when the Aadhaar is NOT verified - once it is, the copy is optional.
 *
 * "View copy" needs view_employee_sensitive. The image is fetched through the
 * API from the database and shown in a new tab; no link to it exists.
 */
function AadhaarCopySection({ employeeId, canView, aadhaarVerified = false, version = 0 }) {
  const [state, setState] = useState("loading"); // loading | ok | denied | error
  const [copy, setCopy] = useState(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!employeeId) return undefined;
    let cancelled = false;
    setState("loading");
    HrHelper.getAadhaarCopy(employeeId)
      .then((res) => {
        if (cancelled) return;
        if (res && res.code && res.code !== 200) {
          setState(res.code === 403 ? "denied" : "error");
          return;
        }
        setCopy(res);
        setState("ok");
      })
      .catch((err) => {
        if (cancelled) return;
        const code = err && err.response && err.response.status;
        setState(code === 403 ? "denied" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [employeeId, version]);

  const view = async () => {
    setError(null);
    setOpening(true);
    const problem = await openAadhaarCopy(employeeId);
    setOpening(false);
    if (problem) setError(problem);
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
            <Text color="gray.600">Not on file - not required, the Aadhaar is verified.</Text>
          ) : (
            <Text color="red.600" fontWeight="semibold">
              Missing. Use Verify now - the photo of the Aadhaar taken there is saved as the Aadhaar copy.
            </Text>
          )}
          {error ? (
            <Text color="red.600" fontSize="xs" mt={1}>
              {error}
            </Text>
          ) : null}
        </Box>
        {onFile && canView ? (
          <Button size="sm" variant="outline" onClick={view} isLoading={opening} loadingText="Opening">
            View copy
          </Button>
        ) : null}
      </Stack>
    </Box>
  );
}

export default AadhaarCopySection;

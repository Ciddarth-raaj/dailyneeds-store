import React, { useEffect, useState } from "react";
import { Alert, AlertIcon, Badge, Button, Stack, Text } from "@chakra-ui/react";
import { SectionCard } from "./SectionCard";
import { buildEmployeeRegistration } from "../../../util/employeeRegistrationForm";
import { drawForm } from "../../../util/employeeRegistrationPdf";
import HrHelper from "../../../helper/hr";

/**
 * THE EMPLOYEE REGISTRATION FORM - the company's form, filled from the
 * employee master and downloaded as a PDF (`util/employeeRegistrationPdf.js`).
 * No more filling it by hand. Salary Details and both signatures stay blank.
 *
 * Offered only when the record is complete (`util/employeeRegistrationForm.js`
 * decides); otherwise the card lists what is missing.
 */
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function EmployeeRegistrationFormSection({ employee, placement, employeeId, aadhaarLast4 = null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // Not verified yet: the Aadhaar copy's last four (checked when it was uploaded).
  const [copyLast4, setCopyLast4] = useState(null);
  useEffect(() => {
    if (aadhaarLast4 || !employeeId) return undefined;
    let cancelled = false;
    HrHelper.getAadhaarCopy(employeeId)
      .then((res) => {
        if (!cancelled && res && res.aadhaar_last4) setCopyLast4(res.aadhaar_last4);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [employeeId, aadhaarLast4]);
  const { ready, missing, values } = buildEmployeeRegistration(employee || {}, placement || {}, todayIso(), {
    aadhaarLast4: aadhaarLast4 || copyLast4,
  });

  const download = async () => {
    setError(null);
    setBusy(true);
    try {
      const doc = await drawForm(values);
      const name = (values.full_name || "employee").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
      doc.save(`Employee-Registration-${values.registration_no}-${name}.pdf`);
    } catch (err) {
      setError((err && err.message) || "The form could not be created.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard
      title="Employee Registration Form"
      subtitle="The company's employee registration form, filled from this employee's record."
      badge={<Badge colorScheme={ready ? "green" : "orange"}>{ready ? "Ready" : "Incomplete"}</Badge>}
    >
      <Stack spacing={3} fontSize="sm">
        {ready ? (
          <Text color="gray.600">
            Every detail the form needs is recorded. Salary Details and the signatures are left blank to fill by hand.
          </Text>
        ) : (
          <Alert status="warning" fontSize="sm">
            <AlertIcon />
            <Text>
              Fill these in to download the form: <strong>{missing.join(", ")}</strong>.
            </Text>
          </Alert>
        )}
        {error ? (
          <Text color="red.600" fontSize="xs">
            {error}
          </Text>
        ) : null}
        <Button
          size="sm"
          colorScheme="purple"
          alignSelf="flex-start"
          onClick={download}
          isDisabled={!ready}
          isLoading={busy}
          loadingText="Preparing"
        >
          Download filled form (PDF)
        </Button>
      </Stack>
    </SectionCard>
  );
}

export default EmployeeRegistrationFormSection;

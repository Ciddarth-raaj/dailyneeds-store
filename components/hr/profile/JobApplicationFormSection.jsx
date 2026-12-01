import React, { useState } from "react";
import { Alert, AlertIcon, Badge, Button, Stack, Text } from "@chakra-ui/react";
import { SectionCard } from "./SectionCard";
import { buildJobApplication } from "../../../util/jobApplicationForm";
import { drawForm } from "../../../util/jobApplicationPdf";

/**
 * THE JOB APPLICATION FORM - the company's paper form, filled from the
 * employee master and downloaded as a PDF (`util/jobApplicationPdf.js`).
 * No more filling it by hand. Expected Salary, Salary Details and both
 * signatures stay blank.
 *
 * Offered only when the record is complete (`util/jobApplicationForm.js`
 * decides); otherwise the card lists what is missing.
 */
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function JobApplicationFormSection({ employee, placement }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { ready, missing, values } = buildJobApplication(employee || {}, placement || {}, todayIso());

  const download = async () => {
    setError(null);
    setBusy(true);
    try {
      const doc = await drawForm(values);
      const name = (values.full_name || "employee").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
      doc.save(`Job-Application-${values.registration_no}-${name}.pdf`);
    } catch (err) {
      setError((err && err.message) || "The form could not be created.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard
      title="Job Application Form"
      subtitle="The company's job application form, filled from this employee's record."
      badge={<Badge colorScheme={ready ? "green" : "orange"}>{ready ? "Ready" : "Incomplete"}</Badge>}
    >
      <Stack spacing={3} fontSize="sm">
        {ready ? (
          <Text color="gray.600">
            Every detail the form needs is recorded. Expected Salary, Salary Details and the signatures are left blank to
            fill by hand.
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

export default JobApplicationFormSection;

import React from "react";
import { Badge, Button, Stack, Text } from "@chakra-ui/react";
import { SectionCard } from "./SectionCard";
import { aadhaarSectionView } from "../../../util/hrStatus";

/**
 * M1 — section 1 of the employee master: Aadhaar Verification.
 *
 * FIRST on the profile for the same reason it is first in Add Employee: it is
 * the identity the record hangs off, and the one section whose answer can
 * mean "this is somebody else's employee ID". It was a half-width card beside
 * Statutory; it is now the first full-width section, in the same order a
 * store manager met it.
 *
 * THE VERIFIED NAME IS SHOWN, and is not the same field as the employee's
 * name. `Name as per Aadhaar` is the verified legal identity; the Employee
 * Name on Personal Details is the operational one and stays editable.
 * Keeping the two apart is what stops a later rename losing the verified
 * name, which is exactly what used to happen.
 *
 * NEVER RENDERED: the full number, any ciphertext or fingerprint. The status
 * read returns VERIFIED/PENDING and the last four digits, and that is all
 * this section has to show. `view_aadhaar_full` is granted to nobody, so
 * there is no reveal affordance at all.
 *
 * A FAILED READ IS NOT "NO AADHAAR ON RECORD". This card used to be handed a
 * bare payload that was `null` for every failure, and it read that null as
 * PENDING - so a store manager without `view_employee_lifecycle`, the key
 * that gates the Aadhaar status endpoint, was told no Aadhaar existed. It now
 * takes the whole `util/sectionLoad.js` OUTCOME and asks
 * `aadhaarSectionView` what may be said: only a server that actually says
 * PENDING produces "No Aadhaar on record", and a refusal reads "Aadhaar
 * status not available with your access" while disclosing nothing.
 */
/** How the Aadhaar was verified, in words - a manual approval is a different assurance. */
const METHOD_TEXT = {
  QR: "Verified by its UIDAI-signed QR",
  MANUAL: "Approved manually by HR after checking the original",
  DIGILOCKER: "Verified through DigiLocker",
};

function AadhaarSection({ aadhaarOutcome, canVerify, onVerify, allowManualApproval = false, onApprove, children }) {
  const view = aadhaarSectionView(aadhaarOutcome);
  const data = (aadhaarOutcome && aadhaarOutcome.data) || {};

  return (
    <SectionCard
      title="Aadhaar"
      badge={<Badge colorScheme={view.badge.colorScheme}>{view.badge.label}</Badge>}
    >
      <Stack spacing={3} fontSize="sm">
        {view.showIdentity ? (
          <>
            <Text>
              Verified, ending <strong>{data.aadhaar_last4}</strong>.
            </Text>
            {data.verification_method ? (
              <Text color={data.verification_method === "MANUAL" ? "orange.700" : "gray.700"}>
                {METHOD_TEXT[data.verification_method] || "Verified"}
                {data.verification_method === "MANUAL" && data.verified_by_employee_id
                  ? ` (employee ${data.verified_by_employee_id})`
                  : ""}
                {data.verified_at ? `, on ${String(data.verified_at).slice(0, 10).split("-").reverse().join("/")}` : ""}.
              </Text>
            ) : null}
            {data.name_as_per_aadhaar ? (
              <Text>
                Name as per Aadhaar: <strong>{data.name_as_per_aadhaar}</strong>
              </Text>
            ) : null}
            <Text color="gray.600">
              The full number is encrypted and is not shown anywhere in this application.
            </Text>
          </>
        ) : (
          <>
            <Text color="gray.600">{view.message}</Text>
            <Stack direction="row" spacing={2}>
              {canVerify && view.canOfferVerify ? (
                <Button size="sm" colorScheme="purple" onClick={onVerify}>
                  Verify now
                </Button>
              ) : null}
              {allowManualApproval && view.canOfferVerify && onApprove ? (
                <Button size="sm" variant="outline" colorScheme="orange" onClick={onApprove}>
                  Approve manually
                </Button>
              ) : null}
            </Stack>
            {allowManualApproval && view.canOfferVerify ? (
              <Text fontSize="xs" color="gray.500">
                Approve manually only when the QR cannot be read: check the original Aadhaar against the employee and
                the Aadhaar copy on file.
              </Text>
            ) : null}
          </>
        )}
        {/* The Aadhaar copy, in the same card. */}
        {children}
      </Stack>
    </SectionCard>
  );
}

export default AadhaarSection;

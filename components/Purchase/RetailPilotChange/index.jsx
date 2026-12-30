import React, { useState } from "react";
import {
  Alert,
  AlertDescription,
  AlertIcon,
  AlertTitle,
  Box,
  Button,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
} from "@chakra-ui/react";
import moment from "moment";
import toast from "react-hot-toast";
import { changeGuidance, debitNoteChangeGuidance, formatChangeValue } from "../../../util/retailPilotChange";

/**
 * On a purchase bill or debit note RetailPilot changed after it was approved or pushed to Tally:
 * the old and new values, what to do, and (with onResolve) the button that
 * records it as done.
 */
function RetailPilotChange({ item, onResolve, onDone }) {
  const [saving, setSaving] = useState(false);
  const change = item?.retailpilot_change;
  if (!change) return null;
  const isDebitNote = item.debit_note_id != null;
  const guidance = isDebitNote ? debitNoteChangeGuidance(item) : changeGuidance(item);

  const resolve = async () => {
    if (!window.confirm(guidance.confirm)) return;
    setSaving(true);
    try {
      const response = await onResolve(isDebitNote ? item.debit_note_id : item.purchase_id, change.fingerprint);
      if (response?.code === 200) {
        toast.success("Marked as done");
      } else {
        toast.error(response?.msg || "Could not mark it as done");
      }
      // The list was reloaded: either way the values shown here are old.
      onDone();
    } catch (err) {
      toast.error(err?.message || "Could not mark it as done");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Alert status="error" borderRadius="6px" fontSize="sm" alignItems="flex-start" mb={4}>
      <AlertIcon />
      <Box flex="1">
        <AlertTitle>
          Changed in RetailPilot after {isDebitNote ? "import" : "approval"} (found {moment(change.detected_at).format("DD-MM-YYYY")})
        </AlertTitle>
        <AlertDescription>
          <Table size="sm" my={2}>
            <Thead>
              <Tr>
                <Th>Field</Th>
                <Th isNumeric>Old value</Th>
                <Th isNumeric>RetailPilot now</Th>
              </Tr>
            </Thead>
            <Tbody>
              {change.changes.map((c) => (
                <Tr key={c.field}>
                  <Td>{c.field}</Td>
                  <Td isNumeric>{formatChangeValue(c.type, c.from)}</Td>
                  <Td isNumeric fontWeight="bold">
                    {formatChangeValue(c.type, c.to)}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
          <Text>{guidance.text}</Text>
          {onResolve && (
            <Button size="sm" mt={3} colorScheme="red" variant="outline" onClick={resolve} isLoading={saving}>
              {guidance.button}
            </Button>
          )}
        </AlertDescription>
      </Box>
    </Alert>
  );
}

export default RetailPilotChange;

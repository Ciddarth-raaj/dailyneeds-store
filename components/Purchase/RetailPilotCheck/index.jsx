import React from "react";
import { Alert, AlertDescription, AlertIcon, Box, Stack, Text } from "@chakra-ui/react";
import moment from "moment";
import { checkState, tallyMismatch } from "../../../util/retailPilotChange";

const STATES = {
  matches: { alert: "success", text: "Matches RetailPilot" },
  differs: { alert: "info", text: "Different from RetailPilot. The values here are kept" },
  unchecked: { alert: "warning", text: "Not checked with RetailPilot yet. The next sync checks it if it is in the look-back days" },
};

/**
 * At the top of a purchase bill or debit note: whether it agrees with
 * RetailPilot and when that was last checked, and a total Tally reported that
 * is not the total here. A change needing action is RetailPilotChange's red box.
 */
function RetailPilotCheck({ item }) {
  const check = checkState(item);
  const tally = tallyMismatch(item);
  if (!check && !tally) return null;
  const state = check && STATES[check.status];

  return (
    <Stack spacing={2} mb={4}>
      {check && (
        <Alert
          status={state.alert}
          colorScheme={check.status === "unchecked" ? "gray" : undefined}
          borderRadius="6px"
          fontSize="sm"
          py={2}
        >
          <AlertIcon />
          <AlertDescription>
            {state.text}
            {check.checkedAt && `, last checked ${moment(check.checkedAt).format("DD-MM-YYYY h:mm A")}`}.
            {check.lines.length > 0 && (
              <Box mt={1}>
                <Text>Here → RetailPilot:</Text>
                {check.lines.map((line) => (
                  <Text key={line}>{line}</Text>
                ))}
              </Box>
            )}
          </AlertDescription>
        </Alert>
      )}
      {tally && (
        <Alert status="error" borderRadius="6px" fontSize="sm" py={2}>
          <AlertIcon />
          <AlertDescription>
            Tally last reported {tally.tally} for this voucher, the total here is {tally.dnds}. Check the
            voucher in Tally; it may have been corrected there since.
          </AlertDescription>
        </Alert>
      )}
    </Stack>
  );
}

export default RetailPilotCheck;

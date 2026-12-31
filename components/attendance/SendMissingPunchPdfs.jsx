import React, { useState } from "react";
import { Button, useToast } from "@chakra-ui/react";
import { useUser } from "../../contexts/UserContext";
import MissingPunchStoreReportHelper from "../../helper/missingPunchStoreReport";

const CONFIRM =
  "Send the missing punch PDFs to all store Telegram groups now?\n\n" +
  "Each group gets its own store's uncorrected missed punches, from 1 December 2026 up to yesterday. " +
  "The filters on this page are not used.";

/** The 9:30 am missing punch PDFs on demand, for administrators (the server checks again). */
export default function SendMissingPunchPdfs() {
  const toast = useToast();
  const { userConfig } = useUser();
  const [sending, setSending] = useState(false);
  if (String(userConfig && userConfig.userType) !== "2") return null;

  const send = async () => {
    if (!window.confirm(CONFIRM)) return;
    setSending(true);
    try {
      const res = await MissingPunchStoreReportHelper.sendNow();
      const code = res && res.code;
      toast({
        title: (res && res.msg) || "The PDFs could not be sent",
        status: code === 200 ? "success" : code === 202 ? "info" : "error",
        // A failure names the stores that were missed: leave it up to be read.
        duration: code === 200 ? 6000 : null,
        isClosable: true,
      });
    } catch (err) {
      toast({
        title: "No answer from the server. Check the store groups before sending again.",
        status: "error",
        duration: null,
        isClosable: true,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Button size="sm" colorScheme="purple" onClick={send} isLoading={sending} loadingText="Sending">
      Send to store groups now
    </Button>
  );
}

import React, { useState } from "react";
import {
  Box,
  Button,
  Flex,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Select,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { byteLength } from "../../util/googleReviews";
import { PlainText, Stars } from "./ReviewCard";

function Dialog({ title, onClose, busy, children, footer }) {
  return (
    <Modal isOpen onClose={busy ? () => {} : onClose} size="lg" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent mx="12px" my={{ base: "16px", md: "64px" }}>
        <ModalHeader pr="48px">{title}</ModalHeader>
        <ModalCloseButton isDisabled={busy} />
        <ModalBody>{children}</ModalBody>
        <ModalFooter gap="8px">
          <Button variant="ghost" onClick={onClose} isDisabled={busy}>
            Cancel
          </Button>
          {footer}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

const About = ({ item }) => (
  <Flex gap="10px" align="center" wrap="wrap" mb="10px">
    <Text fontWeight="600">{item.outlet}</Text>
    <Stars value={item.star_rating} />
    <Text color="gray.600">{item.reviewer_name || "Google user"}</Text>
  </Flex>
);

/** The last look before anything becomes public. `text` null = delete. */
export function ConfirmDialog({ item, text, busy, onClose, onConfirm }) {
  const deleting = text === null;
  return (
    <Dialog
      title={deleting ? "Delete this reply from Google?" : "Post this reply to Google?"}
      onClose={onClose}
      busy={busy}
      footer={
        <Button colorScheme={deleting ? "red" : "purple"} isLoading={busy} loadingText="Checking with Google" onClick={onConfirm}>
          {deleting ? "Delete reply" : "Approve and post"}
        </Button>
      }
    >
      <About item={item} />
      <Box p="12px" borderRadius="8px" borderWidth="1px" bg="gray.50">
        <PlainText>{deleting ? item.google_reply.text : text}</PlainText>
      </Box>
      <Text mt="12px" fontSize="sm" color="gray.700">
        {deleting
          ? "Customers will no longer see it."
          : "This exact text will be public on Google under the Daily Needs name."}
      </Text>
    </Dialog>
  );
}

export function EditDialog({ item, initial, title, action, maxBytes, busy, onClose, onSave }) {
  const [text, setText] = useState(initial || "");
  const used = byteLength(text.trim());
  const tooLong = used > maxBytes;
  return (
    <Dialog
      title={title}
      onClose={onClose}
      busy={busy}
      footer={
        <Button colorScheme="purple" isLoading={busy} isDisabled={!used || tooLong} onClick={() => onSave(text.trim())}>
          {action}
        </Button>
      }
    >
      <About item={item} />
      {item.comment && (
        <PlainText mb="10px" fontSize="sm" color="gray.600" maxH="140px" overflowY="auto">
          {item.comment}
        </PlainText>
      )}
      <Textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} isInvalid={tooLong} aria-label="Reply" />
      {(tooLong || used > maxBytes * 0.8) && (
        <Text mt="6px" fontSize="sm" color={tooLong ? "red.600" : "gray.600"}>
          {used} of {maxBytes} bytes{tooLong ? ": too long for Google" : ""}. A Tamil letter counts as 3.
        </Text>
      )}
    </Dialog>
  );
}

/** Connection, outlet matching and "Sync now", for people who manage. */
export function ManagePanel({ status, busy, onConnect, onSync, onMatch }) {
  const connected = status.connection === "CONNECTED";
  return (
    <Box mb="18px" p="14px" borderWidth="1px" borderRadius="10px" bg="white">
      <Flex gap="10px" wrap="wrap" align="center" justify="space-between">
        <Text fontWeight="600">
          Google: {connected ? `connected${status.account_title ? ` (${status.account_title})` : ""}` : "not connected"}
        </Text>
        <Flex gap="8px" wrap="wrap">
          {connected && (
            <Button size="sm" variant="outline" isLoading={busy === "sync" || status.sync_running} loadingText="Syncing" onClick={onSync}>
              Sync now
            </Button>
          )}
          <Button
            size="sm"
            colorScheme={connected ? undefined : "purple"}
            variant={connected ? "ghost" : "solid"}
            isLoading={busy === "connect"}
            isDisabled={!status.configured}
            onClick={onConnect}
          >
            {connected || status.connection === "BROKEN" ? "Reconnect Google" : "Connect Google"}
          </Button>
        </Flex>
      </Flex>
      {connected && !status.sync_enabled && (
        <Text mt="8px" fontSize="sm" color="gray.600">
          The hourly sync is off on the server (GOOGLE_REVIEWS_SYNC_ENABLED). Sync now still works.
        </Text>
      )}
      {(status.locations || []).length > 0 && (
        <Box mt="12px">
          <Text fontSize="sm" color="gray.600" mb="6px">
            Google listing and its outlet
          </Text>
          {status.locations.map((l) => (
            <Flex key={l.location_id} gap="8px" align="center" mb="6px" wrap="wrap">
              <Text fontSize="sm" flex="1 1 150px" overflowWrap="anywhere">
                {l.store_code}: {l.title}
              </Text>
              <Select
                size="sm"
                flex="1 1 170px"
                aria-label={`Outlet for ${l.store_code}`}
                value={l.outlet_id === null ? "" : l.outlet_id}
                isInvalid={l.outlet_id === null}
                isDisabled={Boolean(busy)}
                onChange={(e) => onMatch(l.location_id, e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Not matched - choose</option>
                {(status.outlets || []).map((o) => (
                  <option key={o.outlet_id} value={o.outlet_id}>
                    {o.outlet_nickname} {o.outlet_name}
                  </option>
                ))}
              </Select>
            </Flex>
          ))}
        </Box>
      )}
    </Box>
  );
}

import React, { useState } from "react";
import {
  Badge,
  Box,
  Button,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  SimpleGrid,
  Stack,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useDisclosure,
} from "@chakra-ui/react";
import toast from "react-hot-toast";
import moment from "moment";

import usePermissions from "../../../customHooks/usePermissions";
import currencyFormatter from "../../../util/currencyFormatter";
import { changeLines } from "../../../util/retailPilotChange";
import { runRetailPilotDebitNoteSync } from "../../../helper/debit_note";
import {
  RETAILPILOT_SYNC_DEFAULT_DAYS,
  RETAILPILOT_SYNC_MAX_DAYS,
  syncError,
  validDays,
} from "../../../util/retailPilotSync";

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

const ACTION_LABELS = {
  inserted: "New",
  updated: "Updated",
  unchanged: "Unchanged",
  approved: "Approved - not touched",
  kept: "Kept for Accounts",
};

/** Counts from what POST /debit-note/retailpilot-sync returns. */
function summary(r) {
  const updated = n(r && r.updated);
  const unchanged = n(r && r.unchanged);
  const approved = n(r && r.approved_untouched);
  const kept = n(r && r.kept_for_accounts);
  return {
    dryRun: !!(r && r.dry_run),
    days: r && r.days,
    total: n(r && r.row_count),
    new: n(r && r.inserted),
    existing: updated + unchanged + approved + kept,
    updated,
    unchanged,
    approved,
    kept,
    changed: ((r && r.changed_after_approval) || []).length,
    skipped: ((r && r.skipped) || []).length,
    warnings: ((r && r.warnings) || []).length,
  };
}

/**
 * RetailPilot Sync on the Debit Note screen, for whoever holds
 * sync_retailpilot_purchases (admins always do). Same flow as the
 * Purchase screen's:
 *
 *   Dry Run   - what a sync would do; nothing is written
 *   Sync Now  - imports, after a confirmation
 */
function DebitNoteRetailPilotSync({ onSynced }) {
  const canSync = usePermissions(["sync_retailpilot_purchases"]);
  const panel = useDisclosure();
  const confirm = useDisclosure();
  const [days, setDays] = useState(String(RETAILPILOT_SYNC_DEFAULT_DAYS));
  const [running, setRunning] = useState(null); // "dry" | "sync" | null
  const [result, setResult] = useState(null);
  const [preview, setPreview] = useState(null); // the last dry run

  if (!canSync) return null;

  const daysOk = validDays(days);

  const run = async (dryRun) => {
    setRunning(dryRun ? "dry" : "sync");
    try {
      const response = await runRetailPilotDebitNoteSync({ days: Number(days), dryRun });
      const error = syncError(response);
      if (error) {
        toast.error(error);
        return;
      }
      setResult(response);
      if (dryRun) {
        setPreview(response);
      } else {
        setPreview(null);
        toast.success("RetailPilot debit notes synced");
        if (onSynced) onSynced();
      }
    } catch (err) {
      toast.error(err?.message || "RetailPilot sync failed");
    } finally {
      setRunning(null);
    }
  };

  const previewForDays = preview && Number(preview.days) === Number(days) ? summary(preview) : null;

  return (
    <>
      <Button colorScheme="purple" variant="outline" size="sm" onClick={panel.onOpen}>
        RetailPilot Sync
      </Button>

      <Modal isOpen={panel.isOpen} onClose={panel.onClose} size="4xl" scrollBehavior="inside">
        <ModalOverlay />
        <ModalContent borderRadius="xl" overflow="hidden">
          <ModalHeader>RetailPilot Sync - Debit Notes</ModalHeader>
          <ModalCloseButton isDisabled={!!running} />
          <ModalBody>
            <Stack spacing={5}>
              <FormControl isInvalid={!daysOk} maxW="260px">
                <FormLabel>Look back (days)</FormLabel>
                <Input
                  type="number"
                  min={0}
                  max={RETAILPILOT_SYNC_MAX_DAYS}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  isDisabled={!!running}
                />
                <FormHelperText color={daysOk ? undefined : "red.500"}>
                  {daysOk
                    ? "Debit notes made in RetailPilot in these days."
                    : `A whole number from 0 to ${RETAILPILOT_SYNC_MAX_DAYS}.`}
                </FormHelperText>
              </FormControl>

              <Text fontSize="sm" color="gray.600">
                Dry Run shows what a sync would do and imports nothing. Sync Now adds new debit notes
                and updates unapproved ones RetailPilot changed. Debit notes Accounts has saved are
                kept as Accounts left them, and approved ones are never touched.
              </Text>

              {result && <SyncResult result={result} />}
            </Stack>
          </ModalBody>
          <ModalFooter gap={3}>
            <Button onClick={panel.onClose} variant="ghost" isDisabled={!!running}>
              Close
            </Button>
            <Button
              colorScheme="purple"
              variant="outline"
              onClick={() => run(true)}
              isLoading={running === "dry"}
              loadingText="Checking RetailPilot"
              isDisabled={!daysOk || (running && running !== "dry")}
            >
              Dry Run
            </Button>
            <Button
              colorScheme="purple"
              onClick={confirm.onOpen}
              isLoading={running === "sync"}
              loadingText="Syncing"
              isDisabled={!daysOk || (running && running !== "sync")}
            >
              Sync Now
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal isOpen={confirm.isOpen} onClose={confirm.onClose} isCentered>
        <ModalOverlay />
        <ModalContent borderRadius="xl">
          <ModalHeader>Import RetailPilot debit notes?</ModalHeader>
          <ModalBody>
            <Stack spacing={3}>
              <Text>
                This imports debit notes made in RetailPilot in the last <b>{days}</b> day(s) into
                DNDS.
              </Text>
              {previewForDays ? (
                <Text>
                  The dry run for these days found <b>{previewForDays.new}</b> new and{" "}
                  <b>{previewForDays.existing}</b> existing debit note(s), and{" "}
                  <b>{previewForDays.skipped}</b> skipped.
                </Text>
              ) : (
                <Text color="orange.600">
                  No dry run for {days} day(s) yet. Run a Dry Run first to see what will be imported.
                </Text>
              )}
            </Stack>
          </ModalBody>
          <ModalFooter gap={3}>
            <Button variant="ghost" onClick={confirm.onClose}>
              Cancel
            </Button>
            <Button
              colorScheme="purple"
              onClick={() => {
                confirm.onClose();
                run(false);
              }}
            >
              Import now
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

function Tile({ label, value, detail, colorScheme }) {
  return (
    <Box borderWidth="1px" borderRadius="lg" p={3}>
      <Text fontSize="sm" color="gray.600">
        {label}
      </Text>
      <Text fontSize="2xl" fontWeight="bold" color={colorScheme ? `${colorScheme}.600` : undefined}>
        {value}
      </Text>
      {detail && (
        <Text fontSize="xs" color="gray.500">
          {detail}
        </Text>
      )}
    </Box>
  );
}

function SyncResult({ result }) {
  const s = summary(result);
  const notes = result.debit_notes || [];
  const skipped = result.skipped || [];
  const warnings = result.warnings || [];
  const changed = result.changed_after_approval || [];

  return (
    <Stack spacing={4}>
      <Flex align="center" gap={2}>
        <Badge colorScheme={s.dryRun ? "orange" : "green"}>{s.dryRun ? "Dry run" : "Synced"}</Badge>
        <Text fontSize="sm">
          {s.dryRun
            ? `Nothing imported. A sync now (last ${s.days} day(s), ${s.total} debit note(s)) would:`
            : `Last ${s.days} day(s), ${s.total} debit note(s):`}
        </Text>
      </Flex>

      <SimpleGrid columns={{ base: 2, md: 5 }} spacing={3}>
        <Tile label={s.dryRun ? "New (would import)" : "New (imported)"} value={s.new} colorScheme="green" />
        <Tile
          label="Existing"
          value={s.existing}
          detail={`${s.updated} updated · ${s.unchanged} unchanged · ${s.approved} approved · ${s.kept} kept for Accounts`}
        />
        <Tile label="Skipped" value={s.skipped} colorScheme={s.skipped ? "orange" : undefined} />
        <Tile
          label="Changed or cancelled"
          value={s.changed}
          detail={s.changed ? "needs action, see below" : undefined}
          colorScheme={s.changed ? "red" : undefined}
        />
        <Tile label="Warnings" value={s.warnings} colorScheme={s.warnings ? "red" : undefined} />
      </SimpleGrid>

      {changed.length > 0 && (
        <Section title="Changed or cancelled in RetailPilot after import">
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>MPRH Ref No</Th>
                <Th>Supplier</Th>
                <Th>Old value → new value</Th>
              </Tr>
            </Thead>
            <Tbody>
              {changed.map((c) => (
                <Tr key={`${c.outlet}-${c.recon_slug}`}>
                  <Td whiteSpace="nowrap">{c.refno}</Td>
                  <Td>{c.supplier_name}</Td>
                  <Td>
                    {changeLines(c.changes).map((line) => (
                      <Text key={line}>{line}</Text>
                    ))}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </Section>
      )}

      {warnings.length > 0 && (
        <Section title="Warnings">
          <Stack spacing={2} p={3}>
            {warnings.map((w, i) => (
              <Text key={i} fontSize="sm">
                {w}
              </Text>
            ))}
          </Stack>
        </Section>
      )}

      {skipped.length > 0 && (
        <Section title="Skipped">
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>RetailPilot No</Th>
                <Th>Reason</Th>
              </Tr>
            </Thead>
            <Tbody>
              {skipped.map((x, i) => (
                <Tr key={`${x.recon_slug}-${i}`}>
                  <Td>{x.recon_slug}</Td>
                  <Td>{x.reason}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </Section>
      )}

      {notes.length > 0 && (
        <Section title="Debit Notes">
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>MPRH Ref No</Th>
                <Th>Supplier</Th>
                <Th>MPRH Date</Th>
                <Th isNumeric>Amount</Th>
                <Th>{s.dryRun ? "Would be" : "Result"}</Th>
              </Tr>
            </Thead>
            <Tbody>
              {notes.map((d, i) => (
                <Tr key={`${d.outlet}-${d.recon_slug}-${i}`}>
                  <Td>{d.refno}</Td>
                  <Td>{d.supplier_name}</Td>
                  <Td whiteSpace="nowrap">{d.date ? moment(d.date).format("DD-MM-YYYY") : "-"}</Td>
                  <Td isNumeric>{currencyFormatter(d.amount)}</Td>
                  <Td>{ACTION_LABELS[d.action] || d.action}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </Section>
      )}
    </Stack>
  );
}

function Section({ title, children }) {
  return (
    <Box>
      <Text fontWeight="semibold" mb={2}>
        {title}
      </Text>
      <Box borderWidth="1px" borderRadius="md" maxH="260px" overflowY="auto">
        {children}
      </Box>
    </Box>
  );
}

export default DebitNoteRetailPilotSync;

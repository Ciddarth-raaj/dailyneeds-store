import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  Grid,
  Input,
  Menu,
  MenuButton,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Select,
  Spinner,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tooltip,
  Tr,
  useToast,
} from "@chakra-ui/react";
import GlobalWrapper from "../../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../../components/CustomContainer";
import EmptyData from "../../../components/EmptyData";
import usePermissions from "../../../customHooks/usePermissions";
import currencyFormatter from "../../../util/currencyFormatter";
import {
  getPaymentAdviceSummary,
  getPaymentAdvices,
  openPaymentAdvicePdf,
  resendPaymentAdvice,
  setSupplierWhatsapp,
  skipPaymentAdvice,
} from "../../../helper/paymentAdvice";

/**
 * Payment Advices (WhatsApp): every reconciled supplier payment pushed from
 * Tally, the PDF the supplier gets, and where its WhatsApp is.
 */

const STATUS_META = {
  PENDING: { label: "Waiting to send", colorScheme: "gray" },
  NO_NUMBER: { label: "No WhatsApp No.", colorScheme: "orange" },
  SENDING: { label: "Sending", colorScheme: "blue" },
  SENT: { label: "Sent", colorScheme: "blue" },
  DELIVERED: { label: "Delivered", colorScheme: "green" },
  READ: { label: "Read", colorScheme: "green" },
  FAILED: { label: "Failed", colorScheme: "red" },
  SKIPPED: { label: "Skipped", colorScheme: "gray" },
};

const SKIP_LABEL = {
  BEFORE_START_DATE: "before the start date",
  NOT_RECONCILED: "not reconciled",
  CONTACT_SKIP: "supplier set to never send",
  MANUAL: "skipped by hand",
};

const STATUS_OPTIONS = ["PENDING", "SENDING", "SENT", "DELIVERED", "READ", "NO_NUMBER", "FAILED", "SKIPPED"];

const NUMBER_FILTERS = [
  { id: "", label: "All" },
  { id: "has", label: "Has number" },
  { id: "missing", label: "No number" },
];

const PAGE_SIZE = 50;

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

const EMPTY_FILTERS = { from_date: daysAgo(7), to_date: today(), status: "", search: "", number: "" };

function fmtDate(v) {
  if (!v) return "-";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 10);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtDateTime(v) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** 919876543210 -> 98765 43210 */
function showMobile(n) {
  const d = String(n || "").replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : "";
}

function PaymentAdvicePage() {
  const toast = useToast();
  const canManage = usePermissions(["manage_payment_advice"]);

  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [summary, setSummary] = useState(null);
  const [data, setData] = useState({ items: [], count: 0 });
  const [meta, setMeta] = useState({ send_enabled: false, start_date: null, configured: true });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [contactFor, setContactFor] = useState(null); // { ledger_name, whatsapp, skip }

  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const statusList = filters.status ? filters.status.split(",").filter(Boolean) : [];

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const base = { from_date: filters.from_date, to_date: filters.to_date, search: filters.search };
      const [s, list] = await Promise.all([
        getPaymentAdviceSummary(base),
        getPaymentAdvices({ ...base, status: filters.status, limit: 200 }),
      ]);
      if (!s || s.code !== 200) throw new Error((s && (s.detail || s.msg)) || "Could not load the summary");
      if (!list || list.code !== 200) throw new Error((list && (list.detail || list.msg)) || "Could not load advices");
      setSummary(s.summary);
      setMeta({ send_enabled: s.send_enabled, start_date: s.start_date, configured: s.configured });
      setData({ items: list.items || [], count: list.count || 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters.from_date, filters.to_date, filters.status, filters.search]);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh while anything is on its way, so ticks appear without a reload.
  useEffect(() => {
    const waiting = (data.items || []).some((a) => ["PENDING", "SENDING", "SENT"].includes(a.status));
    if (!waiting) return undefined;
    const t = setTimeout(load, 30000);
    return () => clearTimeout(t);
  }, [data, load]);

  const notify = (res, ok) => {
    if (res && res.code === 200) {
      toast({ status: "success", title: ok, duration: 3000 });
      load();
    } else {
      toast({ status: "error", title: (res && (res.msg || res.detail)) || "Something went wrong", duration: 5000 });
    }
  };

  const act = async (id, fn, ok) => {
    setBusyId(id);
    try {
      notify(await fn(), ok);
    } catch (err) {
      toast({ status: "error", title: err.message, duration: 5000 });
    } finally {
      setBusyId(null);
    }
  };

  const viewPdf = async (id) => {
    setBusyId(id);
    try {
      await openPaymentAdvicePdf(id);
    } catch (err) {
      toast({ status: "error", title: err.message, duration: 5000 });
    } finally {
      setBusyId(null);
    }
  };

  const items = useMemo(() => {
    const all = data.items || [];
    if (!filters.number) return all;
    return all.filter((a) => {
      const has = Boolean(showMobile(a.sent_to) || showMobile(a.contact_whatsapp) || showMobile(a.tally_mobile));
      return filters.number === "has" ? has : !has;
    });
  }, [data, filters.number]);

  const [selected, setSelected] = useState(() => new Set());
  useEffect(() => setSelected(new Set()), [data]);
  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const selectedItems = items.filter((a) => selected.has(a.payment_advice_id));
  const canSendBulk = selectedItems.filter((a) => ["FAILED", "SKIPPED", "NO_NUMBER"].includes(a.status));
  const canSkipBulk = selectedItems.filter((a) => ["PENDING", "NO_NUMBER", "FAILED"].includes(a.status));
  const [bulkBusy, setBulkBusy] = useState(false);

  const runBulk = async (list, fn, verb) => {
    if (!list.length) return;
    if (!window.confirm(`${verb} ${list.length} advice(s)?`)) return;
    setBulkBusy(true);
    let ok = 0;
    let fail = 0;
    for (const a of list) {
      try {
        const res = await fn(a.payment_advice_id);
        if (res && res.code === 200) ok += 1;
        else fail += 1;
      } catch (err) {
        fail += 1;
      }
    }
    setBulkBusy(false);
    toast({
      status: fail ? "warning" : "success",
      title: `${verb}: ${ok} done${fail ? `, ${fail} failed` : ""}`,
      duration: 5000,
    });
    load();
  };
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [data]);
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const pageItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const editContact = (a) =>
    setContactFor({
      ledger_name: a.ledger_name,
      whatsapp: showMobile(a.contact_whatsapp) || showMobile(a.tally_mobile),
      skip: Number(a.contact_skip) === 1,
    });

  const count = (...keys) => keys.reduce((n, k) => n + ((summary && summary[k] && summary[k].count) || 0), 0);
  const amount = (...keys) => keys.reduce((n, k) => n + ((summary && summary[k] && summary[k].amount) || 0), 0);

  const cards = summary
    ? [
        { label: "Sent", value: count("SENT", "DELIVERED", "READ"), hint: currencyFormatter(amount("SENT", "DELIVERED", "READ")), status: "SENT,DELIVERED,READ" },
        { label: "Read by supplier", value: count("READ"), status: "READ", tone: "green" },
        { label: "Waiting / sending", value: count("PENDING", "SENDING"), status: "PENDING,SENDING" },
        { label: "No WhatsApp No.", value: count("NO_NUMBER"), status: "NO_NUMBER", tone: "orange" },
        { label: "Failed", value: count("FAILED"), status: "FAILED", tone: "red" },
        { label: "Skipped", value: count("SKIPPED"), status: "SKIPPED" },
      ]
    : [];

  return (
    <GlobalWrapper title="Payment Advices" permissionKey={["view_payment_advice"]}>
      <CustomContainer title="Payment Advices (WhatsApp)" filledHeader>
        {!meta.send_enabled && (
          <Box mb="14px" p="10px 14px" borderRadius="6px" bg="orange.50" borderWidth="1px" borderColor="orange.200">
            <Text fontSize="sm" color="orange.800">
              Sending is <b>off</b> on the server: payments are received and listed, but nothing goes to WhatsApp until
              PAYMENT_ADVICE_SEND_ENABLED is turned on.
              {!meta.configured && " WhatsApp is not configured on the server yet."}
            </Text>
          </Box>
        )}
        {meta.start_date && (
          <Text fontSize="sm" color="gray.600" mb="12px">
            Only payments with a bank (BRS) date on or after {fmtDate(meta.start_date)} are sent.
          </Text>
        )}

        <Grid templateColumns={{ base: "repeat(2, 1fr)", md: "repeat(3, 1fr)", xl: "repeat(6, 1fr)" }} gap="10px" mb="16px">
          {cards.map((c) => (
            <Box
              key={c.label}
              p="14px 16px"
              borderRadius="10px"
              borderWidth="1px"
              bg="white"
              cursor="pointer"
              borderColor={filters.status === c.status ? "purple.400" : undefined}
              onClick={() => set({ status: filters.status === c.status ? "" : c.status })}
              _hover={{ borderColor: "purple.300" }}
            >
              <Text fontSize="sm" color="gray.600" fontWeight="500">
                {c.label}
              </Text>
              <Text
                fontSize="2xl"
                fontWeight="700"
                color={
                  c.tone === "red" && c.value > 0
                    ? "red.600"
                    : c.tone === "orange" && c.value > 0
                    ? "orange.600"
                    : c.tone === "green"
                    ? "green.600"
                    : "gray.800"
                }
              >
                {c.value}
              </Text>
              {c.hint && (
                <Text fontSize="sm" color="gray.500">
                  {c.hint}
                </Text>
              )}
            </Box>
          ))}
        </Grid>

        <Flex gap="10px" wrap="wrap" align="flex-end" mb="14px">
          <FilterBox label="Bank date from">
            <Input size="md" type="date" value={filters.from_date} onChange={(e) => set({ from_date: e.target.value })} />
          </FilterBox>
          <FilterBox label="to">
            <Input size="md" type="date" value={filters.to_date} onChange={(e) => set({ to_date: e.target.value })} />
          </FilterBox>
          <FilterBox label="Status" width="220px">
            <Menu closeOnSelect={false}>
              <MenuButton
                as={Button}
                size="md"
                variant="outline"
                fontWeight="400"
                textAlign="left"
                rightIcon={<Text as="span">▾</Text>}
              >
                <Text as="span" noOfLines={1}>
                  {statusList.length === 0
                    ? "All statuses"
                    : statusList.map((k) => (STATUS_META[k] || {}).label || k).join(", ")}
                </Text>
              </MenuButton>
              <MenuList zIndex={20}>
                <MenuOptionGroup
                  type="checkbox"
                  value={statusList}
                  onChange={(v) => set({ status: (Array.isArray(v) ? v : [v]).filter(Boolean).join(",") })}
                >
                  {STATUS_OPTIONS.map((k) => (
                    <MenuItemOption key={k} value={k} fontSize="sm">
                      {STATUS_META[k].label}
                    </MenuItemOption>
                  ))}
                </MenuOptionGroup>
              </MenuList>
            </Menu>
          </FilterBox>
          <FilterBox label="WhatsApp No." width="160px">
            <Select size="md" value={filters.number} onChange={(e) => set({ number: e.target.value })}>
              {NUMBER_FILTERS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Select>
          </FilterBox>
          <FilterBox label="Supplier / voucher / UTR" width="280px">
            <Input
              size="md"
              placeholder="Search"
              value={filters.search}
              onChange={(e) => set({ search: e.target.value })}
            />
          </FilterBox>
          <Button size="md" variant="ghost" onClick={() => setFilters(EMPTY_FILTERS)}>
            Reset
          </Button>
          <Button size="md" variant="outline" colorScheme="purple" onClick={load}>
            Refresh
          </Button>
        </Flex>

        {loading && (
          <Flex justify="center" py="40px">
            <Spinner />
          </Flex>
        )}
        {!loading && error && (
          <Flex direction="column" align="center" gap="10px" py="30px">
            <EmptyData message={error} />
            <Button size="sm" onClick={load}>
              Retry
            </Button>
          </Flex>
        )}
        {!loading && !error && items.length === 0 && <EmptyData message="No payment advices match these filters" />}
        {!loading && !error && items.length > 0 && (
          <>
            {canManage && selected.size > 0 && (
              <Flex
                align="center"
                gap="10px"
                mb="10px"
                p="10px 14px"
                borderRadius="8px"
                bg="purple.50"
                borderWidth="1px"
                borderColor="purple.200"
                wrap="wrap"
              >
                <Text fontSize="sm" fontWeight="600" color="purple.800">
                  {selected.size} selected
                </Text>
                <Button
                  size="sm"
                  colorScheme="purple"
                  isLoading={bulkBusy}
                  isDisabled={!canSendBulk.length}
                  onClick={() => runBulk(canSendBulk, (id) => resendPaymentAdvice(id), "Send")}
                >
                  Send ({canSendBulk.length})
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  colorScheme="red"
                  isLoading={bulkBusy}
                  isDisabled={!canSkipBulk.length}
                  onClick={() => runBulk(canSkipBulk, (id) => skipPaymentAdvice(id), "Skip")}
                >
                  Skip ({canSkipBulk.length})
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
              </Flex>
            )}
            <Box overflowX="auto" borderWidth="1px" borderRadius="10px" bg="white">
              <Table size="md" sx={{ "td, th": { verticalAlign: "middle" } }}>
                <Thead bg="purple.50">
                  <Tr>
                    {canManage && (
                      <Th {...TH} w="40px" pr="0">
                        <Checkbox
                          colorScheme="purple"
                          isChecked={pageItems.length > 0 && pageItems.every((a) => selected.has(a.payment_advice_id))}
                          isIndeterminate={
                            pageItems.some((a) => selected.has(a.payment_advice_id)) &&
                            !pageItems.every((a) => selected.has(a.payment_advice_id))
                          }
                          onChange={(e) =>
                            setSelected((prev) => {
                              const next = new Set(prev);
                              pageItems.forEach((a) =>
                                e.target.checked ? next.add(a.payment_advice_id) : next.delete(a.payment_advice_id)
                              );
                              return next;
                            })
                          }
                        />
                      </Th>
                    )}
                    <Th {...TH}>Bank date</Th>
                    <Th {...TH}>Voucher</Th>
                    <Th {...TH}>Supplier</Th>
                    <Th {...TH} isNumeric>
                      Amount (₹)
                    </Th>
                    <Th {...TH}>Reference / UTR</Th>
                    <Th {...TH}>WhatsApp No.</Th>
                    <Th {...TH}>Status</Th>
                    <Th {...TH}>Sent / Read</Th>
                    <Th {...TH} textAlign="right">
                      Action
                    </Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {pageItems.map((a) => (
                    <AdviceRow
                      key={a.payment_advice_id}
                      a={a}
                      busy={busyId === a.payment_advice_id}
                      canManage={canManage}
                      checked={selected.has(a.payment_advice_id)}
                      onCheck={() => toggle(a.payment_advice_id)}
                      onPdf={() => viewPdf(a.payment_advice_id)}
                      onContact={() => editContact(a)}
                      onSend={(force) =>
                        act(
                          a.payment_advice_id,
                          () => resendPaymentAdvice(a.payment_advice_id, force),
                          force ? "Second copy queued" : "Queued to send"
                        )
                      }
                      onSkip={() => act(a.payment_advice_id, () => skipPaymentAdvice(a.payment_advice_id), "Skipped")}
                    />
                  ))}
                </Tbody>
              </Table>
            </Box>
            <Flex justify="space-between" align="center" mt="12px" fontSize="sm" color="gray.600">
              <Text>
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, items.length)} of {items.length}
                {data.count > items.length && ` (first ${items.length} of ${data.count}; narrow the filters to see the rest)`}
              </Text>
              {pages > 1 && (
                <Flex gap="8px" align="center">
                  <Button size="sm" variant="outline" isDisabled={page <= 1} onClick={() => setPage(page - 1)}>
                    Previous
                  </Button>
                  <Text>
                    Page {page} of {pages}
                  </Text>
                  <Button size="sm" variant="outline" isDisabled={page >= pages} onClick={() => setPage(page + 1)}>
                    Next
                  </Button>
                </Flex>
              )}
            </Flex>
          </>
        )}
      </CustomContainer>

      {contactFor && (
        <ContactModal
          initial={contactFor}
          onClose={() => setContactFor(null)}
          onSaved={(res) => {
            setContactFor(null);
            const extra = res.released ? ` ${res.released} waiting advice(s) will now be sent.` : "";
            notify(res, `Saved.${extra}`);
          }}
        />
      )}
    </GlobalWrapper>
  );
}

const TH = {
  fontSize: "xs",
  color: "purple.800",
  letterSpacing: "0.04em",
  py: "14px",
  whiteSpace: "nowrap",
};

function AdviceRow({ a, busy, canManage, checked, onCheck, onPdf, onContact, onSend, onSkip }) {
  const m = STATUS_META[a.status] || { label: a.status, colorScheme: "gray" };
  const number = showMobile(a.sent_to) || showMobile(a.contact_whatsapp) || showMobile(a.tally_mobile);
  const source = a.sent_to ? a.number_source : a.contact_whatsapp ? "contact" : a.tally_mobile ? "tally" : null;
  const sent = ["SENT", "DELIVERED", "READ"].includes(a.status);
  const neverSend = Number(a.contact_skip) === 1;
  const reason =
    a.status === "FAILED"
      ? a.failure_reason || a.failure_code
      : a.status === "SKIPPED"
      ? SKIP_LABEL[a.skip_reason] || a.skip_reason
      : null;

  return (
    <Tr _hover={{ bg: "gray.50" }} bg={checked ? "purple.50" : undefined} fontSize="sm">
      {canManage && (
        <Td pr="0">
          <Checkbox colorScheme="purple" isChecked={checked} onChange={onCheck} />
        </Td>
      )}
      <Td whiteSpace="nowrap">{fmtDate(a.bank_date)}</Td>
      <Td whiteSpace="nowrap" fontWeight="500">
        {a.voucher_no || "-"}
      </Td>
      <Td minW="220px" fontWeight="500" color="gray.800">
        {a.ledger_name}
      </Td>
      <Td isNumeric whiteSpace="nowrap" fontWeight="600" color="gray.800" sx={{ fontVariantNumeric: "tabular-nums" }}>
        {currencyFormatter(a.amount)}
      </Td>
      <Td whiteSpace="nowrap" fontFamily="mono" fontSize="13px" color="gray.700">
        {a.reference_no || "-"}
      </Td>
      <Td whiteSpace="nowrap">
        <Text fontWeight="500" color={number && !neverSend ? "gray.800" : "gray.400"}>
          {neverSend ? "Never send" : number || "No number"}
        </Text>
        <Flex gap="8px" align="center" mt="2px">
          {source && !neverSend && (
            <Text fontSize="xs" color="gray.500">
              {source === "contact" ? "set here" : "from Tally"}
            </Text>
          )}
          {canManage && (
            <Button size="xs" variant="link" colorScheme="purple" onClick={onContact}>
              {number ? "Change" : "Add number"}
            </Button>
          )}
        </Flex>
      </Td>
      <Td minW="170px">
        <Badge colorScheme={m.colorScheme} fontSize="11px" px="8px" py="2px" borderRadius="4px">
          {m.label}
        </Badge>
        {reason && (
          <Tooltip label={reason} hasArrow>
            <Text fontSize="xs" mt="4px" color={a.status === "FAILED" ? "red.600" : "gray.500"} noOfLines={2}>
              {reason}
            </Text>
          </Tooltip>
        )}
      </Td>
      <Td whiteSpace="nowrap" fontSize="xs" color="gray.600">
        {a.sent_at ? <Text>Sent {fmtDateTime(a.sent_at)}</Text> : "-"}
        {a.read_at && <Text color="green.600">Read {fmtDateTime(a.read_at)}</Text>}
        {!a.read_at && a.delivered_at && <Text>Delivered {fmtDateTime(a.delivered_at)}</Text>}
      </Td>
      <Td>
        <Flex gap="6px" justify="flex-end" wrap="nowrap">
          <Button size="sm" variant="outline" colorScheme="purple" isLoading={busy} onClick={onPdf}>
            PDF
          </Button>
          {canManage && ["FAILED", "SKIPPED", "NO_NUMBER"].includes(a.status) && (
            <Button size="sm" colorScheme="purple" isLoading={busy} onClick={() => onSend(false)}>
              {a.status === "FAILED" ? "Resend" : "Send"}
            </Button>
          )}
          {canManage && sent && (
            <Button
              size="sm"
              variant="ghost"
              isLoading={busy}
              onClick={() => {
                if (window.confirm(`Send a second copy to ${a.ledger_name}?`)) onSend(true);
              }}
            >
              Send again
            </Button>
          )}
          {canManage && ["PENDING", "NO_NUMBER", "FAILED"].includes(a.status) && (
            <Button
              size="sm"
              variant="ghost"
              colorScheme="red"
              isLoading={busy}
              onClick={() => {
                if (window.confirm(`Never send this advice to ${a.ledger_name}?`)) onSkip();
              }}
            >
              Skip
            </Button>
          )}
        </Flex>
      </Td>
    </Tr>
  );
}

function ContactModal({ initial, onClose, onSaved }) {
  const [whatsapp, setWhatsapp] = useState(initial.whatsapp || "");
  const [skip, setSkip] = useState(Boolean(initial.skip));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await setSupplierWhatsapp({ ledger_name: initial.ledger_name, whatsapp: skip ? "" : whatsapp, skip });
      if (res && res.code === 200) onSaved(res);
      else setError((res && res.msg) || "Could not save");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader fontSize="md">Supplier WhatsApp number</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Text fontSize="sm" fontWeight="600" mb="10px">
            {initial.ledger_name}
          </Text>
          <Text fontSize="xs" color="gray.500" mb="4px">
            10-digit mobile number. Used instead of the number in Tally.
          </Text>
          <Input
            size="sm"
            placeholder="98765 43210"
            value={whatsapp}
            isDisabled={skip}
            onChange={(e) => setWhatsapp(e.target.value)}
          />
          <Checkbox mt="12px" size="sm" isChecked={skip} onChange={(e) => setSkip(e.target.checked)}>
            Never send payment advices to this supplier
          </Checkbox>
          {error && (
            <Text mt="10px" fontSize="sm" color="red.600">
              {error}
            </Text>
          )}
        </ModalBody>
        <ModalFooter gap="8px">
          <Button size="sm" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" colorScheme="purple" isLoading={saving} onClick={save}>
            Save
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function FilterBox({ label, children, width = "180px" }) {
  return (
    <Flex direction="column" gap="4px" width={width}>
      <Text fontSize="sm" color="gray.600" fontWeight="500">
        {label}
      </Text>
      {children}
    </Flex>
  );
}

export default PaymentAdvicePage;

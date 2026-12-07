import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  Grid,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Select,
  Spinner,
  Text,
  Tooltip,
  useToast,
} from "@chakra-ui/react";
import GlobalWrapper from "../../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../../components/CustomContainer";
import EmptyData from "../../../components/EmptyData";
import Table from "../../../components/table/table";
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

const STATUS_FILTERS = [
  { id: "", label: "All" },
  { id: "PENDING,SENDING", label: "Waiting / sending" },
  { id: "SENT,DELIVERED,READ", label: "Sent (any)" },
  { id: "READ", label: "Read" },
  { id: "NO_NUMBER", label: "No WhatsApp No." },
  { id: "FAILED", label: "Failed" },
  { id: "SKIPPED", label: "Skipped" },
];

const HEADINGS = {
  bank_date: "Bank Date",
  voucher: "Voucher",
  supplier: "Supplier",
  amount: "Amount",
  reference: "Reference / UTR",
  whatsapp: "WhatsApp No.",
  status: "Status",
  when: "Sent / Read",
  action: "Action",
};

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

const EMPTY_FILTERS = { from_date: daysAgo(7), to_date: today(), status: "", search: "" };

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
  }, [filters]);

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

  const rows = useMemo(
    () =>
      (data.items || []).map((a) => {
        const m = STATUS_META[a.status] || { label: a.status, colorScheme: "gray" };
        const number = showMobile(a.sent_to) || showMobile(a.contact_whatsapp) || showMobile(a.tally_mobile);
        const source = a.sent_to ? a.number_source : a.contact_whatsapp ? "contact" : a.tally_mobile ? "tally" : null;
        const sent = ["SENT", "DELIVERED", "READ"].includes(a.status);
        const busy = busyId === a.payment_advice_id;
        const reason =
          a.status === "FAILED"
            ? a.failure_reason || a.failure_code
            : a.status === "SKIPPED"
            ? SKIP_LABEL[a.skip_reason] || a.skip_reason
            : null;
        return {
          bank_date: <NoWrap>{fmtDate(a.bank_date)}</NoWrap>,
          voucher: <NoWrap>{a.voucher_no || "-"}</NoWrap>,
          supplier: a.ledger_name,
          amount: <NoWrap>{currencyFormatter(a.amount)}</NoWrap>,
          reference: <NoWrap>{a.reference_no || "-"}</NoWrap>,
          whatsapp: (
            <Flex direction="column" gap="2px">
              <NoWrap>{Number(a.contact_skip) === 1 ? "Never send" : number || "-"}</NoWrap>
              {source && (
                <Text fontSize="xs" color="gray.500">
                  {source === "contact" ? "set here" : "from Tally"}
                </Text>
              )}
              {canManage && (
                <Button
                  size="xs"
                  variant="link"
                  colorScheme="purple"
                  justifyContent="flex-start"
                  onClick={() =>
                    setContactFor({
                      ledger_name: a.ledger_name,
                      whatsapp: showMobile(a.contact_whatsapp) || showMobile(a.tally_mobile),
                      skip: Number(a.contact_skip) === 1,
                    })
                  }
                >
                  {number ? "Change" : "Add number"}
                </Button>
              )}
            </Flex>
          ),
          status: (
            <Flex direction="column" gap="2px" maxW="220px">
              <Badge colorScheme={m.colorScheme} width="fit-content">
                {m.label}
              </Badge>
              {reason && (
                <Tooltip label={reason} hasArrow>
                  <Text fontSize="xs" color={a.status === "FAILED" ? "red.600" : "gray.500"} noOfLines={2}>
                    {reason}
                  </Text>
                </Tooltip>
              )}
            </Flex>
          ),
          when: (
            <Flex direction="column" fontSize="xs" color="gray.600">
              {a.sent_at && <NoWrap>Sent {fmtDateTime(a.sent_at)}</NoWrap>}
              {a.read_at && <NoWrap>Read {fmtDateTime(a.read_at)}</NoWrap>}
              {!a.read_at && a.delivered_at && <NoWrap>Delivered {fmtDateTime(a.delivered_at)}</NoWrap>}
              {!a.sent_at && "-"}
            </Flex>
          ),
          action: (
            <Flex gap="6px" wrap="wrap">
              <Button size="xs" variant="outline" colorScheme="purple" isLoading={busy} onClick={() => viewPdf(a.payment_advice_id)}>
                PDF
              </Button>
              {canManage && ["FAILED", "SKIPPED", "NO_NUMBER"].includes(a.status) && (
                <Button
                  size="xs"
                  colorScheme="purple"
                  isLoading={busy}
                  onClick={() => act(a.payment_advice_id, () => resendPaymentAdvice(a.payment_advice_id), "Queued to send")}
                >
                  {a.status === "FAILED" ? "Resend" : "Send"}
                </Button>
              )}
              {canManage && sent && (
                <Button
                  size="xs"
                  variant="ghost"
                  isLoading={busy}
                  onClick={() => {
                    if (window.confirm(`Send a second copy to ${a.ledger_name}?`)) {
                      act(a.payment_advice_id, () => resendPaymentAdvice(a.payment_advice_id, true), "Second copy queued");
                    }
                  }}
                >
                  Send again
                </Button>
              )}
              {canManage && ["PENDING", "NO_NUMBER", "FAILED"].includes(a.status) && (
                <Button
                  size="xs"
                  variant="ghost"
                  colorScheme="red"
                  isLoading={busy}
                  onClick={() => {
                    if (window.confirm(`Never send this advice to ${a.ledger_name}?`)) {
                      act(a.payment_advice_id, () => skipPaymentAdvice(a.payment_advice_id), "Skipped");
                    }
                  }}
                >
                  Skip
                </Button>
              )}
            </Flex>
          ),
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, busyId, canManage]
  );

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
          <Text fontSize="xs" color="gray.500" mb="10px">
            Only payments with a bank (BRS) date on or after {fmtDate(meta.start_date)} are sent.
          </Text>
        )}

        <Grid templateColumns={{ base: "repeat(2, 1fr)", md: "repeat(3, 1fr)", xl: "repeat(6, 1fr)" }} gap="10px" mb="16px">
          {cards.map((c) => (
            <Box
              key={c.label}
              p="12px"
              borderRadius="8px"
              borderWidth="1px"
              bg="white"
              cursor="pointer"
              borderColor={filters.status === c.status ? "purple.400" : undefined}
              onClick={() => set({ status: filters.status === c.status ? "" : c.status })}
              _hover={{ borderColor: "purple.300" }}
            >
              <Text fontSize="xs" color="gray.500">
                {c.label}
              </Text>
              <Text
                fontSize="xl"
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
                <Text fontSize="xs" color="gray.500">
                  {c.hint}
                </Text>
              )}
            </Box>
          ))}
        </Grid>

        <Flex gap="10px" wrap="wrap" align="flex-end" mb="14px">
          <FilterBox label="Bank date from">
            <Input size="sm" type="date" value={filters.from_date} onChange={(e) => set({ from_date: e.target.value })} />
          </FilterBox>
          <FilterBox label="to">
            <Input size="sm" type="date" value={filters.to_date} onChange={(e) => set({ to_date: e.target.value })} />
          </FilterBox>
          <FilterBox label="Status">
            <Select size="sm" value={filters.status} onChange={(e) => set({ status: e.target.value })}>
              {STATUS_FILTERS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </FilterBox>
          <FilterBox label="Supplier / voucher / UTR" width="240px">
            <Input
              size="sm"
              placeholder="Search"
              value={filters.search}
              onChange={(e) => set({ search: e.target.value })}
            />
          </FilterBox>
          <Button size="sm" variant="ghost" onClick={() => setFilters(EMPTY_FILTERS)}>
            Reset
          </Button>
          <Button size="sm" variant="outline" onClick={load}>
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
        {!loading && !error && rows.length === 0 && <EmptyData message="No payment advices match these filters" />}
        {!loading && !error && rows.length > 0 && (
          <>
            <Box overflowX="auto" sx={{ "& table": { tableLayout: "auto" } }}>
              <Table variant="plain" heading={HEADINGS} rows={rows} size="sm" showPagination />
            </Box>
            {data.count > rows.length && (
              <Text fontSize="xs" color="gray.500" mt="6px">
                Showing the first {rows.length} of {data.count}. Narrow the filters to see the rest.
              </Text>
            )}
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

function NoWrap({ children }) {
  return (
    <Text as="span" whiteSpace="nowrap">
      {children}
    </Text>
  );
}

function FilterBox({ label, children, width = "170px" }) {
  return (
    <Flex direction="column" gap="2px" width={width}>
      <Text fontSize="xs" color="gray.500">
        {label}
      </Text>
      {children}
    </Flex>
  );
}

export default PaymentAdvicePage;

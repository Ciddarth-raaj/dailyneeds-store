import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Checkbox,
  HStack,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalHeader,
  ModalOverlay,
  Select,
  Spinner,
  Stack,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useToast,
} from "@chakra-ui/react";

import GlobalWrapper from "../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../components/CustomContainer";
import PayslipDetail from "../../components/payslip/PayslipDetail";
import TeamPayslipHelper from "../../helper/teamPayslip";
import { runPayslipExport, buildExportZip } from "../../util/payslipExport";
import {
  selectableIds,
  toggleAll,
  toggleOne,
  teamZipName,
  base64ToBytes,
  defaultPeriod,
  recentMonths,
  periodKey,
  parsePeriodKey,
  statusOf,
  filterTeam,
  failureMessage,
} from "../../util/teamPayslip";

/**
 * TEAM PAYSLIPS - a reporting manager's view of the published payslips of the
 * people who report to them.
 *
 * WHO IS LISTED IS THE SERVER'S DECISION: the employees whose First Level
 * approver (Attendance Approver Setup) is the signed-in employee. Nothing on
 * this screen names a manager.
 *
 * THE MANAGER'S COPY, ON SCREEN AND AS PDF. The server strips bank, PAN,
 * PF, ESI, advance and CTC details before anything leaves it; the screen uses
 * the same `PayslipDetail` the employee and payroll use (its sections for
 * those details simply have nothing to show), and the PDFs are rendered from
 * the same stripped copy.
 *
 * DOWNLOAD: one from the payslip view, or several by ticking rows. One file
 * downloads as a PDF; several as one ZIP, fetched 25 at a time. Anything the
 * server would not hand over is named in a report inside the ZIP. Every open
 * and every download is logged on the server.
 */
const SKIP_TEXT = "not downloaded - no longer published, or no longer reports to you";

function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function TeamPayslips() {
  const toast = useToast();
  const months = useMemo(() => recentMonths(12), []);
  const [period, setPeriod] = useState(defaultPeriod());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [downloading, setDownloading] = useState(null); // null, or { done, total }

  const [open, setOpen] = useState(null); // the row being viewed
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelected(new Set());
    try {
      const res = await TeamPayslipHelper.list(period.year, period.month);
      const msg = failureMessage(res);
      if (msg) {
        setRows([]);
        setError(msg);
      } else {
        setRows(res.employees || []);
      }
    } catch (err) {
      setRows([]);
      setError("Could not reach the server");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const view = async (row) => {
    setOpen(row);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const res = await TeamPayslipHelper.detail(row.employee_id, period.year, period.month);
      const msg = failureMessage(res);
      if (msg) setDetailError(msg);
      else setDetail(res.payslip);
    } catch (err) {
      setDetailError("Could not reach the server");
    } finally {
      setDetailLoading(false);
    }
  };

  const close = () => {
    // Drop the figures from memory as soon as the payslip is closed.
    setOpen(null);
    setDetail(null);
    setDetailError(null);
  };

  const visible = filterTeam(rows, search);
  const publishedCount = rows.filter((r) => r.published).length;
  const visibleSelectable = selectableIds(visible);
  const allVisibleOn = visibleSelectable.length > 0 && visibleSelectable.every((id) => selected.has(id));
  const someVisibleOn = visibleSelectable.some((id) => selected.has(id));
  const nameOf = (id) => {
    const r = rows.find((x) => Number(x.employee_id) === Number(id));
    return r ? `${r.employee_name} (#${r.employee_id})` : `#${id}`;
  };

  /**
   * Download `ids` for the month on screen: one PDF when it is one file,
   * otherwise one ZIP (with a report of anything left out).
   */
  const download = async (ids) => {
    if (!ids.length || downloading) return;
    const { year, month } = period;
    setDownloading({ done: 0, total: ids.length });
    try {
      const result = await runPayslipExport({
        plan: { employee_ids: ids, batch_size: 25 },
        fetchBatch: (batch) => TeamPayslipHelper.download(batch, year, month),
        onProgress: ({ done, total }) => setDownloading({ done, total }),
      });
      result.skipped = result.skipped.map((x) => ({ ...x, reason: SKIP_TEXT }));
      if (result.files.length === 0) {
        toast({ title: "Nothing could be downloaded", description: "No longer published, or no longer reports to you.", status: "error", duration: 6000 });
        return;
      }
      if (result.files.length === 1 && result.complete) {
        const f = result.files[0];
        saveBlob(new Blob([base64ToBytes(f.pdf_base64)], { type: "application/pdf" }), f.file_name);
      } else {
        const { default: JSZip } = await import("jszip");
        const blob = await buildExportZip(JSZip, { result, year, month, nameOf });
        saveBlob(blob, teamZipName(year, month, result.complete));
      }
      if (result.complete) {
        toast({ title: `Downloaded ${result.files.length} payslip${result.files.length === 1 ? "" : "s"}`, status: "success", duration: 3000 });
      } else {
        toast({
          title: `Downloaded ${result.files.length} of ${result.total}`,
          description: "The ZIP has a report naming the payslips that were left out.",
          status: "warning",
          duration: 7000,
        });
      }
    } catch (err) {
      toast({ title: "The download failed", status: "error", duration: 5000 });
    } finally {
      setDownloading(null);
    }
  };

  const body = (
    <Stack spacing={4}>
      <Alert status="info" fontSize="sm" borderRadius="md">
        <AlertIcon />
        You see the published payslips of the people whose First Level approver is you. Bank, PAN, PF, ESI,
        advance and CTC details are not shown or downloaded. Every payslip you open or download is recorded.
      </Alert>

      <HStack spacing={3} flexWrap="wrap">
        <Select
          maxW="220px"
          size="sm"
          value={periodKey(period)}
          onChange={(e) => {
            const p = parsePeriodKey(e.target.value);
            if (p) setPeriod(p);
          }}
        >
          {months.map((m) => (
            <option key={periodKey(m)} value={periodKey(m)}>
              {m.label}
            </option>
          ))}
        </Select>
        <Input
          maxW="280px"
          size="sm"
          placeholder="Search name, ID, designation, outlet"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {!loading && !error ? (
          <Text fontSize="sm" color="gray.600">
            {publishedCount} of {rows.length} published
          </Text>
        ) : null}
        <Button
          size="sm"
          colorScheme="purple"
          isDisabled={selected.size === 0 || Boolean(downloading)}
          isLoading={Boolean(downloading)}
          loadingText={downloading ? `Downloading ${downloading.done}/${downloading.total}` : undefined}
          leftIcon={<i className="fa fa-download" />}
          onClick={() => download([...selected])}
        >
          Download selected ({selected.size})
        </Button>
      </HStack>

      {loading ? (
        <Spinner />
      ) : error ? (
        <Alert status="error" borderRadius="md">
          <AlertIcon />
          {error}
        </Alert>
      ) : rows.length === 0 ? (
        <Alert status="warning" borderRadius="md">
          <AlertIcon />
          Nobody reports to you. HR sets reporting managers as the First Level approver in Attendance Approver
          Setup.
        </Alert>
      ) : (
        <Box overflowX="auto">
          <Table size="sm">
            <Thead>
              <Tr>
                <Th w="1%">
                  <Checkbox
                    aria-label="Select all published payslips"
                    isChecked={allVisibleOn}
                    isIndeterminate={someVisibleOn && !allVisibleOn}
                    isDisabled={visibleSelectable.length === 0}
                    onChange={() => setSelected((cur) => toggleAll(cur, visible))}
                  />
                </Th>
                <Th>Employee</Th>
                <Th>Designation</Th>
                <Th>Outlet</Th>
                <Th>Status</Th>
                <Th />
              </Tr>
            </Thead>
            <Tbody>
              {visible.map((r) => {
                const s = statusOf(r);
                return (
                  <Tr key={r.employee_id}>
                    <Td>
                      <Checkbox
                        aria-label={`Select ${r.employee_name}`}
                        isChecked={selected.has(Number(r.employee_id))}
                        isDisabled={!s.canOpen}
                        onChange={() => setSelected((cur) => toggleOne(cur, r.employee_id))}
                      />
                    </Td>
                    <Td>
                      <Text fontWeight="medium">{r.employee_name}</Text>
                      <Text fontSize="xs" color="gray.500">
                        #{r.employee_id}
                        {r.active ? "" : " · Left"}
                      </Text>
                    </Td>
                    <Td>{r.designation_name || "—"}</Td>
                    <Td>{r.store_name || "—"}</Td>
                    <Td>
                      <Badge colorScheme={s.color}>{s.label}</Badge>
                    </Td>
                    <Td textAlign="right">
                      <Button size="xs" colorScheme="purple" isDisabled={!s.canOpen} onClick={() => view(r)}>
                        View
                      </Button>
                    </Td>
                  </Tr>
                );
              })}
            </Tbody>
          </Table>
        </Box>
      )}

      <Modal isOpen={Boolean(open)} onClose={close} size="lg" scrollBehavior="inside">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>
            {open ? open.employee_name : ""}
            <Text fontSize="xs" color="gray.500" fontWeight="normal">
              Manager&apos;s copy · no bank, PF, ESI, advance or CTC details
            </Text>
            {open && detail ? (
              <Button
                mt={2}
                size="xs"
                variant="outline"
                colorScheme="purple"
                leftIcon={<i className="fa fa-download" />}
                isLoading={Boolean(downloading)}
                onClick={() => download([Number(open.employee_id)])}
              >
                Download PDF
              </Button>
            ) : null}
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={6}>
            {detailLoading ? (
              <Spinner />
            ) : detailError ? (
              <Alert status="error" borderRadius="md">
                <AlertIcon />
                {detailError}
              </Alert>
            ) : (
              <PayslipDetail snapshot={detail} />
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </Stack>
  );

  return (
    <GlobalWrapper title="Team Payslips" permissionKey={["view_team_payslips"]}>
      <CustomContainer title="Team Payslips" subtitle="Published payslips of the people who report to you.">
        {body}
      </CustomContainer>
    </GlobalWrapper>
  );
}

export default TeamPayslips;

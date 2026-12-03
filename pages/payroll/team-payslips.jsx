import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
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
} from "@chakra-ui/react";

import GlobalWrapper from "../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../components/CustomContainer";
import PayslipDetail from "../../components/payslip/PayslipDetail";
import TeamPayslipHelper from "../../helper/teamPayslip";
import {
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
 * VIEW ONLY. The payslip shown is the manager's copy the server strips of
 * bank, PAN, PF, ESI, advance and CTC details, rendered by the same
 * `PayslipDetail` the employee and payroll use - its sections for those
 * details simply have nothing to show. There is no download or print button,
 * and every open is logged on the server.
 */
function TeamPayslips() {
  const months = useMemo(() => recentMonths(12), []);
  const [period, setPeriod] = useState(defaultPeriod());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");

  const [open, setOpen] = useState(null); // the row being viewed
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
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

  const body = (
    <Stack spacing={4}>
      <Alert status="info" fontSize="sm" borderRadius="md">
        <AlertIcon />
        You see the published payslips of the people whose First Level approver is you. Bank, PAN, PF, ESI,
        advance and CTC details are not shown. Every payslip you open is recorded.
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
              Manager&apos;s copy · view only
            </Text>
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={6} onContextMenu={(e) => e.preventDefault()} userSelect="none">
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

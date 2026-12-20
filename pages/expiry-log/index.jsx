import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  Grid,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Select,
  Stack,
  Text,
} from "@chakra-ui/react";
import toast from "react-hot-toast";
import GlobalWrapper from "../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../components/CustomContainer";
import AgGrid from "../../components/AgGrid";
import useOutlets from "../../customHooks/useOutlets";
import {
  getExpiryLog,
  getExpiryLogConfig,
  getExpiryLogSuppliers,
  updateExpiryEntry,
} from "../../helper/expiryLog";
import {
  DAY_FILTERS,
  STATUSES,
  daysLeftText,
  expiryText,
  isNear,
  isOverdue,
  istToday,
  statusOf,
  returnOf,
  isNoReturn,
  lifeText,
} from "../../util/expiryLog";

const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

function ExpiryLog() {
  const router = useRouter();
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState("");
  const { outlets } = useOutlets({ directory: true });
  const [suppliers, setSuppliers] = useState([]);
  const [filters, setFilters] = useState({ outlet_id: "", status: "open", days: "", supplier: "", precision: "", return_flag: "", not_in_master: false, q: "" });
  const [qInput, setQInput] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getExpiryLogConfig()
      .then((r) => (r && r.code === 200 ? setConfig(r.data) : setConfigError((r && r.msg) || "You do not have access to the expiry log")))
      .catch(() => setConfigError("Could not reach the server"));
    getExpiryLogSuppliers()
      .then((r) => r && r.code === 200 && setSuppliers(r.data || []))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await getExpiryLog({ ...filters, not_in_master: filters.not_in_master ? "1" : "" });
      if (r.code === 200) setRows(r.data || []);
      else toast.error(r.msg || "Could not load the log");
    } catch (e) {
      toast.error("Could not reach the server");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (config) load();
  }, [config, load]);

  const nearDays = (config && config.near_expiry_days) || 45;
  const canEdit = (row) =>
    !!config && (config.can_manage || config.all_stores || (config.can_add && Number(row.outlet_id) === Number(config.outlet_id)));

  const summary = useMemo(() => {
    const open = rows.filter((r) => r.status === "open");
    const sum = (list) => list.reduce((s, r) => s + Number(r.value_at_mrp || 0), 0);
    const overdue = open.filter(isOverdue);
    const near = open.filter((r) => isNear(r, nearDays));
    return {
      open: { count: open.length, value: sum(open) },
      overdue: { count: overdue.length, value: sum(overdue) },
      near: { count: near.length, value: sum(near) },
      notInMaster: rows.filter((r) => r.item_code == null).length,
      noReturn: { count: open.filter((r) => isNoReturn(r.return_allowed)).length, value: sum(open.filter((r) => isNoReturn(r.return_allowed))) },
    };
  }, [rows, nearDays]);

  const colDefs = useMemo(
    () => [
      {
        field: "days_left",
        headerName: "Days Left",
        valueGetter: (p) => daysLeftText(p.data?.days_left),
        comparator: (a, b, nodeA, nodeB) => (nodeA?.data?.days_left ?? Infinity) - (nodeB?.data?.days_left ?? Infinity),
        width: 130,
      },
      { field: "expiry_date", headerName: "Expiry", valueGetter: (p) => expiryText(p.data), width: 170 },
      { field: "item_name", headerName: "Item", flex: 2, minWidth: 220 },
      { field: "item_code", headerName: "Item Code", valueGetter: (p) => (p.data?.item_code == null ? "Not in master" : p.data.item_code) },
      { field: "brand_name", headerName: "Brand", hideByDefault: true },
      { field: "outlet_name", headerName: "Outlet", valueGetter: (p) => p.data?.outlet_name || p.data?.outlet_code },
      {
        field: "return_allowed",
        headerName: "Purchase Return",
        type: "badge-column",
        valueGetter: (p) => returnOf(p.data?.return_allowed),
        width: 150,
      },
      {
        field: "item_shelf_life_days",
        headerName: "Shelf Life",
        valueGetter: (p) =>
          lifeText({ value: p.data?.item_shelf_life_value, unit: p.data?.item_shelf_life_unit, days: p.data?.item_shelf_life_days }),
        comparator: (a, b, nodeA, nodeB) => (nodeA?.data?.item_shelf_life_days ?? Infinity) - (nodeB?.data?.item_shelf_life_days ?? Infinity),
      },
      { field: "qty", headerName: "Qty (pcs)", width: 110 },
      { field: "mrp", headerName: "MRP", valueGetter: (p) => p.data?.mrp ?? p.data?.master_mrp ?? "" },
      { field: "value_at_mrp", headerName: "Value at MRP", valueGetter: (p) => (p.data?.value_at_mrp == null ? "" : Number(p.data.value_at_mrp)) },
      { field: "supplier_name", headerName: "Supplier" },
      {
        field: "status",
        headerName: "Status",
        type: "badge-column",
        valueGetter: (p) => statusOf(p.data?.status),
      },
      { field: "capture_mode", headerName: "Captured By", hideByDefault: true },
      { field: "scanned_barcode", headerName: "Barcode", hideByDefault: true },
      { field: "created_by_name", headerName: "Logged By" },
      { field: "created_at", headerName: "Logged At", type: "datetime" },
      { field: "updated_by_name", headerName: "Last Changed By", hideByDefault: true },
      {
        field: "actions",
        headerName: "Action",
        type: "action-icons",
        valueGetter: (p) => [
          {
            label: "Change qty / status",
            iconType: "edit",
            disabled: !canEdit(p.data || {}),
            onClick: () => setEditing({ id: p.data.id, item_name: p.data.item_name, qty: String(p.data.qty), status: p.data.status }),
          },
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config]
  );

  const saveEdit = async () => {
    const qty = Number(editing.qty);
    if (!Number.isInteger(qty) || qty < 0) return toast.error("Qty must be a whole number");
    setSaving(true);
    try {
      const r = await updateExpiryEntry(editing.id, { qty, status: editing.status });
      if (r.code !== 200) return toast.error(r.msg || "Could not save");
      setRows((list) => list.map((x) => (x.id === r.data.id ? r.data : x)));
      setEditing(null);
      toast.success("Updated");
    } catch (e) {
      toast.error("Could not reach the server");
    } finally {
      setSaving(false);
    }
  };

  const setF = (patch) => setFilters((f) => ({ ...f, ...patch }));

  const tiles = [
    { label: "Open entries", ...summary.open, color: "purple", onClick: () => setF({ status: "open", days: "" }) },
    { label: "Expired, still open", ...summary.overdue, color: "red", onClick: () => setF({ status: "open", days: "0" }) },
    { label: `Within ${nearDays} days`, ...summary.near, color: "orange", onClick: () => setF({ status: "open", days: String(nearDays) }) },
  ];

  return (
    <GlobalWrapper title="Expiry Log" permissionKey="view_expiry_log">
      <CustomContainer
        title="Expiry Log"
        filledHeader
        rightSection={
          config && config.can_add ? (
            <Button colorScheme="purple" size="sm" onClick={() => router.push("/expiry-log/capture")}>
              Capture
            </Button>
          ) : null
        }
      >
        {configError ? (
          <Text color="red.500">{configError}</Text>
        ) : (
          <>
            <Grid templateColumns={{ base: "1fr", md: "repeat(4, 1fr)" }} gap={3} mb={4}>
              {tiles.map((t) => (
                <Box key={t.label} as="button" textAlign="left" p={3} borderRadius="md" borderWidth="2px" borderColor={`${t.color}.100`} bg="white" onClick={t.onClick}>
                  <Text fontSize="xs" color={`${t.color}.600`} fontWeight={700} textTransform="uppercase">
                    {t.label}
                  </Text>
                  <Text fontSize="2xl" fontWeight={700} lineHeight="short">
                    {t.count}
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    {money(t.value)} at MRP
                  </Text>
                </Box>
              ))}
              <Box
                as="button"
                textAlign="left"
                p={3}
                borderRadius="md"
                borderWidth="2px"
                borderColor="gray.100"
                bg="white"
                onClick={() => setF({ not_in_master: !filters.not_in_master })}
              >
                <Text fontSize="xs" color="gray.600" fontWeight={700} textTransform="uppercase">
                  Not in master (for buyer)
                </Text>
                <Text fontSize="2xl" fontWeight={700} lineHeight="short">
                  {summary.notInMaster}
                </Text>
                <Text fontSize="xs" color="gray.500">
                  As of {istToday()}
                </Text>
              </Box>
            </Grid>

            <Flex gap={3} mb={4} wrap="wrap" align="flex-end">
              {config && config.all_stores && (
                <FormControl w="200px">
                  <FormLabel fontSize="xs">Outlet</FormLabel>
                  <Select size="sm" value={filters.outlet_id} onChange={(e) => setF({ outlet_id: e.target.value })}>
                    <option value="">All outlets</option>
                    {(outlets || []).map((o) => (
                      <option key={o.outlet_id ?? o.id} value={String(o.outlet_id ?? o.id)}>
                        {o.outlet_name ?? o.name}
                      </option>
                    ))}
                  </Select>
                </FormControl>
              )}
              <FormControl w="220px">
                <FormLabel fontSize="xs">Days left</FormLabel>
                <Select size="sm" value={filters.days} onChange={(e) => setF({ days: e.target.value })}>
                  {DAY_FILTERS(nearDays).map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </FormControl>
              <FormControl w="160px">
                <FormLabel fontSize="xs">Status</FormLabel>
                <Select size="sm" value={filters.status} onChange={(e) => setF({ status: e.target.value })}>
                  <option value="">All</option>
                  {STATUSES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </FormControl>
              <FormControl w="220px">
                <FormLabel fontSize="xs">Supplier</FormLabel>
                <Select size="sm" value={filters.supplier} onChange={(e) => setF({ supplier: e.target.value })}>
                  <option value="">All suppliers</option>
                  {suppliers.map((s) => (
                    <option key={s.supplier_code} value={s.supplier_code}>
                      {s.supplier_name}
                    </option>
                  ))}
                </Select>
              </FormControl>
              <FormControl w="160px">
                <FormLabel fontSize="xs">Purchase return</FormLabel>
                <Select size="sm" value={filters.return_flag} onChange={(e) => setF({ return_flag: e.target.value })}>
                  <option value="">Any</option>
                  <option value="no">No return only</option>
                  <option value="yes">Returnable only</option>
                </Select>
              </FormControl>
              <FormControl w="150px">
                <FormLabel fontSize="xs">Date printed</FormLabel>
                <Select size="sm" value={filters.precision} onChange={(e) => setF({ precision: e.target.value })}>
                  <option value="">Any</option>
                  <option value="day">Full date</option>
                  <option value="month">Month only</option>
                  <option value="none">No date</option>
                </Select>
              </FormControl>
              <FormControl w="200px">
                <FormLabel fontSize="xs">Item</FormLabel>
                <Input
                  size="sm"
                  placeholder="Name or item code, then Enter"
                  value={qInput}
                  onChange={(e) => setQInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && setF({ q: qInput.trim() })}
                  onBlur={() => setF({ q: qInput.trim() })}
                />
              </FormControl>
              <Checkbox isChecked={filters.not_in_master} onChange={(e) => setF({ not_in_master: e.target.checked })}>
                Not in master only
              </Checkbox>
            </Flex>

            <Text fontSize="xs" color="gray.500" mb={2}>
              Open entries past their expiry are shown in red; no-return items have a red bar on the left and are in bold
              ({summary.noReturn.count} open, {money(summary.noReturn.value)} at MRP). Use the grid&apos;s export for Excel.
            </Text>

            <AgGrid
              rowData={rows}
              columnDefs={colDefs}
              tableKey="expiry-log"
              loading={loading}
              gridOptions={{
                getRowId: (p) => String(p.data?.id),
                getRowStyle: (p) => {
                  const base = isOverdue(p.data)
                    ? { background: "#FED7D7", color: "#9B2C2C" }
                    : isNear(p.data, nearDays)
                    ? { background: "#FEFCBF" }
                    : {};
                  // No-return items: a thick red bar on the left of the row.
                  return isNoReturn(p.data?.return_allowed) ? { ...base, boxShadow: "inset 6px 0 0 #C53030", fontWeight: 600 } : base;
                },
              }}
            />
          </>
        )}

        <Modal isOpen={!!editing} onClose={() => setEditing(null)} isCentered>
          <ModalOverlay />
          <ModalContent mx={3}>
            <ModalHeader>Change qty / status</ModalHeader>
            <ModalBody>
              {editing && (
                <Stack spacing={3}>
                  <Text fontWeight={600}>{editing.item_name}</Text>
                  <FormControl>
                    <FormLabel>Qty (pieces)</FormLabel>
                    <Input type="number" inputMode="numeric" min={0} value={editing.qty} onChange={(e) => setEditing({ ...editing, qty: e.target.value })} />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Status</FormLabel>
                    <Select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                      {STATUSES.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </Select>
                  </FormControl>
                  {editing.status !== "open" && (
                    <Badge colorScheme={statusOf(editing.status).colorScheme} alignSelf="flex-start">
                      Closes the entry: it leaves the open list
                    </Badge>
                  )}
                </Stack>
              )}
            </ModalBody>
            <ModalFooter gap={2}>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button colorScheme="purple" onClick={saveEdit} isLoading={saving}>
                Save
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </CustomContainer>
    </GlobalWrapper>
  );
}

export default ExpiryLog;

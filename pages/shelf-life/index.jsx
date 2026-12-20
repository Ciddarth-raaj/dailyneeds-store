import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import {
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Radio,
  RadioGroup,
  Select,
  Stack,
  Text,
} from "@chakra-ui/react";
import toast from "react-hot-toast";
import GlobalWrapper from "../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../components/CustomContainer";
import AgGrid from "../../components/AgGrid";
import { getShelfLifeConfig, getShelfLifeList, getShelfLifeSuppliers, updateShelfLife } from "../../helper/shelfLife";
import { UNITS, dateSourceOf, netQtyText, printedAs, shelfLifeText } from "../../util/shelfLife";

function ShelfLifeList() {
  const router = useRouter();
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState("");
  const [suppliers, setSuppliers] = useState([]);
  const [filters, setFilters] = useState({ supplier: "", not_in_master: false, q: "" });
  const [qInput, setQInput] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getShelfLifeConfig()
      .then((r) => (r && r.code === 200 ? setConfig(r.data) : setConfigError((r && r.msg) || "You do not have access to shelf life")))
      .catch(() => setConfigError("Could not reach the server"));
    getShelfLifeSuppliers()
      .then((r) => r && r.code === 200 && setSuppliers(r.data || []))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await getShelfLifeList({ ...filters, not_in_master: filters.not_in_master ? "1" : "" });
      if (r.code === 200) setRows(r.data || []);
      else toast.error(r.msg || "Could not load the list");
    } catch (e) {
      toast.error("Could not reach the server");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (config) load();
  }, [config, load]);

  const setF = (patch) => setFilters((f) => ({ ...f, ...patch }));

  const colDefs = useMemo(
    () => [
      { field: "item_name", headerName: "Item", flex: 2, minWidth: 220 },
      { field: "item_code", headerName: "Item Code", valueGetter: (p) => (p.data?.item_code == null ? "Not in master" : p.data.item_code) },
      { field: "shelf_life", headerName: "Shelf Life", valueGetter: (p) => shelfLifeText(p.data), minWidth: 170 },
      { field: "shelf_life_days", headerName: "Days" },
      { field: "net_qty", headerName: "Net Qty", valueGetter: (p) => netQtyText(p.data) },
      { field: "printed_as", headerName: "Printed As", valueGetter: (p) => printedAs(p.data), minWidth: 200 },
      { field: "date_source", headerName: "Entered", type: "badge-column", valueGetter: (p) => dateSourceOf(p.data) },
      { field: "brand_name", headerName: "Brand" },
      { field: "supplier_name", headerName: "Supplier" },
      { field: "scanned_barcode", headerName: "Barcode", hideByDefault: true },
      { field: "outlet_name", headerName: "Captured At", hideByDefault: true },
      { field: "updated_by_name", headerName: "Recorded By" },
      { field: "updated_at", headerName: "Recorded On", type: "datetime" },
      {
        field: "actions",
        headerName: "Action",
        type: "action-icons",
        valueGetter: (p) => [
          {
            label: "Correct shelf life",
            iconType: "edit",
            disabled: !(config && config.can_add),
            onClick: () =>
              setEditing({ id: p.data.id, item_name: p.data.item_name, value: String(p.data.shelf_life_value), unit: p.data.shelf_life_unit }),
          },
        ],
      },
    ],
    [config]
  );

  const saveEdit = async () => {
    const value = Number(editing.value);
    if (!Number.isInteger(value) || value < 1) return toast.error("Enter a whole number");
    setSaving(true);
    try {
      const r = await updateShelfLife(editing.id, { source: "best_before", value, unit: editing.unit });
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

  return (
    <GlobalWrapper title="Shelf Life" permissionKey="view_shelf_life">
      <CustomContainer
        title="Shelf Life"
        filledHeader
        rightSection={
          config && config.can_add ? (
            <Button colorScheme="purple" size="sm" onClick={() => router.push("/shelf-life/capture")}>
              Capture
            </Button>
          ) : null
        }
      >
        {configError ? (
          <Text color="red.500">{configError}</Text>
        ) : (
          <>
            <Flex gap={3} mb={4} wrap="wrap" align="flex-end">
              <FormControl w="240px">
                <FormLabel fontSize="xs">Item</FormLabel>
                <Input
                  size="sm"
                  placeholder="Name, item code or barcode, then Enter"
                  value={qInput}
                  onChange={(e) => setQInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && setF({ q: qInput.trim() })}
                  onBlur={() => setF({ q: qInput.trim() })}
                />
              </FormControl>
              <FormControl w="240px">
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
              <Checkbox isChecked={filters.not_in_master} onChange={(e) => setF({ not_in_master: e.target.checked })}>
                Not in master only
              </Checkbox>
              <Text fontSize="sm" color="gray.500">
                {rows.length} items
              </Text>
            </Flex>

            <AgGrid
              rowData={rows}
              columnDefs={colDefs}
              tableKey="shelf-life"
              loading={loading}
              gridOptions={{ getRowId: (p) => String(p.data?.id) }}
            />
          </>
        )}

        <Modal isOpen={!!editing} onClose={() => setEditing(null)} isCentered>
          <ModalOverlay />
          <ModalContent mx={3}>
            <ModalHeader>Correct shelf life</ModalHeader>
            <ModalBody>
              {editing && (
                <Stack spacing={3}>
                  <Text fontWeight={600}>{editing.item_name}</Text>
                  <Input type="number" inputMode="numeric" min={1} value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} />
                  <RadioGroup value={editing.unit} onChange={(v) => setEditing({ ...editing, unit: v })}>
                    <Stack direction="row" spacing={5}>
                      {UNITS.map((u) => (
                        <Radio key={u.key} value={u.key}>
                          {u.label}
                        </Radio>
                      ))}
                    </Stack>
                  </RadioGroup>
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

export default ShelfLifeList;

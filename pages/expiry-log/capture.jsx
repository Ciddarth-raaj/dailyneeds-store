import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  Badge,
  Box,
  Button,
  Divider,
  Flex,
  FormControl,
  FormLabel,
  Image,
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
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import toast from "react-hot-toast";
import GlobalWrapper from "../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../components/CustomContainer";
import BarcodeScanner from "../../components/expiryLog/BarcodeScanner";
import useOutlets from "../../customHooks/useOutlets";
import {
  getExpiryLogConfig,
  lookupBarcode,
  saveExpiryEntry,
  searchItems,
} from "../../helper/expiryLog";
import { DATE_OPTIONS, buildSaveBody, daysLeftText, expiryText } from "../../util/expiryLog";

const EMPTY_FORM = {
  item: null,
  notInMasterName: "",
  barcode: "",
  captureMode: "manual",
  mrp: "",
  precision: "day",
  expiryDay: "",
  expiryMonth: "",
  mfg: "",
  batch: "",
  qty: "",
};

const itemName = (i) => (i ? i.de_display_name || i.de_name || `Item ${i.product_id}` : "");

function ItemRow({ item, onPick }) {
  return (
    <Flex
      as="button"
      type="button"
      w="100%"
      textAlign="left"
      gap={3}
      p={2}
      borderWidth="1px"
      borderRadius="md"
      bg="white"
      align="center"
      onClick={() => onPick(item)}
      _hover={{ bg: "purple.50" }}
    >
      <Box w="48px" h="48px" flexShrink={0} bg="gray.50" borderRadius="md" overflow="hidden">
        {item.image_url ? <Image src={item.image_url} alt="" w="100%" h="100%" objectFit="contain" /> : null}
      </Box>
      <Box flex={1} minW={0}>
        <Text fontWeight={600} fontSize="sm" noOfLines={2}>
          {itemName(item)}
        </Text>
        <Text fontSize="xs" color="gray.500">
          {item.product_id}
          {item.brand_name ? ` · ${item.brand_name}` : ""}
          {item.mrp != null ? ` · MRP ₹${item.mrp}` : ""}
        </Text>
      </Box>
    </Flex>
  );
}

function ExpiryCapture() {
  const router = useRouter();
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState("");
  const { outlets } = useOutlets({ directory: true });
  const [outletId, setOutletId] = useState("");

  // step: scan -> (pick) -> confirm
  const [step, setStep] = useState("scan");
  const [manualCode, setManualCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [choices, setChoices] = useState([]);
  const [q, setQ] = useState("");
  const [qMrp, setQMrp] = useState("");
  const [results, setResults] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [duplicate, setDuplicate] = useState(null);
  const [saved, setSaved] = useState([]);
  const qtyRef = useRef(null);

  useEffect(() => {
    getExpiryLogConfig()
      .then((r) => {
        if (r && r.code === 200) {
          setConfig(r.data);
          if (r.data.outlet_id) setOutletId(String(r.data.outlet_id));
        } else setConfigError((r && r.msg) || "You do not have access to the expiry log");
      })
      .catch(() => setConfigError("Could not reach the server"));
  }, []);

  const outletName = useMemo(() => {
    const o = (outlets || []).find((x) => String(x.outlet_id ?? x.id) === String(outletId));
    return o ? o.outlet_name ?? o.name : outletId ? `Outlet ${outletId}` : "";
  }, [outlets, outletId]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const reset = () => {
    setStep("scan");
    setManualCode("");
    setNotice("");
    setChoices([]);
    setQ("");
    setQMrp("");
    setResults(null);
    setForm(EMPTY_FORM);
    setDuplicate(null);
  };

  const confirmItem = (item, extra = {}) => {
    set({ item, notInMasterName: "", mrp: item && item.mrp != null ? String(item.mrp) : "", ...extra });
    setStep("confirm");
    setTimeout(() => qtyRef.current && qtyRef.current.focus(), 50);
  };

  const onBarcode = async (code) => {
    const c = String(code || "").trim();
    if (!c) return;
    setBusy(true);
    setNotice("");
    try {
      const r = await lookupBarcode(c, outletId);
      if (r.code === 200) {
        const items = r.data.items || [];
        set({ barcode: r.data.barcode, captureMode: "barcode" });
        if (items.length === 1) confirmItem(items[0], { barcode: r.data.barcode, captureMode: "barcode" });
        else {
          setChoices(items);
          setStep("pick");
        }
      } else if (r.code === 404) {
        set({ barcode: c, captureMode: "barcode" });
        setNotice(`Barcode ${c} is not in the item master. Search by name, or save it as Not in master.`);
        setChoices([]);
        setStep("pick");
      } else {
        toast.error(r.msg || "Lookup failed");
      }
    } catch (e) {
      toast.error("Could not reach the server");
    } finally {
      setBusy(false);
    }
  };

  const runSearch = async () => {
    if (q.trim().length < 2) return;
    setBusy(true);
    try {
      const r = await searchItems(q.trim(), qMrp, outletId);
      if (r.code === 200) setResults(r.data || []);
      else toast.error(r.msg || "Search failed");
    } catch (e) {
      toast.error("Could not reach the server");
    } finally {
      setBusy(false);
    }
  };

  const save = async (onDuplicate) => {
    const built = buildSaveBody(form);
    if (built.error) return toast.error(built.error);
    const body = { ...built.body };
    if (config && config.all_stores) body.outlet_id = Number(outletId);
    if (onDuplicate) {
      body.on_duplicate = onDuplicate;
      body.duplicate_id = duplicate.id;
    }
    setBusy(true);
    try {
      const r = await saveExpiryEntry(body);
      if (r.code !== 200) return toast.error(r.msg || "Could not save");
      if (r.data.duplicate) {
        setDuplicate(r.data.duplicate);
        return;
      }
      const e = r.data.entry;
      toast.success(r.data.merged === "add" ? "Added to the existing entry" : r.data.merged === "replace" ? "Entry updated" : "Saved");
      setSaved((s) => [e, ...s.filter((x) => x.id !== e.id)].slice(0, 20));
      reset();
    } catch (e) {
      toast.error("Could not reach the server");
    } finally {
      setBusy(false);
    }
  };

  if (configError) {
    return (
      <GlobalWrapper title="Expiry Capture" permissionKey="add_expiry_log">
        <CustomContainer title="Expiry Capture" filledHeader>
          <Text color="red.500">{configError}</Text>
        </CustomContainer>
      </GlobalWrapper>
    );
  }

  const noOutlet = config && !outletId;

  return (
    <GlobalWrapper title="Expiry Capture" permissionKey="add_expiry_log">
      <CustomContainer
        title="Expiry Capture"
        filledHeader
        rightSection={
          <Button size="sm" onClick={() => router.push("/expiry-log")}>
            View log
          </Button>
        }
      >
        <Box maxW="520px" mx="auto">
          {!config ? (
            <Spinner />
          ) : (
            <>
              <Flex align="center" gap={2} mb={3} wrap="wrap">
                <Text fontSize="sm" color="gray.500">
                  Outlet
                </Text>
                {config.all_stores ? (
                  <Select size="sm" maxW="240px" value={outletId} onChange={(e) => setOutletId(e.target.value)} isDisabled={step !== "scan"}>
                    <option value="">Choose outlet</option>
                    {(outlets || []).map((o) => (
                      <option key={o.outlet_id ?? o.id} value={String(o.outlet_id ?? o.id)}>
                        {o.outlet_name ?? o.name}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Badge colorScheme="purple" fontSize="sm">
                    {outletName || "Not set on your login"}
                  </Badge>
                )}
              </Flex>

              {noOutlet ? (
                <Text color="red.500">{config.all_stores ? "Choose the outlet first." : "Your login has no outlet. Ask HR to set your store."}</Text>
              ) : null}

              {!noOutlet && step === "scan" && (
                <Stack spacing={4}>
                  <BarcodeScanner onDetected={onBarcode} />
                  <Flex gap={2}>
                    <Input
                      size="lg"
                      inputMode="numeric"
                      placeholder="Or type the barcode"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && onBarcode(manualCode)}
                    />
                    <Button size="lg" onClick={() => onBarcode(manualCode)} isLoading={busy}>
                      Find
                    </Button>
                  </Flex>
                  <Button
                    variant="outline"
                    onClick={() => {
                      set({ captureMode: "manual", barcode: "" });
                      setStep("pick");
                    }}
                  >
                    No barcode? Search by name
                  </Button>
                </Stack>
              )}

              {!noOutlet && step === "pick" && (
                <Stack spacing={3}>
                  {notice && (
                    <Box p={3} bg="orange.50" borderRadius="md" fontSize="sm">
                      {notice}
                    </Box>
                  )}
                  {choices.length > 0 && (
                    <>
                      <Text fontWeight={600}>This barcode is on more than one item. Pick the one in hand:</Text>
                      {choices.map((i) => (
                        <ItemRow key={i.product_id} item={i} onPick={(it) => confirmItem(it)} />
                      ))}
                      <Divider />
                    </>
                  )}
                  <Text fontWeight={600}>Search the item master</Text>
                  <Flex gap={2}>
                    <Input
                      placeholder="Name, brand or item code"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && runSearch()}
                    />
                    <Input
                      w="100px"
                      placeholder="MRP"
                      inputMode="decimal"
                      value={qMrp}
                      onChange={(e) => setQMrp(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && runSearch()}
                    />
                  </Flex>
                  <Button onClick={runSearch} isLoading={busy} colorScheme="purple" variant="outline">
                    Search
                  </Button>
                  {results && results.length === 0 && <Text fontSize="sm">No match.</Text>}
                  {(results || []).map((i) => (
                    <ItemRow key={i.product_id} item={i} onPick={(it) => confirmItem(it)} />
                  ))}
                  <Divider />
                  <Text fontWeight={600}>Not in master</Text>
                  <Text fontSize="xs" color="gray.500">
                    Saves with the name you type and is flagged for the buyer.
                  </Text>
                  <Flex gap={2}>
                    <Input
                      placeholder="Name as printed on the pack"
                      value={form.notInMasterName}
                      onChange={(e) => set({ notInMasterName: e.target.value })}
                    />
                    <Button
                      onClick={() => {
                        if (!form.notInMasterName.trim()) return toast.error("Type the name first");
                        set({ item: null, mrp: qMrp });
                        setStep("confirm");
                      }}
                    >
                      Use
                    </Button>
                  </Flex>
                  <Button variant="ghost" onClick={reset}>
                    Back to scan
                  </Button>
                </Stack>
              )}

              {!noOutlet && step === "confirm" && (
                <Stack spacing={4}>
                  <Box p={3} borderWidth="1px" borderRadius="md" bg="white">
                    {form.item ? (
                      <Flex gap={3} align="center">
                        {form.item.image_url ? <Image src={form.item.image_url} alt="" w="56px" h="56px" objectFit="contain" /> : null}
                        <Box>
                          <Text fontWeight={700}>{itemName(form.item)}</Text>
                          <Text fontSize="xs" color="gray.500">
                            {form.item.product_id}
                            {form.item.brand_name ? ` · ${form.item.brand_name}` : ""}
                            {form.item.supplier_name ? ` · ${form.item.supplier_name}` : ""}
                          </Text>
                          {form.barcode ? (
                            <Text fontSize="xs" color="gray.500">
                              Barcode {form.barcode}
                            </Text>
                          ) : null}
                        </Box>
                      </Flex>
                    ) : (
                      <Box>
                        <Badge colorScheme="orange">Not in master</Badge>
                        <Text fontWeight={700} mt={1}>
                          {form.notInMasterName}
                        </Text>
                      </Box>
                    )}
                  </Box>

                  <FormControl>
                    <FormLabel>MRP on the pack (₹)</FormLabel>
                    <Input size="lg" inputMode="decimal" value={form.mrp} onChange={(e) => set({ mrp: e.target.value })} />
                  </FormControl>

                  <FormControl>
                    <FormLabel>Expiry</FormLabel>
                    <RadioGroup value={form.precision} onChange={(v) => set({ precision: v, mfg: "" })}>
                      <Stack direction="row" spacing={5}>
                        {DATE_OPTIONS.map((o) => (
                          <Radio key={o.key} value={o.key} size="lg">
                            {o.label}
                          </Radio>
                        ))}
                      </Stack>
                    </RadioGroup>
                    {form.precision === "day" && (
                      <Input mt={2} size="lg" type="date" value={form.expiryDay} onChange={(e) => set({ expiryDay: e.target.value })} />
                    )}
                    {form.precision === "month" && (
                      <>
                        <Input mt={2} size="lg" type="month" value={form.expiryMonth} onChange={(e) => set({ expiryMonth: e.target.value })} />
                        <Text fontSize="xs" color="gray.500" mt={1}>
                          Saved as the last day of the month.
                        </Text>
                      </>
                    )}
                    {form.precision === "none" && (
                      <Text fontSize="xs" color="gray.500" mt={1}>
                        No date printed on the pack.
                      </Text>
                    )}
                  </FormControl>

                  {form.precision !== "none" && (
                    <FormControl>
                      <FormLabel>MFG (optional)</FormLabel>
                      <Input
                        size="lg"
                        type={form.precision === "day" ? "date" : "month"}
                        value={form.mfg}
                        onChange={(e) => set({ mfg: e.target.value })}
                      />
                    </FormControl>
                  )}

                  <FormControl>
                    <FormLabel>Batch (optional)</FormLabel>
                    <Input size="lg" value={form.batch} onChange={(e) => set({ batch: e.target.value })} />
                  </FormControl>

                  <FormControl isRequired>
                    <FormLabel>Qty on shelf (pieces)</FormLabel>
                    <Input
                      ref={qtyRef}
                      size="lg"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      value={form.qty}
                      onChange={(e) => set({ qty: e.target.value })}
                    />
                  </FormControl>

                  <Flex gap={2}>
                    <Button size="lg" flex={1} variant="outline" onClick={reset} isDisabled={busy}>
                      Cancel
                    </Button>
                    <Button size="lg" flex={2} colorScheme="purple" onClick={() => save()} isLoading={busy}>
                      Save
                    </Button>
                  </Flex>
                </Stack>
              )}

              {saved.length > 0 && (
                <Box mt={8}>
                  <Text fontWeight={600} mb={2}>
                    Saved just now
                  </Text>
                  <Stack spacing={2}>
                    {saved.map((e) => (
                      <Flex key={e.id} justify="space-between" fontSize="sm" p={2} bg="gray.50" borderRadius="md">
                        <Text noOfLines={1} flex={1}>
                          {e.item_name}
                        </Text>
                        <Text ml={2} whiteSpace="nowrap">
                          {expiryText(e)} · {e.qty} pcs
                        </Text>
                      </Flex>
                    ))}
                  </Stack>
                </Box>
              )}
            </>
          )}
        </Box>

        <Modal isOpen={!!duplicate} onClose={() => setDuplicate(null)} isCentered>
          <ModalOverlay />
          <ModalContent mx={3}>
            <ModalHeader>Already logged</ModalHeader>
            <ModalBody>
              {duplicate && (
                <Stack spacing={1} fontSize="sm">
                  <Text fontWeight={700}>{duplicate.item_name}</Text>
                  <Text>
                    Expiry {expiryText(duplicate)} ({daysLeftText(duplicate.days_left)})
                    {duplicate.batch_no ? ` · Batch ${duplicate.batch_no}` : ""}
                  </Text>
                  <Text>
                    Open entry: <b>{duplicate.qty} pcs</b>, logged by {duplicate.created_by_name || "-"} on {String(duplicate.created_at || "").slice(0, 10)}
                  </Text>
                  <Text mt={2}>You counted {form.qty} pcs. What should happen?</Text>
                </Stack>
              )}
            </ModalBody>
            <ModalFooter>
              <Stack w="100%" spacing={2}>
                <Button colorScheme="purple" onClick={() => save("add")} isLoading={busy}>
                  Add {form.qty} to it ({duplicate ? Number(duplicate.qty) + Number(form.qty || 0) : ""} pcs)
                </Button>
                <Button variant="outline" onClick={() => save("replace")} isLoading={busy}>
                  Replace with {form.qty} pcs
                </Button>
                <Button variant="ghost" onClick={() => setDuplicate(null)}>
                  Cancel
                </Button>
              </Stack>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </CustomContainer>
    </GlobalWrapper>
  );
}

export default ExpiryCapture;

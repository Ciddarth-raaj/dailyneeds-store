import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  Badge,
  Box,
  Button,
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
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import toast from "react-hot-toast";
import GlobalWrapper from "../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../components/CustomContainer";
import ItemFinder, { ItemCard } from "../../components/expiryLog/ItemFinder";
import useOutlets from "../../customHooks/useOutlets";
import {
  getExpiryLogConfig,
  lookupBarcode,
  saveExpiryEntry,
  searchItems,
} from "../../helper/expiryLog";
import { DATE_OPTIONS, buildSaveBody, daysLeftText, expiryText, isNoReturn } from "../../util/expiryLog";

const EMPTY_FORM = {
  item: null,
  notInMasterName: "",
  barcode: "",
  captureMode: "manual",
  mrp: "",
  precision: "day",
  expiryDay: "",
  expiryMonth: "",
  qty: "",
};

function ExpiryCapture() {
  const router = useRouter();
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState("");
  const { outlets } = useOutlets({ directory: true });
  const [outletId, setOutletId] = useState("");

  // step: find (scan / search / not in master) -> confirm
  const [step, setStep] = useState("find");
  const [finderKey, setFinderKey] = useState(0);
  const [busy, setBusy] = useState(false);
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
    setStep("find");
    setFinderKey((k) => k + 1);
    setForm(EMPTY_FORM);
    setDuplicate(null);
  };

  const onFound = (found) => {
    set(found);
    setStep("confirm");
    if (found && found.item && isNoReturn(found.item.return_allowed)) {
      toast.error("NO RETURN PRODUCT: the supplier will not take this back", { duration: 4000 });
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
    setTimeout(() => qtyRef.current && qtyRef.current.focus(), 50);
  };

  const save = async (onDuplicate) => {
    const built = buildSaveBody(form);
    if (built.error) return toast.error(built.error);
    const body = { ...built.body };
    if (config && config.choose_outlet) body.outlet_id = Number(outletId);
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
                {config.choose_outlet ? (
                  <Select size="sm" maxW="240px" value={outletId} onChange={(e) => setOutletId(e.target.value)} isDisabled={step !== "find"}>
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
                <Text color="red.500">{config.choose_outlet ? "Choose the outlet first." : "Your login has no outlet. Ask HR to set your store."}</Text>
              ) : null}

              {!noOutlet && step === "find" && (
                <ItemFinder
                  key={finderKey}
                  lookup={(code) => lookupBarcode(code, outletId)}
                  search={(q, mrp) => searchItems(q, mrp, outletId)}
                  onFound={onFound}
                  notInMasterHint="Saves with the name you type and is flagged for the buyer."
                />
              )}

              {!noOutlet && step === "confirm" && (
                <Stack spacing={4}>
                  <ItemCard found={form} />

                  <FormControl>
                    <FormLabel>MRP on the pack (₹)</FormLabel>
                    <Input size="lg" inputMode="decimal" value={form.mrp} onChange={(e) => set({ mrp: e.target.value })} />
                  </FormControl>

                  <FormControl>
                    <FormLabel>Expiry</FormLabel>
                    <RadioGroup value={form.precision} onChange={(v) => set({ precision: v })}>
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

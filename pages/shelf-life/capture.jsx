import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  Alert,
  AlertDescription,
  AlertIcon,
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
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import toast from "react-hot-toast";
import GlobalWrapper from "../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../components/CustomContainer";
import ItemFinder, { ItemCard } from "../../components/expiryLog/ItemFinder";
import {
  getShelfLifeConfig,
  lookupShelfLifeBarcode,
  readShelfLifePhoto,
  saveShelfLife,
  searchShelfLifeItems,
} from "../../helper/shelfLife";
import { UNITS, buildShelfLifeBody, formFromPhoto, shelfLifeFromDates, shelfLifeText } from "../../util/shelfLife";
import { photoToBase64Jpeg } from "../../util/photoBase64";

const EMPTY_LIFE = { source: "best_before", value: "", unit: "months", precision: "month", mfg: "", expiry: "" };
const EMPTY_QTY = { netQty: "", netUnit: "g" };
const EMPTY_FORM = { item: null, notInMasterName: "", barcode: "", captureMode: "manual", ...EMPTY_LIFE, ...EMPTY_QTY };

const SOURCES = [
  { key: "best_before", label: "Best before" },
  { key: "dates", label: "MFG + Expiry" },
];

function ShelfLifeCapture() {
  const router = useRouter();
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState("");
  const [step, setStep] = useState("find");
  const [finderKey, setFinderKey] = useState(0);
  const [form, setForm] = useState(EMPTY_FORM);
  const [existing, setExisting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState([]);
  // Dates read from a photo: { ai_call_id, confidence, date_text, photo_issue, filled }.
  const [photo, setPhoto] = useState(null);
  const [reading, setReading] = useState(false);
  const valueRef = useRef(null);
  const photoRef = useRef(null);

  useEffect(() => {
    getShelfLifeConfig()
      .then((r) => (r && r.code === 200 ? setConfig(r.data) : setConfigError((r && r.msg) || "You do not have access to shelf life")))
      .catch(() => setConfigError("Could not reach the server"));
  }, []);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  // What will be saved, shown before saving.
  const entered =
    form.source === "dates"
      ? shelfLifeFromDates(form)
      : Number(form.value) >= 1
      ? { value: Number(form.value), unit: form.unit, days: Number(form.value) * ((UNITS.find((u) => u.key === form.unit) || {}).days || 1) }
      : {};
  const enteredText = entered.value ? shelfLifeText({ shelf_life_value: entered.value, shelf_life_unit: entered.unit, shelf_life_days: entered.days }) : "";

  const reset = () => {
    setStep("find");
    setFinderKey((k) => k + 1);
    setForm(EMPTY_FORM);
    setExisting(null);
    setPhoto(null);
  };

  const onFound = (found) => {
    set({ ...found, ...EMPTY_LIFE, ...EMPTY_QTY });
    setPhoto(null);
    setStep("confirm");
    setTimeout(() => valueRef.current && valueRef.current.focus(), 50);
  };

  const save = async (replace) => {
    const built = buildShelfLifeBody(form);
    if (built.error) return toast.error(built.error);
    const body = { ...built.body };
    // The server compares what is saved with what the photo gave.
    if (photo && photo.filled) body.ai_call_id = photo.ai_call_id;
    if (replace) {
      body.on_existing = "replace";
      body.existing_id = existing.id;
    }
    setBusy(true);
    try {
      const r = await saveShelfLife(body);
      if (r.code !== 200) return toast.error(r.msg || "Could not save");
      if (r.data.existing) {
        setExisting(r.data.existing);
        return;
      }
      const e = r.data.entry;
      toast.success(r.data.replaced ? "Shelf life replaced" : "Saved");
      setSaved((s) => [e, ...s.filter((x) => x.id !== e.id)].slice(0, 20));
      reset();
    } catch (e) {
      toast.error("Could not reach the server");
    } finally {
      setBusy(false);
    }
  };

  const readPhoto = async (file) => {
    if (!file) return;
    setReading(true);
    try {
      const image = await photoToBase64Jpeg(file);
      const r = await readShelfLifePhoto({ image, media_type: "image/jpeg" });
      if (r.code !== 200) return toast.error(r.msg || "Could not read the photo - type the dates");
      const d = r.data;
      const filled = formFromPhoto(d.form);
      if (filled) set({ ...EMPTY_LIFE, ...filled });
      // Net weight: fill only when read and the field is still empty.
      if (d.net_qty && d.net_qty.value > 0) {
        setForm((f) => (String(f.netQty).trim() ? f : { ...f, netQty: String(d.net_qty.value), netUnit: d.net_qty.unit === "ml" ? "ml" : "g" }));
      }
      setPhoto({ ai_call_id: d.ai_call_id, confidence: d.confidence, date_text: d.date_text, photo_issue: d.photo_issue, filled: !!filled });
      if (!filled) toast.error(d.photo_issue || "No dates found - retake the photo or type them");
    } catch (e) {
      toast.error(e.message || "Could not read the photo");
    } finally {
      setReading(false);
      if (photoRef.current) photoRef.current.value = "";
    }
  };

  return (
    <GlobalWrapper title="Shelf Life Capture" permissionKey="add_shelf_life">
      <CustomContainer
        title="Shelf Life Capture"
        filledHeader
        rightSection={
          <Button size="sm" onClick={() => router.push("/shelf-life")}>
            View list
          </Button>
        }
      >
        <Box maxW="520px" mx="auto">
          {configError ? (
            <Text color="red.500">{configError}</Text>
          ) : !config ? (
            <Spinner />
          ) : (
            <>
              {step === "find" && (
                <ItemFinder
                  key={finderKey}
                  lookup={lookupShelfLifeBarcode}
                  search={searchShelfLifeItems}
                  onFound={onFound}
                  askMrp={false}
                  notInMasterHint="Saves with the name you type."
                />
              )}

              {step === "confirm" && (
                <Stack spacing={4}>
                  <ItemCard found={form} />

                  {config.photo_enabled ? (
                    <Box>
                      <input
                        ref={photoRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        style={{ display: "none" }}
                        data-testid="shelf-photo-input"
                        onChange={(e) => readPhoto(e.target.files && e.target.files[0])}
                      />
                      <Button
                        size="lg"
                        w="100%"
                        colorScheme="purple"
                        variant="outline"
                        onClick={() => photoRef.current && photoRef.current.click()}
                        isLoading={reading}
                        loadingText="Reading the dates..."
                      >
                        {photo ? "Retake photo of the dates" : "Read dates from photo"}
                      </Button>
                      <Text fontSize="xs" color="gray.500" mt={1}>
                        Photograph the MFG / expiry / best before panel, close and in focus. Or type below.
                      </Text>
                      {photo && photo.filled ? (
                        <Alert
                          status={photo.confidence === "high" ? "success" : "warning"}
                          mt={3}
                          borderRadius="md"
                          data-testid="photo-result"
                        >
                          <AlertIcon />
                          <AlertDescription fontSize="sm">
                            {photo.confidence === "high"
                              ? "Filled from the photo. Check it matches the pack before saving."
                              : "Check this: the photo was hard to read. Compare every date with the pack."}
                            {photo.date_text ? (
                              <Text mt={1} fontFamily="mono" fontSize="xs">
                                Read: {photo.date_text}
                              </Text>
                            ) : null}
                            {photo.photo_issue ? <Text mt={1}>{photo.photo_issue}</Text> : null}
                          </AlertDescription>
                        </Alert>
                      ) : photo ? (
                        <Alert status="error" mt={3} borderRadius="md" data-testid="photo-result">
                          <AlertIcon />
                          <AlertDescription fontSize="sm">
                            {photo.photo_issue || "No dates found in the photo."} Retake it or type the shelf life below.
                          </AlertDescription>
                        </Alert>
                      ) : null}
                    </Box>
                  ) : null}

                  <FormControl>
                    <FormLabel>What is printed on the pack?</FormLabel>
                    <RadioGroup value={form.source} onChange={(v) => set({ source: v })}>
                      <Stack direction="row" spacing={6}>
                        {SOURCES.map((o) => (
                          <Radio key={o.key} value={o.key} size="lg">
                            {o.label}
                          </Radio>
                        ))}
                      </Stack>
                    </RadioGroup>
                  </FormControl>

                  {form.source === "best_before" ? (
                    <FormControl isRequired>
                      <FormLabel>Best before</FormLabel>
                      <Input
                        ref={valueRef}
                        size="lg"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        placeholder="e.g. 9"
                        value={form.value}
                        onChange={(e) => set({ value: e.target.value })}
                      />
                      <RadioGroup mt={3} value={form.unit} onChange={(v) => set({ unit: v })}>
                        <Stack direction="row" spacing={6}>
                          {UNITS.map((u) => (
                            <Radio key={u.key} value={u.key} size="lg">
                              {u.label}
                            </Radio>
                          ))}
                        </Stack>
                      </RadioGroup>
                      <Text fontSize="xs" color="gray.500" mt={2}>
                        &quot;Best before 9 months from manufacture&quot; = 9 Months.
                      </Text>
                    </FormControl>
                  ) : (
                    <FormControl isRequired>
                      <FormLabel>MFG and expiry printed</FormLabel>
                      <RadioGroup value={form.precision} onChange={(v) => set({ precision: v, mfg: "", expiry: "" })}>
                        <Stack direction="row" spacing={6}>
                          <Radio value="day" size="lg">
                            Date
                          </Radio>
                          <Radio value="month" size="lg">
                            Month only
                          </Radio>
                        </Stack>
                      </RadioGroup>
                      <Text fontSize="sm" mt={3} mb={1}>
                        MFG
                      </Text>
                      <Input
                        size="lg"
                        type={form.precision === "day" ? "date" : "month"}
                        value={form.mfg}
                        onChange={(e) => set({ mfg: e.target.value })}
                      />
                      <Text fontSize="sm" mt={3} mb={1}>
                        Expiry
                      </Text>
                      <Input
                        size="lg"
                        type={form.precision === "day" ? "date" : "month"}
                        value={form.expiry}
                        onChange={(e) => set({ expiry: e.target.value })}
                      />
                      {entered.error ? (
                        <Text fontSize="sm" color="red.500" mt={2}>
                          {entered.error}
                        </Text>
                      ) : null}
                    </FormControl>
                  )}

                  <FormControl>
                    <FormLabel>Net weight (if printed)</FormLabel>
                    <Flex gap={3} align="center">
                      <Input
                        size="lg"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        placeholder="e.g. 52"
                        value={form.netQty}
                        onChange={(e) => set({ netQty: e.target.value })}
                        data-testid="net-qty"
                        flex={1}
                      />
                      <RadioGroup value={form.netUnit} onChange={(v) => set({ netUnit: v })}>
                        <Stack direction="row" spacing={4}>
                          <Radio value="g" size="lg">
                            g
                          </Radio>
                          <Radio value="ml" size="lg">
                            ml
                          </Radio>
                        </Stack>
                      </RadioGroup>
                    </Flex>
                    <Text fontSize="xs" color="gray.500" mt={1}>
                      1 kg = 1000 g, 1 L = 1000 ml. Leave empty if not shown.
                    </Text>
                  </FormControl>

                  {enteredText ? (
                    <Box p={3} bg="purple.50" borderRadius="md">
                      <Text fontSize="sm" color="gray.600">
                        Shelf life
                      </Text>
                      <Text fontSize="xl" fontWeight={700}>
                        {enteredText}
                      </Text>
                    </Box>
                  ) : null}

                  <Flex gap={2}>
                    <Button size="lg" flex={1} variant="outline" onClick={reset} isDisabled={busy}>
                      Cancel
                    </Button>
                    <Button size="lg" flex={2} colorScheme="purple" onClick={() => save(false)} isLoading={busy}>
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
                          {shelfLifeText(e)}
                        </Text>
                      </Flex>
                    ))}
                  </Stack>
                </Box>
              )}
            </>
          )}
        </Box>

        <Modal isOpen={!!existing} onClose={() => setExisting(null)} isCentered>
          <ModalOverlay />
          <ModalContent mx={3}>
            <ModalHeader>Shelf life already recorded</ModalHeader>
            <ModalBody>
              {existing && (
                <Stack spacing={1} fontSize="sm">
                  <Text fontWeight={700}>{existing.item_name}</Text>
                  <Text>
                    Recorded: <b>{shelfLifeText(existing)}</b>, by {existing.updated_by_name || existing.created_by_name || "-"} on{" "}
                    {String(existing.updated_at || existing.created_at || "").slice(0, 10)}
                  </Text>
                  <Text mt={2}>You entered {enteredText || "-"}.</Text>
                </Stack>
              )}
            </ModalBody>
            <ModalFooter>
              <Stack w="100%" spacing={2}>
                <Button colorScheme="purple" onClick={() => save(true)} isLoading={busy}>
                  Replace with what I entered
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    toast("Kept the recorded shelf life");
                    reset();
                  }}
                >
                  Keep the recorded one
                </Button>
              </Stack>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </CustomContainer>
    </GlobalWrapper>
  );
}

export default ShelfLifeCapture;

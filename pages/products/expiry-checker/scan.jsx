import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  Grid,
  Image,
  Input,
  Radio,
  RadioGroup,
  Select,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import ReactSelect from "react-select";
import toast from "react-hot-toast";
import GlobalWrapper from "../../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../../components/CustomContainer";
import asset from "../../../helper/asset";
import {
  scanExpiryPhotos,
  saveExpiryScan,
} from "../../../helper/productsExpiryChecker";
import useOutlets from "../../../customHooks/useOutlets";
import { useProducts } from "../../../customHooks/useProducts";
import { useUser } from "../../../contexts/UserContext";
import {
  daysLeft,
  daysLeftText,
  expiryStatus,
  localDate,
} from "../../../util/expiryLog";

const PHOTO_SLOTS = [
  { key: "front", title: "Photo 1", hint: "Front of the pack (name, brand, size)" },
  { key: "date", title: "Photo 2", hint: "Batch / MFG / expiry printed area" },
];

const SHOWN_CANDIDATES = 5;

/**
 * Phone photos are 3-8 MB. Shrink to at most 2000px on the long side so the
 * upload is quick on store Wi-Fi and the printed dates stay readable.
 */
function shrinkPhoto(file, maxSide = 2000, quality = 0.85) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (!blob) return resolve(file);
          resolve(
            new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".jpg", {
              type: "image/jpeg",
            })
          );
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

function PhotoSlot({ slot, file, onPick, onClear, disabled }) {
  const inputRef = useRef(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  return (
    <Box borderWidth="1px" borderRadius="md" p={3} bg="white">
      <Text fontWeight={600}>{slot.title}</Text>
      <Text fontSize="sm" color="gray.500" mb={2}>
        {slot.hint}
      </Text>
      <Flex
        h="200px"
        align="center"
        justify="center"
        bg="gray.50"
        borderRadius="md"
        overflow="hidden"
        cursor={disabled ? "default" : "pointer"}
        onClick={() => !disabled && inputRef.current?.click()}
      >
        {preview ? (
          <Image src={preview} alt={slot.title} maxH="100%" objectFit="contain" />
        ) : (
          <Flex direction="column" align="center" color="gray.400">
            <i className="fa-solid fa-camera" style={{ fontSize: 28 }} />
            <Text fontSize="sm" mt={2}>
              Tap to take or choose a photo
            </Text>
          </Flex>
        )}
      </Flex>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files && e.target.files[0];
          if (f) onPick(f);
          e.target.value = "";
        }}
      />
      {file && !disabled ? (
        <Flex gap={2} mt={2}>
          <Button size="xs" variant="outline" onClick={() => inputRef.current?.click()}>
            Retake
          </Button>
          <Button size="xs" variant="ghost" colorScheme="red" onClick={onClear}>
            Remove
          </Button>
        </Flex>
      ) : null}
    </Box>
  );
}

function ReadDetail({ label, value }) {
  if (!value) return null;
  return (
    <Text fontSize="sm">
      <Text as="span" color="gray.500">
        {label}:{" "}
      </Text>
      {value}
    </Text>
  );
}

function ScanRow({ row, onChange, productOptions, productsLoading, onNeedProducts }) {
  const [showAll, setShowAll] = useState(false);
  const [searching, setSearching] = useState(false);
  const days = daysLeft(row.expiry_date, localDate(new Date()));
  const status = expiryStatus(days);
  const candidates = showAll ? row.candidates : row.candidates.slice(0, SHOWN_CANDIDATES);
  const picked = row.product_id ? String(row.product_id) : "";
  const pickedIsCandidate = row.candidates.some((c) => String(c.product_id) === picked);

  return (
    <Box
      borderWidth="1px"
      borderRadius="md"
      p={4}
      bg={row.include ? "white" : "gray.50"}
      opacity={row.include ? 1 : 0.7}
    >
      <Flex justify="space-between" align="flex-start" gap={3} wrap="wrap">
        <Box>
          <Text fontWeight={600}>
            {[row.brand, row.product_name].filter(Boolean).join(" ") || "Product not readable"}
            {row.variant ? ` - ${row.variant}` : ""}
            {row.net_quantity ? ` (${row.net_quantity})` : ""}
          </Text>
          <ReadDetail label="MRP" value={row.mrp ? `₹${row.mrp}` : ""} />
          <ReadDetail label="Batch" value={row.batch_no} />
          <ReadDetail label="MFG / PKD" value={row.mfg_date} />
          <ReadDetail label="Printed" value={row.date_text} />
          {row.expiry_basis === "computed_from_mfg" ? (
            <Text fontSize="xs" color="purple.600">
              Expiry worked out from the MFG date and the best-before period - please check.
            </Text>
          ) : null}
          {row.notes ? (
            <Text fontSize="xs" color="orange.600">
              {row.notes}
            </Text>
          ) : null}
        </Box>
        <Checkbox
          isChecked={row.include}
          onChange={(e) => onChange({ include: e.target.checked })}
          colorScheme="purple"
        >
          Add to log
        </Checkbox>
      </Flex>

      <Grid templateColumns={{ base: "1fr", md: "1fr 1fr" }} gap={4} mt={3}>
        <Box>
          <Text fontSize="sm" fontWeight={600} mb={1}>
            Item master match
          </Text>
          {row.candidates.length === 0 ? (
            <Text fontSize="sm" color="gray.500" mb={2}>
              No similar items found in the item master.
            </Text>
          ) : (
            <RadioGroup
              value={pickedIsCandidate ? picked : ""}
              onChange={(v) => onChange({ product_id: Number(v) })}
            >
              <Stack spacing={1}>
                {candidates.map((c) => (
                  <Radio key={c.product_id} value={String(c.product_id)} size="sm">
                    <Flex align="center" gap={2}>
                      {c.image_url ? (
                        <Image src={c.image_url} alt="" boxSize="28px" objectFit="cover" borderRadius="sm" />
                      ) : null}
                      <Text fontSize="sm">
                        {c.name}{" "}
                        <Text as="span" color="gray.500">
                          (ID {c.product_id})
                        </Text>
                        {row.match.product_id === c.product_id ? (
                          <Badge ml={2} colorScheme={row.match.preselect ? "green" : "yellow"}>
                            {row.match.preselect ? "Best match" : "Possible match"}
                          </Badge>
                        ) : null}
                      </Text>
                    </Flex>
                  </Radio>
                ))}
              </Stack>
            </RadioGroup>
          )}
          {row.candidates.length > SHOWN_CANDIDATES ? (
            <Button size="xs" variant="link" mt={1} onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : `Show ${row.candidates.length - SHOWN_CANDIDATES} more`}
            </Button>
          ) : null}
          <Box mt={2}>
            {searching || (picked && !pickedIsCandidate) ? (
              <ReactSelect
                placeholder={productsLoading ? "Loading item master..." : "Search item master by name or ID"}
                isLoading={productsLoading}
                options={productOptions}
                value={productOptions.find((o) => String(o.value) === picked) || null}
                onChange={(o) => onChange({ product_id: o ? Number(o.value) : null })}
                isClearable
                menuPlacement="auto"
              />
            ) : (
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setSearching(true);
                  onNeedProducts();
                }}
              >
                Not listed? Search item master
              </Button>
            )}
          </Box>
        </Box>

        <Grid templateColumns="1fr 1fr" gap={3} alignContent="start">
          <Box>
            <Text fontSize="sm" fontWeight={600} mb={1}>
              Expiry date
            </Text>
            <Input
              type="date"
              size="sm"
              value={row.expiry_date}
              onChange={(e) => onChange({ expiry_date: e.target.value })}
            />
            <Badge mt={1} colorScheme={status.colorScheme}>
              {row.expiry_date ? daysLeftText(days) : "Enter the date"}
            </Badge>
          </Box>
          <Box>
            <Text fontSize="sm" fontWeight={600} mb={1}>
              Qty on shelf
            </Text>
            <Input
              type="number"
              size="sm"
              min={0}
              value={row.qty}
              placeholder="0"
              onChange={(e) => onChange({ qty: e.target.value })}
            />
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}

function rowProblem(row) {
  if (!row.product_id) return "pick the item master product";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.expiry_date || "")) return "enter the expiry date";
  if (row.qty === "" || row.qty == null || Number(row.qty) < 0 || !Number.isInteger(Number(row.qty)))
    return "enter the qty";
  return null;
}

function ExpiryScanPage() {
  const router = useRouter();
  const { storeId } = useUser().userConfig;
  const { outlets } = useOutlets({ skipIds: [1] });
  const branches = useMemo(() => {
    const list = Array.isArray(outlets) ? outlets : outlets?.data;
    return Array.isArray(list) ? list : [];
  }, [outlets]);
  const lockedBranch = storeId != null && storeId !== "";
  const [branchId, setBranchId] = useState(lockedBranch ? String(storeId) : "");
  useEffect(() => {
    if (lockedBranch) setBranchId(String(storeId));
  }, [lockedBranch, storeId]);

  const [files, setFiles] = useState({ front: null, date: null });
  const [phase, setPhase] = useState("pick"); // pick | reading | review | saving | done
  const [scan, setScan] = useState(null);
  const [rows, setRows] = useState([]);
  const [photoUrls, setPhotoUrls] = useState([]);
  const [saved, setSaved] = useState(null);
  const [needProducts, setNeedProducts] = useState(false);

  const { products, loading: productsLoading } = useProducts({
    limit: 10000,
    fetchAll: true,
    enabled: needProducts,
  });
  const productOptions = useMemo(
    () =>
      (products || []).map((p) => ({
        value: p.product_id,
        label: `${p.de_name ?? p.de_display_name ?? ""} (${p.product_id})`,
      })),
    [products]
  );

  const photoList = PHOTO_SLOTS.map((s) => files[s.key]).filter(Boolean);
  const busy = phase === "reading" || phase === "saving";

  const reset = () => {
    setFiles({ front: null, date: null });
    setScan(null);
    setRows([]);
    setPhotoUrls([]);
    setSaved(null);
    setPhase("pick");
  };

  const readPhotos = async () => {
    if (photoList.length === 0) {
      toast.error("Add at least one photo");
      return;
    }
    setPhase("reading");
    try {
      const urls = [];
      for (const f of photoList) {
        const small = await shrinkPhoto(f);
        const res = await asset.upload(small, `expiry-scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, "expiry-checker");
        if (!res?.remoteUrl) throw new Error("Photo upload failed");
        urls.push(res.remoteUrl);
      }
      setPhotoUrls(urls);
      const result = await scanExpiryPhotos(urls.map((url) => ({ url })));
      setScan(result);
      setRows(
        (result.items || []).map((it) => ({
          ...it,
          product_id: it.match?.preselect ? it.match.product_id : null,
          qty: "",
          include: true,
        }))
      );
      setPhase("review");
      if (!result.items || result.items.length === 0) {
        toast.error("No product or expiry date could be read from the photos");
      }
    } catch (err) {
      toast.error(err?.message || "Could not read the photos");
      setPhase("pick");
    }
  };

  const updateRow = useCallback((index, patch) => {
    setRows((prev) => prev.map((r) => (r.index === index ? { ...r, ...patch } : r)));
  }, []);

  const included = rows.filter((r) => r.include);
  const problems = included
    .map((r) => ({ r, p: rowProblem(r) }))
    .filter((x) => x.p);

  const save = async () => {
    if (!branchId) {
      toast.error("Select the branch");
      return;
    }
    if (included.length === 0) {
      toast.error("Tick at least one product to add");
      return;
    }
    if (problems.length) {
      const { r, p } = problems[0];
      toast.error(`${r.product_name || "A product"}: ${p}`);
      return;
    }
    setPhase("saving");
    try {
      const result = await saveExpiryScan({
        branch_id: Number(branchId),
        ref_file: photoUrls[0] || null,
        ref_file_2: photoUrls[1] || null,
        rows: included.map((r) => ({
          product_id: Number(r.product_id),
          expiry_date: r.expiry_date,
          qty: Number(r.qty),
        })),
      });
      setSaved(result || []);
      setPhase("done");
      toast.success("Added to the expiry log");
    } catch (err) {
      toast.error(err?.message || "Failed to save");
      setPhase("review");
    }
  };

  return (
    <GlobalWrapper title="Expiry Log - Scan Photos" permissionKey="add_expiry_checker">
      <CustomContainer
        title="Expiry Log - Scan Photos"
        filledHeader
        rightSection={
          <Button size="sm" variant="outline" onClick={() => router.push("/products/expiry-checker/report")}>
            Expiry Log Report
          </Button>
        }
      >
        <Flex gap={3} align="center" mb={4} wrap="wrap">
          <Text fontWeight={600}>Branch</Text>
          <Select
            size="sm"
            maxW="280px"
            value={branchId}
            isDisabled={lockedBranch || busy || phase === "done"}
            onChange={(e) => setBranchId(e.target.value)}
            placeholder="Select branch"
          >
            {branches.map((o) => (
              <option key={o.outlet_id ?? o.id} value={String(o.outlet_id ?? o.id)}>
                {o.outlet_name ?? o.name}
              </option>
            ))}
          </Select>
        </Flex>

        <Grid templateColumns={{ base: "1fr", md: "1fr 1fr" }} gap={4}>
          {PHOTO_SLOTS.map((slot) => (
            <PhotoSlot
              key={slot.key}
              slot={slot}
              file={files[slot.key]}
              disabled={phase !== "pick"}
              onPick={(f) => setFiles((prev) => ({ ...prev, [slot.key]: f }))}
              onClear={() => setFiles((prev) => ({ ...prev, [slot.key]: null }))}
            />
          ))}
        </Grid>

        {phase === "pick" || phase === "reading" ? (
          <Flex justify="flex-end" mt={4}>
            <Button
              colorScheme="purple"
              onClick={readPhotos}
              isLoading={phase === "reading"}
              loadingText="Reading photos..."
              isDisabled={photoList.length === 0}
            >
              Read photos
            </Button>
          </Flex>
        ) : null}

        {phase === "reading" ? (
          <Flex align="center" gap={2} mt={3} color="gray.600">
            <Spinner size="sm" />
            <Text fontSize="sm">
              Reading the pack and matching it with the item master. This takes 10-30 seconds.
            </Text>
          </Flex>
        ) : null}

        {scan && phase !== "pick" && phase !== "reading" ? (
          <Box mt={6}>
            {scan.photo_issue ? (
              <Alert status="warning" mb={4} borderRadius="md">
                <AlertIcon />
                <AlertDescription>{scan.photo_issue}</AlertDescription>
              </Alert>
            ) : null}

            {phase === "done" ? (
              <Alert status="success" mb={4} borderRadius="md">
                <AlertIcon />
                <AlertDescription>
                  {saved.filter((s) => s.created).length} new entr
                  {saved.filter((s) => s.created).length === 1 ? "y" : "ies"} added
                  {saved.some((s) => !s.created)
                    ? `, ${saved.filter((s) => !s.created).length} already in the log (branch qty updated)`
                    : ""}
                  .
                </AlertDescription>
              </Alert>
            ) : (
              <Text fontWeight={600} mb={3}>
                Check what was read, then add it to the expiry log
              </Text>
            )}

            <Stack spacing={4}>
              {rows.map((row) => (
                <ScanRow
                  key={row.index}
                  row={row}
                  onChange={(patch) => phase === "review" && updateRow(row.index, patch)}
                  productOptions={productOptions}
                  productsLoading={productsLoading}
                  onNeedProducts={() => setNeedProducts(true)}
                />
              ))}
            </Stack>

            <Flex justify="space-between" mt={5} gap={2} wrap="wrap">
              <Button variant="outline" onClick={reset} isDisabled={busy}>
                {phase === "done" ? "Scan next product" : "Start over"}
              </Button>
              {phase === "done" ? (
                <Button colorScheme="purple" onClick={() => router.push("/products/expiry-checker/report")}>
                  Open Expiry Log Report
                </Button>
              ) : (
                <Button
                  colorScheme="purple"
                  onClick={save}
                  isLoading={phase === "saving"}
                  loadingText="Saving..."
                  isDisabled={rows.length === 0}
                >
                  Add {included.length || ""} to expiry log
                </Button>
              )}
            </Flex>
          </Box>
        ) : null}
      </CustomContainer>
    </GlobalWrapper>
  );
}

export default ExpiryScanPage;

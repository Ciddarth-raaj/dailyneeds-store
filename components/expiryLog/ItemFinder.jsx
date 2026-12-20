import React, { useState } from "react";
import { Badge, Box, Button, Divider, Flex, Image, Input, Stack, Text } from "@chakra-ui/react";
import toast from "react-hot-toast";
import BarcodeScanner from "./BarcodeScanner";
import { isNoReturn, returnOf, shelfDaysText } from "../../util/expiryLog";

export const itemName = (i) => (i ? i.de_display_name || i.de_name || `Item ${i.product_id}` : "");

export function ItemRow({ item, onPick }) {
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
      {isNoReturn(item.return_allowed) ? (
        <Badge colorScheme="red" variant="solid" flexShrink={0}>
          No return
        </Badge>
      ) : null}
    </Flex>
  );
}

/** A rubber-stamp style "NO RETURN PRODUCT" mark over the item card. */
export function NoReturnStamp() {
  return (
    <Box
      position="absolute"
      top="50%"
      right={{ base: 2, md: 6 }}
      transform="translateY(-50%) rotate(-12deg)"
      border="3px solid"
      borderColor="red.600"
      color="red.600"
      borderRadius="md"
      px={2}
      py={1}
      fontWeight={900}
      fontSize={{ base: "sm", md: "md" }}
      letterSpacing="wider"
      textAlign="center"
      lineHeight="1.1"
      bg="rgba(255,255,255,0.85)"
      pointerEvents="none"
      data-testid="no-return-stamp"
    >
      NO RETURN
      <br />
      PRODUCT
    </Box>
  );
}

/** The chosen item at the top of a confirm screen, with its shelf life and purchase return. */
export function ItemCard({ found }) {
  const { item, barcode, notInMasterName } = found || {};
  const noReturn = item && isNoReturn(item.return_allowed);
  const ret = item ? returnOf(item.return_allowed) : null;
  return (
    <Box
      position="relative"
      p={3}
      borderWidth={noReturn ? "3px" : "1px"}
      borderColor={noReturn ? "red.500" : undefined}
      borderRadius="md"
      bg={noReturn ? "red.50" : "white"}
      overflow="hidden"
    >
      {item ? (
        <Flex gap={3} align="center" pr={noReturn ? { base: "92px", md: "140px" } : 0}>
          {item.image_url ? <Image src={item.image_url} alt="" w="56px" h="56px" objectFit="contain" /> : null}
          <Box>
            <Text fontWeight={700}>{itemName(item)}</Text>
            <Text fontSize="xs" color="gray.500">
              {item.product_id}
              {item.brand_name ? ` · ${item.brand_name}` : ""}
              {item.supplier_name ? ` · ${item.supplier_name}` : ""}
            </Text>
            {barcode ? (
              <Text fontSize="xs" color="gray.500">
                Barcode {barcode}
              </Text>
            ) : null}
            <Flex gap={2} mt={1} wrap="wrap" align="center">
              <Badge colorScheme={ret.colorScheme} variant={noReturn ? "solid" : "subtle"}>
                Purchase return: {noReturn ? "No" : ret.label === "Returnable" ? "Yes" : "not set"}
              </Badge>
              <Text fontSize="xs" color="gray.600">
                Shelf life: {shelfDaysText(item.shelf_life_days) || "not set in RetailPilot"}
              </Text>
            </Flex>
          </Box>
        </Flex>
      ) : (
        <Box>
          <Badge colorScheme="orange">Not in master</Badge>
          <Text fontWeight={700} mt={1}>
            {notInMasterName}
          </Text>
        </Box>
      )}
      {noReturn ? <NoReturnStamp /> : null}
    </Box>
  );
}

/**
 * Find the item in hand: scan (or type) the barcode; when it is not in the
 * copy, or there is no barcode, search the item master or type the name as
 * Not in master.
 *
 * props:
 *   lookup(code) -> response body ({ code, data: { barcode, items } })
 *   search(q, mrp) -> response body ({ code, data: [items] })
 *   onFound({ item, barcode, captureMode, notInMasterName, mrp })
 *   notInMasterHint  text under "Not in master"
 *   askMrp           show the MRP box beside the search (default true)
 */
export default function ItemFinder({ lookup, search, onFound, notInMasterHint, askMrp = true }) {
  const [step, setStep] = useState("scan");
  const [manualCode, setManualCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [choices, setChoices] = useState([]);
  const [barcode, setBarcode] = useState("");
  const [captureMode, setCaptureMode] = useState("manual");
  const [q, setQ] = useState("");
  const [qMrp, setQMrp] = useState("");
  const [results, setResults] = useState(null);
  const [name, setName] = useState("");

  const reset = () => {
    setStep("scan");
    setManualCode("");
    setNotice("");
    setChoices([]);
    setBarcode("");
    setCaptureMode("manual");
    setQ("");
    setQMrp("");
    setResults(null);
    setName("");
  };

  const pick = (item, code = barcode, mode = captureMode) =>
    onFound({ item, barcode: code, captureMode: mode, notInMasterName: "", mrp: item && item.mrp != null ? String(item.mrp) : "" });

  const onBarcode = async (raw) => {
    const c = String(raw || "").trim();
    if (!c) return;
    setBusy(true);
    setNotice("");
    try {
      const r = await lookup(c);
      if (r.code === 200) {
        const items = r.data.items || [];
        setBarcode(r.data.barcode);
        setCaptureMode("barcode");
        if (items.length === 1) pick(items[0], r.data.barcode, "barcode");
        else {
          setChoices(items);
          setStep("pick");
        }
      } else if (r.code === 404) {
        setBarcode(c);
        setCaptureMode("barcode");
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
      const r = await search(q.trim(), qMrp);
      if (r.code === 200) setResults(r.data || []);
      else toast.error(r.msg || "Search failed");
    } catch (e) {
      toast.error("Could not reach the server");
    } finally {
      setBusy(false);
    }
  };

  if (step === "scan") {
    return (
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
            setCaptureMode("manual");
            setBarcode("");
            setStep("pick");
          }}
        >
          No barcode? Search by name
        </Button>
      </Stack>
    );
  }

  return (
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
            <ItemRow key={i.product_id} item={i} onPick={(it) => pick(it)} />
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
        {askMrp && (
          <Input
            w="100px"
            placeholder="MRP"
            inputMode="decimal"
            value={qMrp}
            onChange={(e) => setQMrp(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runSearch()}
          />
        )}
      </Flex>
      <Button onClick={runSearch} isLoading={busy} colorScheme="purple" variant="outline">
        Search
      </Button>
      {results && results.length === 0 && <Text fontSize="sm">No match.</Text>}
      {(results || []).map((i) => (
        <ItemRow key={i.product_id} item={i} onPick={(it) => pick(it)} />
      ))}
      <Divider />
      <Text fontWeight={600}>Not in master</Text>
      {notInMasterHint ? (
        <Text fontSize="xs" color="gray.500">
          {notInMasterHint}
        </Text>
      ) : null}
      <Flex gap={2}>
        <Input placeholder="Name as printed on the pack" value={name} onChange={(e) => setName(e.target.value)} />
        <Button
          onClick={() => {
            if (!name.trim()) return toast.error("Type the name first");
            onFound({ item: null, barcode, captureMode, notInMasterName: name.trim(), mrp: qMrp });
          }}
        >
          Use
        </Button>
      </Flex>
      <Button variant="ghost" onClick={reset}>
        Back to scan
      </Button>
    </Stack>
  );
}

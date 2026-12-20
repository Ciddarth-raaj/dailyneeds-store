import React, { useMemo, useState } from "react";
import { useRouter } from "next/router";
import { Box, Button, Flex, Grid, Link, Select, Text } from "@chakra-ui/react";
import GlobalWrapper from "../../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../../components/CustomContainer";
import AgGrid from "../../../components/AgGrid";
import { useProductsExpiryCheckers } from "../../../customHooks/useProductsExpiryCheckers";
import useOutlets from "../../../customHooks/useOutlets";
import usePermissions from "../../../customHooks/usePermissions";
import { useUser } from "../../../contexts/UserContext";
import {
  BUCKETS,
  daysLeftText,
  flattenExpiryLog,
  localDate,
  summarize,
} from "../../../util/expiryLog";

function PhotoLinks({ value }) {
  const photos = Array.isArray(value) ? value : [];
  if (photos.length === 0) return "-";
  return (
    <Flex gap={2}>
      {photos.map((url, i) => (
        <Link key={url} href={url} isExternal color="purple.600">
          Photo {i + 1}
        </Link>
      ))}
    </Flex>
  );
}

function ExpiryLogReport() {
  const router = useRouter();
  const canAdd = usePermissions("add_expiry_checker");
  const { storeId } = useUser().userConfig;
  const { expiryCheckers, loading } = useProductsExpiryCheckers();
  const { outlets } = useOutlets({ skipIds: [1] });
  const branches = useMemo(() => {
    const list = Array.isArray(outlets) ? outlets : outlets?.data;
    return Array.isArray(list) ? list : [];
  }, [outlets]);

  const [branchId, setBranchId] = useState(
    storeId != null && storeId !== "" ? String(storeId) : ""
  );
  const [bucket, setBucket] = useState("");
  const today = localDate(new Date());

  const allRows = useMemo(
    () => flattenExpiryLog(expiryCheckers, today),
    [expiryCheckers, today]
  );
  const branchRows = useMemo(
    () =>
      branchId
        ? allRows.filter((r) => String(r.branch_id) === branchId)
        : allRows,
    [allRows, branchId]
  );
  const rows = useMemo(
    () => (bucket ? branchRows.filter((r) => r.status.key === bucket) : branchRows),
    [branchRows, bucket]
  );
  const summary = useMemo(() => summarize(branchRows), [branchRows]);

  const colDefs = useMemo(
    () => [
      { field: "status", headerName: "Status", type: "badge-column" },
      {
        field: "days_left",
        headerName: "Days Left",
        valueGetter: (p) => daysLeftText(p.data?.days_left),
        // Sort by the number, not the text.
        comparator: (a, b, nodeA, nodeB) =>
          (nodeA?.data?.days_left ?? Infinity) - (nodeB?.data?.days_left ?? Infinity),
      },
      { field: "expiry_date", headerName: "Expiry Date", type: "date" },
      { field: "image_url", headerName: "Image", type: "image", hideByDefault: true },
      { field: "product_name", headerName: "Product", type: "capitalized", flex: 2 },
      { field: "product_id", headerName: "PID", type: "id" },
      { field: "branch_name", headerName: "Branch" },
      { field: "qty", headerName: "Qty" },
      {
        field: "is_verified",
        headerName: "Verified",
        valueGetter: (p) => (p.data?.qty == null ? "-" : p.data?.is_verified ? "Yes" : "No"),
      },
      { field: "source", headerName: "Logged Via" },
      { field: "logged_by", headerName: "Logged By" },
      { field: "logged_at", headerName: "Logged At", type: "datetime", hideByDefault: true },
      {
        field: "photos",
        headerName: "Photos",
        cellRenderer: PhotoLinks,
        valueFormatter: (p) => (Array.isArray(p.value) ? p.value.join(" ") : ""),
      },
      {
        field: "actions",
        headerName: "Action",
        type: "action-icons",
        valueGetter: (p) => [
          {
            label: "View",
            icon: "fa-solid fa-eye",
            redirectionUrl: `/products/expiry-checker/view?id=${p.data?.products_expiry_checker_id}`,
          },
        ],
      },
    ],
    []
  );

  const tiles = [...BUCKETS.map((b) => b.key), "unknown"].filter(
    (k) => k !== "unknown" || summary.unknown.count > 0
  );

  return (
    <GlobalWrapper title="Expiry Log Report" permissionKey="view_expiry_checker">
      <CustomContainer
        title="Expiry Log Report"
        filledHeader
        rightSection={
          canAdd ? (
            <Button
              colorScheme="purple"
              size="sm"
              onClick={() => router.push("/products/expiry-checker/scan")}
            >
              Scan photos
            </Button>
          ) : null
        }
      >
        <Flex gap={3} align="center" mb={4} wrap="wrap">
          <Text fontWeight={600}>Branch</Text>
          <Select
            size="sm"
            maxW="280px"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">All branches</option>
            {branches.map((o) => (
              <option key={o.outlet_id ?? o.id} value={String(o.outlet_id ?? o.id)}>
                {o.outlet_name ?? o.name}
              </option>
            ))}
          </Select>
          <Text fontSize="sm" color="gray.500">
            As of {today}
          </Text>
        </Flex>

        <Grid
          templateColumns={{ base: "repeat(2, 1fr)", md: `repeat(${tiles.length + 1}, 1fr)` }}
          gap={3}
          mb={4}
        >
          {[{ key: "", label: "All", colorScheme: "purple" }, ...tiles.map((k) => ({ key: k, ...summary[k] }))].map(
            (t) => {
              const active = bucket === t.key;
              const count = t.key ? summary[t.key].count : branchRows.length;
              const qty = t.key
                ? summary[t.key].qty
                : branchRows.reduce((s, r) => s + (Number(r.qty) || 0), 0);
              return (
                <Box
                  key={t.key || "all"}
                  as="button"
                  textAlign="left"
                  p={3}
                  borderRadius="md"
                  borderWidth="2px"
                  borderColor={active ? `${t.colorScheme}.400` : "gray.100"}
                  bg={active ? `${t.colorScheme}.50` : "white"}
                  onClick={() => setBucket(t.key)}
                >
                  <Text fontSize="xs" color={`${t.colorScheme}.600`} fontWeight={700} textTransform="uppercase">
                    {t.label}
                  </Text>
                  <Text fontSize="2xl" fontWeight={700} lineHeight="short">
                    {count}
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    {qty} qty
                  </Text>
                </Box>
              );
            }
          )}
        </Grid>

        {loading ? (
          <Text>Loading...</Text>
        ) : (
          <AgGrid
            rowData={rows}
            columnDefs={colDefs}
            tableKey="expiry-log-report"
            gridOptions={{ getRowId: (p) => p.data?.row_id }}
          />
        )}
      </CustomContainer>
    </GlobalWrapper>
  );
}

export default ExpiryLogReport;

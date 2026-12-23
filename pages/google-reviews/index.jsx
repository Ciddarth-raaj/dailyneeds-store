import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { Box, Button, Flex, Grid, Input, Select, Spinner, Text, useToast } from "@chakra-ui/react";
import GlobalWrapper from "../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../components/CustomContainer";
import EmptyData from "../../components/EmptyData";
import ReviewCard from "../../components/googleReviews/ReviewCard";
import { ConfirmDialog, EditDialog, ManagePanel } from "../../components/googleReviews/dialogs";
import { connectError, stage } from "../../util/googleReviews";
import {
  approveReply,
  deletePostedReply,
  draftReply,
  editPostedReply,
  editReply,
  getReviews,
  getStatus,
  getSummary,
  setLocationOutlet,
  skipReply,
  startGoogleSignIn,
  syncNow,
} from "../../helper/googleReviews";

/**
 * Google Reviews: every outlet's reviews, and replies a person approves before
 * they are posted. What each person may see and do is decided by the server.
 */

const PAGE_SIZE = 20;
const NO_FILTERS = { location_id: "", stars: "", replied: "", from_date: "", to_date: "", search: "" };

const fmtDateTime = (v) =>
  v ? new Date(v).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "never";

/** "Daily Needs-Kathirkamam" -> "Kathirkamam": the cards are narrow on a phone. */
const shortName = (name) => String(name || "").trim().replace(/^daily\s*needs[\s-]*/i, "");

function Notice({ tone = "orange", children }) {
  return (
    <Box mb="12px" p="10px 14px" borderRadius="6px" bg={`${tone}.50`} borderWidth="1px" borderColor={`${tone}.200`}>
      <Text as="div" fontSize="sm" color={`${tone}.800`} overflowWrap="anywhere">
        {children}
      </Text>
    </Box>
  );
}

function Field({ label, children, ...rest }) {
  return (
    <Box flex={{ base: "1 1 45%", md: "0 0 auto" }} minW="0" {...rest}>
      <Text fontSize="sm" color="gray.600" mb="4px">
        {label}
      </Text>
      {children}
    </Box>
  );
}

function OutletCard({ outlet, selected, onClick }) {
  return (
    <Box
      as="button"
      type="button"
      textAlign="left"
      p="12px 14px"
      borderRadius="10px"
      borderWidth="1px"
      bg="white"
      borderColor={selected ? "purple.400" : undefined}
      aria-pressed={selected}
      onClick={onClick}
      _hover={{ borderColor: "purple.300" }}
    >
      <Text fontWeight="600" noOfLines={1}>
        {String(outlet.code || "").toUpperCase()} {shortName(outlet.name)}
      </Text>
      <Text fontSize="2xl" fontWeight="700" lineHeight="1.3">
        {outlet.average_rating === null ? "-" : outlet.average_rating.toFixed(1)}
      </Text>
      <Text fontSize="sm" color="gray.600">
        {outlet.total_review_count === null ? "No count yet" : `${outlet.total_review_count} reviews`}
      </Text>
      <Text fontSize="sm" color={outlet.unanswered ? "orange.600" : "gray.500"}>
        {outlet.unanswered} unanswered
      </Text>
    </Box>
  );
}

function GoogleReviews() {
  const toast = useToast();
  const router = useRouter();
  const [status, setStatus] = useState(null);
  const [outlets, setOutlets] = useState([]);
  const [tab, setTab] = useState(null); // "waiting" | "all", once we know who this is
  const [filters, setFilters] = useState(NO_FILTERS);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ items: [], count: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // { id, what }
  const [dialog, setDialog] = useState(null); // { kind, item, text }
  const [manageBusy, setManageBusy] = useState(null);
  const request = useRef(0);

  const tell = useCallback(
    (kind, title) => toast({ status: kind, title, duration: kind === "error" ? 8000 : 4000, isClosable: true, position: "bottom" }),
    [toast]
  );

  // Google's sign-in returns here with a short result code.
  useEffect(() => {
    if (!router.isReady) return;
    const { connected, connect_error: failed } = router.query;
    if (!connected && !failed) return;
    if (failed) tell("error", connectError(String(failed)));
    else tell("success", "Google is connected. Check the outlet matches, then press Sync now.");
    router.replace("/google-reviews", undefined, { shallow: true });
  }, [router, tell]);

  const loadTop = useCallback(async () => {
    const [s, sum] = await Promise.all([getStatus(), getSummary()]);
    setStatus(s);
    setOutlets(sum.outlets || []);
    setTab((t) => t || (s.can_reply ? "waiting" : "all"));
  }, []);

  const load = useCallback(
    async (quiet = false) => {
      const mine = ++request.current;
      if (!quiet) setLoading(true);
      try {
        if (!tab) {
          await loadTop();
          return; // choosing the tab loads the list
        }
        const [list] = await Promise.all([
          getReviews({ ...filters, waiting: tab === "waiting" ? true : "", limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
          loadTop(),
        ]);
        if (mine !== request.current) return; // a newer filter was chosen meanwhile
        setError(null);
        // The last item of the last page was dealt with.
        if (!list.items.length && page > 0) setPage(page - 1);
        else setData({ items: list.items, count: list.count });
        setLoading(false);
      } catch (err) {
        if (mine !== request.current) return;
        if (!quiet) setError(err.message);
        setLoading(false);
      }
    },
    [tab, filters, page, loadTop]
  );

  useEffect(() => {
    load();
  }, [load]);

  // Follow a running sync or a post Google has not confirmed.
  const watching = Boolean(status && status.sync_running) || data.items.some((i) => stage(i) === "posting");
  useEffect(() => {
    if (!watching) return undefined;
    const t = setInterval(() => load(true), 10000);
    return () => clearInterval(t);
  }, [watching, load]);

  // Search when typing pauses.
  useEffect(() => {
    if (search.trim() === filters.search) return undefined;
    const t = setTimeout(() => change({ search: search.trim() }), 400);
    return () => clearTimeout(t);
  }, [search, filters.search]);

  const change = (patch) => {
    setPage(0);
    setFilters((f) => ({ ...f, ...patch }));
  };
  const openTab = (t) => {
    setPage(0);
    setData({ items: [], count: 0 });
    setTab(t);
  };

  /** Run one action on one review, say what happened, reload either way. */
  const act = async (item, what, fn, done) => {
    setBusy({ id: item.review_id, what });
    try {
      const res = await fn();
      tell(res.status === "POSTING" ? "warning" : "success", res.msg || done);
      setDialog(null);
    } catch (err) {
      tell("error", err.message);
      // The row may have moved on (already answered, edited, failed): close and show it as it is.
      if (what === "post") setDialog(null);
    } finally {
      setBusy(null);
      load(true);
    }
  };

  const manage = async (what, fn) => {
    setManageBusy(what);
    try {
      await fn();
    } catch (err) {
      tell("error", err.message);
    } finally {
      setManageBusy(null);
      load(true);
    }
  };

  const on = {
    approve: (item) => setDialog({ kind: "approve", item, text: item.reply.text }),
    edit: (item) => setDialog({ kind: "edit", item }),
    write: (item) => setDialog({ kind: "write", item }),
    draft: (item) => act(item, "draft", () => draftReply(item.review_id), "Draft ready. Read it before you approve."),
    skip: (item) => act(item, "skip", () => skipReply(item.reply.reply_id), "Skipped. Nothing was posted."),
    editPosted: (item) => setDialog({ kind: "editPosted", item }),
    deletePosted: (item) => setDialog({ kind: "deletePosted", item, text: null }),
  };

  const failing = outlets.filter((o) => o.sync_failed);
  const canReply = Boolean(status && status.can_reply);
  const filtered = Object.values(filters).some(Boolean);
  const pages = Math.max(1, Math.ceil(data.count / PAGE_SIZE));
  const dialogBusy = Boolean(dialog && busy && busy.id === dialog.item.review_id);

  return (
    <CustomContainer title="Google Reviews" subtitle="Reviews and ratings from Google" filledHeader>
      {status && status.connection === "NOT_CONNECTED" && (
        <Notice>
          {status.configured
            ? "Google is not connected yet, so there are no reviews to show."
            : "Google Reviews is not set up on the server yet."}
          {(status.missing || []).length > 0 && ` Missing settings: ${status.missing.join(", ")}.`}
        </Notice>
      )}
      {status && status.connection === "BROKEN" && (
        <Notice tone="red">
          The Google connection has stopped working. <b>Reconnect Google</b>
          {status.can_manage ? " below." : ": ask an administrator."}
          {status.last_error ? ` ${status.last_error}` : ""}
        </Notice>
      )}
      {canReply && !status.post_enabled && (
        <Notice>Posting to Google is switched off on the server. You can draft and edit, but nothing can be posted.</Notice>
      )}
      {failing.length > 0 && (
        <Notice tone="red">
          The last sync failed for {failing.map((o) => `${o.code} (last good sync: ${fmtDateTime(o.last_sync_at)})`).join(", ")}.
          {failing[0].last_sync_error ? ` ${failing[0].last_sync_error}` : ""}
        </Notice>
      )}

      {status && status.can_manage && (
        <ManagePanel
          status={status}
          busy={manageBusy}
          onConnect={() =>
            manage("connect", async () => {
              const { url } = await startGoogleSignIn();
              window.location.assign(url);
            })
          }
          onSync={() =>
            manage("sync", async () => {
              const res = await syncNow();
              tell("info", res.msg || "Sync started. New reviews appear here as they arrive.");
            })
          }
          onMatch={(id, outletId) =>
            manage("match", async () => {
              await setLocationOutlet(id, outletId);
              tell("success", "Outlet saved");
            })
          }
        />
      )}

      {outlets.length > 0 && (
        <Grid templateColumns={{ base: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))", xl: "repeat(5, minmax(0, 1fr))" }} gap="10px" mb="18px">
          {outlets.map((o) => {
            const selected = filters.location_id === o.location_id;
            return (
              <OutletCard
                key={o.location_id}
                outlet={o}
                selected={selected}
                onClick={() => change({ location_id: selected ? "" : o.location_id })}
              />
            );
          })}
        </Grid>
      )}

      {canReply && tab && (
        <Flex gap="8px" mb="14px" role="tablist">
          {[
            ["waiting", `Waiting for approval (${outlets.reduce((n, o) => n + (o.waiting || 0), 0)})`],
            ["all", "All reviews"],
          ].map(([id, label]) => (
            <Button
              key={id}
              role="tab"
              aria-selected={tab === id}
              size="sm"
              colorScheme="purple"
              variant={tab === id ? "solid" : "outline"}
              onClick={() => tab !== id && openTab(id)}
            >
              {label}
            </Button>
          ))}
        </Flex>
      )}

      {tab && (
        <Flex gap="10px" wrap="wrap" align="flex-end" mb="16px">
          {outlets.length > 1 && (
            <Field label="Outlet">
              <Select size="sm" value={filters.location_id} onChange={(e) => change({ location_id: e.target.value ? Number(e.target.value) : "" })}>
                <option value="">All</option>
                {outlets.map((o) => (
                  <option key={o.location_id} value={o.location_id}>
                    {o.code}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Stars">
            <Select size="sm" value={filters.stars} onChange={(e) => change({ stars: e.target.value })}>
              <option value="">All</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          {tab === "all" && (
            <Field label="Reply">
              <Select size="sm" value={filters.replied} onChange={(e) => change({ replied: e.target.value })}>
                <option value="">All</option>
                <option value="no">Unanswered</option>
                <option value="yes">Replied</option>
              </Select>
            </Field>
          )}
          <Field label="From">
            <Input size="sm" type="date" value={filters.from_date} onChange={(e) => change({ from_date: e.target.value })} />
          </Field>
          <Field label="To">
            <Input size="sm" type="date" value={filters.to_date} onChange={(e) => change({ to_date: e.target.value })} />
          </Field>
          <Field label="Text or name">
            <Input size="sm" placeholder="Search" maxLength={100} value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          {filtered && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearch("");
                change(NO_FILTERS);
              }}
            >
              Clear
            </Button>
          )}
        </Flex>
      )}

      {loading && (
        <Flex justify="center" py="40px">
          <Spinner />
        </Flex>
      )}
      {!loading && error && (
        <Flex direction="column" align="center" gap="10px" py="20px">
          <EmptyData message={error} faIcon="fa-circle-exclamation" />
          <Button size="sm" onClick={() => load()}>
            Try again
          </Button>
        </Flex>
      )}
      {!loading && !error && data.items.length === 0 && (
        <EmptyData
          faIcon="fa-star"
          message={filtered ? "No reviews match these filters" : tab === "waiting" ? "Nothing is waiting for approval" : "No reviews yet"}
        />
      )}
      {!loading && !error && data.items.length > 0 && (
        <>
          <Flex direction="column" gap="12px">
            {data.items.map((item) => (
              <ReviewCard
                key={item.review_id}
                item={item}
                canReply={canReply}
                postEnabled={Boolean(status && status.post_enabled)}
                aiConfigured={Boolean(status && status.ai_configured)}
                busy={busy && busy.id === item.review_id ? busy.what : false}
                on={on}
              />
            ))}
          </Flex>
          {pages > 1 && (
            <Flex mt="16px" justify="center" align="center" gap="12px">
              <Button size="sm" variant="outline" isDisabled={page === 0} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Text fontSize="sm">
                Page {page + 1} of {pages}
              </Text>
              <Button size="sm" variant="outline" isDisabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </Flex>
          )}
        </>
      )}

      {dialog && ["approve", "confirmEdit", "deletePosted"].includes(dialog.kind) && (
        <ConfirmDialog
          item={dialog.item}
          text={dialog.text}
          busy={dialogBusy}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            const { kind, item, text } = dialog;
            if (kind === "approve") act(item, "post", () => approveReply(item.reply.reply_id, text), "Posted to Google.");
            else if (kind === "confirmEdit") act(item, "post", () => editPostedReply(item.review_id, text), "Reply changed on Google.");
            else act(item, "post", () => deletePostedReply(item.review_id), "Reply deleted from Google.");
          }}
        />
      )}
      {dialog && ["edit", "write", "editPosted"].includes(dialog.kind) && (
        <EditDialog
          item={dialog.item}
          title={dialog.kind === "editPosted" ? "Edit the reply on Google" : dialog.kind === "edit" ? "Edit draft" : "Write a reply"}
          action={dialog.kind === "editPosted" ? "Continue" : "Save draft"}
          initial={dialog.kind === "editPosted" ? dialog.item.google_reply.text : dialog.kind === "edit" ? dialog.item.reply.text : ""}
          maxBytes={(status && status.max_reply_bytes) || 4096}
          busy={dialogBusy}
          onClose={() => setDialog(null)}
          onSave={(text) => {
            const { kind, item } = dialog;
            if (kind === "editPosted") setDialog({ kind: "confirmEdit", item, text });
            else if (kind === "edit") act(item, "save", () => editReply(item.reply.reply_id, text), "Draft saved. Nothing is posted yet.");
            else act(item, "save", () => draftReply(item.review_id, text), "Draft saved. Nothing is posted yet.");
          }}
        />
      )}
    </CustomContainer>
  );
}

const KEYS = ["view_google_reviews", "reply_google_reviews", "manage_google_reviews"];

export default function GoogleReviewsPage() {
  return (
    <GlobalWrapper title="Google Reviews" permissionKey={KEYS}>
      <GoogleReviews />
    </GlobalWrapper>
  );
}

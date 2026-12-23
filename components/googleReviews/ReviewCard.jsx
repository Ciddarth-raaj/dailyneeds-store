import React from "react";
import { Badge, Box, Button, Flex, Link, Text } from "@chakra-ui/react";
import { replyState, stage } from "../../util/googleReviews";

const fmtDate = (v) => {
  const d = new Date(v);
  return !v || Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

export function Stars({ value }) {
  const n = Number(value) || 0;
  return (
    <Text as="span" color={n && n <= 2 ? "red.500" : "purple.500"} letterSpacing="1px" aria-label={`${n} of 5 stars`}>
      {"★".repeat(n)}
      <Text as="span" color="gray.300">
        {"★".repeat(5 - n)}
      </Text>
    </Text>
  );
}

/** Text typed by a customer or going to Google: plain text, line breaks kept. */
export function PlainText({ children, ...rest }) {
  return (
    <Text whiteSpace="pre-wrap" overflowWrap="anywhere" {...rest}>
      {children}
    </Text>
  );
}

function ReplyBox({ title, tone, badge, children }) {
  return (
    <Box mt="12px" p="12px" borderRadius="8px" bg={`${tone}.50`} borderWidth="1px" borderColor={`${tone}.200`}>
      <Flex justify="space-between" align="center" gap="8px" wrap="wrap" mb="6px">
        <Text fontSize="sm" fontWeight="600" color="gray.600">
          {title}
        </Text>
        {badge}
      </Flex>
      {children}
    </Box>
  );
}

/** One review. `on` = { approve, edit, write, draft, skip, editPosted, deletePosted }, each given the item. */
export default function ReviewCard({ item, canReply, postEnabled, aiConfigured, busy, on }) {
  const now = stage(item);
  const reply = item.reply;
  const state = replyState(item.google_reply);
  const button = { size: "sm", isDisabled: busy };
  const draftLabel = now === "none" ? "Draft reply" : "Redraft";

  return (
    <Box borderWidth="1px" borderRadius="10px" bg="white" p={{ base: "14px", md: "18px" }} data-review={item.review_id}>
      <Flex justify="space-between" gap="8px" wrap="wrap" align="center">
        <Flex gap="8px" align="center" wrap="wrap">
          <Badge colorScheme="purple">{item.outlet}</Badge>
          <Stars value={item.star_rating} />
          {canReply && reply && reply.needs_attention && now !== "replied" && <Badge colorScheme="red">Needs attention</Badge>}
        </Flex>
        <Text fontSize="sm" color="gray.500">
          {fmtDate(item.created_at)}
          {item.edited ? " (edited)" : ""}
        </Text>
      </Flex>

      <Text mt="8px" fontWeight="600" overflowWrap="anywhere">
        {item.reviewer_name || "Google user"}
      </Text>
      {item.comment ? (
        <PlainText mt="2px">{item.comment}</PlainText>
      ) : (
        <Text mt="2px" color="gray.500" fontStyle="italic">
          Stars only, no text
        </Text>
      )}
      {item.google_url && (
        <Link href={item.google_url} isExternal rel="noopener noreferrer" fontSize="sm" color="purple.600">
          See on Google
        </Link>
      )}

      {item.google_reply && (
        <ReplyBox
          title="Our reply on Google"
          tone={state.colorScheme === "red" ? "red" : "gray"}
          badge={<Badge colorScheme={state.colorScheme}>{state.label}</Badge>}
        >
          <PlainText>{item.google_reply.text}</PlainText>
          {state.detail && (
            <Text mt="6px" fontSize="sm" color="red.700">
              Reason: {state.detail}. Customers cannot see this reply.
            </Text>
          )}
        </ReplyBox>
      )}

      {canReply && now === "posting" && (
        <Text mt="12px" fontSize="sm" color="orange.700">
          Waiting for Google to confirm. Please do not post it again; this updates by itself.
        </Text>
      )}

      {canReply && now === "stale" && (
        <Text mt="12px" fontSize="sm" color="orange.700">
          The customer edited this review after the reply was drafted. Redraft it.
        </Text>
      )}

      {canReply && now === "open" && (
        <ReplyBox
          title="Draft reply (not posted)"
          tone={reply.status === "FAILED" ? "red" : "purple"}
          badge={reply.status === "FAILED" ? <Badge colorScheme="red">Not posted</Badge> : null}
        >
          {reply.text ? (
            <PlainText>{reply.text}</PlainText>
          ) : (
            <Text color="gray.600">The AI could not write a safe reply for this one. Please write it.</Text>
          )}
          {reply.failure_reason && (
            <Text mt="6px" fontSize="sm" color="red.700">
              {reply.failure_reason}
            </Text>
          )}
        </ReplyBox>
      )}

      {canReply && now !== "posting" && (
        <Flex mt="12px" gap="8px" wrap="wrap">
          {now === "open" && reply.text && (
            <Button {...button} colorScheme="purple" isDisabled={busy || !postEnabled} onClick={() => on.approve(item)}>
              Approve and post
            </Button>
          )}
          {now === "open" && (
            <Button {...button} variant="outline" onClick={() => on.edit(item)}>
              {reply.text ? "Edit" : "Write reply"}
            </Button>
          )}
          {now !== "replied" && aiConfigured && (
            <Button {...button} variant="outline" isLoading={busy === "draft"} onClick={() => on.draft(item)}>
              {draftLabel}
            </Button>
          )}
          {(now === "none" || now === "stale") && (
            <Button {...button} variant="outline" onClick={() => on.write(item)}>
              Write reply
            </Button>
          )}
          {now === "open" && (
            <Button {...button} variant="ghost" onClick={() => on.skip(item)}>
              Skip
            </Button>
          )}
          {item.can_change_reply && (
            <>
              <Button {...button} variant="outline" isDisabled={busy || !postEnabled} onClick={() => on.editPosted(item)}>
                Edit reply
              </Button>
              <Button
                {...button}
                variant="ghost"
                colorScheme="red"
                isDisabled={busy || !postEnabled}
                onClick={() => on.deletePosted(item)}
              >
                Delete reply
              </Button>
            </>
          )}
        </Flex>
      )}
    </Box>
  );
}

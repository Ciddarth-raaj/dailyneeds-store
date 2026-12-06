import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  Box,
  Flex,
  HStack,
  Input,
  InputGroup,
  InputLeftElement,
  Kbd,
  Modal,
  ModalBody,
  ModalContent,
  ModalOverlay,
  Text,
} from "@chakra-ui/react";
import { MENU_MODULES } from "../../constants/menus";
import { flattenMenuPages, searchMenuPages } from "../../util/menuSearch";

const RECENT_KEY = "menuSearchRecent";
const RECENT_MAX = 6;

function readRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function rememberRecent(location) {
  try {
    const next = [location, ...readRecent().filter((l) => l !== location)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch (e) {
    // storage full or blocked: recent list is a convenience only
  }
}

/**
 * Quick page finder for the whole menu. Ctrl+K / Cmd+K (or "/" outside a text
 * field) opens it from anywhere; type, use the arrow keys, press Enter.
 *
 * @param granted  the user's permission rows, as the sidebar has them
 */
export default function MenuSearch({ isOpen, onClose, granted, accent = "purple" }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState([]);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const pages = useMemo(() => flattenMenuPages(MENU_MODULES, granted), [granted]);

  const results = useMemo(() => {
    if (query.trim()) return searchMenuPages(pages, query);
    const byLocation = new Map(pages.map((p) => [p.location, p]));
    return recent.map((l) => byLocation.get(l)).filter(Boolean);
  }, [pages, query, recent]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setActive(0);
    setRecent(readRecent());
  }, [isOpen]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${active}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (page) => {
    if (!page) return;
    rememberRecent(page.location);
    onClose();
    router.push(page.location);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[active]);
    }
  };

  const heading = query.trim()
    ? null
    : results.length
      ? "Recent"
      : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      initialFocusRef={inputRef}
      size="lg"
      scrollBehavior="inside"
    >
      <ModalOverlay />
      <ModalContent mt={{ base: 4, md: "10vh" }} mx={3} overflow="hidden">
        <Box p={3} borderBottomWidth="1px">
          <InputGroup>
            <InputLeftElement pointerEvents="none">
              <i className="fa-solid fa-magnifying-glass" style={{ color: "#a0aec0" }} />
            </InputLeftElement>
            <Input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search menu… e.g. GRN, leave, stock"
              variant="filled"
              focusBorderColor={`${accent}.400`}
              autoComplete="off"
              aria-label="Search menu"
            />
          </InputGroup>
        </Box>
        <ModalBody px={2} py={2} maxH="60vh" ref={listRef}>
          {heading && (
            <Text fontSize="xs" fontWeight="600" color="gray.500" px={3} py={1}>
              {heading}
            </Text>
          )}
          {results.map((page, index) => {
            const selected = index === active;
            return (
              <Flex
                key={page.key}
                data-index={index}
                role="option"
                aria-selected={selected}
                align="center"
                justify="space-between"
                px={3}
                py={2}
                borderRadius="md"
                cursor="pointer"
                bg={selected ? `${accent}.50` : "transparent"}
                onMouseMove={() => !selected && setActive(index)}
                onClick={() => go(page)}
              >
                <Box minW={0}>
                  <Text fontSize="sm" fontWeight="500" color={selected ? `${accent}.700` : "gray.800"} isTruncated>
                    {page.title}
                  </Text>
                  <Text fontSize="xs" color="gray.500" isTruncated>
                    {page.path.join(" › ")}
                  </Text>
                </Box>
                {selected && (
                  <i className="fa-solid fa-arrow-turn-down fa-rotate-90" style={{ color: "#a0aec0", fontSize: 12 }} />
                )}
              </Flex>
            );
          })}
          {query.trim() && results.length === 0 && (
            <Text fontSize="sm" color="gray.500" textAlign="center" py={6}>
              No menu item matches “{query.trim()}”
            </Text>
          )}
          {!query.trim() && results.length === 0 && (
            <Text fontSize="sm" color="gray.500" textAlign="center" py={6}>
              Start typing to find any page
            </Text>
          )}
        </ModalBody>
        <HStack
          px={4}
          py={2}
          spacing={4}
          borderTopWidth="1px"
          fontSize="xs"
          color="gray.500"
          display={{ base: "none", md: "flex" }}
        >
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> to move</span>
          <span><Kbd>Enter</Kbd> to open</span>
          <span><Kbd>Esc</Kbd> to close</span>
        </HStack>
      </ModalContent>
    </Modal>
  );
}

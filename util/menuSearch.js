/**
 * Menu search: find any page in the navigation by typing part of its name.
 *
 * The sidebar shows one module at a time (All, HR, WMS, GST) and hides pages
 * inside collapsed sections, so finding a page means knowing where it lives.
 * This flattens every module's menu tree into a list of pages the user may
 * open, and ranks them against what was typed.
 *
 * Permission checks use the same `hasMenuPermission` as the sidebar, so the
 * search never offers a page the sidebar would hide. Not a security boundary.
 */
const hasMenuPermission = require("./menuPermissions");

/**
 * Every page reachable from the menus, once each.
 *
 * @param modules  MENU_MODULES: `{ id: { title, menu } }`
 * @param granted  the user's permission rows, `[{ permission_key }]`
 * @returns `[{ key, title, location, path: [module, section, group?] }]`
 */
function flattenMenuPages(modules, granted) {
  const pages = [];
  const seen = new Set();

  const add = (item, path) => {
    if (!item || !item.location) return;
    if (!hasMenuPermission(item.permission, granted)) return;
    // The same page can appear in more than one module; list it once, under
    // the first module that has it.
    if (seen.has(item.location)) return;
    seen.add(item.location);
    pages.push({
      key: item.location,
      title: String(item.title || "").trim(),
      location: item.location,
      path: path.filter(Boolean),
    });
  };

  Object.keys(modules || {}).forEach((moduleId) => {
    const mod = modules[moduleId];
    const menu = (mod && mod.menu) || {};
    const moduleTitle = mod.title;

    Object.keys(menu).forEach((key) => {
      const entry = menu[key];
      if (!entry) return;

      if (entry.isDirect) {
        add(entry, [moduleTitle]);
        return;
      }

      const subMenu = entry.subMenu || {};
      Object.keys(subMenu).forEach((sKey) => {
        const item = subMenu[sKey];
        if (!item) return;
        if (item.subMenu) {
          Object.keys(item.subMenu).forEach((ssKey) => {
            add(item.subMenu[ssKey], [moduleTitle, entry.title, item.title]);
          });
          return;
        }
        add(item, [moduleTitle, entry.title]);
      });
    });
  });

  return pages;
}

const normalize = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Letters of `needle` appear in order in `hay` ("grn" in "goods receipt note"). */
function isSubsequence(needle, hay) {
  let i = 0;
  for (let j = 0; j < hay.length && i < needle.length; j++) {
    if (hay[j] === needle[i]) i++;
  }
  return i === needle.length;
}

/**
 * Score one page for a query; 0 means no match. Higher is better.
 *
 * Every typed word must match the title or its section path, so "hr leave"
 * narrows to leave pages under HR.
 */
function scorePage(page, query) {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return 0;

  const title = normalize(page.title);
  const titleWords = title.split(" ");
  const initials = titleWords.map((w) => w[0]).join("");
  const context = normalize(page.path.join(" "));
  const full = normalize(query);

  let score = 0;
  for (const word of words) {
    if (title === word) score += 100;
    else if (title.startsWith(word)) score += 60;
    else if (titleWords.some((w) => w.startsWith(word))) score += 40;
    else if (title.includes(word)) score += 25;
    else if (word.length >= 2 && initials.startsWith(word)) score += 30;
    else if (context.split(" ").some((w) => w.startsWith(word))) score += 10;
    else if (word.length >= 3 && isSubsequence(word, title.replace(/ /g, ""))) score += 5;
    else return 0;
  }

  if (title === full) score += 50;
  else if (title.startsWith(full)) score += 20;
  // Shorter titles first among equals: "Leave" before "Leave Encashment Report".
  return score - title.length / 100;
}

/**
 * Pages matching `query`, best first.
 *
 * @param pages  result of flattenMenuPages
 * @param limit  most results to return
 */
function searchMenuPages(pages, query, limit = 50) {
  if (!normalize(query)) return [];
  return pages
    .map((page) => ({ page, score: scorePage(page, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title))
    .slice(0, limit)
    .map((r) => r.page);
}

module.exports = { flattenMenuPages, searchMenuPages, scorePage };

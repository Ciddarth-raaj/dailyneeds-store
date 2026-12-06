/**
 *   node --test util/menuSearch.test.js
 */
const test = require("node:test");
const assert = require("node:assert");
const { flattenMenuPages, searchMenuPages } = require("./menuSearch");

const MODULES = {
  all: {
    title: "All",
    menu: {
      home: { title: "Home", isDirect: true, location: "/" },
      dashboard: {
        title: "Dashboard",
        subMenu: {
          stock: { title: "Stock Dashboard", permission: "view_stock", location: "/dashboard/stock" },
          sales: { title: "Business Dashboard", permission: "view_sales", location: "/dashboard/business" },
        },
      },
      purchase: {
        title: "Purchase",
        subMenu: {
          grn: {
            title: "Inward",
            subMenu: {
              note: { title: "Goods Receipt Note", permission: "view_grn", location: "/grn" },
            },
          },
        },
      },
    },
  },
  hr: {
    title: "HR",
    menu: {
      people: {
        title: "People",
        subMenu: {
          emp: { title: "Employees", permission: "view_employees", location: "/hr/employees" },
          leave: { title: "Leave", permission: "view_leave", location: "/hr/leave" },
          leaveReport: { title: "Leave Encashment Report", permission: "view_leave", location: "/hr/leave-report" },
          // same page listed again in a second module
          stockAgain: { title: "Stock Dashboard", permission: "view_stock", location: "/dashboard/stock" },
        },
      },
    },
  },
};

const ALL_KEYS = ["view_stock", "view_sales", "view_grn", "view_employees", "view_leave"].map((k) => ({
  permission_key: k,
}));

test("flattens every level, once per page, with its path", () => {
  const pages = flattenMenuPages(MODULES, ALL_KEYS);
  assert.deepStrictEqual(
    pages.map((p) => p.location),
    ["/", "/dashboard/stock", "/dashboard/business", "/grn", "/hr/employees", "/hr/leave", "/hr/leave-report"]
  );
  assert.deepStrictEqual(pages.find((p) => p.location === "/grn").path, ["All", "Purchase", "Inward"]);
});

test("never offers a page the user lacks permission for", () => {
  const pages = flattenMenuPages(MODULES, [{ permission_key: "view_leave" }]);
  assert.deepStrictEqual(pages.map((p) => p.location), ["/", "/hr/leave", "/hr/leave-report"]);
});

test("ranks a title match above a longer one", () => {
  const pages = flattenMenuPages(MODULES, ALL_KEYS);
  const hits = searchMenuPages(pages, "leave").map((p) => p.title);
  assert.deepStrictEqual(hits, ["Leave", "Leave Encashment Report"]);
});

test("matches initials, word starts and section names", () => {
  const pages = flattenMenuPages(MODULES, ALL_KEYS);
  assert.strictEqual(searchMenuPages(pages, "grn")[0].title, "Goods Receipt Note");
  assert.strictEqual(searchMenuPages(pages, "receipt")[0].title, "Goods Receipt Note");
  assert.strictEqual(searchMenuPages(pages, "emp")[0].title, "Employees");
  // every word must match: "hr" narrows to HR pages
  assert.deepStrictEqual(searchMenuPages(pages, "hr leave").map((p) => p.location), ["/hr/leave", "/hr/leave-report"]);
});

test("is case-insensitive and ignores punctuation; empty query finds nothing", () => {
  const pages = flattenMenuPages(MODULES, ALL_KEYS);
  assert.strictEqual(searchMenuPages(pages, "  STOCK-dash ")[0].location, "/dashboard/stock");
  assert.deepStrictEqual(searchMenuPages(pages, ""), []);
  assert.deepStrictEqual(searchMenuPages(pages, "zzzz"), []);
});

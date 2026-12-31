import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { matchSiteId } from "../src/rag.js";
import { siteMatch } from "../src/roster.js";
import { createSeed } from "../src/seed.js";
import { buildWorkbook } from "../src/workbook.js";
import { findSite, fresh, presented } from "./harness.js";

function sitesOf(state) {
  const list = [];
  for (const wave of state.org.waves) {
    for (const visn of wave.visns) {
      for (const site of visn.sites) list.push({ ...site, visnId: visn.id });
    }
  }
  return list;
}

test("the seeded roster keeps every VISN 1 and VISN 2 facility", () => {
  const { state } = fresh();
  const sites = sitesOf(state);
  const visn1 = sites.filter((site) => site.visnId === "v1");
  const visn2 = sites.filter((site) => site.visnId === "v2");
  assert.equal(sites.length, 403, `expected 403 facilities, found ${sites.length}`);
  assert.equal(visn1.length, 227, `VISN 1 has ${visn1.length} facilities`);
  assert.equal(visn2.length, 176, `VISN 2 has ${visn2.length} facilities`);
  const blank = sites.filter((site) => !site.hsa || !site.system || !site.category);
  assert.deepEqual(blank.map((site) => site.id), [], "a facility is missing HSA, healthcare system, or category");
  assert.equal(new Set(sites.map((site) => `${site.visnId}|${site.system}`)).size, 54);
  assert.equal(state.project.name, "VA RISE VISN 1 and 2");
  assert.equal(findSite(state, state.project.siteId)?.system, "VA Albany");
});

test("every task points at a real facility in its VISN", () => {
  const { state, steve } = fresh();
  const view = presented(state, steve);
  const broken = [];
  for (const task of state.tasks) {
    const site = findSite(state, task.siteId);
    const shown = view.tasks.find((item) => item.id === task.id);
    if (!site) broken.push(`${task.id} site ${task.siteId} is not in the roster`);
    else if (site.visnId !== task.visnId) broken.push(`${task.id} visn ${task.visnId} but site is in VISN ${site.visnId}`);
    else if (shown.systemName !== site.system || shown.hsa !== site.hsa || shown.siteCategory !== site.category) {
      broken.push(`${task.id} presented as ${shown.systemName} / ${shown.hsa} / ${shown.siteCategory}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("a facility name resolves only when it matches one site", () => {
  const { state } = fresh();
  assert.equal(matchSiteId(state.org, "Aiken"), siteMatch.siteId, "Aiken should match the one Aiken CBOC");
  assert.equal(matchSiteId(state.org, "Monroeville CBOC"), "", "Monroeville CBOC exists in both VISNs");
  const aiken = findSite(state, siteMatch.siteId);
  assert.equal(matchSiteId(state.org, aiken.name), aiken.id);
  assert.equal(matchSiteId(state.org, "department"), "", "a common word is not a site");
});

test("the workbook export includes the facility roster columns", async () => {
  const state = createSeed();
  const user = state.users.find((person) => person.id === "u-steve");
  const buffer = await buildWorkbook(state, user);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.getWorksheet("Organization");
  assert.ok(sheet, `sheets: ${workbook.worksheets.map((item) => item.name).join(", ")}`);
  const headers = sheet.getRow(1).values.slice(1);
  assert.ok(headers.includes("Healthcare system"), headers.join(" | "));
  assert.ok(headers.includes("HSA"), headers.join(" | "));
  assert.ok(headers.includes("Site category"), headers.join(" | "));
  assert.equal(sheet.rowCount, 404, `organization rows ${sheet.rowCount}, expected header plus 403 facilities`);
});

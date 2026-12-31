import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const STOP = new Set([
  "department", "veterans", "affairs", "medical", "center", "facility", "clinic", "mobile",
  "community", "resource", "referral", "healthcare", "health", "service", "other", "hospital",
  "outpatient", "based", "street", "north", "south", "east", "west",
]);

function cellText(cell) {
  let value = cell?.value;
  if (value && typeof value === "object") {
    if (value.richText) value = value.richText.map((part) => part.text).join("");
    else if (value.text) value = value.text;
    else if (value.result !== undefined) value = value.result;
    else value = String(value);
  }
  return String(value ?? "").trim();
}

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(path.join(root, "VA_RISE_VISN_1_2.xlsx"));

const visns = [];
for (const sheet of workbook.worksheets) {
  if (!sheet.name.startsWith("VISN")) continue;
  const sites = [];
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    const record = [1, 2, 3, 4, 5].map((column) => cellText(row.getCell(column)));
    if (!record[3]) return;
    const visnName = record[0];
    sites.push({
      id: `s-v${visnName}-${String(sites.length + 1).padStart(3, "0")}`,
      name: record[3],
      hsa: record[1],
      system: record[2],
      category: record[4],
    });
  });
  const name = sites[0].hsa.split(".")[0];
  visns.push({ id: `v${name}`, name, sites });
}

function pick(sites, pred) {
  return sites.find(pred) || null;
}

function brief(site, visnId) {
  return {
    id: site.id,
    visnId,
    name: site.name,
    system: site.system,
    hsa: site.hsa,
    category: site.category,
  };
}

const visn1 = visns.find((visn) => visn.name === "1");
const visn2 = visns.find((visn) => visn.name === "2");
const primary = pick(visn1.sites, (site) => site.category === "VAMC");
const visn1Other = pick(visn1.sites, (site) => site.category === "CBOC" && site.hsa !== primary.hsa);
const visn2Home = pick(visn2.sites, (site) => site.category === "VAMC");
const visn2Other = pick(visn2.sites, (site) => site.category === "CBOC" && site.hsa !== visn2Home.hsa);
const visn2Third = pick(visn2.sites, (site) => site.hsa !== visn2Home.hsa && site.hsa !== visn2Other.hsa);

const anchors = {
  primary: brief(primary, visn1.id),
  visn1Other: brief(visn1Other, visn1.id),
  visn2: brief(visn2Home, visn2.id),
  visn2Other: brief(visn2Other, visn2.id),
  visn2Third: brief(visn2Third, visn2.id),
};

const counts = new Map();
const owners = new Map();
for (const visn of visns) {
  for (const site of visn.sites) {
    const words = new Set(site.name.toLowerCase().match(/[a-z]{5,}/g) || []);
    for (const word of words) {
      if (STOP.has(word)) continue;
      counts.set(word, (counts.get(word) || 0) + 1);
      if (!owners.has(word)) owners.set(word, site.id);
    }
  }
}

const primaryWords = new Set(primary.name.toLowerCase().match(/[a-z]{5,}/g) || []);
let token = [...counts.entries()].filter(([word, count]) => count === 1 && primaryWords.has(word)).map(([word]) => word).sort()[0];
if (!token) {
  token = [...counts.entries()].filter(([, count]) => count === 1).map(([word]) => word).sort()[0];
}
const siteMatch = { token, siteId: owners.get(token) };

const org = { waves: [{ id: "w-rise", name: "RISE", visns }] };
const file = `/** Facility roster from VA_RISE_VISN_1_2.xlsx. */
export const WAVE_ID = "w-rise";
export const siteMatch = ${JSON.stringify(siteMatch, null, 2)};
export const anchors = ${JSON.stringify(anchors, null, 2)};
export const org = ${JSON.stringify(org)};
`;

const target = path.join(here, "../src/roster.js");
fs.writeFileSync(target, file);
console.log("wrote", target, file.length);
console.log("token", siteMatch.token, siteMatch.siteId);
console.log(JSON.stringify(anchors, null, 2));

import MiniSearch from "minisearch";
import { sitesOf } from "./format.js";

const PHRASES = [
  "late tasks",
  "late tasks associated with me",
  "my tasks",
  "unassigned tasks",
  "in progress tasks",
  "complete tasks",
  "due today tasks",
];

function unique(values) {
  const seen = new Set();
  const next = [];
  for (const value of values) {
    const text = String(value || "").trim();
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    next.push(text);
  }
  return next;
}

export function hintDocuments(state) {
  const docs = [];
  const add = (text) => {
    const value = String(text || "").trim();
    if (value) docs.push({ id: String(docs.length + 1), text: value });
  };
  for (const phrase of PHRASES) add(phrase);
  for (const user of state?.users || []) {
    const name = `${user.firstName || ""} ${user.lastName || ""}`.trim();
    if (name) add(`tasks owned by ${name}`);
  }
  for (const task of state?.tasks || []) {
    if (task.pillar) add(`${task.pillar} tasks`);
    if (task.name) add(task.name);
  }
  for (const site of sitesOf(state?.org)) {
    if (site.system) add(`${site.system} tasks`);
    if (site.name) add(site.name);
  }
  return docs;
}

export function createHintIndex(state) {
  const index = new MiniSearch({
    fields: ["text"],
    storeFields: ["text"],
    searchOptions: { prefix: true, fuzzy: 0.2 },
  });
  index.addAll(hintDocuments(state));
  return index;
}

function rankHint(phrase, needle) {
  const lower = phrase.toLowerCase();
  if (lower.startsWith(needle)) return 0;
  const words = lower.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.some((word) => word.startsWith(needle))) return 1;
  if (lower.includes(needle)) return 2;
  return 3;
}

export function localHints(index, query, limit = 6) {
  const text = String(query || "").trim();
  if (!index || text.length < 2) return [];
  const needle = text.toLowerCase();
  const hits = index.search(text, { prefix: true, fuzzy: text.length >= 5 ? 0.2 : false }).map((item) => item.text);
  return unique(hits)
    .filter((item) => item.toLowerCase() !== needle && rankHint(item, needle) < 3)
    .sort((left, right) => rankHint(left, needle) - rankHint(right, needle) || left.length - right.length)
    .slice(0, limit);
}

export function mergeHints(primary, extra, limit = 8) {
  return unique([...(primary || []), ...(extra || [])]).slice(0, limit);
}

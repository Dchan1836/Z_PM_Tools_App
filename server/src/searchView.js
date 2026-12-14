/** Google-style project search: answer questions or build editable task views. */
import OpenAI from "openai";
import { todayISO } from "./logic.js";
import { answerProjectQuestion } from "./rag.js";
import { present } from "./store.js";

const CHAT_MODEL = () => process.env.OPENAI_MODEL || "gpt-6-luna";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

const EMPTY_FILTERS = {
  owners: [],
  statuses: [],
  statusIncludes: [],
  windows: [],
  pillars: [],
  areas: [],
  sites: [],
  assignmentStatuses: [],
  text: "",
  mine: false,
  unassigned: false,
};

const viewSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    intent: { type: "string", enum: ["view", "question"] },
    title: { type: "string" },
    owners: { type: "array", items: { type: "string" } },
    statuses: { type: "array", items: { type: "string" } },
    statusIncludes: { type: "array", items: { type: "string" } },
    windows: { type: "array", items: { type: "string" } },
    pillars: { type: "array", items: { type: "string" } },
    areas: { type: "array", items: { type: "string" } },
    sites: { type: "array", items: { type: "string" } },
    assignmentStatuses: { type: "array", items: { type: "string" } },
    text: { type: "string" },
    mine: { type: "boolean" },
    unassigned: { type: "boolean" },
  },
  required: [
    "intent",
    "title",
    "owners",
    "statuses",
    "statusIncludes",
    "windows",
    "pillars",
    "areas",
    "sites",
    "assignmentStatuses",
    "text",
    "mine",
    "unassigned",
  ],
};

function personMatches(users, fragment) {
  const wanted = String(fragment || "").trim().toLowerCase();
  if (!wanted) return [];
  const scored = [];
  for (const user of users || []) {
    const full = `${user.firstName || ""} ${user.lastName || ""}`.trim().toLowerCase();
    const first = String(user.firstName || "").toLowerCase();
    const last = String(user.lastName || "").toLowerCase();
    let score = 0;
    if (full === wanted) score = 3;
    else if (first === wanted || last === wanted) score = 2;
    else if (wanted.length > 3 && full.includes(wanted)) score = 1;
    if (score) scored.push({ user, score });
  }
  const best = Math.max(0, ...scored.map((item) => item.score));
  return scored.filter((item) => item.score === best).map((item) => item.user);
}

function unique(list) {
  return [...new Set((list || []).filter(Boolean))];
}

function looksLikeView(query) {
  const text = String(query || "").toLowerCase();
  if (/\b(how many|what is|what's|why|when is|who is|explain|tell me about)\b/.test(text) && !/\b(list|show|table|spreadsheet|view)\b/.test(text)) {
    return false;
  }
  return /\b(show|list|see|find|get|display|pull up|give me|open|view|table|spreadsheet|filter)\b/.test(text)
    || /\b(late|overdue|due today|in progress|complete|unassigned|my tasks|tasks for|tasks that|associated with)\b/.test(text);
}

function parseViewHeuristic(query, db, user) {
  const text = String(query || "").trim();
  const lower = text.toLowerCase();
  const filters = { ...EMPTY_FILTERS, owners: [], statuses: [], statusIncludes: [], windows: [], pillars: [], areas: [], sites: [], assignmentStatuses: [] };
  const titleParts = [];
  const addTitle = (part) => {
    const label = String(part || "").trim();
    if (label && !titleParts.some((item) => item.toLowerCase() === label.toLowerCase())) titleParts.push(label);
  };

  if (/\b(my|mine|me|myself|i own|assigned to me|associated with me)\b/.test(lower)) {
    filters.mine = true;
    addTitle("my");
  }

  if (/\bunassigned\b/.test(lower)) {
    filters.unassigned = true;
    addTitle("unassigned");
  }

  if (/\b(late|overdue)\b/.test(lower)) {
    filters.statusIncludes.push("Late");
    addTitle("late");
  }
  if (/\bdue today\b/.test(lower)) {
    filters.statuses.push("Due Today");
    addTitle("due today");
  }
  if (/\bin progress\b/.test(lower)) {
    filters.statuses.push("In Progress");
    addTitle("in progress");
  }
  if (/\bcomplete(d)?\b/.test(lower)) {
    filters.statuses.push("Complete");
    addTitle("complete");
  }
  if (/\bcommitted\b/.test(lower)) {
    filters.statuses.push("Committed");
    addTitle("committed");
  }

  for (const status of ["accepted", "pending", "proposed", "rejected"]) {
    if (new RegExp(`\\b${status}\\b`).test(lower)) {
      filters.assignmentStatuses.push(status);
      addTitle(status);
    }
  }

  for (const window of ["30", "60", "90"]) {
    if (new RegExp(`\\b${window}\\b`).test(lower) && /\b(day|window)\b/.test(lower)) {
      filters.windows.push(window);
      addTitle(`${window}-day`);
    }
  }

  const pillars = unique((db.tasks || []).map((task) => task.pillar));
  for (const pillar of pillars) {
    if (pillar && lower.includes(String(pillar).toLowerCase())) {
      filters.pillars.push(pillar);
      addTitle(pillar);
    }
  }

  const areas = unique((db.tasks || []).map((task) => task.area));
  for (const area of areas) {
    if (area && lower.includes(String(area).toLowerCase()) && !filters.pillars.includes(area)) {
      filters.areas.push(area);
      addTitle(area);
    }
  }

  const sites = [];
  for (const wave of db.org?.waves || []) {
    for (const visn of wave.visns || []) {
      for (const site of visn.sites || []) sites.push(site);
    }
  }
  for (const site of sites) {
    if (site?.name && lower.includes(String(site.name).toLowerCase())) {
      filters.sites.push(site.id);
      addTitle(site.name);
    }
  }

  if (!filters.mine && !filters.unassigned) {
    const forMatch = text.match(/\b(?:for|owned by|owner|assigned to|associated with)\s+([A-Za-z][A-Za-z .'-]{0,40}?)(?=\s+(?:tasks?|work|items?)\b|[.,]|$)/i);
    const candidate = forMatch?.[1]?.trim();
    if (candidate && !/^(late|my|all|the|show|list|tasks?|due|today|me|myself)$/i.test(candidate)) {
      const hits = personMatches(db.users || [], candidate);
      if (hits.length === 1) {
        filters.owners.push(hits[0].id);
        addTitle(`${hits[0].firstName} ${hits[0].lastName}`.trim());
      }
    }
  }

  const hasSignal = filters.mine
    || filters.unassigned
    || filters.owners.length
    || filters.statuses.length
    || filters.statusIncludes.length
    || filters.windows.length
    || filters.pillars.length
    || filters.areas.length
    || filters.sites.length
    || filters.assignmentStatuses.length;

  if (!hasSignal && !looksLikeView(text)) return null;
  if (!hasSignal) {
    filters.text = text.replace(/\b(show|list|see|find|get|display|give me|pull up|open|view|table|spreadsheet|tasks?)\b/gi, " ").replace(/\s+/g, " ").trim();
    if (!filters.text) return null;
    titleParts.push(`“${filters.text}”`);
  }

  const title = `${titleParts.filter(Boolean).join(" ") || "Matching"} tasks`.replace(/\s+/g, " ").replace(/^./, (ch) => ch.toUpperCase());
  return {
    intent: "view",
    title,
    filters: {
      ...filters,
      owners: unique(filters.owners),
      statuses: unique(filters.statuses),
      statusIncludes: unique(filters.statusIncludes),
      windows: unique(filters.windows),
      pillars: unique(filters.pillars),
      areas: unique(filters.areas),
      sites: unique(filters.sites),
      assignmentStatuses: unique(filters.assignmentStatuses),
    },
  };
}

function directoryLines(db, user) {
  const people = (db.users || []).map((person) => `${person.firstName || ""} ${person.lastName || ""}`.trim()).filter(Boolean);
  const sites = [];
  for (const wave of db.org?.waves || []) {
    for (const visn of wave.visns || []) {
      for (const site of visn.sites || []) sites.push(site.name);
    }
  }
  const pillars = unique((db.tasks || []).map((task) => task.pillar));
  const sender = `${user?.firstName || ""} ${user?.lastName || ""}`.trim();
  return `Today is ${todayISO()}. Sender is ${sender || "unknown"}. People: ${people.join(", ") || "none"}. Sites: ${sites.join(", ") || "none"}. Pillars: ${pillars.join(", ") || "none"}.`;
}

async function parseViewWithLlm(query, db, user, client) {
  const completion = await client.chat.completions.create({
    model: CHAT_MODEL(),
    messages: [
      {
        role: "system",
        content: `You turn a project search into either an editable task spreadsheet view or a normal question. Choose view when the user wants to see, list, filter, or work a set of tasks (for example late tasks, my tasks, Portland training tasks). Choose question for explanations, counts without a list, or open-ended Q&A. For view, fill filters from the request. owners are people names from the directory (or empty). mine=true when they mean themselves. unassigned=true when they want tasks with no owner. statuses are exact labels like Late, Complete, In Progress, Due Today, Committed, Unassigned. statusIncludes are substrings of status such as Late or Due. windows are 30, 60, or 90. pillars, areas, and sites must come from the directory lists. assignmentStatuses are accepted, pending, proposed, or rejected. text is a free-text name filter or empty. title is a short spreadsheet heading. ${directoryLines(db, user)}`,
      },
      { role: "user", content: query },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "project_search", strict: true, schema: viewSchema },
    },
  });
  const parsed = JSON.parse(completion.choices?.[0]?.message?.content || "");
  if (parsed.intent !== "view") return null;

  const ownerIds = [];
  for (const name of parsed.owners || []) {
    if (/^(me|myself|i)$/i.test(name)) {
      if (user?.id) ownerIds.push(user.id);
      continue;
    }
    const hits = personMatches(db.users || [], name);
    if (hits.length === 1) ownerIds.push(hits[0].id);
  }

  const siteIds = [];
  for (const wave of db.org?.waves || []) {
    for (const visn of wave.visns || []) {
      for (const site of visn.sites || []) {
        if ((parsed.sites || []).some((name) => String(name).toLowerCase() === String(site.name || "").toLowerCase())) {
          siteIds.push(site.id);
        }
      }
    }
  }

  return {
    intent: "view",
    title: String(parsed.title || "Matching tasks").trim() || "Matching tasks",
    filters: {
      ...EMPTY_FILTERS,
      owners: unique(ownerIds),
      statuses: unique(parsed.statuses),
      statusIncludes: unique(parsed.statusIncludes),
      windows: unique(parsed.windows).map(String),
      pillars: unique(parsed.pillars),
      areas: unique(parsed.areas),
      sites: unique(siteIds),
      assignmentStatuses: unique(parsed.assignmentStatuses),
      text: String(parsed.text || "").trim(),
      mine: Boolean(parsed.mine),
      unassigned: Boolean(parsed.unassigned),
    },
  };
}

export function taskMatchesSearch(task, filters, userId) {
  if (!filters) return true;
  if (filters.mine && task.ownerId !== userId) return false;
  if (filters.unassigned && task.ownerId) return false;
  if (filters.owners?.length && !filters.owners.includes(task.ownerId)) return false;
  if (filters.statuses?.length && !filters.statuses.includes(task.status)) return false;
  if (filters.statusIncludes?.length && !filters.statusIncludes.some((piece) => String(task.status || "").includes(piece))) return false;
  if (filters.windows?.length && !filters.windows.includes(String(task.window || ""))) return false;
  if (filters.pillars?.length && !filters.pillars.includes(task.pillar)) return false;
  if (filters.areas?.length && !filters.areas.includes(task.area)) return false;
  if (filters.sites?.length && !filters.sites.includes(task.siteId)) return false;
  if (filters.assignmentStatuses?.length && !filters.assignmentStatuses.includes(task.assignmentStatus)) return false;
  if (filters.text) {
    const hay = `${task.name} ${task.pillar} ${task.area} ${task.specialty} ${task.ownerName} ${task.status} ${task.siteName}`.toLowerCase();
    if (!hay.includes(String(filters.text).toLowerCase())) return false;
  }
  return true;
}

function summarizeView(title, rows, query) {
  if (!rows.length) return `No tasks matched “${query}”. Try a broader search, or ask a question about the project.`;
  const late = rows.filter((task) => String(task.status || "").includes("Late")).length;
  const bits = [`Found ${rows.length} task${rows.length === 1 ? "" : "s"} for “${title}”.`];
  if (late) bits.push(`${late} marked late.`);
  bits.push("Edit the spreadsheet below and save to update the project.");
  return bits.join(" ");
}

export async function searchProject({ query, db, user, client }) {
  const text = String(query || "").trim();
  if (!text) throw httpError(400, "Enter a search.");
  if (text.length > 4000) throw httpError(400, "Keep that search under 4,000 characters.");

  let view = parseViewHeuristic(text, db, user);
  const apiKey = process.env.OPENAI_API_KEY;
  const llm = client || (apiKey ? new OpenAI({ apiKey }) : null);

  if ((!view || !looksLikeView(text)) && llm) {
    try {
      const fromLlm = await parseViewWithLlm(text, db, user, llm);
      if (fromLlm) view = fromLlm;
    } catch {
      // Heuristic / Q&A fallback below.
    }
  }

  if (view?.intent === "view") {
    const presented = present(db, user);
    const rows = (presented.tasks || []).filter((task) => taskMatchesSearch(task, view.filters, user.id));
    return {
      intent: "view",
      answer: summarizeView(view.title, rows, text),
      view: {
        title: view.title,
        entity: "tasks",
        filters: view.filters,
        taskIds: rows.map((task) => task.id),
      },
      sources: rows.slice(0, 8).map((task) => ({ id: `task:${task.id}`, kind: "task", title: task.name })),
    };
  }

  if (!llm && !apiKey) {
    const fallback = parseViewHeuristic(text, db, user) || {
      intent: "view",
      title: "Matching tasks",
      filters: { ...EMPTY_FILTERS, text },
    };
    const presented = present(db, user);
    const rows = (presented.tasks || []).filter((task) => taskMatchesSearch(task, fallback.filters, user.id));
    return {
      intent: "view",
      answer: summarizeView(fallback.title, rows, text),
      view: {
        title: fallback.title,
        entity: "tasks",
        filters: fallback.filters,
        taskIds: rows.map((task) => task.id),
      },
      sources: rows.slice(0, 8).map((task) => ({ id: `task:${task.id}`, kind: "task", title: task.name })),
    };
  }

  const answered = await answerProjectQuestion({ question: text, history: [], db, user, client: llm });
  return {
    intent: answered.intent || "question",
    answer: answered.answer,
    sources: answered.sources || [],
    workflow: answered.workflow,
    tracker: answered.tracker,
    notes: answered.notes,
  };
}

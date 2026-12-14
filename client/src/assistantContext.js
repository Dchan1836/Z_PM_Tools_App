import { taskScope } from "./format.js";

const PAGE_LABELS = {
  dashboard: "Dashboard",
  master: "Master Project",
  search: "Search",
  workflows: "Workflows",
  tasks: "My Tasks",
  meetings: "Meetings",
  documents: "Documents",
  trackers: "Trackers",
  issues: "Issues",
  reports: "Reports",
  root: "Root Cause",
  links: "Links",
  admin: "Admin",
};

function taskLine(task) {
  if (!task) return "";
  return [
    task.name,
    task.status ? `status ${task.status}` : "",
    task.ownerName ? `owner ${task.ownerName}` : "unassigned",
    task.plannedEnd ? `planned end ${task.plannedEnd}` : "",
    task.percent != null ? `${Math.round(task.percent)}%` : "",
  ].filter(Boolean).join(" · ");
}

function childrenOf(tasks, id) {
  return (tasks || []).filter((task) => task.parentId === id);
}

/** Snapshot of the tab and focused content for the project assistant. */
export function buildAssistantContext(ui, state) {
  if (!ui || !state) return null;
  const page = ui.page || "dashboard";
  const pageLabel = PAGE_LABELS[page] || page;
  const scope = taskScope(state.tasks, ui.focusTaskId);
  const taskIds = new Set(scope.ids);
  const items = [];
  const parts = [`The user is viewing the ${pageLabel} tab.`];

  if (scope.self) {
    parts.push(`Focused work: ${scope.label}.`);
    parts.push(`Focused task details: ${taskLine(scope.self)}.`);
    items.push({
      kind: "task",
      id: scope.self.id,
      title: scope.self.name,
      detail: taskLine(scope.self),
    });
    if (scope.root && scope.root.id !== scope.self.id) {
      items.push({
        kind: "task",
        id: scope.root.id,
        title: scope.root.name,
        detail: `workflow root · ${taskLine(scope.root)}`,
      });
      taskIds.add(scope.root.id);
    }
    for (const child of childrenOf(state.tasks, scope.self.id).slice(0, 20)) {
      taskIds.add(child.id);
      items.push({ kind: "task", id: child.id, title: child.name, detail: taskLine(child) });
    }
  }

  const screen = ui.screenContext;
  if (screen?.kind === "search") {
    const query = String(screen.query || "").trim();
    const title = String(screen.title || "Search results").trim();
    const ids = Array.isArray(screen.taskIds) ? screen.taskIds : [];
    parts.push(query ? `They ran Search for “${query}”.` : "They are on the Search tab.");
    if (title) parts.push(`The open spreadsheet view is “${title}” with ${ids.length} task${ids.length === 1 ? "" : "s"}.`);
    if (screen.answer) parts.push(`Search summary shown: ${String(screen.answer).slice(0, 400)}`);
    for (const id of ids.slice(0, 60)) {
      taskIds.add(id);
      const task = state.tasks.find((item) => item.id === id);
      if (task) items.push({ kind: "task", id: task.id, title: task.name, detail: taskLine(task) });
    }
  }

  if (page === "meetings" && scope.ids.length) {
    const meetings = (state.meetings || []).filter((meeting) => scope.ids.includes(meeting.taskId));
    parts.push(`Meetings scoped to this task: ${meetings.length}.`);
    for (const meeting of meetings.slice(0, 12)) {
      items.push({
        kind: "meeting",
        id: meeting.id,
        title: meeting.title,
        detail: [meeting.date, meeting.facilitatorName].filter(Boolean).join(" · "),
      });
    }
  }

  if (page === "issues" && scope.ids.length) {
    const issues = (state.issues || []).filter((issue) => scope.ids.includes(issue.taskId));
    parts.push(`Risks/issues scoped to this task: ${issues.length}.`);
    for (const issue of issues.slice(0, 12)) {
      items.push({
        kind: "issue",
        id: issue.id,
        title: issue.title,
        detail: [issue.status, issue.priority, issue.ownerName].filter(Boolean).join(" · "),
      });
    }
  }

  if (page === "trackers" && scope.ids.length) {
    const trackerIds = new Set(
      scope.ids.map((id) => state.tasks.find((task) => task.id === id)?.trackerId).filter(Boolean),
    );
    const trackers = (state.trackers || []).filter(
      (tracker) => scope.ids.includes(tracker.taskId) || trackerIds.has(tracker.id),
    );
    parts.push(`Trackers linked to this task scope: ${trackers.length}.`);
    for (const tracker of trackers.slice(0, 8)) {
      items.push({
        kind: "tracker",
        id: tracker.id,
        title: tracker.name,
        detail: tracker.percent != null ? `${tracker.percent}%` : "",
      });
    }
  }

  if (page === "documents" && scope.ids.length) {
    const folders = (state.folders || []).filter((folder) => scope.ids.includes(folder.taskId));
    parts.push(`Document folders scoped to this task: ${folders.length}.`);
    for (const folder of folders.slice(0, 8)) {
      items.push({ kind: "folder", id: folder.id, title: folder.name, detail: "documents folder" });
    }
  }

  if (page === "tasks") {
    const mine = (state.tasks || []).filter((task) => task.ownerId === state.me?.id).slice(0, 25);
    parts.push(`My Tasks list for ${state.me?.firstName || "the signed-in user"} (${mine.length} shown in context).`);
    for (const task of mine) {
      taskIds.add(task.id);
      items.push({ kind: "task", id: task.id, title: task.name, detail: taskLine(task) });
    }
  }

  if (page === "dashboard") {
    parts.push("Dashboard panels summarize site and pillar status across the project.");
  }

  const uniqueItems = [];
  const seen = new Set();
  for (const item of items) {
    const key = `${item.kind}:${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueItems.push(item);
  }

  return {
    page,
    pageLabel,
    focusTaskId: scope.self?.id || "",
    focusLabel: scope.label || "",
    summary: parts.join(" "),
    taskIds: [...taskIds].slice(0, 80),
    items: uniqueItems.slice(0, 40),
  };
}

export function assistantContextLabel(context) {
  if (!context?.pageLabel) return "";
  if (context.focusLabel) return `${context.pageLabel} · ${context.focusLabel}`;
  if (context.page === "search" && context.summary?.includes("Search for")) {
    const match = context.summary.match(/Search for “([^”]+)”/);
    if (match) return `${context.pageLabel} · ${match[1]}`;
  }
  return context.pageLabel;
}

const ORDER = ["organization", "project", "tracker", "task", "user"];

export function can(user, permission) {
  if (!user?.permission) return false;
  const have = ORDER.indexOf(user.permission);
  const need = ORDER.indexOf(permission);
  if (have < 0 || need < 0) return false;
  return have <= need;
}

export function fmt(value) {
  if (!value) return "";
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function fmtStamp(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fmt(value);
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function statusClass(status) {
  if (status === "Complete") return "st-complete";
  if (status === "Late") return "st-late";
  return "";
}

export function assignmentClass(status) {
  if (status === "accepted") return "as-accepted";
  if (status === "pending") return "as-pending";
  if (status === "proposed") return "as-proposed";
  if (status === "rejected") return "as-rejected";
  return "";
}

export function personName(user) {
  if (!user) return "";
  return `${user.firstName} ${user.lastName}`;
}

export const PERMISSION_LADDER = [
  { id: "organization", label: "Add / Edit project organization" },
  { id: "project", label: "Add / Edit project" },
  { id: "tracker", label: "Add / Edit tracker" },
  { id: "task", label: "Add / Edit / Delete task and task details" },
  { id: "user", label: "Add / Edit / Delete user" },
];

export function sitesOf(org) {
  const list = [];
  for (const wave of org?.waves || []) {
    for (const visn of wave.visns) {
      for (const site of visn.sites) {
        list.push({ ...site, visnId: visn.id, visnName: visn.name, waveId: wave.id, waveName: wave.name });
      }
    }
  }
  return list;
}

/** Clicked task plus its ancestors (parent / workflow root). */
export function taskScope(tasks, taskId) {
  const byId = new Map((tasks || []).map((task) => [task.id, task]));
  const self = byId.get(taskId) || null;
  if (!self) return { self: null, parent: null, root: null, ids: [], label: "" };
  const ids = [self.id];
  let current = self;
  const guard = new Set([self.id]);
  while (current?.parentId && !guard.has(current.parentId)) {
    guard.add(current.parentId);
    ids.push(current.parentId);
    current = byId.get(current.parentId);
    if (!current) break;
  }
  const parent = self.parentId ? byId.get(self.parentId) || null : null;
  const root = byId.get(ids[ids.length - 1]) || self;
  const label = parent ? `${self.name} (under ${parent.name})` : self.name;
  return { self, parent, root, ids, label };
}

export function inTaskScope(taskId, scopeIds) {
  if (!scopeIds?.length) return true;
  return Boolean(taskId && scopeIds.includes(taskId));
}

export function visnsOf(org) {
  const list = [];
  for (const wave of org?.waves || []) {
    for (const visn of wave.visns) list.push({ ...visn, waveId: wave.id, waveName: wave.name });
  }
  return list;
}

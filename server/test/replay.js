/**
 * Run one app action against the seeded project and print what changed.
 * Nothing is written to the database.
 *
 *   npm run replay -- updateTask t1 plannedEnd=2027-06-01
 *   npm run replay -- assignTask t1 ownerId=u-harry plannedStart=2026-12-01 plannedEnd=2026-12-20
 *   npm run replay -- shiftTasks t1,t2 days=5
 *   npm run replay -- updateTask '{"id":"t1","patch":{"name":"Renamed"}}'
 */
import { createSeed } from "../src/seed.js";
import { applyAction, present } from "../src/store.js";
import { taskLine } from "./harness.js";

const usage = `Replay one action against the seeded project and print what changed.
The database is not written.

  npm run replay -- <action> [id] [field=value ...]
  npm run replay -- <action> '<json body>'

Examples:
  npm run replay -- updateTask t1 plannedEnd=2027-06-01
  npm run replay -- assignTask t1 ownerId=u-harry plannedStart=2026-12-01 plannedEnd=2026-12-20
  npm run replay -- shiftTasks t1,t2 days=5
  npm run replay -- saveIssue '{"issue":{"title":"Blocked room","taskId":"t1"}}'
`;

function coerce(value) {
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null") return null;
  if (/^-?\d+$/.test(value)) return Number(value);
  return value;
}

function pairs(args) {
  const fields = {};
  for (const arg of args) {
    const eq = arg.indexOf("=");
    if (eq < 1) throw new Error(`Expected field=value, got ${JSON.stringify(arg)}\n\n${usage}`);
    fields[arg.slice(0, eq)] = coerce(arg.slice(eq + 1));
  }
  return fields;
}

function buildAction(argv) {
  const type = argv[0];
  if (!type) return null;
  if (argv[1]?.startsWith("{")) {
    return { type, ...JSON.parse(argv.slice(1).join(" ")) };
  }
  const id = argv[1] && !argv[1].includes("=") ? argv[1] : "";
  const fields = pairs(id ? argv.slice(2) : argv.slice(1));
  if (type === "updateTask") return { type, id, patch: fields };
  if (type === "shiftTasks") {
    return { type, ids: String(id || fields.ids || "").split(",").filter(Boolean), days: Number(fields.days) };
  }
  if (type === "assignTask" || type === "respondAssignment" || type === "acceptProposal" || type === "addSubtask") {
    return { type, taskId: id, ...fields };
  }
  if (type === "insertTask") return { type, anchorId: id, ...fields };
  if (type === "indent" || type === "outdent" || type === "deleteTask" || type === "linkTasks") {
    return { type, id, ...fields };
  }
  return { type, id, ...fields };
}

const action = buildAction(process.argv.slice(2));
if (!action) {
  console.log(usage);
  process.exit(0);
}

const state = createSeed();
const user = state.users.find((person) => person.id === "u-steve");
const before = new Map(state.tasks.map((task) => [task.id, taskLine(state, task.id)]));
const focus = new Set([
  action.id,
  action.taskId,
  action.anchorId,
  ...(action.ids || []),
].filter(Boolean));

let result;
try {
  result = applyAction(state, user, action);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

if (result.warning) {
  console.log(`warning ${result.warning}: ${result.message}`);
  if (result.projectEnd) console.log(`project end ${result.projectEnd}, task end ${result.taskEnd}`);
}

const view = present(state, user);
console.log(`project ${view.project.name} ends ${view.project.endDate}`);
if (result.createdId) {
  focus.add(result.createdId);
  console.log(`created ${result.createdId}`);
}

const changed = [];
for (const task of state.tasks) {
  const line = taskLine(state, task.id);
  if (before.get(task.id) !== line || focus.has(task.id)) changed.push({ id: task.id, line, status: view.tasks.find((item) => item.id === task.id)?.status || "" });
}
const removed = [...before.keys()].filter((id) => !state.tasks.some((task) => task.id === id));
if (!changed.length && !removed.length) console.log("No task rows changed.");
for (const row of changed) {
  if (before.has(row.id) && before.get(row.id) !== row.line) console.log(`- ${before.get(row.id)}`);
  console.log(`+ ${row.line} | status ${row.status}`);
}
for (const id of removed) console.log(`- ${before.get(id)} | removed`);

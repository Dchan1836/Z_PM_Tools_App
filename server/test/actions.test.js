import assert from "node:assert/strict";
import test from "node:test";
import { todayISO } from "../src/logic.js";
import { act, fresh, mustFail, presented, taskLine } from "./harness.js";

test("a plan edit is refused for a task owner and kept for a lead", () => {
  const { state, steve, harry } = fresh();
  mustFail(() => act(state, harry, { type: "updateTask", id: "t1", patch: { name: "Renamed" } }), /permission to edit the plan/);
  assert.equal(state.tasks.find((task) => task.id === "t1").name, "Supervisor Interviews", taskLine(state, "t1"));

  act(state, steve, { type: "updateTask", id: "t1", patch: { name: "Supervisor interviews filed" } });
  assert.equal(state.tasks.find((task) => task.id === "t1").name, "Supervisor interviews filed", taskLine(state, "t1"));
});

test("an assignee can record actuals on an accepted task and cannot edit the plan", () => {
  const { state, harry } = fresh();
  const owned = state.tasks.find((task) => task.id === "t2");
  assert.equal(owned.ownerId, harry.id);
  assert.equal(owned.assignmentStatus, "accepted");

  mustFail(() => act(state, harry, { type: "updateTask", id: "t2", patch: { plannedEnd: "2027-03-01" } }), /permission to edit the plan/);
  act(state, harry, { type: "updateTask", id: "t2", patch: { actualEnd: owned.plannedEnd } });
  const view = presented(state, harry);
  const shown = view.tasks.find((task) => task.id === "t2");
  assert.equal(shown.actualEnd, owned.plannedEnd, taskLine(state, "t2"));
  assert.equal(shown.status, "Complete", taskLine(state, "t2"));
  assert.equal(view.users.some((user) => "password" in user), false);
});

test("inserting below a task copies its site and indent refuses the first row", () => {
  const { state, steve } = fresh();
  const anchor = state.tasks.find((task) => task.id === "t1");
  const created = act(state, steve, { type: "insertTask", anchorId: "t1", place: "below" });
  const added = state.tasks.find((task) => task.id === created.createdId);
  assert.ok(added, "insert did not return the new task id");
  assert.equal(added.siteId, anchor.siteId, taskLine(state, added.id));
  assert.equal(added.visnId, anchor.visnId, taskLine(state, added.id));
  mustFail(() => act(state, steve, { type: "indent", id: state.tasks[0].id }), /first task cannot be indented/);
});

test("indent nests a task under the row above it", () => {
  const { state, steve } = fresh();
  act(state, steve, { type: "indent", id: "t2" });
  const task = state.tasks.find((item) => item.id === "t2");
  assert.equal(task.level, 1, taskLine(state, "t2"));
  assert.equal(task.parentId, "t1", taskLine(state, "t2"));
});

test("a dependency cannot point at itself or form a cycle", () => {
  const { state, steve } = fresh();
  mustFail(() => act(state, steve, { type: "linkTasks", id: "t1", predecessorId: "t1" }), /cannot depend on itself/);
  mustFail(() => act(state, steve, { type: "linkTasks", id: "t4a", predecessorId: "t4b" }), /circular dependency/);
  assert.equal(state.tasks.find((task) => task.id === "t4a").predecessorId, null, taskLine(state, "t4a"));
});

test("shifting a task past the project end warns until the end date is confirmed", () => {
  const { state, steve } = fresh();
  const before = state.tasks.find((task) => task.id === "t44").plannedEnd;
  const warned = act(state, steve, { type: "shiftTasks", ids: ["t44"], days: 30 });
  assert.equal(warned.warning, "project-end", warned.message || taskLine(state, "t44"));
  assert.ok(state.tasks.find((task) => task.id === "t44").plannedEnd > state.project.endDate, taskLine(state, "t44"));

  const again = fresh();
  const confirmed = act(again.state, again.steve, { type: "shiftTasks", ids: ["t44"], days: 30, confirm: "changeEnd" });
  assert.equal(confirmed.warning, undefined);
  assert.equal(again.state.project.endDate, again.state.tasks.find((task) => task.id === "t44").plannedEnd);
  assert.notEqual(again.state.tasks.find((task) => task.id === "t44").plannedEnd, before);
});

test("assignment accepts, and a rejection without a comment is refused", () => {
  const { state, steve, harry } = fresh();
  mustFail(() => act(state, steve, { type: "assignTask", taskId: "t1", ownerId: "missing" }), /not in the directory/);
  act(state, steve, {
    type: "assignTask",
    taskId: "t1",
    ownerId: harry.id,
    plannedStart: "2026-12-01",
    plannedEnd: "2026-12-15",
  });
  const pending = state.tasks.find((task) => task.id === "t1");
  assert.equal(pending.ownerId, harry.id, taskLine(state, "t1"));
  assert.equal(pending.assignmentStatus, "pending", taskLine(state, "t1"));
  assert.equal(state.messages[0].toId, harry.id);

  mustFail(() => act(state, harry, { type: "respondAssignment", taskId: "t1", decision: "reject" }), /comment is required/);
  act(state, harry, { type: "respondAssignment", taskId: "t1", decision: "accept" });
  assert.equal(state.tasks.find((task) => task.id === "t1").assignmentStatus, "accepted", taskLine(state, "t1"));
});

test("marking a printer configured fills the config date", () => {
  const { state, steve } = fresh();
  const tracker = state.trackers.find((item) => item.id === "tr-printer");
  const row = tracker.rows.find((item) => item.id === "p2");
  assert.equal(row.cells.configured, "No");
  act(state, steve, { type: "updateTrackerCell", trackerId: "tr-printer", rowId: "p2", columnId: "configured", value: "Yes" });
  assert.equal(row.cells.configured, "Yes");
  assert.equal(row.cells.configDate, todayISO(), `config date was ${row.cells.configDate}`);
});

test("issues need a title, and a site that still has tasks cannot be removed", () => {
  const { state, steve } = fresh();
  mustFail(() => act(state, steve, { type: "saveIssue", issue: { title: "" } }), /title is required/);
  const created = act(state, steve, { type: "saveIssue", issue: { title: "Room not ready", taskId: "t1", priority: "High" } });
  assert.equal(created.warning, undefined);
  assert.equal(state.issues[0].title, "Room not ready");
  assert.equal(state.issues[0].taskId, "t1");

  const home = state.project.siteId;
  mustFail(() => act(state, steve, { type: "deleteOrg", kind: "site", id: home }), /Tasks still point at this site/);
  act(state, steve, {
    type: "saveOrg",
    kind: "site",
    parentId: "v1",
    name: "Debug clinic",
    system: "VA Albany",
    hsa: "1.1",
    category: "CBOC",
  });
  const added = state.org.waves[0].visns.find((visn) => visn.id === "v1").sites.at(-1);
  assert.equal(added.name, "Debug clinic");
  assert.equal(added.system, "VA Albany");
  assert.equal(added.category, "CBOC");
});

test("an unknown action names itself in the error", () => {
  const { state, steve } = fresh();
  mustFail(() => act(state, steve, { type: "notAnAction" }), /Unknown action/);
});

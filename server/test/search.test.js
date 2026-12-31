import assert from "node:assert/strict";
import test from "node:test";
import { taskMatchesSearch } from "../src/searchView.js";
import { fresh, presented } from "./harness.js";

function filters(partial) {
  return {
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
    ...partial,
  };
}

test("search filters combine status, owner, site, and healthcare system text", () => {
  const { state, steve, harry } = fresh();
  const tasks = presented(state, steve).tasks;
  const late = tasks.filter((task) => taskMatchesSearch(task, filters({ statuses: ["Late"] }), steve.id));
  assert.ok(late.length > 0, "the seeded plan should include at least one late task");
  assert.ok(late.every((task) => task.status === "Late"));

  const mine = tasks.filter((task) => taskMatchesSearch(task, filters({ mine: true }), harry.id));
  assert.ok(mine.length > 0 && mine.every((task) => task.ownerId === harry.id));

  const albany = tasks.filter((task) => taskMatchesSearch(task, filters({ text: "VA Albany" }), steve.id));
  assert.ok(albany.length > 0, "VA Albany should match the home site's tasks");
  assert.ok(albany.every((task) => task.systemName === "VA Albany"), albany.map((task) => `${task.id} ${task.systemName}`).join("\n"));

  const nowhere = tasks.filter((task) => taskMatchesSearch(task, filters({ text: "not-a-facility" }), steve.id));
  assert.equal(nowhere.length, 0);
});

test("an unassigned filter excludes tasks that already have an owner", () => {
  const { state, steve } = fresh();
  const tasks = presented(state, steve).tasks;
  const open = tasks.filter((task) => taskMatchesSearch(task, filters({ unassigned: true }), steve.id));
  assert.ok(open.every((task) => !task.ownerId));
  const owned = tasks.find((task) => task.ownerId);
  assert.equal(taskMatchesSearch(owned, filters({ unassigned: true }), steve.id), false);
});

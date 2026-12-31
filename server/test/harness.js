import assert from "node:assert/strict";
import { applyAction, present } from "../src/store.js";
import { createSeed } from "../src/seed.js";

export function fresh() {
  const state = createSeed();
  const steve = state.users.find((user) => user.id === "u-steve");
  const harry = state.users.find((user) => user.id === "u-harry");
  return { state, steve, harry };
}

export function findSite(state, id) {
  for (const wave of state.org.waves) {
    for (const visn of wave.visns) {
      const site = visn.sites.find((item) => item.id === id);
      if (site) return { ...site, visnId: visn.id, visnName: visn.name, waveId: wave.id };
    }
  }
  return null;
}

/** One line a failing assertion can print so the dates and site are visible. */
export function taskLine(state, id) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) return `task ${id || "(none)"} is not in the plan`;
  const site = findSite(state, task.siteId);
  return [
    task.id,
    JSON.stringify(task.name),
    `level ${task.level || 0}`,
    `parent ${task.parentId || "-"}`,
    `plan ${task.plannedStart || "?"}→${task.plannedEnd || "?"}`,
    `actual ${task.actualStart || "-"}→${task.actualEnd || "-"}`,
    `owner ${task.ownerId || "-"}`,
    `assignment ${task.assignmentStatus || "-"}`,
    site ? `${site.system || "no system"} / ${site.name}` : `site ${task.siteId || "-"}`,
  ].join(" | ");
}

export function act(state, user, action) {
  try {
    return applyAction(state, user, action);
  } catch (error) {
    const focus = action.id || action.taskId || action.anchorId || "";
    error.message = [
      error.message,
      `action ${action.type || "(no type)"} ${JSON.stringify(action)}`,
      taskLine(state, focus),
    ].join("\n");
    throw error;
  }
}

export function mustFail(fn, pattern) {
  assert.throws(fn, (error) => {
    assert.match(error.message, pattern, error.message);
    return true;
  });
}

export function presented(state, user) {
  return present(structuredClone(state), user);
}

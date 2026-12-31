import { useMemo, useState } from "react";
import { assignmentClass, can, fmt, statusClass } from "../format.js";
import TaskEditDialog from "./TaskEditDialog.jsx";
import { Modal, PeopleSelect, Sheet, SortButton, useSort } from "./ui.jsx";
import { Gantt, PlanViewToggle, usePlanView } from "./Gantt.jsx";
import { useGo, useProject, useRun } from "../store/hooks.js";

/** Interactive Master Project plan (table/Gantt, actions, edits) for a task list. */
export default function MasterPlanBoard({ tasks, initialTaskId = "" }) {
  const state = useProject();
  const run = useRun();
  const go = useGo();
  const editable = can(state.me, "task");
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [assignTask, setAssignTask] = useState(null);
  const [detail, setDetail] = useState(
    initialTaskId ? state.tasks.find((task) => task.id === initialTaskId) || null : null,
  );
  const [editId, setEditId] = useState(initialTaskId || "");
  const [shiftDays, setShiftDays] = useState(5);
  const [planView, setPlanView] = usePlanView();
  const { sort, toggle: sortBy, ordered } = useSort();
  const editing = editId ? state.tasks.find((task) => task.id === editId) || null : null;

  const parentsWithChildren = useMemo(() => {
    const parents = new Set();
    for (const task of tasks) {
      if (task.parentId) parents.add(task.parentId);
    }
    return parents;
  }, [tasks]);

  const tasksById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);

  const filtered = useMemo(() => {
    if (!query.trim()) return tasks;
    const needle = query.trim().toLowerCase();
    return tasks.filter((task) => {
      const hay = `${task.name} ${task.pillar} ${task.ownerName} ${task.status} ${task.siteName} ${task.systemName || ""} ${task.siteCategory || ""}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [tasks, query]);

  const visibleTasks = useMemo(() => {
    return filtered.filter((task) => !isCollapsedAway(task, collapsed, tasksById));
  }, [filtered, collapsed, tasksById]);

  const tableTasks = ordered(visibleTasks, (task, key) => {
    if (key === "level") return task.level || 0;
    if (key === "actions") return actionColumn(task, state, editable);
    return taskColumn(task, key);
  });

  function toggleCollapse(id) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function saveCell(task, patch) {
    await run({ type: "updateTask", id: task.id, patch });
  }

  return (
    <div className="master-plan-board">
      <div className="toolbar" style={{ marginBottom: 10 }}>
        <PlanViewToggle view={planView} onChange={setPlanView} />
        <input className="search" placeholder="Search filter" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <div className="legend">
        <span><i className="st-complete" /> Complete</span>
        <span><i className="st-late" /> Late</span>
        <span>All other statuses are uncolored</span>
      </div>
      {editable ? (
        <div className="toolbar" style={{ marginBottom: 10 }}>
          <button className="btn ghost" disabled={!detail} onClick={() => run({ type: "insertTask", anchorId: detail.id, place: "above" })}>Insert above</button>
          <button className="btn ghost" disabled={!detail} onClick={() => run({ type: "insertTask", anchorId: detail.id, place: "below" })}>Insert below</button>
          <button className="btn ghost" disabled={!detail} onClick={() => run({ type: "indent", id: detail.id })}>Indent</button>
          <button className="btn ghost" disabled={!detail} onClick={() => run({ type: "outdent", id: detail.id })}>Outdent</button>
          <button className="btn ghost" disabled={!detail} onClick={() => run({ type: "deleteTask", id: detail.id })}>Delete</button>
          <label className="inline">Move focused
            <input style={{ width: 70 }} type="number" value={shiftDays} onChange={(event) => setShiftDays(event.target.value)} />
            days
          </label>
          <button className="btn navy" disabled={!detail} onClick={() => run({ type: "shiftTasks", ids: [detail.id], days: Number(shiftDays) })}>Apply</button>
          <span className="muted">{detail ? detail.name : "No task focused"}</span>
        </div>
      ) : null}
      <div className="sheet-wrap">
        {planView === "gantt" ? (
          <Gantt
            rows={tableTasks.map((task) => ({
              id: task.id,
              name: task.name,
              depth: task.level || 0,
              start: task.plannedStart,
              end: task.plannedEnd,
              status: task.status,
              assignment: task.assignmentStatus,
              hasChildren: parentsWithChildren.has(task.id),
            }))}
            today={state.today}
            collapsed={collapsed}
            onCollapse={toggleCollapse}
            onOpen={(id) => { setDetail(state.tasks.find((task) => task.id === id) || null); setEditId(id); }}
            onDatesChange={editable ? (id, dates) => run({ type: "updateTask", id, patch: { plannedStart: dates.start, plannedEnd: dates.end } }) : undefined}
            sort={sort}
            onSort={sortBy}
            timelineSortKey="start"
            columns={[
              { key: "level", label: "Tree" },
              { key: "actions", label: "Actions" },
              { key: "window", label: "Task starts" },
              { key: "pillar", label: "Pillar / Area" },
              { key: "name", label: "Task" },
              { key: "owner", label: "Task owner" },
              { key: "start", label: "Start date" },
              { key: "plannedStart", label: "Planned start" },
              { key: "actualStart", label: "Actual start" },
              { key: "end", label: "End date" },
              { key: "plannedEnd", label: "Planned end" },
              { key: "actualEnd", label: "Actual completion" },
              { key: "status", label: "Status" },
              { key: "percent", label: "Percent complete" },
              { key: "lateStart", label: "Late start" },
            ]}
          />
        ) : (
          <Sheet>
            <thead>
              <tr>
                <th className="task" rowSpan={2}><SortButton label="Tree" column="level" sort={sort} onSort={sortBy} /></th>
                <th rowSpan={2}><SortButton label="Actions" column="actions" sort={sort} onSort={sortBy} /></th>
                <th className="task" rowSpan={2}><SortButton label="Task starts" column="window" sort={sort} onSort={sortBy} /></th>
                <th className="task" rowSpan={2}><SortButton label="Pillar / Area" column="pillar" sort={sort} onSort={sortBy} /></th>
                <th className="task" rowSpan={2}><SortButton label="Task" column="name" sort={sort} onSort={sortBy} /></th>
                <th className="task" rowSpan={2}><SortButton label="Task owner" column="owner" sort={sort} onSort={sortBy} /></th>
                <th colSpan={2}><SortButton label="Start date" column="start" sort={sort} onSort={sortBy} /></th>
                <th colSpan={2}><SortButton label="End date" column="end" sort={sort} onSort={sortBy} /></th>
                <th rowSpan={2}><SortButton label="Status" column="status" sort={sort} onSort={sortBy} /></th>
                <th rowSpan={2}><SortButton label="Percent complete" column="percent" sort={sort} onSort={sortBy} /></th>
                <th rowSpan={2}><SortButton label="Late start" column="lateStart" sort={sort} onSort={sortBy} /></th>
              </tr>
              <tr>
                <th><SortButton label="Planned" column="plannedStart" sort={sort} onSort={sortBy} /></th>
                <th><SortButton label="Actual" column="actualStart" sort={sort} onSort={sortBy} /></th>
                <th><SortButton label="Planned" column="plannedEnd" sort={sort} onSort={sortBy} /></th>
                <th><SortButton label="Actual completion" column="actualEnd" sort={sort} onSort={sortBy} /></th>
              </tr>
            </thead>
            <tbody>
              {tableTasks.map((task) => {
                const live = state.tasks.find((item) => item.id === task.id) || task;
                const tone = `${statusClass(live.status)} ${assignmentClass(live.assignmentStatus)}`;
                const mine = live.ownerId === state.me.id && live.assignmentStatus === "accepted";
                const canPlan = editable;
                const canActual = editable || mine;
                const hasMeetings = state.meetings.some((item) => item.taskId === live.id);
                const hasDocuments = state.folders.some((folder) => folder.taskId === live.id);
                const hasReport = Boolean(live.inReport) || state.reports.some((report) => (report.taskIds || []).includes(live.id));
                const hasTracker = Boolean(live.trackerId) || state.trackers.some((tracker) => tracker.taskId === live.id);
                const hasIssues = state.issues.some((issue) => issue.taskId === live.id);
                return (
                  <tr key={live.id} className={tone} style={detail?.id === live.id ? { outline: "2px solid #305496" } : undefined} onClick={() => setDetail(live)}>
                    <td className="tree-toggle" onClick={(event) => event.stopPropagation()}>
                      {parentsWithChildren.has(live.id) ? (
                        <button
                          type="button"
                          className="tree-toggle-btn"
                          aria-expanded={!collapsed.has(live.id)}
                          aria-label={collapsed.has(live.id) ? `Expand ${live.name}` : `Collapse ${live.name}`}
                          onClick={() => toggleCollapse(live.id)}
                        >
                          {collapsed.has(live.id) ? "▸" : "▾"}
                        </button>
                      ) : <span className="tree-toggle-spacer" />}
                    </td>
                    <td className="actions" onClick={(event) => event.stopPropagation()}>
                      <button className="btn small navy" onClick={() => { setDetail(live); setEditId(live.id); }}>Edit</button>
                      {canPlan ? <button className="btn small" onClick={() => setAssignTask(live)}>Assign</button> : null}
                      {hasMeetings ? <button className="btn small" onClick={() => go("meetings", live.id)}>Meetings</button> : null}
                      {hasDocuments ? <button className="btn small orange" onClick={() => go("documents", live.id)}>Documents</button> : null}
                      {hasReport ? <button className="btn small deep" onClick={() => run({ type: "toggleReport", taskId: live.id })}>{live.inReport ? "In report" : "Add to report"}</button> : null}
                      {hasTracker ? <button className="btn small yellow" onClick={() => go("trackers", live.id)}>Tracker</button> : null}
                      {hasIssues ? <button className="btn small green" onClick={() => go("issues", live.id)}>Issues/Risks</button> : null}
                      <button className="btn small ghost" onClick={() => go("root", live.id)}>Root cause</button>
                    </td>
                    <td>{live.window}</td>
                    <td>
                      {canPlan ? (
                        <input className="pillar" defaultValue={live.pillar} key={`${live.id}-pillar-${live.pillar}`} onBlur={(event) => event.target.value !== live.pillar && saveCell(live, { pillar: event.target.value })} />
                      ) : live.pillar}
                    </td>
                    <td className={`task-name indent-${Math.min(live.level || 0, 3)}`}>
                      <button className="linkish" onClick={() => { setDetail(live); setEditId(live.id); }}>{live.name}</button>
                      {live.predecessorName ? <div className="muted">after {live.predecessorName}</div> : null}
                    </td>
                    <td>{live.ownerName || "—"}</td>
                    <td>{canPlan ? <input type="date" defaultValue={live.plannedStart} key={live.plannedStart} onBlur={(event) => event.target.value !== live.plannedStart && saveCell(live, { plannedStart: event.target.value })} /> : fmt(live.plannedStart)}</td>
                    <td>{canActual ? <input type="date" defaultValue={live.actualStart} key={`a${live.actualStart}`} onBlur={(event) => event.target.value !== (live.actualStart || "") && saveCell(live, { actualStart: event.target.value })} /> : fmt(live.actualStart)}</td>
                    <td>{canPlan ? <input type="date" defaultValue={live.plannedEnd} key={live.plannedEnd} onBlur={(event) => event.target.value !== live.plannedEnd && saveCell(live, { plannedEnd: event.target.value })} /> : fmt(live.plannedEnd)}</td>
                    <td>{canActual ? <input type="date" defaultValue={live.actualEnd} key={`e${live.actualEnd}`} onBlur={(event) => event.target.value !== (live.actualEnd || "") && saveCell(live, { actualEnd: event.target.value })} /> : fmt(live.actualEnd)}</td>
                    <td>{live.status}</td>
                    <td>{live.percent == null ? "" : `${Math.round(live.percent)}%`}</td>
                    <td>{live.lateStart}</td>
                  </tr>
                );
              })}
              {tableTasks.length === 0 ? (
                <tr><td colSpan={13}>No tasks in this view.</td></tr>
              ) : null}
            </tbody>
          </Sheet>
        )}
      </div>
      {assignTask ? (
        <AssignDialog task={assignTask} users={state.users} onClose={() => setAssignTask(null)} run={run} />
      ) : null}
      {editing ? (
        <TaskEditDialog
          key={editing.id}
          task={editing}
          state={state}
          editable={editable}
          onClose={() => setEditId("")}
          run={run}
        />
      ) : null}
    </div>
  );
}

/** Keep matched tasks plus ancestors and descendants so the Master tree still works. */
export function expandTaskTree(allTasks, matched) {
  const byId = new Map(allTasks.map((task) => [task.id, task]));
  const ids = new Set(matched.map((task) => task.id));
  for (const task of matched) {
    let current = task;
    const guard = new Set();
    while (current?.parentId && !guard.has(current.id)) {
      guard.add(current.id);
      ids.add(current.parentId);
      current = byId.get(current.parentId);
    }
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const task of allTasks) {
      if (task.parentId && ids.has(task.parentId) && !ids.has(task.id)) {
        ids.add(task.id);
        grew = true;
      }
    }
  }
  return allTasks.filter((task) => ids.has(task.id));
}

function isCollapsedAway(task, collapsed, tasksById) {
  let current = task;
  const guard = new Set();
  while (current?.parentId && !guard.has(current.id)) {
    guard.add(current.id);
    if (collapsed.has(current.parentId)) return true;
    current = tasksById.get(current.parentId);
  }
  return false;
}

function taskColumn(task, key) {
  if (key === "window") return task.window;
  if (key === "pillar") return task.pillar;
  if (key === "name") return task.name;
  if (key === "owner") return task.ownerName;
  if (key === "start" || key === "plannedStart") return task.plannedStart;
  if (key === "actualStart") return task.actualStart;
  if (key === "end" || key === "plannedEnd") return task.plannedEnd;
  if (key === "actualEnd") return task.actualEnd;
  if (key === "status") return task.status;
  if (key === "percent") return task.percent;
  if (key === "lateStart") return task.lateStart;
  return "";
}

function actionColumn(task, state, editable) {
  const live = state.tasks.find((item) => item.id === task.id) || task;
  const labels = ["Edit"];
  if (editable) labels.push("Assign");
  if (state.meetings.some((item) => item.taskId === live.id)) labels.push("Meetings");
  if (state.folders.some((folder) => folder.taskId === live.id)) labels.push("Documents");
  if (live.inReport || state.reports.some((report) => (report.taskIds || []).includes(live.id))) {
    labels.push(live.inReport ? "In report" : "Add to report");
  }
  if (live.trackerId || state.trackers.some((tracker) => tracker.taskId === live.id)) labels.push("Tracker");
  if (state.issues.some((issue) => issue.taskId === live.id)) labels.push("Issues/Risks");
  labels.push("Root cause");
  return labels.join(" ");
}

function AssignDialog({ task, users, onClose, run }) {
  const [ownerId, setOwnerId] = useState(task.ownerId || "");
  const [negotiable, setNegotiable] = useState(task.negotiable);
  const [plannedStart, setPlannedStart] = useState(task.plannedStart || "");
  const [plannedEnd, setPlannedEnd] = useState(task.plannedEnd || "");

  async function submit() {
    const result = await run({
      type: "assignTask",
      taskId: task.id,
      ownerId,
      negotiable,
      plannedStart,
      plannedEnd,
    });
    if (result?.state || result?.warning) onClose();
  }

  return (
    <Modal title={`Assign — ${task.name}`} onClose={onClose}>
      <p className="muted">Leave the dates blank and mark them negotiable when the assignee should say how long the work will take. Otherwise the dates are fixed and they can only accept them.</p>
      <div className="form-grid" style={{ marginTop: 12 }}>
        <label className="field">Assign to
          <PeopleSelect users={users} value={ownerId} onChange={setOwnerId} allowEmpty={false} />
        </label>
        <label className="field">Planned start
          <input type="date" value={plannedStart} onChange={(event) => setPlannedStart(event.target.value)} />
        </label>
        <label className="field">Planned end
          <input type="date" value={plannedEnd} onChange={(event) => setPlannedEnd(event.target.value)} />
        </label>
      </div>
      <label className="checkline" style={{ marginTop: 10 }}>
        <input type="checkbox" checked={negotiable} onChange={(event) => setNegotiable(event.target.checked)} />
        Dates are negotiable
      </label>
      <div className="toolbar" style={{ marginTop: 12 }}>
        <button className="btn navy" onClick={submit}>Assign task</button>
      </div>
    </Modal>
  );
}


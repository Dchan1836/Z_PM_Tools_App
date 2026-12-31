import { useEffect, useMemo, useRef, useState } from "react";
import { can, fmt, groupSites, inTaskScope, siteLabel, sitesOf, statusClass, taskScope } from "../format.js";
import { Modal, PeopleSelect, Sheet, SortButton, useSort } from "../components/ui.jsx";
import { Gantt, PlanViewToggle, usePlanView } from "../components/Gantt.jsx";
import { useAppDispatch, useFocusTaskId, useProject, useRun, useUi } from "../store/hooks.js";
import { clearTrackerDraft } from "../store/uiSlice.js";

const TYPES = ["text", "date", "status", "number"];
let stepSerial = 0;

function blankStep(plannedStart = "", plannedEnd = "") {
  stepSerial += 1;
  return { key: stepSerial, name: "", ownerId: "", plannedStart, plannedEnd };
}

function childrenOf(tasks, id) {
  return tasks.filter((task) => task.parentId === id);
}

function series(steps) {
  const ids = new Set(steps.map((step) => step.id));
  const incoming = new Map(steps.map((step) => [step.id, 0]));
  const outgoing = new Map(steps.map((step) => [step.id, []]));
  for (const step of steps) {
    if (step.predecessorId && ids.has(step.predecessorId)) {
      incoming.set(step.id, incoming.get(step.id) + 1);
      outgoing.get(step.predecessorId).push(step.id);
    }
  }
  const position = new Map(steps.map((step, index) => [step.id, index]));
  const ready = steps.filter((step) => incoming.get(step.id) === 0).map((step) => step.id);
  const byPlan = (left, right) => position.get(left) - position.get(right);
  ready.sort(byPlan);
  const ordered = [];
  while (ready.length) {
    const id = ready.shift();
    ordered.push(id);
    for (const follower of outgoing.get(id) || []) {
      incoming.set(follower, incoming.get(follower) - 1);
      if (incoming.get(follower) === 0) ready.push(follower);
    }
    ready.sort(byPlan);
  }
  if (ordered.length !== steps.length) return steps;
  const byId = new Map(steps.map((step) => [step.id, step]));
  return ordered.map((id) => byId.get(id));
}

function planRowsFor(tasks, root) {
  const steps = series(childrenOf(tasks, root.id));
  if (!steps.length) return [{ task: root, label: "1", depth: 0 }];
  const rows = [];
  steps.forEach((step, index) => {
    rows.push({ task: step, label: String(index + 1), depth: 0 });
    const walk = (parentId, depth) => {
      for (const child of series(childrenOf(tasks, parentId))) {
        rows.push({ task: child, label: "Subtask", depth });
        walk(child.id, depth + 1);
      }
    };
    walk(step.id, 1);
  });
  return rows;
}

function shiftDate(iso, days) {
  const [year, month, day] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "";
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  const nextMonth = String(date.getMonth() + 1).padStart(2, "0");
  const nextDay = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${nextMonth}-${nextDay}`;
}

export default function Trackers() {
  const state = useProject();
  const ui = useUi();
  const run = useRun();
  const dispatch = useAppDispatch();
  const focusTaskId = useFocusTaskId();
  const scope = useMemo(() => taskScope(state.tasks, focusTaskId), [state.tasks, focusTaskId]);
  const editable = can(state.me, "tracker");
  const canPlan = editable && can(state.me, "task");
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [creatingBlank, setCreatingBlank] = useState(false);
  const [seed, setSeed] = useState(null);
  const [planView, setPlanView] = usePlanView();
  const seenDraft = useRef("");

  const scopeKey = scope.ids.join("|");
  const linked = useMemo(() => {
    if (!scope.ids.length) return state.trackers;
    const trackerIds = new Set(
      scope.ids
        .map((id) => state.tasks.find((task) => task.id === id)?.trackerId)
        .filter(Boolean),
    );
    return state.trackers.filter((tracker) => inTaskScope(tracker.taskId, scope.ids) || trackerIds.has(tracker.id));
  }, [state.trackers, state.tasks, scopeKey]);

  const preferredId = useMemo(() => {
    if (!scope.ids.length) return state.trackers[0]?.id || "";
    for (const id of scope.ids) {
      const task = state.tasks.find((item) => item.id === id);
      if (task?.trackerId && state.trackers.some((item) => item.id === task.trackerId)) return task.trackerId;
    }
    for (const id of scope.ids) {
      const hit = state.trackers.find((item) => item.taskId === id);
      if (hit) return hit.id;
    }
    return linked[0]?.id || "";
  }, [state.trackers, state.tasks, scopeKey, linked]);

  const [openId, setOpenId] = useState(preferredId);
  const [ensuring, setEnsuring] = useState(false);
  const ensureKey = useRef("");
  const tracker = (openId && linked.find((item) => item.id === openId))
    || linked.find((item) => item.id === preferredId)
    || null;

  useEffect(() => {
    const request = ui.trackerDraft;
    if (!request || seenDraft.current === request.id) return;
    seenDraft.current = request.id;
    dispatch(clearTrackerDraft());
    if (!canPlan) return;
    setSeed({ id: request.id, ...request.tracker });
    setCreatingPlan(true);
    setCreatingBlank(false);
  }, [ui.trackerDraft, dispatch, canPlan]);

  useEffect(() => {
    setOpenId(preferredId);
    setCreatingPlan(false);
    setSeed(null);
    ensureKey.current = "";
  }, [focusTaskId, preferredId]);

  useEffect(() => {
    if (!scope.self || !editable || linked.length || creatingPlan || creatingBlank) return;
    const taskId = scope.root?.id || focusTaskId;
    if (!taskId || ensureKey.current === taskId) return;
    ensureKey.current = taskId;
    let cancelled = false;
    setEnsuring(true);
    (async () => {
      const result = await run({ type: "ensurePlanTracker", taskId });
      if (cancelled) return;
      setEnsuring(false);
      if (result?.createdId) setOpenId(result.createdId);
    })().catch(() => {
      if (!cancelled) setEnsuring(false);
    });
    return () => { cancelled = true; };
  }, [scope.self, scope.root?.id, focusTaskId, editable, linked.length, creatingPlan, creatingBlank, run]);

  const attachedRoot = tracker?.taskId ? state.tasks.find((task) => task.id === tracker.taskId) : null;
  const planRoot = attachedRoot || scope.root || null;
  const planRows = planRoot ? planRowsFor(state.tasks, planRoot) : [];
  const showPlanViews = Boolean(planRoot && planRows.length);
  const { sort, toggle, ordered } = useSort();
  const tableRows = ordered(planRows, (row, key) => {
    if (key === "step") return row.label;
    if (key === "name") return row.task.name;
    if (key === "owner") return row.task.ownerName;
    if (key === "plannedStart") return row.task.plannedStart;
    if (key === "plannedEnd") return row.task.plannedEnd;
    if (key === "status") return row.task.status;
    if (key === "depends") return row.task.predecessorName;
    return "";
  });
  const steps = planRows.filter((row) => row.depth === 0);
  const complete = steps.filter((row) => row.task.status === "Complete").length;
  const memberIds = new Set(planRoot ? [planRoot.id, ...planRows.map((row) => row.task.id)] : []);
  const meetings = planRoot ? state.meetings.filter((meeting) => memberIds.has(meeting.taskId)) : [];

  return (
    <section className="stack">
      <div className="page-head">
        <div>
          <h1>Trackers</h1>
          <p>Create a tracker as an ordered plan series, or build a blank sheet. Milestone columns roll up onto the master task a tracker is attached to.</p>
        </div>
        {!creatingPlan ? (
          <div className="toolbar">
            {showPlanViews ? <PlanViewToggle view={planView} onChange={setPlanView} /> : null}
            {canPlan ? <button className="btn navy" onClick={() => { setSeed(null); setCreatingPlan(true); }}>Create tracker</button> : null}
            {editable ? <button className="btn ghost" onClick={() => setCreatingBlank(true)}>Create blank tracker</button> : null}
          </div>
        ) : showPlanViews ? <PlanViewToggle view={planView} onChange={setPlanView} /> : null}
      </div>

      {scope.self && !creatingPlan ? <p className="tag">Opened from {scope.label}</p> : null}

      {creatingPlan ? (
        <TrackerPlanEditor
          key={seed?.id || "blank"}
          state={state}
          run={run}
          initial={seed}
          onCancel={() => { setSeed(null); setCreatingPlan(false); }}
          onSaved={(id) => {
            setSeed(null);
            setOpenId(id);
            setCreatingPlan(false);
          }}
        />
      ) : (
        <>
          <div className="toolbar" style={{ marginBottom: 12 }}>
            {linked.map((item) => (
              <button key={item.id} className={item.id === tracker?.id ? "btn navy" : "btn ghost"} onClick={() => setOpenId(item.id)}>
                {item.name}{item.percent != null ? ` · ${item.percent}%` : ""}
              </button>
            ))}
          </div>
          {!tracker ? (
            <div className="stack">
              {ensuring ? <p className="muted">Building a tracker from {scope.label || "this plan"}…</p> : (
                <p className="muted">{scope.self ? `No tracker is linked to ${scope.label} yet.` : "No tracker yet. Create one from an ordered plan, or start a blank sheet."}</p>
              )}
              {showPlanViews ? <PlanSummary planRoot={planRoot} trackerName={planRoot.name} complete={complete} steps={steps} planView={planView} planRows={planRows} tableRows={tableRows} sort={sort} toggle={toggle} meetings={meetings} today={state.today} run={run} canEditDates={can(state.me, "task")} /> : null}
            </div>
          ) : (
            <div key={tracker.id} className="stack">
              {showPlanViews ? <PlanSummary planRoot={planRoot} trackerName={tracker.name} complete={complete} steps={steps} planView={planView} planRows={planRows} tableRows={tableRows} sort={sort} toggle={toggle} meetings={meetings} today={state.today} run={run} canEditDates={can(state.me, "task")} /> : null}
              <TrackerGrid tracker={tracker} state={state} run={run} editable={editable} />
              {editable ? <AttachBar key={`${tracker.id}-${scope.root?.id || ""}`} state={state} tracker={tracker} run={run} preferTaskId={scope.root?.id || focusTaskId || ""} /> : null}
            </div>
          )}
        </>
      )}
      {creatingBlank ? <CreateTracker onClose={() => setCreatingBlank(false)} run={run} onCreated={(id) => { if (id) setOpenId(id); }} /> : null}
    </section>
  );
}

function PlanSummary({ planRoot, trackerName, complete, steps, planView, planRows, tableRows, sort, toggle, meetings, today, run, canEditDates }) {
  return (
    <>
      <div className="cards">
        <article className="card">
          <h3>{trackerName}</h3>
          <p>{[planRoot.pillar, planRoot.ownerName || "Unassigned", planRoot.siteName].filter(Boolean).join(" · ")}</p>
          <p className="muted">{complete} of {steps.length} tasks complete</p>
        </article>
        <article className="card">
          <h3>Schedule</h3>
          <p>{fmt(planRoot.plannedStart) || "No start"} – {fmt(planRoot.plannedEnd) || "No end"}</p>
          <p>{planRoot.status}</p>
        </article>
      </div>
      <div className="sheet-wrap">
        {planView === "gantt" ? (
          <Gantt
            rows={tableRows.map((row) => ({
              id: row.task.id,
              name: row.task.name,
              depth: row.depth,
              start: row.task.plannedStart,
              end: row.task.plannedEnd,
              status: row.task.status,
              assignment: row.task.assignmentStatus,
            }))}
            today={today}
            onDatesChange={canEditDates ? (id, dates) => run({ type: "updateTask", id, patch: { plannedStart: dates.start, plannedEnd: dates.end } }) : undefined}
            sort={sort}
            onSort={toggle}
            columns={[
              { key: "step", label: "Step" },
              { key: "name", label: "Task" },
              { key: "owner", label: "Owner" },
              { key: "plannedStart", label: "Planned start" },
              { key: "plannedEnd", label: "Planned end" },
              { key: "status", label: "Status" },
              { key: "depends", label: "Depends on" },
            ]}
          />
        ) : (
          <Sheet>
            <thead>
              <tr>
                <th><SortButton label="Step" column="step" sort={sort} onSort={toggle} /></th>
                <th className="task"><SortButton label="Task" column="name" sort={sort} onSort={toggle} /></th>
                <th><SortButton label="Owner" column="owner" sort={sort} onSort={toggle} /></th>
                <th><SortButton label="Planned start" column="plannedStart" sort={sort} onSort={toggle} /></th>
                <th><SortButton label="Planned end" column="plannedEnd" sort={sort} onSort={toggle} /></th>
                <th><SortButton label="Status" column="status" sort={sort} onSort={toggle} /></th>
                <th><SortButton label="Depends on" column="depends" sort={sort} onSort={toggle} /></th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((row) => (
                <tr key={row.task.id} className={statusClass(row.task.status)}>
                  <td>{row.label}</td>
                  <td className={row.depth ? `task indent-${Math.min(row.depth, 3)}` : "task"}>{row.task.name}</td>
                  <td>{row.task.ownerName}</td>
                  <td>{fmt(row.task.plannedStart)}</td>
                  <td>{fmt(row.task.plannedEnd)}</td>
                  <td>{row.task.status}</td>
                  <td>{row.task.predecessorName}</td>
                </tr>
              ))}
            </tbody>
          </Sheet>
        )}
      </div>
      {meetings.length ? (
        <article className="card">
          <h3>Meetings</h3>
          <ul>
            {meetings.map((meeting) => (
              <li key={meeting.id}>{meeting.title} · {fmt(meeting.date)} · {meeting.facilitatorName || "No facilitator"}</li>
            ))}
          </ul>
        </article>
      ) : null}
    </>
  );
}

function TrackerPlanEditor({ state, run, onCancel, onSaved, initial }) {
  const sites = sitesOf(state.org);
  const pillars = [...new Set(state.tasks.map((task) => task.pillar).filter(Boolean))].sort();
  const [draft, setDraft] = useState(() => draftFrom(state, sites, initial));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function patchStep(key, patch) {
    setDraft({
      ...draft,
      steps: draft.steps.map((step) => step.key === key ? { ...step, ...patch } : step),
    });
  }

  function moveStep(index, direction) {
    const next = draft.steps.slice();
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row);
    setDraft({ ...draft, steps: next });
  }

  async function save() {
    const named = draft.steps.filter((step) => step.name.trim());
    if (!draft.name.trim()) {
      setError("A tracker needs a name.");
      return;
    }
    if (!named.length) {
      setError("Add at least one step to the tracker.");
      return;
    }
    setError("");
    setSaving(true);
    const result = await run({
      type: "createPlanTracker",
      tracker: {
        name: draft.name.trim(),
        ownerId: draft.ownerId,
        pillar: draft.pillar.trim(),
        siteId: draft.siteId,
        plannedStart: draft.plannedStart,
        plannedEnd: draft.plannedEnd,
        steps: named.map((step) => ({
          name: step.name.trim(),
          ownerId: step.ownerId,
          plannedStart: step.plannedStart,
          plannedEnd: step.plannedEnd,
        })),
      },
    });
    setSaving(false);
    if (result?.state) onSaved(result.createdId);
  }

  return (
    <div className="stack">
      <h2 style={{ color: "#305496" }}>Create tracker</h2>
      {initial ? <div className="banner warn">Review this tracker from the chat, then save it. Saving also adds the matching tasks to the master plan.</div> : null}
      {error ? <div className="banner error">{error}</div> : null}
      <div className="form-grid">
        <label className="field">Tracker name
          <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <label className="field">Owner
          <PeopleSelect users={state.users} value={draft.ownerId} onChange={(ownerId) => setDraft({ ...draft, ownerId })} />
        </label>
        <label className="field">Pillar
          <input list="tracker-pillars" value={draft.pillar} onChange={(event) => setDraft({ ...draft, pillar: event.target.value })} />
          <datalist id="tracker-pillars">
            {pillars.map((pillar) => <option key={pillar} value={pillar} />)}
          </datalist>
        </label>
        <label className="field">Site
          <select value={draft.siteId} onChange={(event) => setDraft({ ...draft, siteId: event.target.value })}>
            {groupSites(sites).map((group) => (
              <optgroup key={group.key} label={group.label}>
                {group.sites.map((site) => <option key={site.id} value={site.id}>{siteLabel(site)}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="field">Planned start
          <input type="date" value={draft.plannedStart} onChange={(event) => setDraft({ ...draft, plannedStart: event.target.value })} />
        </label>
        <label className="field">Planned end
          <input type="date" value={draft.plannedEnd} onChange={(event) => setDraft({ ...draft, plannedEnd: event.target.value })} />
        </label>
      </div>
      <p className="muted">Steps run in this order. Each step depends on the one above it, and becomes a master-plan task when you save.</p>
      <div className="sheet-wrap">
        <Sheet>
          <thead>
            <tr>
              <th>#</th>
              <th className="task">Step</th>
              <th>Owner</th>
              <th>Planned start</th>
              <th>Planned end</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {draft.steps.map((step, index) => (
              <tr key={step.key}>
                <td>{index + 1}</td>
                <td><input style={{ width: 280 }} value={step.name} onChange={(event) => patchStep(step.key, { name: event.target.value })} /></td>
                <td><PeopleSelect users={state.users} value={step.ownerId} onChange={(ownerId) => patchStep(step.key, { ownerId })} /></td>
                <td><input type="date" value={step.plannedStart} onChange={(event) => patchStep(step.key, { plannedStart: event.target.value })} /></td>
                <td><input type="date" value={step.plannedEnd} onChange={(event) => patchStep(step.key, { plannedEnd: event.target.value })} /></td>
                <td className="actions">
                  <button className="btn small ghost" disabled={index === 0} onClick={() => moveStep(index, -1)}>Up</button>
                  <button className="btn small ghost" disabled={index === draft.steps.length - 1} onClick={() => moveStep(index, 1)}>Down</button>
                  <button className="btn small ghost" onClick={() => {
                    const steps = draft.steps.filter((item) => item.key !== step.key);
                    setDraft({ ...draft, steps: steps.length ? steps : [blankStep(draft.plannedStart, draft.plannedEnd)] });
                  }}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </Sheet>
      </div>
      <div className="toolbar">
        <button className="btn ghost" onClick={() => setDraft({ ...draft, steps: [...draft.steps, blankStep(draft.plannedStart, draft.plannedEnd)] })}>Add step</button>
        <button className="btn navy" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save tracker"}</button>
        <button className="btn ghost" disabled={saving} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

function draftFrom(state, sites, initial) {
  const start = initial?.plannedStart || state.today;
  const end = initial?.plannedEnd || (state.project.endDate && start < state.project.endDate ? shiftDate(start, 14) : start);
  const named = (initial?.steps || []).filter((step) => String(step.name || "").trim());
  return {
    name: initial?.name || "",
    ownerId: initial?.ownerId || "",
    pillar: initial?.pillar || "",
    siteId: initial?.siteId || state.project.siteId || sites[0]?.id || "",
    plannedStart: start,
    plannedEnd: end,
    steps: named.length
      ? named.map((step) => {
        stepSerial += 1;
        return {
          key: stepSerial,
          name: step.name,
          ownerId: step.ownerId || "",
          plannedStart: step.plannedStart || start,
          plannedEnd: step.plannedEnd || end,
        };
      })
      : [blankStep(start, shiftDate(start, 7) || end)],
  };
}

function TrackerGrid({ tracker, run, editable }) {
  const milestones = tracker.columns.filter((column) => column.milestone);
  const { sort, toggle, ordered } = useSort();
  const rows = ordered(tracker.rows, (row, key) => {
    if (key === "rowPercent") return row.rowPercent;
    const column = tracker.columns.find((item) => item.id === key);
    if (!column) return "";
    if (column.dataType === "rollup") return row.rollups?.[column.id]?.text || "";
    return row.cells?.[column.id] || "";
  });
  return (
    <div className="card">
      <div className="inline" style={{ justifyContent: "space-between" }}>
        <h3>{tracker.name}</h3>
        {tracker.percent != null ? <span className="tag">{tracker.percent}% on the driving milestone</span> : null}
      </div>
      <div className="sheet-wrap" style={{ marginTop: 10 }}>
        <Sheet>
          <thead>
            <tr>
              {tracker.columns.map((column) => (
                <th key={column.id}>
                  <SortButton
                    label={`${column.name}${column.milestone ? ` · M${column.milestone}` : ""}${column.required ? " *" : ""}`}
                    column={column.id}
                    sort={sort}
                    onSort={toggle}
                  />
                </th>
              ))}
              <th><SortButton label="Row %" column="rowPercent" sort={sort} onSort={toggle} /></th>
              {editable ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {tracker.columns.map((column) => (
                  <td key={column.id}>
                    {column.dataType === "rollup" ? (
                      <b>{row.rollups?.[column.id]?.text || "—"}</b>
                    ) : column.dataType === "status" && editable ? (
                      <select value={row.cells?.[column.id] || ""} onChange={(event) => run({ type: "updateTrackerCell", trackerId: tracker.id, rowId: row.id, columnId: column.id, value: event.target.value })}>
                        <option value="" />
                        <option>Yes</option>
                        <option>No</option>
                        <option>Complete</option>
                      </select>
                    ) : editable ? (
                      <input defaultValue={row.cells?.[column.id] || ""} key={`${row.id}-${column.id}-${row.cells?.[column.id] || ""}`} onBlur={(event) => {
                        if (event.target.value !== (row.cells?.[column.id] || "")) {
                          run({ type: "updateTrackerCell", trackerId: tracker.id, rowId: row.id, columnId: column.id, value: event.target.value });
                        }
                      }} />
                    ) : (row.cells?.[column.id] || "")}
                  </td>
                ))}
                <td>{row.rowPercent == null ? "" : `${Math.round(row.rowPercent * 100)}%`}</td>
                {editable ? <td><button className="btn small danger" onClick={() => run({ type: "deleteTrackerRow", trackerId: tracker.id, rowId: row.id })}>Delete</button></td> : null}
              </tr>
            ))}
            {milestones.length && tracker.kind !== "parent" ? (
              <tr>
                {tracker.columns.map((column) => (
                  <td key={column.id}>
                    {column.milestone ? <b>{fraction(tracker, column.id)}</b> : ""}
                  </td>
                ))}
                <td colSpan={editable ? 2 : 1} />
              </tr>
            ) : null}
          </tbody>
        </Sheet>
      </div>
      {editable ? (
        <div className="toolbar" style={{ marginTop: 10 }}>
          <button className="btn ghost" onClick={() => run({ type: "addTrackerRow", trackerId: tracker.id })}>Add row</button>
          <ColumnEditor tracker={tracker} run={run} />
        </div>
      ) : null}
    </div>
  );
}

function fraction(tracker, columnId) {
  const rows = tracker.rows || [];
  const done = rows.filter((row) => ["yes", "complete"].includes(String(row.cells?.[columnId] || "").toLowerCase())).length;
  return `${done}/${rows.length}`;
}

function ColumnEditor({ tracker, run }) {
  const [open, setOpen] = useState(false);
  const [column, setColumn] = useState({ name: "", dataType: "text", required: true, milestone: 0 });
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>Add column</button>;
  return (
    <div className="form-grid" style={{ width: "100%" }}>
      <label className="field">Column name<input value={column.name} onChange={(event) => setColumn({ ...column, name: event.target.value })} /></label>
      <label className="field">Data type
        <select value={column.dataType} onChange={(event) => setColumn({ ...column, dataType: event.target.value })}>
          {TYPES.map((type) => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label className="field">Milestone
        <select value={column.milestone} onChange={(event) => setColumn({ ...column, milestone: Number(event.target.value) })}>
          <option value={0}>Not a milestone</option>
          <option value={1}>Milestone 1</option>
          <option value={2}>Milestone 2</option>
          <option value={3}>Milestone 3</option>
        </select>
      </label>
      <label className="checkline"><input type="checkbox" checked={column.required} onChange={(event) => setColumn({ ...column, required: event.target.checked })} /> Required</label>
      <button className="btn navy" onClick={() => { run({ type: "addTrackerColumn", trackerId: tracker.id, column }); setOpen(false); }}>Save column</button>
    </div>
  );
}

function AttachBar({ state, tracker, run, preferTaskId = "" }) {
  const [taskId, setTaskId] = useState(tracker.taskId || preferTaskId || "");
  return (
    <div className="card" style={{ marginTop: 12 }}>
      <h3>Insert into the master plan</h3>
      <p className="muted">Pick a task. The driving milestone’s percent complete becomes that task’s percent complete.</p>
      <div className="inline" style={{ marginTop: 8 }}>
        <select value={taskId} onChange={(event) => setTaskId(event.target.value)}>
          <option value="">Select a task</option>
          {state.tasks.filter((task) => task.level === 0).map((task) => <option key={task.id} value={task.id}>{task.name}</option>)}
        </select>
        <button className="btn yellow" disabled={!taskId} onClick={() => run({ type: "attachTracker", taskId, trackerId: tracker.id })}>Insert tracker</button>
      </div>
    </div>
  );
}

function CreateTracker({ onClose, run, onCreated }) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [count, setCount] = useState(4);
  const [rowCount, setRowCount] = useState(3);
  const [index, setIndex] = useState(0);
  const [columns, setColumns] = useState([]);
  const current = columns[index] || { name: "", dataType: "text", required: true, milestone: 0 };
  const ready = useMemo(() => columns.filter((column) => column?.name).length, [columns]);

  function saveColumn(nextIndex) {
    const copy = [...columns];
    copy[index] = current;
    setColumns(copy);
    setIndex(nextIndex);
  }

  return (
    <Modal title="Create blank tracker" onClose={onClose}>
      {step === 1 ? (
        <div className="stack">
          <label className="field">Tracker name<input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field">How many columns?
            <input type="number" min="1" max="12" value={count} onChange={(event) => setCount(Number(event.target.value))} />
          </label>
          <label className="field">How many rows to start?
            <input type="number" min="1" max="50" value={rowCount} onChange={(event) => setRowCount(Number(event.target.value))} />
          </label>
          <button className="btn" onClick={() => { setColumns(Array.from({ length: count }, () => ({ name: "", dataType: "text", required: true, milestone: 0 }))); setStep(2); }}>Add columns</button>
        </div>
      ) : (
        <div className="stack">
          <p className="muted">Column {index + 1} of {count}. Configure one column at a time. You can edit or delete columns after the tracker exists.</p>
          <div className="form-grid">
            <label className="field">Column name<input value={current.name} onChange={(event) => setColumns(columns.map((column, columnIndex) => columnIndex === index ? { ...current, name: event.target.value } : column))} /></label>
            <label className="field">Data type
              <select value={current.dataType} onChange={(event) => setColumns(columns.map((column, columnIndex) => columnIndex === index ? { ...current, dataType: event.target.value } : column))}>
                {TYPES.map((type) => <option key={type}>{type}</option>)}
              </select>
            </label>
            <label className="field">Milestone
              <select value={current.milestone} onChange={(event) => setColumns(columns.map((column, columnIndex) => columnIndex === index ? { ...current, milestone: Number(event.target.value) } : column))}>
                <option value={0}>No</option>
                <option value={1}>Milestone 1</option>
                <option value={2}>Milestone 2</option>
                <option value={3}>Milestone 3</option>
              </select>
            </label>
            <label className="checkline">
              <input type="checkbox" checked={current.required} onChange={(event) => setColumns(columns.map((column, columnIndex) => columnIndex === index ? { ...current, required: event.target.checked } : column))} />
              Required
            </label>
          </div>
          <div className="toolbar">
            <button className="btn ghost" disabled={index === 0} onClick={() => saveColumn(index - 1)}>Previous</button>
            {index < count - 1 ? <button className="btn" onClick={() => saveColumn(index + 1)}>Next column</button> : null}
            <button className="btn navy" disabled={ready < 1 && !current.name} onClick={async () => {
              const finalColumns = columns.map((column, columnIndex) => columnIndex === index ? current : column).filter((column) => column?.name);
              const result = await run({ type: "createTracker", name, columns: finalColumns, rowCount });
              if (result?.state) {
                const created = [...(result.state.trackers || [])].reverse().find((item) => item.name === name);
                onCreated?.(created?.id);
                onClose();
              }
            }}>Create tracker</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

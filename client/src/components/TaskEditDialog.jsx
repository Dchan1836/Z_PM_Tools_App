import { useState } from "react";
import { upload } from "../api.js";
import { can, fmt, groupSites, siteLabel, sitesOf } from "../format.js";
import { useAbsorb, useUi } from "../store/hooks.js";
import { Modal, PeopleSelect } from "./ui.jsx";

/** Edit page for one task, opened from the plan table and filled from that task. */
export default function TaskEditDialog({ task, state, editable, onClose, run }) {
  const ui = useUi();
  const absorb = useAbsorb();
  const mine = task.ownerId === state.me.id && task.assignmentStatus === "accepted";
  const canActual = editable || mine;
  const canTracker = can(state.me, "tracker");
  const sites = sitesOf(state.org);
  const [form, setForm] = useState(() => ({
    name: task.name || "",
    pillar: task.pillar || "",
    ownerId: task.ownerId || "",
    siteId: task.siteId || "",
    plannedStart: task.plannedStart || "",
    plannedEnd: task.plannedEnd || "",
    actualStart: task.actualStart || "",
    actualEnd: task.actualEnd || "",
    percentComplete: task.percentComplete ?? "",
    predecessorId: task.predecessorId || "",
  }));
  const [comment, setComment] = useState("");
  const [meeting, setMeeting] = useState(() => ({
    title: task.name || "",
    date: state.today || "",
    time: "",
    facilitatorId: state.me.id || "",
    notes: "",
  }));
  const [folderName, setFolderName] = useState(`${task.name || "Task"} documents`);
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [reportName, setReportName] = useState(`${task.name || "Task"} report`);
  const [trackerName, setTrackerName] = useState(task.name || "Tracker");
  const [attachId, setAttachId] = useState("");
  const [issue, setIssue] = useState(() => ({
    title: "",
    description: "",
    priority: "Medium",
    deadline: "",
    ownerId: state.me.id || "",
  }));
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");

  const meetings = state.meetings.filter((item) => item.taskId === task.id);
  const folders = state.folders.filter((item) => item.taskId === task.id);
  const folderIds = new Set(folders.map((item) => item.id));
  const files = state.files.filter((item) => folderIds.has(item.folderId));
  const reports = state.reports.filter((item) => (item.taskIds || []).includes(task.id));
  const tracker = state.trackers.find((item) => item.id === task.trackerId)
    || state.trackers.find((item) => item.taskId === task.id)
    || null;
  const freeTrackers = state.trackers.filter((item) => !item.taskId || item.taskId === task.id);
  const issues = state.issues.filter((item) => item.taskId === task.id);

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function saveTask() {
    setNote("");
    setProblem("");
    const site = sites.find((item) => item.id === form.siteId);
    const patch = {
      name: form.name,
      pillar: form.pillar,
      ownerId: form.ownerId,
      siteId: form.siteId,
      plannedStart: form.plannedStart,
      plannedEnd: form.plannedEnd,
      actualStart: form.actualStart,
      actualEnd: form.actualEnd,
      percentComplete: form.percentComplete === "" ? null : Number(form.percentComplete),
    };
    if (site) {
      patch.visnId = site.visnId;
      patch.waveId = site.waveId;
    }
    if (!editable) {
      delete patch.name;
      delete patch.pillar;
      delete patch.ownerId;
      delete patch.siteId;
      delete patch.visnId;
      delete patch.waveId;
      delete patch.plannedStart;
      delete patch.plannedEnd;
    }
    if (!canActual) {
      delete patch.actualStart;
      delete patch.actualEnd;
      delete patch.percentComplete;
    }
    const result = await run({ type: "updateTask", id: task.id, patch });
    if (!result?.state) return;
    const nextPredecessor = form.predecessorId || "";
    const predecessorChanged = (task.predecessorId || "") !== nextPredecessor;
    if (editable && predecessorChanged) {
      const linked = await run({ type: "linkTasks", id: task.id, predecessorId: nextPredecessor });
      if (!linked?.state) return;
    }
    setNote("Task saved.");
  }

  async function addMeeting() {
    setNote("");
    setProblem("");
    const result = await run({
      type: "saveMeeting",
      meeting: {
        title: meeting.title,
        date: meeting.date,
        time: meeting.time,
        facilitatorId: meeting.facilitatorId,
        participantIds: [],
        taskId: task.id,
        agenda: [{
          topic: meeting.notes ? "Notes" : "Discussion",
          ownerId: meeting.facilitatorId,
          time: meeting.time,
          notes: meeting.notes,
          isDecision: false,
          actions: [],
        }],
      },
    });
    if (result?.state) {
      setMeeting((current) => ({ ...current, notes: "" }));
      setNote("Meeting added.");
    }
  }

  async function addDocument() {
    setNote("");
    setProblem("");
    const name = folderName.trim();
    if (!name && !file) {
      setProblem("Name a folder or choose a file.");
      return;
    }
    let folder = folders.find((item) => item.name.toLowerCase() === name.toLowerCase());
    if (!folder && name) {
      const result = await run({ type: "createFolder", name, taskId: task.id });
      if (!result?.state) return;
      folder = result.state.folders.find((item) => item.taskId === task.id && item.name.toLowerCase() === name.toLowerCase());
    }
    if (!file) {
      if (folder) setNote("Document folder added.");
      return;
    }
    if (!folder) {
      setProblem("Choose a folder for the file.");
      return;
    }
    try {
      const uploaded = await upload("file", { folderId: folder.id }, file);
      await absorb(uploaded);
      setFile(null);
      setFileKey((current) => current + 1);
      setNote("Document added.");
    } catch (error) {
      setProblem(error.message || "The file could not be uploaded.");
    }
  }

  async function addReport() {
    setNote("");
    setProblem("");
    const result = await run({
      type: "saveReport",
      name: reportName.trim() || `${task.name} report`,
      date: state.today,
      taskIds: [task.id],
    });
    if (result?.state) setNote("Report saved for this task.");
  }

  async function addTracker() {
    setNote("");
    setProblem("");
    const known = new Set(state.trackers.map((item) => item.id));
    const result = await run({
      type: "createTracker",
      name: trackerName.trim() || task.name,
      columns: [
        { name: "Item", dataType: "text" },
        { name: "Status", dataType: "text" },
      ],
      rowCount: 3,
    });
    const created = result?.state?.trackers.find((item) => !known.has(item.id));
    if (!created) return;
    const attached = await run({ type: "attachTracker", taskId: task.id, trackerId: created.id });
    if (attached?.state) setNote("Tracker added.");
  }

  async function attachTracker() {
    setNote("");
    setProblem("");
    if (!attachId) return;
    const result = await run({ type: "attachTracker", taskId: task.id, trackerId: attachId });
    if (result?.state) setNote("Tracker attached.");
  }

  async function addIssue() {
    setNote("");
    setProblem("");
    const result = await run({
      type: "saveIssue",
      issue: {
        title: issue.title,
        description: issue.description,
        priority: issue.priority,
        deadline: issue.deadline,
        ownerId: issue.ownerId,
        taskId: task.id,
        status: "Open",
      },
    });
    if (result?.state) {
      setIssue((current) => ({ ...current, title: "", description: "" }));
      setNote("Issue added.");
    }
  }

  return (
    <Modal title={`Edit — ${task.name}`} onClose={onClose} wide className="task-edit">
      <p className="muted">
        {[task.siteName, task.systemName, task.status, task.assignmentStatus].filter(Boolean).join(" · ")}
      </p>
      {problem ? <div className="banner error">{problem}</div> : null}
      {ui.error ? <div className="banner error">{ui.error}</div> : null}
      {note ? <div className="banner ok">{note}</div> : null}
      {task.assignmentStatus === "proposed" ? (
        <div className="banner warn">
          Proposed {fmt(task.proposedStart)} – {fmt(task.proposedEnd)}. {task.proposalComment}
          {editable ? (
            <div className="toolbar" style={{ marginTop: 8 }}>
              <button className="btn" onClick={() => run({ type: "acceptProposal", taskId: task.id, accept: true })}>Accept new dates</button>
              <button className="btn ghost" onClick={() => run({ type: "acceptProposal", taskId: task.id, accept: false })}>Keep original dates</button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="form-grid">
        <label className="field">Task
          <input value={form.name} disabled={!editable} onChange={(event) => setField("name", event.target.value)} />
        </label>
        <label className="field">Pillar / Area
          <input value={form.pillar} disabled={!editable} onChange={(event) => setField("pillar", event.target.value)} />
        </label>
        <label className="field">Owner
          <PeopleSelect users={state.users} value={form.ownerId} disabled={!editable} onChange={(value) => setField("ownerId", value)} />
        </label>
        <label className="field">Facility
          <select value={form.siteId} disabled={!editable} onChange={(event) => setField("siteId", event.target.value)}>
            <option value="">No facility</option>
            {groupSites(sites).map((group) => (
              <optgroup key={group.key} label={group.label}>
                {group.sites.map((site) => <option key={site.id} value={site.id}>{siteLabel(site)}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="field">Planned start
          <input type="date" value={form.plannedStart} disabled={!editable} onChange={(event) => setField("plannedStart", event.target.value)} />
        </label>
        <label className="field">Planned end
          <input type="date" value={form.plannedEnd} disabled={!editable} onChange={(event) => setField("plannedEnd", event.target.value)} />
        </label>
        <label className="field">Actual start
          <input type="date" value={form.actualStart} disabled={!canActual} onChange={(event) => setField("actualStart", event.target.value)} />
        </label>
        <label className="field">Actual completion
          <input type="date" value={form.actualEnd} disabled={!canActual} onChange={(event) => setField("actualEnd", event.target.value)} />
        </label>
        <label className="field">Percent complete
          <input type="number" min="0" max="100" value={form.percentComplete} disabled={!canActual} onChange={(event) => setField("percentComplete", event.target.value)} />
        </label>
        <label className="field">Finishes after
          <select value={form.predecessorId} disabled={!editable} onChange={(event) => setField("predecessorId", event.target.value)}>
            <option value="">No link</option>
            {state.tasks.filter((item) => item.id !== task.id).map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
      </div>
      {task.trackerId ? <p className="muted">The percent on the plan follows the attached tracker.</p> : null}
      <div className="toolbar" style={{ marginTop: 10 }}>
        <button className="btn navy" disabled={!editable && !canActual} onClick={saveTask}>Save task</button>
      </div>

      <section className="edit-block">
        <h3>Meetings</h3>
        {meetings.length ? (
          <ul className="edit-list">
            {meetings.map((item) => <li key={item.id}>{item.title} · {fmt(item.date)}{item.time ? ` · ${item.time}` : ""}</li>)}
          </ul>
        ) : <p className="muted">No meetings for this task yet.</p>}
        <div className="form-grid">
          <label className="field">Title<input value={meeting.title} onChange={(event) => setMeeting({ ...meeting, title: event.target.value })} /></label>
          <label className="field">Date<input type="date" value={meeting.date} onChange={(event) => setMeeting({ ...meeting, date: event.target.value })} /></label>
          <label className="field">Time<input value={meeting.time} placeholder="1PM to 2PM" onChange={(event) => setMeeting({ ...meeting, time: event.target.value })} /></label>
          <label className="field">Facilitator
            <PeopleSelect users={state.users} value={meeting.facilitatorId} onChange={(value) => setMeeting({ ...meeting, facilitatorId: value })} allowEmpty={false} />
          </label>
          <label className="field">Notes<textarea value={meeting.notes} onChange={(event) => setMeeting({ ...meeting, notes: event.target.value })} /></label>
        </div>
        <button className="btn" style={{ marginTop: 8 }} onClick={addMeeting}>Add meeting</button>
      </section>

      <section className="edit-block">
        <h3>Documents</h3>
        {folders.length ? (
          <ul className="edit-list">
            {folders.map((folder) => (
              <li key={folder.id}>
                {folder.name}
                {files.filter((item) => item.folderId === folder.id).map((item) => ` · ${item.name}`)}
              </li>
            ))}
          </ul>
        ) : <p className="muted">No documents for this task yet.</p>}
        <div className="form-grid">
          <label className="field">Folder
            <input value={folderName} onChange={(event) => setFolderName(event.target.value)} />
          </label>
          <label className="field">File
            <input key={fileKey} type="file" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </label>
        </div>
        <button className="btn orange" style={{ marginTop: 8 }} onClick={addDocument}>Add document</button>
      </section>

      <section className="edit-block">
        <h3>Reports</h3>
        <p className="muted">{task.inReport ? "This task is in the report basket." : "This task is not in the report basket."}</p>
        {reports.length ? (
          <ul className="edit-list">
            {reports.map((item) => <li key={item.id}>{item.name} · {fmt(item.date)}</li>)}
          </ul>
        ) : null}
        <div className="toolbar">
          <button className="btn small deep" onClick={() => run({ type: "toggleReport", taskId: task.id })}>
            {task.inReport ? "Remove from report basket" : "Add to report basket"}
          </button>
        </div>
        <div className="form-grid" style={{ marginTop: 8 }}>
          <label className="field">Report name
            <input value={reportName} onChange={(event) => setReportName(event.target.value)} />
          </label>
        </div>
        <button className="btn deep" style={{ marginTop: 8 }} onClick={addReport}>Save report</button>
      </section>

      <section className="edit-block">
        <h3>Trackers</h3>
        {tracker ? <p>{tracker.name}{tracker.percent != null ? ` · ${Math.round(tracker.percent)}%` : ""}</p> : <p className="muted">No tracker is attached to this task.</p>}
        {canTracker && !task.trackerId ? (
          <>
            <div className="form-grid">
              <label className="field">New tracker
                <input value={trackerName} onChange={(event) => setTrackerName(event.target.value)} />
              </label>
              <label className="field">Or attach an existing tracker
                <select value={attachId} onChange={(event) => setAttachId(event.target.value)}>
                  <option value="">Choose a tracker</option>
                  {freeTrackers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
            </div>
            <div className="toolbar" style={{ marginTop: 8 }}>
              <button className="btn yellow" onClick={addTracker}>Add tracker</button>
              <button className="btn ghost" disabled={!attachId} onClick={attachTracker}>Attach tracker</button>
            </div>
          </>
        ) : null}
      </section>

      <section className="edit-block">
        <h3>Issues and risks</h3>
        {issues.length ? (
          <ul className="edit-list">
            {issues.map((item) => <li key={item.id}>{item.title} · {item.priority} · {item.status}{item.deadline ? ` · due ${fmt(item.deadline)}` : ""}</li>)}
          </ul>
        ) : <p className="muted">No issues or risks for this task yet.</p>}
        <div className="form-grid">
          <label className="field">Title<input value={issue.title} onChange={(event) => setIssue({ ...issue, title: event.target.value })} /></label>
          <label className="field">Description<textarea value={issue.description} onChange={(event) => setIssue({ ...issue, description: event.target.value })} /></label>
          <label className="field">Priority
            <select value={issue.priority} onChange={(event) => setIssue({ ...issue, priority: event.target.value })}>
              <option>Low</option><option>Medium</option><option>High</option>
            </select>
          </label>
          <label className="field">Deadline<input type="date" value={issue.deadline} onChange={(event) => setIssue({ ...issue, deadline: event.target.value })} /></label>
          <label className="field">Owner
            <PeopleSelect users={state.users} value={issue.ownerId} onChange={(value) => setIssue({ ...issue, ownerId: value })} />
          </label>
        </div>
        <button className="btn green" style={{ marginTop: 8 }} onClick={addIssue}>Add issue / risk</button>
      </section>

      <section className="edit-block">
        <h3>Comments</h3>
        {task.comments?.length ? task.comments.map((entry) => (
          <p key={entry.id}><b>{fmt(entry.at)}</b> — {entry.text}</p>
        )) : <p className="muted">No comments yet.</p>}
        <div className="inline" style={{ marginTop: 8 }}>
          <input className="search" value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add a comment" />
          <button className="btn" onClick={async () => {
            const result = await run({ type: "addComment", taskId: task.id, text: comment });
            if (result?.state) setComment("");
          }}>Add</button>
        </div>
      </section>
    </Modal>
  );
}

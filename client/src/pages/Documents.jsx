import { useEffect, useMemo, useState } from "react";
import { fmt, inTaskScope, taskScope } from "../format.js";
import { Sheet, SortButton, useSort } from "../components/ui.jsx";
import { upload } from "../api.js";
import { useAbsorb, useFocusTaskId, useProject, useRun } from "../store/hooks.js";

export default function Documents() {
  const state = useProject();
  const run = useRun();
  const focusTaskId = useFocusTaskId();
  const absorb = useAbsorb();
  const scope = useMemo(() => taskScope(state.tasks, focusTaskId), [state.tasks, focusTaskId]);
  const [folderId, setFolderId] = useState("");
  const [name, setName] = useState("");
  const { sort, toggle, ordered } = useSort("name");
  const folders = [...state.folders].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  const visible = scope.ids.length
    ? folders.filter((folder) => !folder.taskId || inTaskScope(folder.taskId, scope.ids))
    : folders;
  const open = folders.find((folder) => folder.id === folderId);
  const files = ordered(
    state.files.filter((file) => file.folderId === folderId),
    (file, key) => {
      if (key === "name") return file.name;
      if (key === "created") return file.created;
      if (key === "modified") return file.modified;
      return "";
    },
  );

  useEffect(() => {
    if (!scope.ids.length) return;
    const match = folders.find((folder) => folder.taskId === focusTaskId)
      || folders.find((folder) => inTaskScope(folder.taskId, scope.ids));
    if (match) setFolderId(match.id);
  }, [focusTaskId, scope.ids.join("|")]);

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Documents</h1>
          <p>Folders stay in alphabetical order. Open one to see its files.</p>
        </div>
        <div className="toolbar">
          <input className="search" placeholder="New folder name" value={name} onChange={(event) => setName(event.target.value)} />
          <button className="btn" onClick={async () => { const result = await run({ type: "createFolder", name, taskId: focusTaskId || "" }); if (result?.state) setName(""); }}>Create folder</button>
        </div>
      </div>
      {scope.self ? <p className="tag">Opened from {scope.label} — related folders are highlighted</p> : null}
      <div className="split" style={{ marginTop: 12 }}>
        <div>
          {visible.map((folder) => (
            <button key={folder.id} className="folder" onClick={() => setFolderId(folder.id)} style={folder.taskId && inTaskScope(folder.taskId, scope.ids) ? { borderLeftColor: "#00b0f0" } : undefined}>
              <span>
                <strong>{folder.name}</strong>
                <div className="muted">Created {fmt(folder.created)} · Modified {fmt(folder.modified)}</div>
              </span>
              <span className="tag">{state.files.filter((file) => file.folderId === folder.id).length} files</span>
            </button>
          ))}
        </div>
        <div className="card">
          {open ? (
            <>
              <h3>{open.name}</h3>
              <label className="btn" style={{ margin: "8px 0", display: "inline-block" }}>
                Upload
                <input hidden type="file" onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  const result = await upload("file", { folderId: open.id }, file);
                  absorb?.(result);
                }} />
              </label>
              <Sheet>
                <thead>
                  <tr>
                    <th><SortButton label="File name" column="name" sort={sort} onSort={toggle} /></th>
                    <th><SortButton label="Date created" column="created" sort={sort} onSort={toggle} /></th>
                    <th><SortButton label="Date modified" column="modified" sort={sort} onSort={toggle} /></th>
                  </tr>
                </thead>
                <tbody>
                  {files.map((file) => (
                    <tr key={file.id}>
                      <td>{file.name}</td>
                      <td>{fmt(file.created)}</td>
                      <td>{fmt(file.modified)}</td>
                    </tr>
                  ))}
                  {files.length === 0 ? <tr><td colSpan={3}>This folder is empty.</td></tr> : null}
                </tbody>
              </Sheet>
            </>
          ) : <p className="muted">Choose a folder.</p>}
        </div>
      </div>
    </section>
  );
}

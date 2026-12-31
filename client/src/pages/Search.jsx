import { useEffect, useMemo, useRef, useState } from "react";
import { can, statusClass } from "../format.js";
import { searchProject, suggestSearch, quietAuthError } from "../api.js";
import { PeopleSelect, Sheet, SortButton, useSort } from "../components/ui.jsx";
import { createHintIndex, localHints, mergeHints } from "../searchHints.js";
import { useAppDispatch, useProject, useRun } from "../store/hooks.js";
import { setScreenContext } from "../store/uiSlice.js";

const EXAMPLES = [
  "late tasks associated with me",
  "show Portland training tasks",
  "list unassigned tasks",
  "in progress printer work",
  "tasks owned by John",
];

const EDITABLE = [
  { key: "name", label: "Task", type: "text", plan: true },
  { key: "pillar", label: "Pillar", type: "text", plan: true },
  { key: "ownerId", label: "Owner", type: "owner", plan: true },
  { key: "plannedStart", label: "Planned start", type: "date", plan: true },
  { key: "plannedEnd", label: "Planned end", type: "date", plan: true },
  { key: "actualStart", label: "Actual start", type: "date", plan: false },
  { key: "actualEnd", label: "Actual end", type: "date", plan: false },
  { key: "percentComplete", label: "%", type: "number", plan: false },
];

function taskMatchesSearch(task, filters, userId) {
  if (!filters) return true;
  if (filters.mine && task.ownerId !== userId) return false;
  if (filters.unassigned && task.ownerId) return false;
  if (filters.owners?.length && !filters.owners.includes(task.ownerId)) return false;
  if (filters.statuses?.length && !filters.statuses.includes(task.status)) return false;
  if (filters.statusIncludes?.length && !filters.statusIncludes.some((piece) => String(task.status || "").includes(piece))) return false;
  if (filters.windows?.length && !filters.windows.includes(String(task.window || ""))) return false;
  if (filters.pillars?.length && !filters.pillars.includes(task.pillar)) return false;
  if (filters.areas?.length && !filters.areas.includes(task.area)) return false;
  if (filters.sites?.length && !filters.sites.includes(task.siteId)) return false;
  if (filters.assignmentStatuses?.length && !filters.assignmentStatuses.includes(task.assignmentStatus)) return false;
  if (filters.text) {
    const hay = `${task.name} ${task.pillar} ${task.area} ${task.specialty} ${task.ownerName} ${task.status} ${task.siteName} ${task.systemName || ""} ${task.siteCategory || ""} ${task.hsa || ""}`.toLowerCase();
    if (!hay.includes(String(filters.text).toLowerCase())) return false;
  }
  return true;
}

function draftFrom(task) {
  return {
    name: task.name || "",
    pillar: task.pillar || "",
    ownerId: task.ownerId || "",
    plannedStart: task.plannedStart || "",
    plannedEnd: task.plannedEnd || "",
    actualStart: task.actualStart || "",
    actualEnd: task.actualEnd || "",
    percentComplete: task.percentComplete ?? task.percent ?? "",
  };
}

function patchFrom(task, draft) {
  const base = draftFrom(task);
  const patch = {};
  for (const field of Object.keys(base)) {
    const next = draft[field] ?? "";
    const prior = base[field] ?? "";
    if (String(next) !== String(prior)) patch[field] = next === "" ? (field === "percentComplete" ? null : "") : next;
  }
  if ("percentComplete" in patch && patch.percentComplete !== null && patch.percentComplete !== "") {
    patch.percentComplete = Number(patch.percentComplete);
  }
  return patch;
}

function SearchBox({ query, setQuery, onSearch, loading, compact, state }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [quiet, setQuiet] = useState(() => Boolean(String(query || "").trim()));
  const seq = useRef(0);
  const index = useMemo(() => createHintIndex(state), [state]);

  useEffect(() => {
    const text = query.trim();
    if (quiet) {
      setSuggestions([]);
      setOpen(false);
      setActive(-1);
      return undefined;
    }
    const instant = localHints(index, text);
    setSuggestions(instant);
    setOpen(instant.length > 0);
    setActive(-1);
    if (text.length < 2) return undefined;
    const handle = setTimeout(async () => {
      const ticket = ++seq.current;
      try {
        const payload = await suggestSearch(text, instant);
        if (ticket !== seq.current) return;
        const next = mergeHints(instant, payload.suggestions || []);
        setSuggestions(next);
        setOpen(next.length > 0);
      } catch (error) {
        if (ticket !== seq.current || quietAuthError(error)) return;
      }
    }, 420);
    return () => clearTimeout(handle);
  }, [query, index, quiet]);

  function choose(text) {
    setQuiet(true);
    setQuery(text);
    setOpen(false);
    setSuggestions([]);
    onSearch(text);
  }

  function onKeyDown(event) {
    if (!open || !suggestions.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (current + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
    } else if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      choose(suggestions[active]);
    }
  }

  return (
    <form
      className="z-search-bar"
      onSubmit={(event) => {
        event.preventDefault();
        setQuiet(true);
        setOpen(false);
        onSearch();
      }}
    >
      <div className="z-search-field">
        <input
          value={query}
          onChange={(event) => {
            setQuiet(false);
            setQuery(event.target.value);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => { if (!quiet && suggestions.length) setOpen(true); }}
          placeholder={compact ? "Search the project" : "Search tasks, or ask for a view you can edit"}
          autoFocus={!compact}
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
        />
        {open && suggestions.length ? (
          <ul className="z-search-suggest" role="listbox">
            {suggestions.map((item, itemIndex) => (
              <li key={item}>
                <button
                  type="button"
                  role="option"
                  aria-selected={itemIndex === active}
                  className={itemIndex === active ? "on" : ""}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(item)}
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <button className="btn navy" type="submit" disabled={loading || !query.trim()}>
        {loading ? (compact ? "…" : "Searching…") : "Search"}
      </button>
    </form>
  );
}

export default function Search() {
  const state = useProject();
  const run = useRun();
  const dispatch = useAppDispatch();
  const canPlan = can(state.me, "task");
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const { sort, toggle, ordered } = useSort();

  useEffect(() => {
    if (!result?.view) {
      dispatch(setScreenContext(null));
      return undefined;
    }
    dispatch(setScreenContext({
      kind: "search",
      query: submitted,
      title: result.view.title,
      taskIds: result.view.taskIds || [],
      answer: result.answer || "",
    }));
    return () => { dispatch(setScreenContext(null)); };
  }, [dispatch, result, submitted]);

  const rows = useMemo(() => {
    if (!result?.view) return [];
    const filters = result.view.filters;
    const ids = new Set(result.view.taskIds || []);
    return state.tasks.filter((task) => {
      if (ids.size && !filters) return ids.has(task.id);
      return taskMatchesSearch(task, filters, state.me.id);
    });
  }, [state.tasks, state.me.id, result]);

  const tableRows = ordered(rows, (task, key) => {
    const draft = drafts[task.id] || draftFrom(task);
    if (key === "status") return task.status;
    if (key === "ownerId") return state.users.find((user) => user.id === draft.ownerId)?.firstName || draft.ownerId;
    return draft[key] ?? task[key] ?? "";
  });

  const dirtyCount = useMemo(() => {
    let count = 0;
    for (const task of rows) {
      const draft = drafts[task.id];
      if (!draft) continue;
      if (Object.keys(patchFrom(task, draft)).length) count += 1;
    }
    return count;
  }, [rows, drafts]);

  async function runSearch(nextQuery = query) {
    const text = String(nextQuery || "").trim();
    if (!text) return;
    setLoading(true);
    setError("");
    setNotice("");
    setSubmitted(text);
    setQuery(text);
    try {
      const payload = await searchProject(text);
      setResult(payload);
      setDrafts({});
    } catch (err) {
      if (!quietAuthError(err)) setError(err.message || "Search failed.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  function patchDraft(taskId, field, value) {
    setDrafts((current) => ({
      ...current,
      [taskId]: {
        ...(current[taskId] || draftFrom(rows.find((task) => task.id === taskId) || {})),
        [field]: value,
      },
    }));
  }

  async function saveChanges() {
    const updates = [];
    for (const task of rows) {
      const draft = drafts[task.id];
      if (!draft) continue;
      const patch = patchFrom(task, draft);
      if (!Object.keys(patch).length) continue;
      if (!canPlan) {
        const allowed = {};
        for (const field of ["actualStart", "actualEnd", "percentComplete"]) {
          if (field in patch) allowed[field] = patch[field];
        }
        if (!Object.keys(allowed).length) continue;
        updates.push({ id: task.id, patch: allowed });
      } else {
        updates.push({ id: task.id, patch });
      }
    }
    if (!updates.length) {
      setNotice("Nothing to save.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      for (const update of updates) {
        const response = await run({ type: "updateTask", id: update.id, patch: update.patch });
        if (!response?.state && response !== null) throw new Error("Save failed.");
      }
      setDrafts({});
      setNotice(`Saved ${updates.length} task${updates.length === 1 ? "" : "s"}.`);
      if (result?.view) {
        const refreshed = await searchProject(submitted || query);
        setResult(refreshed);
      }
    } catch (err) {
      if (!quietAuthError(err)) setError(err.message || "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  const empty = !submitted && !result;

  return (
    <section className={`z-search${empty ? " z-search-home" : ""}`}>
      {empty ? (
        <div className="z-search-hero">
          <div className="z-search-mark" aria-hidden="true">
            <span>Z</span>
            <b>Search</b>
          </div>
          <SearchBox query={query} setQuery={setQuery} onSearch={runSearch} loading={loading} state={state} />
          <div className="z-search-examples">
            {EXAMPLES.map((example) => (
              <button key={example} type="button" className="z-search-chip" onClick={() => runSearch(example)}>
                {example}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="z-search-top">
            <button type="button" className="z-search-mini" onClick={() => { setSubmitted(""); setResult(null); setError(""); setNotice(""); }}>
              <span>Z</span> Search
            </button>
            <SearchBox query={query} setQuery={setQuery} onSearch={runSearch} loading={loading} compact state={state} />
          </div>

          {error ? <div className="banner error">{error}</div> : null}
          {notice ? <div className="banner ok">{notice}</div> : null}

          {loading ? <p className="muted z-search-status">Searching the project…</p> : null}

          {!loading && result ? (
            <div className="z-search-results">
              <p className="z-search-stats">
                {result.view
                  ? `${rows.length} result${rows.length === 1 ? "" : "s"}`
                  : "About the project"}
                {submitted ? <> for <b>{submitted}</b></> : null}
              </p>

              <article className="z-search-answer">
                <h2>{result.view?.title || "Answer"}</h2>
                <p>{result.answer}</p>
                {result.sources?.length ? (
                  <div className="z-search-sources">
                    {result.sources.map((source) => (
                      <span key={source.id}>{source.title}</span>
                    ))}
                  </div>
                ) : null}
              </article>

              {result.view ? (
                <div className="z-search-sheet">
                  <div className="toolbar" style={{ marginBottom: 10 }}>
                    <h3 style={{ marginRight: "auto" }}>Editable view</h3>
                    <button className="btn ghost" disabled={!dirtyCount} onClick={() => setDrafts({})}>Discard</button>
                    <button className="btn navy" disabled={!dirtyCount || saving} onClick={saveChanges}>
                      {saving ? "Saving…" : dirtyCount ? `Save ${dirtyCount} change${dirtyCount === 1 ? "" : "s"}` : "Save"}
                    </button>
                  </div>
                  <div className="sheet-wrap">
                    <Sheet>
                      <thead>
                        <tr>
                          {EDITABLE.map((column) => (
                            <th key={column.key}>
                              <SortButton label={column.label} column={column.key} sort={sort} onSort={toggle} />
                            </th>
                          ))}
                          <th><SortButton label="Status" column="status" sort={sort} onSort={toggle} /></th>
                        </tr>
                      </thead>
                      <tbody>
                        {tableRows.length === 0 ? (
                          <tr><td colSpan={EDITABLE.length + 1}>No tasks matched this view.</td></tr>
                        ) : tableRows.map((task) => {
                          const draft = drafts[task.id] || draftFrom(task);
                          const ownWork = task.ownerId === state.me.id && task.assignmentStatus === "accepted";
                          return (
                            <tr key={task.id} className={statusClass(task.status)}>
                              {EDITABLE.map((column) => {
                                const locked = column.plan ? !canPlan : !(canPlan || ownWork);
                                return (
                                  <td key={column.key}>
                                    {column.type === "owner" ? (
                                      locked ? (task.ownerName || "—") : (
                                        <PeopleSelect
                                          users={state.users}
                                          value={draft.ownerId}
                                          onChange={(value) => patchDraft(task.id, "ownerId", value)}
                                        />
                                      )
                                    ) : (
                                      <input
                                        type={column.type === "number" ? "number" : column.type}
                                        disabled={locked}
                                        value={draft[column.key] ?? ""}
                                        min={column.type === "number" ? 0 : undefined}
                                        max={column.type === "number" ? 100 : undefined}
                                        onChange={(event) => patchDraft(task.id, column.key, event.target.value)}
                                      />
                                    )}
                                  </td>
                                );
                              })}
                              <td>{task.status}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </Sheet>
                  </div>
                  <p className="muted" style={{ marginTop: 8 }}>
                    Saves write straight to the project database through task updates.
                    {!canPlan ? " Without plan permission you can only edit actual dates and percent on your accepted tasks." : null}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

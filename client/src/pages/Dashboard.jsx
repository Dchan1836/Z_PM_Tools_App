import { useMemo, useState } from "react";
import { groupSites, siteLabel, sitesOf, visnsOf } from "../format.js";
import MasterPlanBoard, { expandTaskTree } from "../components/MasterPlanBoard.jsx";
import { useProject } from "../store/hooks.js";

const BUCKETS = [
  ["Late", "Late", "#e05a6a"],
  ["Complete", "Complete", "#3d9a5b"],
  ["In Progress", "In Progress", "#4aa3df"],
];

export default function Dashboard() {
  const state = useProject();
  const sites = sitesOf(state.org);
  const visns = visnsOf(state.org);
  const pillars = [...new Set(state.tasks.map((task) => task.pillar).filter(Boolean))].sort();
  const [filters, setFilters] = useState({ show: "top", visn: "", wave: "", system: "", site: "", pillar: "" });
  const [drill, setDrill] = useState(null);

  const waveOptions = useMemo(() => {
    if (!filters.visn) return state.org.waves;
    const waveIds = new Set(visns.filter((visn) => visn.id === filters.visn).map((visn) => visn.waveId));
    return state.org.waves.filter((wave) => waveIds.has(wave.id));
  }, [state.org.waves, visns, filters.visn]);

  const locatedSites = useMemo(() => sites.filter((site) => {
    if (filters.visn && site.visnId !== filters.visn) return false;
    if (filters.wave && site.waveId !== filters.wave) return false;
    return true;
  }), [sites, filters.visn, filters.wave]);
  const systemOptions = useMemo(() => {
    const seen = new Map();
    for (const site of locatedSites) {
      if (!site.system || seen.has(site.systemKey)) continue;
      seen.set(site.systemKey, { key: site.systemKey, label: site.system });
    }
    return [...seen.values()];
  }, [locatedSites]);
  const siteOptions = useMemo(
    () => locatedSites.filter((site) => !filters.system || site.systemKey === filters.system),
    [locatedSites, filters.system],
  );

  const chartTasks = useMemo(
    () => state.tasks.filter((task) => matchChartTasks(task, filters, state.me?.id)),
    [state.tasks, state.me?.id, filters],
  );
  const slices = useMemo(() => countSlices(chartTasks, (task) => task.bucket, BUCKETS), [chartTasks]);
  const active = drill?.value || "";
  const boardTasks = useMemo(() => {
    if (!drill) return [];
    // Center "all" keeps the full tree under the chart filter.
    // Status slices stay strict: Late is only overdue open work, Complete includes
    // finished work (even if it finished after the plan), never mixed via tree expand.
    if (drill.value === "all") return expandTaskTree(state.tasks, chartTasks);
    return chartTasks.filter((task) => task.bucket === drill.value);
  }, [state.tasks, chartTasks, drill]);
  const siteBoards = useMemo(() => groupTasksBySite(boardTasks, sites), [boardTasks, sites]);
  const scopeLabel = scopeLabelFor(filters, visns);

  function updateFilters(patch) {
    setFilters((current) => {
      const next = { ...current, ...patch };
      const waveOk = !next.wave || sites.some((site) => site.waveId === next.wave && (!next.visn || site.visnId === next.visn));
      if (!waveOk) next.wave = "";
      const located = sites.filter((site) => {
        if (next.visn && site.visnId !== next.visn) return false;
        if (next.wave && site.waveId !== next.wave) return false;
        return true;
      });
      if (next.system && !located.some((site) => site.systemKey === next.system)) next.system = "";
      const visible = located.filter((site) => !next.system || site.systemKey === next.system);
      if (next.site && !visible.some((site) => site.id === next.site)) next.site = "";
      return next;
    });
    setDrill(null);
  }

  function openSlice(slice) {
    setDrill({ field: "bucket", value: slice.id, label: slice.label });
  }

  function openAll() {
    setDrill({ field: "bucket", value: "all", label: "All" });
  }

  return (
    <section className="dash-status">
      <div className="page-head">
        <div>
          <h1>Project Dashboard</h1>
          <p>Task status across the project. Open a slice to work those tasks in the Master Project view.</p>
        </div>
      </div>
      <div className="filters">
        <label>VISN
          <select value={filters.visn} onChange={(event) => updateFilters({ visn: event.target.value })}>
            <option value="">All VISNs</option>
            {visns.map((visn) => (
              <option key={visn.id} value={visn.id}>VISN {visn.name}</option>
            ))}
          </select>
        </label>
        <label>Wave
          <select value={filters.wave} onChange={(event) => updateFilters({ wave: event.target.value })}>
            <option value="">All waves</option>
            {waveOptions.map((wave) => <option key={wave.id} value={wave.id}>Wave {wave.name}</option>)}
          </select>
        </label>
        <label>Healthcare system
          <select value={filters.system} onChange={(event) => updateFilters({ system: event.target.value })}>
            <option value="">All systems</option>
            {systemOptions.map((system) => <option key={system.key} value={system.key}>{system.label}</option>)}
          </select>
        </label>
        <label>Site
          <select value={filters.site} onChange={(event) => updateFilters({ site: event.target.value })}>
            <option value="">All sites</option>
            {groupSites(siteOptions).map((group) => (
              <optgroup key={group.key} label={group.label}>
                {group.sites.map((site) => <option key={site.id} value={site.id}>{siteLabel(site)}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label>Pillar
          <select value={filters.pillar} onChange={(event) => updateFilters({ pillar: event.target.value })}>
            <option value="">All pillars</option>
            {pillars.map((pillar) => <option key={pillar}>{pillar}</option>)}
          </select>
        </label>
        <label>Show
          <select value={filters.show} onChange={(event) => updateFilters({ show: event.target.value })}>
            <option value="top">Top-level tasks</option>
            <option value="mine">My tasks</option>
            <option value="all">All tasks</option>
          </select>
        </label>
      </div>

      <article className="card dash-status-card">
        <h3>Task status</h3>
        <p className="muted">
          Late, complete, and still in progress · {chartTasks.length} {scopeLabel.toLowerCase()}. Click the center to open every task in this filter.
        </p>
        <div className="pie-body dash-status-pie">
          <Donut
            key={`${filters.visn}-${filters.wave}-${filters.system}-${filters.site}-${filters.pillar}-${filters.show}`}
            slices={slices}
            total={chartTasks.length}
            active={active}
            onPick={openSlice}
            onCenter={openAll}
          />
          <div className="pie-legend">
            {slices.map((slice) => (
              <button
                key={slice.id}
                className={active === slice.id ? "active" : ""}
                onClick={() => openSlice(slice)}
              >
                <span className="pie-swatch" style={{ background: slice.color }} />
                <span className="pie-label">{slice.label}</span>
                <em>{slice.value} · {chartTasks.length ? Math.round((slice.value / chartTasks.length) * 100) : 0}%</em>
              </button>
            ))}
          </div>
        </div>
      </article>

      {drill ? (
        <div className="dash-master-view">
          <div className="page-head">
            <div>
              <h2 style={{ color: "#305496" }}>{scopeLabel} — {drill.label}</h2>
              <p className="muted">One Master Project table per site for the tasks in this slice.</p>
            </div>
            <button className="btn ghost" onClick={() => setDrill(null)}>Back to chart</button>
          </div>
          {siteBoards.length === 0 ? (
            <p className="muted">No tasks in this slice.</p>
          ) : siteBoards.map((board) => (
            <article key={board.key} className="dash-site-board">
              <div className="page-head" style={{ marginBottom: 8 }}>
                <div>
                  <h3 style={{ color: "#305496", margin: 0 }}>{board.label}</h3>
                  <p className="muted" style={{ margin: "4px 0 0" }}>
                    {board.tasks.length} task{board.tasks.length === 1 ? "" : "s"}
                    {board.meta ? ` · ${board.meta}` : ""}
                  </p>
                </div>
              </div>
              <MasterPlanBoard
                key={`${filters.visn}-${filters.wave}-${filters.system}-${filters.site}-${filters.pillar}-${filters.show}-${drill.value}-${board.key}`}
                tasks={board.tasks}
              />
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function Donut({ slices, total, active, onPick, onCenter }) {
  const radius = 72;
  const center = 96;
  const hole = radius - 14;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const drawn = slices.filter((slice) => slice.value > 0);
  const centerActive = active === "all";
  return (
    <svg className="pie-chart dash-status-chart" viewBox="0 0 192 192" role="img" aria-label={`${total} tasks`}>
      <circle cx={center} cy={center} r={radius} fill="none" stroke="#e6edf5" strokeWidth="24" />
      {drawn.length === 1 ? (
        <circle className="slice" cx={center} cy={center} r={radius} fill="none" stroke={drawn[0].color} strokeWidth={active === drawn[0].id ? 32 : 24} onClick={() => onPick(drawn[0])} />
      ) : drawn.map((slice) => {
        const length = total ? (slice.value / total) * circumference : 0;
        const dash = `${length} ${circumference - length}`;
        const circle = (
          <circle
            key={slice.id}
            className="slice"
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={slice.color}
            strokeWidth={active === slice.id ? 32 : 24}
            strokeDasharray={dash}
            strokeDashoffset={-offset}
            transform={`rotate(-90 ${center} ${center})`}
            onClick={() => onPick(slice)}
          />
        );
        offset += length;
        return circle;
      })}
      <circle
        className={`pie-center${centerActive ? " active" : ""}`}
        cx={center}
        cy={center}
        r={hole}
        fill={centerActive ? "#eef3fa" : "#ffffff"}
        stroke="transparent"
        onClick={onCenter}
        role="button"
        tabIndex={0}
        aria-label={`Show all ${total} tasks`}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onCenter?.();
          }
        }}
      />
      <text className="pie-center-label" x={center} y={center - 8} textAnchor="middle" dominantBaseline="central" fontSize="28" fontWeight="700" fill="#305496" pointerEvents="none">{total}</text>
      <text className="pie-center-label" x={center} y={center + 18} textAnchor="middle" dominantBaseline="central" fontSize="12" fill="#5c677a" pointerEvents="none">tasks</text>
    </svg>
  );
}

function countSlices(tasks, valueOf, catalog) {
  return catalog.map(([id, label, color]) => ({
    id,
    label,
    color,
    value: tasks.filter((task) => valueOf(task) === id).length,
  }));
}

function scopeLabelFor(filters, visns) {
  const parts = [];
  if (filters.visn) {
    const visn = visns.find((item) => item.id === filters.visn);
    parts.push(visn ? `VISN ${visn.name}` : "VISN");
  }
  if (filters.show === "mine") parts.push("my tasks");
  else if (filters.show === "all") parts.push("all tasks");
  else parts.push("top-level tasks");
  return parts.join(" · ").replace(/^./, (ch) => ch.toUpperCase());
}

/** One board per site, ordered by org site list; tasks with no site last. */
function groupTasksBySite(tasks, orgSites) {
  const byKey = new Map();
  for (const task of tasks) {
    const key = task.siteId || "__none__";
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(task);
  }
  const boards = [];
  for (const site of orgSites) {
    const rows = byKey.get(site.id);
    if (!rows?.length) continue;
    byKey.delete(site.id);
    const meta = [
      site.visnName ? `VISN ${site.visnName}` : "",
      site.hsa ? `HSA ${site.hsa}` : "",
      site.system || "",
      site.category || "",
    ].filter(Boolean).join(" · ");
    boards.push({ key: site.id, label: site.name, meta, tasks: rows });
  }
  for (const [key, rows] of byKey) {
    if (!rows.length) continue;
    const label = key === "__none__"
      ? "No site"
      : (rows[0].siteName || "Unknown site");
    const meta = rows[0].visnName ? `VISN ${rows[0].visnName}` : "";
    boards.push({ key, label, meta, tasks: rows });
  }
  return boards;
}

function matchChartTasks(task, filters, userId) {
  const show = filters.show || "top";
  if (show === "top" && (task.level || 0) !== 0) return false;
  if (show === "mine" && task.ownerId !== userId) return false;
  if (filters.visn && task.visnId !== filters.visn) return false;
  if (filters.wave && task.waveId !== filters.wave) return false;
  if (filters.system && task.systemKey !== filters.system) return false;
  if (filters.site && task.siteId !== filters.site) return false;
  if (filters.pillar && task.pillar !== filters.pillar) return false;
  return Boolean(task.name && String(task.name).trim());
}

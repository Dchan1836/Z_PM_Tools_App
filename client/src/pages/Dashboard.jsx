import { useMemo, useState } from "react";
import { sitesOf, visnsOf } from "../format.js";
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
  const [filters, setFilters] = useState({ show: "top", wave: "", site: "", pillar: "" });
  const [drill, setDrill] = useState(null);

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
  const scopeLabel = showLabel(filters.show, visns);

  function updateFilters(patch) {
    setFilters((current) => ({ ...current, ...patch }));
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
        <label>Show
          <select value={filters.show} onChange={(event) => updateFilters({ show: event.target.value })}>
            <option value="top">Top-level tasks</option>
            <option value="mine">My tasks</option>
            <option value="all">All tasks</option>
            {visns.map((visn) => (
              <option key={visn.id} value={`visn:${visn.id}`}>VISN {visn.name} tasks</option>
            ))}
          </select>
        </label>
        <label>Wave
          <select value={filters.wave} onChange={(event) => updateFilters({ wave: event.target.value })}>
            <option value="">All waves</option>
            {state.org.waves.map((wave) => <option key={wave.id} value={wave.id}>Wave {wave.name}</option>)}
          </select>
        </label>
        <label>Site
          <select value={filters.site} onChange={(event) => updateFilters({ site: event.target.value })}>
            <option value="">All sites</option>
            {sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
          </select>
        </label>
        <label>Pillar
          <select value={filters.pillar} onChange={(event) => updateFilters({ pillar: event.target.value })}>
            <option value="">All pillars</option>
            {pillars.map((pillar) => <option key={pillar}>{pillar}</option>)}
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
            key={filters.show}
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
              <p className="muted">Same Master Project view and actions for the tasks in this slice.</p>
            </div>
            <button className="btn ghost" onClick={() => setDrill(null)}>Back to chart</button>
          </div>
          <MasterPlanBoard key={`${filters.show}-${drill.value}`} tasks={boardTasks} />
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

function showLabel(show, visns) {
  if (show === "mine") return "My tasks";
  if (show === "all") return "All tasks";
  if (String(show || "").startsWith("visn:")) {
    const id = show.slice(5);
    const visn = visns.find((item) => item.id === id);
    return visn ? `VISN ${visn.name} tasks` : "VISN tasks";
  }
  return "Top-level tasks";
}

function matchChartTasks(task, filters, userId) {
  const show = filters.show || "top";
  if (show === "top" && (task.level || 0) !== 0) return false;
  if (show === "mine" && task.ownerId !== userId) return false;
  if (String(show).startsWith("visn:")) {
    const visnId = show.slice(5);
    if (task.visnId !== visnId) return false;
  }
  if (filters.wave && task.waveId !== filters.wave) return false;
  if (filters.site && task.siteId !== filters.site) return false;
  if (filters.pillar && task.pillar !== filters.pillar) return false;
  return Boolean(task.name && String(task.name).trim());
}

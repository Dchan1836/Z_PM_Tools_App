import { useEffect, useRef, useState } from "react";
import { assignmentClass, fmt, statusClass } from "../format.js";
import { SortButton } from "./ui.jsx";

const VIEW_KEY = "zpm-plan-view";

export function readPlanView() {
  try {
    return localStorage.getItem(VIEW_KEY) === "gantt" ? "gantt" : "table";
  } catch {
    return "table";
  }
}

export function usePlanView() {
  const [view, setView] = useState(readPlanView);
  function choose(next) {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* the toggle still works for this visit */
    }
  }
  return [view, choose];
}

export function PlanViewToggle({ view, onChange }) {
  return (
    <div className="view-toggle" role="group" aria-label="Plan view">
      <button type="button" className={view === "table" ? "btn navy" : "btn ghost"} onClick={() => onChange("table")}>Table</button>
      <button type="button" className={view === "gantt" ? "btn navy" : "btn ghost"} onClick={() => onChange("gantt")}>Gantt</button>
    </div>
  );
}

function parseDay(value) {
  if (!value) return null;
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function dayNumber(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

function addDays(date, count) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
}

function monthDay(date) {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function buildScale(min, max) {
  const span = dayNumber(max) - dayNumber(min) + 1;
  const ticks = [];
  if (span <= 45) {
    for (let index = 0; index < span; index += 1) {
      const date = addDays(min, index);
      ticks.push({
        label: index === 0 || date.getDate() === 1 ? monthDay(date) : String(date.getDate()),
        days: 1,
      });
    }
    return { ticks, span, dayWidth: 28 };
  }
  if (span <= 140) {
    let cursor = min;
    while (dayNumber(cursor) <= dayNumber(max)) {
      const days = Math.min(7, dayNumber(max) - dayNumber(cursor) + 1);
      ticks.push({ label: monthDay(cursor), days });
      cursor = addDays(cursor, days);
    }
    return { ticks, span, dayWidth: 14 };
  }
  let cursor = min;
  while (dayNumber(cursor) <= dayNumber(max)) {
    const nextMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    const days = Math.min(dayNumber(nextMonth) - dayNumber(cursor), dayNumber(max) - dayNumber(cursor) + 1);
    ticks.push({
      label: cursor.toLocaleDateString("en-US", { month: "short", year: "numeric" }),
      days,
    });
    cursor = addDays(cursor, days);
  }
  return { ticks, span, dayWidth: 6 };
}

function barFor(row, origin, span) {
  let start = parseDay(row.start);
  let end = parseDay(row.end);
  if (!start && !end) return null;
  if (!start) start = end;
  if (!end) end = start;
  if (dayNumber(end) < dayNumber(start)) [start, end] = [end, start];
  const left = ((dayNumber(start) - origin) / span) * 100;
  const width = ((dayNumber(end) - dayNumber(start) + 1) / span) * 100;
  return { left, width };
}

function isoFromDayNumber(day) {
  const utc = new Date(day * 86400000);
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const date = String(utc.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

function dayFromPointer(clientX, track, origin, span) {
  const rect = track.getBoundingClientRect();
  if (!rect.width) return origin;
  return origin + Math.floor(((clientX - rect.left) / rect.width) * span);
}

function rangeOf(row) {
  const start = parseDay(row.start) || parseDay(row.end);
  const end = parseDay(row.end) || parseDay(row.start);
  if (!start || !end) return null;
  const startDay = dayNumber(start);
  const endDay = dayNumber(end);
  return startDay <= endDay ? { startDay, endDay } : { startDay: endDay, endDay: startDay };
}

export function Gantt({
  rows,
  today,
  onOpen,
  collapsed,
  onCollapse,
  selected = [],
  onToggle,
  sort,
  onSort,
  columns = [],
  timelineSortKey = "plannedStart",
  onDatesChange,
}) {
  const sortRef = useRef(null);
  const [sortHeight, setSortHeight] = useState(0);
  const canSort = Boolean(onSort && sort);
  useEffect(() => {
    const node = sortRef.current;
    if (!node) {
      setSortHeight(0);
      return undefined;
    }
    const update = () => setSortHeight(node.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [canSort, columns.length]);

  const dates = rows.flatMap((row) => [parseDay(row.start), parseDay(row.end)]).filter(Boolean);
  if (!rows.length) return <p className="muted">Nothing to chart.</p>;
  if (!dates.length) {
    return <p className="muted">These tasks have no planned dates, so there is no timeline to draw.</p>;
  }
  const min = dates.reduce((best, date) => (dayNumber(date) < dayNumber(best) ? date : best));
  const max = dates.reduce((best, date) => (dayNumber(date) > dayNumber(best) ? date : best));
  const scale = buildScale(min, max);
  const origin = dayNumber(min);
  const todayDate = parseDay(today);
  const todayLeft = todayDate && dayNumber(todayDate) >= origin && dayNumber(todayDate) <= origin + scale.span - 1
    ? ((dayNumber(todayDate) - origin + 0.5) / scale.span) * 100
    : null;
  const track = Math.max(scale.span * scale.dayWidth, 520);
  const collapsedSet = collapsed instanceof Set ? collapsed : new Set(collapsed || []);
  return (
    <div className="gantt" style={{ "--gantt-track": `${track}px`, "--gantt-sort-h": `${sortHeight}px` }}>
      {canSort && columns.length ? (
        <div className="gantt-sort" ref={sortRef}>
          {columns.map((column) => (
            <SortButton key={column.key} label={column.label} column={column.key} sort={sort} onSort={onSort} />
          ))}
        </div>
      ) : null}
      <div className="gantt-layout">
        <div className={`gantt-corner${canSort ? " sortable" : ""}`} onClick={canSort ? () => onSort("name") : undefined}>
          {canSort ? <SortButton label="Task" column="name" sort={sort} onSort={onSort} /> : "Task"}
        </div>
        <div
          className={`gantt-scale${canSort ? " sortable" : ""}`}
          onClick={canSort ? () => onSort(timelineSortKey) : undefined}
          title={canSort ? "Sort by start date" : undefined}
        >
          {canSort ? (
            <SortButton
              label="Timeline"
              column={timelineSortKey}
              sort={sort}
              onSort={onSort}
            />
          ) : null}
          {scale.ticks.map((tick, index) => (
            <span key={`${tick.label}-${index}`} style={{ flex: tick.days }}>{tick.label}</span>
          ))}
          {todayLeft != null ? <i className="gantt-today-mark" style={{ left: `${todayLeft}%` }} title="Today" /> : null}
        </div>
        {rows.map((row) => {
          const bar = barFor(row, origin, scale.span);
          const tone = statusClass(row.status);
          return (
            <div className="gantt-row" key={row.id}>
              <div className={`gantt-name ${assignmentClass(row.assignment) || ""}`} style={{ paddingLeft: 10 + Math.min(row.depth || 0, 6) * 16 }}>
                {onCollapse && row.hasChildren ? (
                  <button
                    type="button"
                    className="tree-toggle-btn"
                    aria-expanded={!collapsedSet.has(row.id)}
                    aria-label={collapsedSet.has(row.id) ? `Expand ${row.name}` : `Collapse ${row.name}`}
                    onClick={() => onCollapse(row.id)}
                  >
                    {collapsedSet.has(row.id) ? "▸" : "▾"}
                  </button>
                ) : onCollapse ? <span className="tree-toggle-spacer" /> : null}
                {onToggle ? (
                  <input
                    type="checkbox"
                    checked={selected.includes(row.id)}
                    onChange={() => onToggle(row.id)}
                    aria-label={`Select ${row.name}`}
                  />
                ) : null}
                {onOpen ? (
                  <button type="button" className="linkish" onClick={() => onOpen(row.id)}>{row.name}</button>
                ) : <span>{row.name}</span>}
              </div>
              <div className="gantt-track">
                {todayLeft != null ? <i className="gantt-today" style={{ left: `${todayLeft}%` }} /> : null}
                {bar ? (
                  <GanttBar
                    row={row}
                    bar={bar}
                    tone={tone}
                    origin={origin}
                    span={scale.span}
                    editable={Boolean(onDatesChange)}
                    onOpen={onOpen}
                    onDatesChange={onDatesChange}
                  />
                ) : <span className="gantt-empty">No dates</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GanttBar({ row, bar, tone, origin, span, editable, onOpen, onDatesChange }) {
  const dragRef = useRef(null);
  const [draft, setDraft] = useState(null);
  const start = draft?.start || row.start;
  const end = draft?.end || row.end;
  const shown = barFor({ start, end }, origin, span) || bar;

  useEffect(() => () => stopDrag(), []);

  function stopDrag() {
    const drag = dragRef.current;
    if (!drag) return;
    window.removeEventListener("pointermove", drag.move);
    window.removeEventListener("pointerup", drag.stop);
    window.removeEventListener("pointercancel", drag.stop);
    dragRef.current = null;
  }

  function beginDrag(mode, event) {
    if (!editable) return;
    const range = rangeOf({ start: row.start, end: row.end });
    const track = event.currentTarget.closest(".gantt-track");
    if (!range || !track) return;
    event.preventDefault();
    event.stopPropagation();
    stopDrag();
    const originX = event.clientX;
    let moved = false;
    let next = { start: isoFromDayNumber(range.startDay), end: isoFromDayNumber(range.endDay) };

    function apply(clientX) {
      if (Math.abs(clientX - originX) > 3) moved = true;
      if (mode === "move") {
        const delta = Math.round((clientX - originX) / (track.getBoundingClientRect().width / span));
        next = {
          start: isoFromDayNumber(range.startDay + delta),
          end: isoFromDayNumber(range.endDay + delta),
        };
      } else if (mode === "start") {
        const startDay = Math.min(dayFromPointer(clientX, track, origin, span), range.endDay);
        next = { start: isoFromDayNumber(startDay), end: isoFromDayNumber(range.endDay) };
      } else {
        const endDay = Math.max(dayFromPointer(clientX, track, origin, span), range.startDay);
        next = { start: isoFromDayNumber(range.startDay), end: isoFromDayNumber(endDay) };
      }
      setDraft(next);
    }

    function move(moveEvent) {
      apply(moveEvent.clientX);
    }

    function stop(stopEvent) {
      apply(stopEvent.clientX);
      stopDrag();
      const changed = next.start !== (row.start || "") || next.end !== (row.end || "");
      setDraft(null);
      if (moved && changed) onDatesChange(row.id, next);
      else if (!moved) onOpen?.(row.id);
    }

    dragRef.current = { move, stop };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    setDraft(next);
  }

  return (
    <button
      type="button"
      className={`gantt-bar ${tone}${editable ? " editable" : ""}${draft ? " dragging" : ""}`}
      style={{ left: `${shown.left}%`, width: `${shown.width}%` }}
      title={`${row.name}: ${fmt(start) || "No start"} – ${fmt(end) || "No end"}${row.status ? ` · ${row.status}` : ""}`}
      onClick={editable ? undefined : () => onOpen?.(row.id)}
      onPointerDown={editable ? (event) => beginDrag("move", event) : undefined}
    >
      {editable ? (
        <i
          className="gantt-bar-handle start"
          onPointerDown={(event) => beginDrag("start", event)}
        />
      ) : null}
      <span>{fmt(start)} – {fmt(end)}</span>
      {editable ? (
        <i
          className="gantt-bar-handle end"
          onPointerDown={(event) => beginDrag("end", event)}
        />
      ) : null}
    </button>
  );
}

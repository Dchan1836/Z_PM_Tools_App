import { Children, cloneElement, useEffect, useRef, useState } from "react";

export function Sheet({ children, className = "", style }) {
  const tableRef = useRef(null);
  const widthsRef = useRef(null);
  const dragRef = useRef(null);
  const [widths, setWidths] = useState(null);

  function commit(next) {
    widthsRef.current = next;
    setWidths(next);
  }

  function stopDrag() {
    const drag = dragRef.current;
    if (!drag) return;
    window.removeEventListener("pointermove", drag.move);
    window.removeEventListener("pointerup", drag.stop);
    dragRef.current = null;
  }

  useEffect(() => stopDrag, []);

  function onResizeStart(colIndex, event) {
    const table = tableRef.current;
    if (!table) return;
    stopDrag();
    const count = columnCount(table);
    const base = widthsRef.current?.length === count ? widthsRef.current : measureColumns(table);
    const startX = event.clientX;
    const startW = base[colIndex] || 80;
    function move(moveEvent) {
      const next = base.slice();
      next[colIndex] = Math.max(56, Math.round(startW + moveEvent.clientX - startX));
      commit(next);
    }
    function stop() {
      stopDrag();
    }
    dragRef.current = { move, stop };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    commit(base);
  }

  const content = Children.map(children, (child) => {
    if (!child || child.type !== "thead") return child;
    return cloneElement(child, { children: resizeHeaders(child.props.children, onResizeStart) });
  });
  const total = widths ? widths.reduce((sum, width) => sum + width, 0) : 0;

  return (
    <table
      ref={tableRef}
      className={`sheet${widths ? " sized" : ""}${className ? ` ${className}` : ""}`}
      style={widths ? { ...style, width: total } : style}
    >
      {widths ? (
        <colgroup>
          {widths.map((width, index) => <col key={index} style={{ width }} />)}
        </colgroup>
      ) : null}
      {content}
    </table>
  );
}

function resizeHeaders(theadChildren, onResizeStart) {
  const rows = Children.toArray(theadChildren);
  const occupied = [];
  return rows.map((row, rowIndex) => {
    const cells = Children.toArray(row.props?.children);
    let column = 0;
    occupied[rowIndex] = occupied[rowIndex] || [];
    const nextCells = cells.map((cell) => {
      if (!cell || cell.type !== "th") return cell;
      while (occupied[rowIndex][column]) column += 1;
      const colspan = Number(cell.props.colSpan || 1);
      const rowspan = Number(cell.props.rowSpan || 1);
      const colEnd = column + colspan - 1;
      for (let rr = 0; rr < rowspan; rr += 1) {
        occupied[rowIndex + rr] = occupied[rowIndex + rr] || [];
        for (let cc = 0; cc < colspan; cc += 1) occupied[rowIndex + rr][column + cc] = true;
      }
      column += colspan;
      const sortable = containsSortButton(cell.props.children);
      return cloneElement(cell, {
        className: [cell.props.className, sortable ? "sortable" : ""].filter(Boolean).join(" ") || undefined,
        onClick: sortable
          ? (event) => {
              cell.props.onClick?.(event);
              if (event.defaultPrevented) return;
              if (event.target.closest(".col-resize, .sort-btn")) return;
              event.currentTarget.querySelector(".sort-btn")?.click();
            }
          : cell.props.onClick,
        children: (
          <>
            {cell.props.children}
            <button
              type="button"
              className="col-resize"
              data-col={colEnd}
              aria-label="Resize column"
              title="Drag to resize"
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onResizeStart(colEnd, event);
              }}
              onClick={(event) => event.stopPropagation()}
            />
          </>
        ),
      });
    });
    return cloneElement(row, { children: nextCells });
  });
}

function containsSortButton(node) {
  if (node == null || typeof node === "boolean") return false;
  if (Array.isArray(node)) return node.some(containsSortButton);
  if (node.type === SortButton) return true;
  return containsSortButton(node.props?.children);
}

function columnCount(table) {
  let count = 0;
  const occupied = [];
  [...table.tHead.rows].forEach((row, rowIndex) => {
    let column = 0;
    occupied[rowIndex] = occupied[rowIndex] || [];
    [...row.cells].forEach((cell) => {
      while (occupied[rowIndex][column]) column += 1;
      const colspan = cell.colSpan || 1;
      const rowspan = cell.rowSpan || 1;
      for (let rr = 0; rr < rowspan; rr += 1) {
        occupied[rowIndex + rr] = occupied[rowIndex + rr] || [];
        for (let cc = 0; cc < colspan; cc += 1) occupied[rowIndex + rr][column + cc] = true;
      }
      count = Math.max(count, column + colspan);
      column += colspan;
    });
  });
  return count;
}

function measureColumns(table) {
  const count = columnCount(table);
  const widths = Array(count).fill(0);
  const occupied = [];
  [...table.tHead.rows].forEach((row, rowIndex) => {
    let column = 0;
    occupied[rowIndex] = occupied[rowIndex] || [];
    [...row.cells].forEach((cell) => {
      while (occupied[rowIndex][column]) column += 1;
      const colspan = cell.colSpan || 1;
      const rowspan = cell.rowSpan || 1;
      if (colspan === 1) widths[column] = cell.getBoundingClientRect().width;
      for (let rr = 0; rr < rowspan; rr += 1) {
        occupied[rowIndex + rr] = occupied[rowIndex + rr] || [];
        for (let cc = 0; cc < colspan; cc += 1) occupied[rowIndex + rr][column + cc] = true;
      }
      column += colspan;
    });
  });
  const body = table.tBodies[0];
  if (body) {
    for (const row of body.rows) {
      let column = 0;
      for (const cell of row.cells) {
        const colspan = cell.colSpan || 1;
        if (colspan === 1 && !widths[column]) widths[column] = cell.getBoundingClientRect().width;
        column += colspan;
      }
    }
  }
  return widths.map((width) => Math.max(56, Math.round(width || 80)));
}

export function Panel({ title, children, actions, className = "", bare = false }) {
  const [open, setOpen] = useState(true);
  const Tag = bare ? "section" : "article";
  return (
    <Tag className={`${bare ? "panel-bare" : "card"} panel ${open ? "open" : "shut"} ${className}`.trim()}>
      <div className="panel-head">
        <button type="button" className="panel-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <span className="panel-mark" aria-hidden="true">{open ? "▾" : "▸"}</span>
          {title}
        </button>
        {open && actions ? <div className="panel-actions">{actions}</div> : null}
      </div>
      <div className="panel-body" hidden={!open}>{children}</div>
    </Tag>
  );
}

export function Modal({ title, onClose, children, wide, className = "" }) {
  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className={`modal${className ? ` ${className}` : ""}`} style={wide ? { width: "min(1100px, 100%)" } : undefined} onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="btn ghost" onClick={onClose}>Close</button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function Banner({ error, notice }) {
  return (
    <>
      {error ? <div className="banner error">{error}</div> : null}
      {notice ? <div className="banner ok">{notice}</div> : null}
    </>
  );
}

const RANK = {
  "before today": 0,
  "next 30 days": 1,
  "from 30 to 60 days": 2,
  "from 60 to 90 days": 3,
  "beyond 90 days": 4,
  low: 1,
  medium: 2,
  high: 3,
};

function normalizeSort(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value == null) return "";
  const text = String(value).trim();
  if (!text || text === "—") return "";
  const ranked = RANK[text.toLowerCase()];
  if (ranked != null) return ranked;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  if (/^-?\d+(\.\d+)?%?$/.test(text)) return Number(text.replace("%", ""));
  return text;
}

export function sortRows(rows, key, dir, valueOf = (row, column) => row[column]) {
  if (!key) return rows;
  const sign = dir < 0 ? -1 : 1;
  return [...rows].sort((left, right) => {
    const a = normalizeSort(valueOf(left, key));
    const b = normalizeSort(valueOf(right, key));
    if (a === "" || b === "") {
      if (a === "" && b === "") return 0;
      return a === "" ? 1 : -1;
    }
    const result = typeof a === "number" && typeof b === "number"
      ? a - b
      : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
    return result * sign;
  });
}

export function useSort(initialKey = "") {
  const [sort, setSort] = useState({ key: initialKey, dir: 1 });
  function toggle(key) {
    setSort((current) => (current.key === key ? { key, dir: current.dir * -1 } : { key, dir: 1 }));
  }
  function ordered(rows, valueOf) {
    return sortRows(rows, sort.key, sort.dir, valueOf);
  }
  return { sort, toggle, ordered };
}

export function SortButton({ label, column, sort, onSort }) {
  const active = sort.key === column;
  return (
    <button
      type="button"
      className={`sort-btn${active ? " on" : ""}`}
      aria-sort={active ? (sort.dir < 0 ? "descending" : "ascending") : "none"}
      onClick={(event) => {
        event.stopPropagation();
        onSort(column);
      }}
    >
      {label}
      {active ? <span aria-hidden="true">{sort.dir < 0 ? " ▼" : " ▲"}</span> : null}
    </button>
  );
}

export function PeopleSelect({ users, value, onChange, allowEmpty = true, disabled = false }) {
  return (
    <select value={value || ""} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
      {allowEmpty ? <option value="">Unassigned</option> : null}
      {users.map((user) => (
        <option key={user.id} value={user.id}>
          {user.firstName} {user.lastName}
        </option>
      ))}
    </select>
  );
}

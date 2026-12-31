import { useMemo, useState } from "react";
import { fmt, siteLabel, systemsOf } from "../format.js";
import { Modal } from "../components/ui.jsx";
import MasterPlanBoard from "../components/MasterPlanBoard.jsx";
import { useFocusTaskId, useProject, useRun } from "../store/hooks.js";

export default function Master() {
  const state = useProject();
  const run = useRun();
  const focusTaskId = useFocusTaskId();
  const [viewOpen, setViewOpen] = useState(false);
  const [activeView, setActiveView] = useState(null);

  const tasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (activeView && !matchView(task, activeView.filters)) return false;
      return true;
    });
  }, [state.tasks, activeView]);

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Master Project</h1>
          <p>Project schedule tracking — 30/60/90 — forward focused. Revised {fmt(state.project.revisedAt)}.</p>
        </div>
        <div className="toolbar">
          <button className="btn" onClick={() => setViewOpen(true)}>View</button>
          {activeView ? <span className="tag">{activeView.name}</span> : null}
          {activeView ? <button className="btn ghost small" onClick={() => setActiveView(null)}>Clear view</button> : null}
        </div>
      </div>
      <MasterPlanBoard key={activeView?.id || activeView?.name || "all"} tasks={tasks} initialTaskId={focusTaskId} />
      {viewOpen ? (
        <ViewEditor
          state={state}
          current={activeView}
          onClose={() => setViewOpen(false)}
          onApply={(view) => { setActiveView(view); setViewOpen(false); }}
          run={run}
        />
      ) : null}
    </section>
  );
}

function matchView(task, filters) {
  const hit = (list, value) => !list?.length || list.includes(value);
  return hit(filters.waves, task.waveId)
    && hit(filters.visns, task.visnId)
    && hit(filters.sites, task.siteId)
    && hit(filters.areas, task.area)
    && hit(filters.specialties, task.specialty)
    && hit(filters.owners, task.ownerId);
}

function ViewEditor({ state, current, onClose, onApply, run }) {
  const [name, setName] = useState(current?.name || "");
  const [filters, setFilters] = useState(current?.filters || { waves: [], visns: [], sites: [], areas: [], specialties: [], owners: [] });
  const areas = [...new Set(state.tasks.map((task) => task.area).filter(Boolean))].sort();
  const specialties = [...new Set(state.tasks.map((task) => task.specialty).filter(Boolean))].sort();

  function toggle(key, id) {
    const list = new Set(filters[key] || []);
    if (list.has(id)) list.delete(id);
    else list.add(id);
    setFilters({ ...filters, [key]: [...list] });
  }

  function toggleSites(ids) {
    const list = new Set(filters.sites || []);
    const allOn = ids.every((id) => list.has(id));
    for (const id of ids) {
      if (allOn) list.delete(id);
      else list.add(id);
    }
    setFilters({ ...filters, sites: [...list] });
  }

  async function save(apply) {
    const result = await run({ type: "saveView", id: current?.id, name: name || "Saved view", filters });
    if (!result?.state) return;
    const saved = result.state.views.find((view) => view.name === (name || "Saved view"));
    if (apply && saved) onApply(saved);
    else onClose();
  }

  return (
    <Modal title="View" onClose={onClose} wide>
      <p className="muted">Wave contains VISNs. Each VISN contains healthcare systems, then facilities. You can also slice by area, specialty, or owner.</p>
      <label className="field" style={{ margin: "10px 0" }}>View name
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="VA Albany technical" />
      </label>
      <div className="tree">
        {state.org.waves.map((wave) => (
          <details key={wave.id} open>
            <summary>
              <label><input type="checkbox" checked={filters.waves.includes(wave.id)} onChange={() => toggle("waves", wave.id)} /> Wave {wave.name}</label>
            </summary>
            {wave.visns.map((visn) => (
              <details key={visn.id}>
                <summary>
                  <label><input type="checkbox" checked={filters.visns.includes(visn.id)} onChange={() => toggle("visns", visn.id)} /> VISN {visn.name}</label>
                </summary>
                {systemsOf(visn).map((system) => (
                  <details key={system.key}>
                    <summary>
                      <label>
                        <input
                          type="checkbox"
                          checked={system.sites.every((site) => filters.sites.includes(site.id))}
                          onChange={() => toggleSites(system.sites.map((site) => site.id))}
                        />
                        {system.key}{system.hsa ? ` · HSA ${system.hsa}` : ""}
                      </label>
                    </summary>
                    {system.sites.map((site) => (
                      <label key={site.id} style={{ marginLeft: 18 }}>
                        <input type="checkbox" checked={filters.sites.includes(site.id)} onChange={() => toggle("sites", site.id)} /> {siteLabel(site)}
                      </label>
                    ))}
                  </details>
                ))}
              </details>
            ))}
          </details>
        ))}
        <details open>
          <summary>Area</summary>
          {areas.map((area) => (
            <label key={area}><input type="checkbox" checked={filters.areas.includes(area)} onChange={() => toggle("areas", area)} /> {area}</label>
          ))}
        </details>
        <details>
          <summary>Specialty</summary>
          {specialties.map((specialty) => (
            <label key={specialty}><input type="checkbox" checked={filters.specialties.includes(specialty)} onChange={() => toggle("specialties", specialty)} /> {specialty}</label>
          ))}
        </details>
        <details>
          <summary>Task owner</summary>
          {state.users.map((user) => (
            <label key={user.id}>
              <input type="checkbox" checked={filters.owners.includes(user.id)} onChange={() => toggle("owners", user.id)} />
              {user.firstName} {user.lastName}
            </label>
          ))}
        </details>
      </div>
      {state.views.length ? (
        <div className="toolbar" style={{ marginTop: 10 }}>
          <span className="muted">Saved</span>
          {state.views.map((view) => (
            <button key={view.id} className="btn ghost small" onClick={() => onApply(view)}>{view.name}</button>
          ))}
        </div>
      ) : null}
      <div className="toolbar" style={{ marginTop: 12 }}>
        <button className="btn navy" onClick={() => save(true)}>Save view</button>
        <button className="btn" onClick={() => onApply({ name: name || "Unsaved view", filters })}>Apply without saving</button>
        {current?.id ? <button className="btn danger" onClick={async () => { await run({ type: "deleteView", id: current.id }); onClose(); }}>Delete</button> : null}
      </div>
    </Modal>
  );
}

import { ArrowLeft, Building2, DoorOpen, MapPin, Plus, Search } from "lucide-react";
import { useState } from "react";
import { money, pretty, type Row } from "./api";
import { Pager } from "./Daily";
import { statuses } from "./Editor";
import Knowledge from "./Knowledge";
import Transfer from "./Transfer";
import { useList } from "./useList";

export default function Properties({
  projects,
  admin,
  revision,
  reload,
  onEditProject,
  onAddProject,
  onEditUnit,
  onAddUnit,
}: {
  projects: Row[];
  admin: boolean;
  revision: number;
  reload: () => void;
  onEditProject: (row: Row) => void;
  onAddProject: () => void;
  onEditUnit: (row: Row) => void;
  onAddUnit: () => void;
}) {
  const [tab, setTab] = useState<"projects" | "units">("projects");
  const [selected, setSelected] = useState<Row>();
  const [q, setQ] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [index, setIndex] = useState(0);

  const unitFilters = {
    q,
    state: statusFilter,
    project: projectFilter || null,
    offset: index,
    limit: 12,
  };
  const projResult = useList(
    tab === "projects" && !selected ? "work/browse/projects" : "",
    { q, offset: 0, limit: 50 },
    revision,
  );
  const unitResult = useList(
    tab === "units" || selected ? "work/browse/units" : "",
    selected ? { project: selected.id, offset: 0, limit: 50 } : unitFilters,
    revision,
  );

  if (selected) {
    const units = unitResult.result?.items ?? [];
    return (
      <div className="flex flex-col gap-5">
        <div className="ep-page-head">
          <div className="flex items-start gap-3">
            <button
              className="ep-btn-secondary"
              onClick={() => setSelected(undefined)}
            >
              <ArrowLeft size={15} /> All properties
            </button>
            <div>
              <h1>{selected.name}</h1>
              <p className="flex items-center gap-1">
                <MapPin size={14} /> {selected.location || "Location pending"}
              </p>
            </div>
          </div>
          {admin && (
            <button onClick={() => onEditProject(selected)}>
              Edit project
            </button>
          )}
        </div>

        <div className="ep-grid-2">
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>Overview</h2>
            </div>
            <p className="text-sm text-slate-700 m-0">
              {selected.description || "No description provided yet."}
            </p>
          </section>
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>Amenities</h2>
            </div>
            <p className="text-sm text-slate-700 m-0">
              {selected.amenities || "No amenities listed yet."}
            </p>
          </section>
        </div>

        <section className="ep-card ep-card-pad">
          <div className="ep-card-head">
            <h2>Configurations, pricing & availability</h2>
            <span className="ep-chip demo">Demo pricing & inventory</span>
          </div>
          {units.length === 0 ? (
            <p className="text-sm text-slate-500 m-0">
              No units recorded for this project yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table aria-label="Project units">
                <thead>
                  <tr>
                    <th>Unit</th>
                    <th>Type</th>
                    <th>Configuration</th>
                    <th>Area</th>
                    <th>Price</th>
                    <th>Availability</th>
                    {admin && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {units.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>
                          {u.building}-{u.number}
                        </strong>
                      </td>
                      <td>{pretty(u.kind)}</td>
                      <td>{u.configuration}</td>
                      <td>{u.area_sqft} sq ft</td>
                      <td>{money(u.price_inr)}</td>
                      <td>
                        <span className={"badge " + u.status}>
                          {pretty(u.status)}
                        </span>
                      </td>
                      {admin && (
                        <td>
                          <button
                            className="quiet"
                            onClick={() => onEditUnit(u)}
                          >
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ep-card ep-card-pad">
          <div className="ep-card-head">
            <h2>Documents & brochures · Ask about a property</h2>
          </div>
          <Knowledge project={selected} admin={admin} />
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="ep-page-head">
        <div>
          <h1>Properties</h1>
          <p>
            Browse projects, check demo pricing and availability, and ask
            questions from uploaded brochures.
          </p>
        </div>
        <div className="ep-actions">
          {tab === "units" && admin && (
            <Transfer page="units" filters={unitFilters} reload={reload} />
          )}
          {admin && (
            <button onClick={tab === "projects" ? onAddProject : onAddUnit}>
              <Plus size={16} />
              Add {tab === "projects" ? "project" : "unit"}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="ep-tabs" role="tablist" aria-label="Property views">
          <button
            role="tab"
            aria-selected={tab === "projects"}
            onClick={() => {
              setTab("projects");
              setQ("");
              setIndex(0);
            }}
          >
            <Building2 size={15} /> Projects
          </button>
          <button
            role="tab"
            aria-selected={tab === "units"}
            onClick={() => {
              setTab("units");
              setQ("");
              setIndex(0);
            }}
          >
            <DoorOpen size={15} /> Units & availability
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            <Search size={15} className="text-slate-400" />
            <input
              type="search"
              aria-label="Search properties"
              placeholder={
                tab === "projects" ? "Search projects…" : "Search units…"
              }
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setIndex(0);
              }}
              className="border-0 outline-none text-sm bg-transparent p-0"
            />
          </label>
          {tab === "units" && (
            <>
              <select
                aria-label="Filter project"
                value={projectFilter}
                onChange={(e) => {
                  setProjectFilter(e.target.value);
                  setIndex(0);
                }}
              >
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter availability"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setIndex(0);
                }}
              >
                <option value="">All statuses</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {pretty(s)}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {tab === "projects" ? (
        <div className="ep-grid-3">
          {(projResult.result?.items ?? []).map((p) => (
            <article key={p.id} className="ep-property-card">
              <div className="flex items-start justify-between gap-2">
                <div className="ep-property-icon">
                  <Building2 size={20} />
                </div>
                <span className="ep-chip demo">Demo data</span>
              </div>
              <div>
                <h2 className="text-base font-semibold m-0">{p.name}</h2>
                <p className="ep-property-meta mt-1 m-0">
                  <MapPin size={13} /> {p.location || "—"}
                </p>
              </div>
              <p className="text-sm text-slate-600 m-0 line-clamp-2">
                {p.description || p.amenities || "Project details available."}
              </p>
              <div className="mt-auto pt-2 flex items-center gap-2">
                <button
                  className="ep-btn-secondary flex-1"
                  onClick={() => setSelected(p)}
                >
                  View details & brochures
                </button>
              </div>
            </article>
          ))}
          {projResult.result && projResult.result.items.length === 0 && (
            <div className="ep-card ep-empty col-span-full">
              <h3>No matching projects</h3>
              <p>Try clearing your search or add a new project.</p>
            </div>
          )}
        </div>
      ) : (
        <section className="ep-card">
          <div className="overflow-x-auto">
            <table aria-label="Units">
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Project</th>
                  <th>Configuration</th>
                  <th>Area</th>
                  <th>Price</th>
                  <th>Availability</th>
                  {admin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {(unitResult.result?.items ?? []).map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>
                        {u.building}-{u.number}
                      </strong>
                    </td>
                    <td>
                      {projects.find((p) => p.id === u.project_id)?.name ?? "—"}
                    </td>
                    <td>{u.configuration}</td>
                    <td>{u.area_sqft} sq ft</td>
                    <td>{money(u.price_inr)}</td>
                    <td>
                      <span className={"badge " + u.status}>
                        {pretty(u.status)}
                      </span>
                    </td>
                    {admin && (
                      <td>
                        <button
                          className="quiet"
                          onClick={() => onEditUnit(u)}
                        >
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {unitResult.result && unitResult.result.total === 0 && (
            <div className="ep-empty">
              <h3>No matching units</h3>
              <p>Adjust your filters to see more units.</p>
            </div>
          )}
          {unitResult.result && (
            <Pager
              total={unitResult.result.total}
              index={index}
              setIndex={setIndex}
              size={12}
            />
          )}
        </section>
      )}
    </div>
  );
}

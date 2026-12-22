import {
  ArrowLeft,
  ArrowRight,
  Building2,
  DoorOpen,
  MapPin,
  Plus,
  Search,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, money, pretty, type Row } from "./api";
import { Pager } from "./Daily";
import { statuses } from "./Editor";
import Knowledge from "./Knowledge";
import Transfer from "./Transfer";
import { useList } from "./useList";

type ProjectSummary = {
  total: number;
  available: number;
  minPrice: number | null;
  configs: string[];
  kinds: string[];
};

const palettes = [
  { bg: "#1c3d38", mid: "#2f655c", light: "#a8d3c9" },
  { bg: "#27374d", mid: "#3f5878", light: "#b9cde4" },
  { bg: "#4a3830", mid: "#73584b", light: "#dfc7ba" },
  { bg: "#2f3548", mid: "#4d5675", light: "#c7cee6" },
];

function ArchitecturalCover({ name, location, index }: { name: string; location: string; index: number }) {
  const pal = palettes[index % palettes.length];
  return (
    <div className="ep-property-cover" style={{ background: pal.bg }}>
      <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="180" fill={pal.bg} />
        <path d="M0 180V92l68-30 68 30v88Z" fill={pal.mid} opacity="0.65" />
        <path d="M118 180V44l78-26 78 26v136Z" fill={pal.mid} />
        <path d="M254 180V76l72-24 74 24v104Z" fill={pal.mid} opacity="0.8" />
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2].map((c) => (
            <rect
              key={`${r}-${c}`}
              x={142 + c * 38}
              y={66 + r * 26}
              width="22"
              height="14"
              rx="1.5"
              fill={pal.light}
              opacity={(r + c) % 3 === 0 ? 0.55 : 0.25}
            />
          )),
        )}
        <rect y="128" width="400" height="52" fill={pal.bg} opacity="0.55" />
      </svg>
      <span className="ep-property-cover-label">{location || name}</span>
    </div>
  );
}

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
  const [summaries, setSummaries] = useState<Record<string, ProjectSummary>>({});

  // Compute real per-project inventory metrics from the backend (never invented)
  useEffect(() => {
    let stale = false;
    api<{ items: Row[] }>("work/browse/units", { offset: 0, limit: 100 })
      .then((res) => {
        if (stale) return;
        const map: Record<string, ProjectSummary> = {};
        for (const u of res.items ?? []) {
          const pid = String(u.project_id ?? "");
          if (!pid) continue;
          const entry = (map[pid] ??= {
            total: 0,
            available: 0,
            minPrice: null,
            configs: [],
            kinds: [],
          });
          entry.total += 1;
          if (u.status === "available") entry.available += 1;
          const price = Number(u.price_inr);
          if (price > 0 && (entry.minPrice === null || price < entry.minPrice)) {
            entry.minPrice = price;
          }
          if (u.configuration && !entry.configs.includes(u.configuration)) {
            entry.configs.push(u.configuration);
          }
          if (u.kind && !entry.kinds.includes(u.kind)) {
            entry.kinds.push(u.kind);
          }
        }
        setSummaries(map);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [revision]);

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
            <p className="text-sm text-stone-700 m-0">
              {selected.description || "No description provided yet."}
            </p>
          </section>
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>Amenities</h2>
            </div>
            <p className="text-sm text-stone-700 m-0">
              {selected.amenities || "No amenities listed yet."}
            </p>
          </section>
        </div>

        <section className="ep-card">
          <div className="ep-card-head px-5 pt-4 pb-3 border-b border-stone-200/80 mb-0">
            <h2>Configurations, pricing & availability</h2>
          </div>
          {units.length === 0 ? (
            <div className="ep-empty">
              <h3>No units recorded</h3>
              <p>Add units to track pricing and live availability.</p>
            </div>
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
                            className="ux-link-btn"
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
            Browse projects, check pricing and availability, and view brochures.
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

      {/* Single aligned toolbar */}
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
          <label className="flex items-center gap-2 bg-white border border-stone-200 rounded-lg px-3 py-1.5 min-w-[220px]">
            <Search size={15} className="text-stone-400" />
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
              className="ep-search-input"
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
          {(projResult.result?.items ?? []).map((p, idx) => {
            const sum = summaries[p.id];
            return (
              <article key={p.id} className="ep-property-card">
                <ArchitecturalCover
                  name={p.name}
                  location={p.location}
                  index={idx}
                />
                <div className="ep-property-body">
                  <div>
                    <h2 className="text-lg font-semibold m-0 text-stone-900">
                      {p.name}
                    </h2>
                    <p className="ep-property-meta mt-1 m-0">
                      <MapPin size={13} /> {p.location || "Location pending"}
                    </p>
                  </div>

                  {sum ? (
                    <dl className="ep-property-stats">
                      <div>
                        <dt>Category</dt>
                        <dd>
                          {sum.kinds.map((k) => pretty(k)).join(", ") || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt>Availability</dt>
                        <dd>
                          {sum.available} of {sum.total} available
                        </dd>
                      </div>
                      <div>
                        <dt>Configurations</dt>
                        <dd>{sum.configs.slice(0, 3).join(", ") || "—"}</dd>
                      </div>
                      <div>
                        <dt>Starting from</dt>
                        <dd>
                          {sum.minPrice ? money(String(sum.minPrice)) : "—"}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="text-sm text-stone-600 m-0">
                      {p.description || p.amenities || "Project details available."}
                    </p>
                  )}

                  <div className="mt-auto pt-1">
                    <button
                      className="ep-btn-secondary w-full"
                      onClick={() => setSelected(p)}
                    >
                      View project <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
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
                  <th>Type</th>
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
                          className="ux-link-btn"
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

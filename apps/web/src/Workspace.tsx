import Team from "./Team";
import Dashboard from "./Dashboard";
import { ChartColumn } from "lucide-react";
import Knowledge from "./Knowledge";
import Transfer from "./Transfer";
import { useState, useEffect } from "react";
import {
  Users,
  Building,
  DoorOpen,
  LogOut,
  Plus,
  Phone,
  Pencil,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { api, all, pretty, date, money, type Profile, type Row } from "./api";
import { Brand } from "./main";
import Editor, { stages, statuses } from "./Editor";

const pages = { leads: Users, projects: Building, units: DoorOpen };
const columns = {
  leads: ["name", "stage", "project", "budget", "next_followup"],
  projects: ["name", "location", "amenities", "description"],
  units: ["unit", "project", "configuration", "area", "price", "status"],
};
type Page = keyof typeof pages;
export default function Workspace({
  user,
  exit,
}: {
  user: Profile;
  exit: () => void;
}) {
  const [page, setPage] = useState<Page>("leads");
  const [data, setData] = useState<Record<string, Row[]>>();
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const [sort, setSort] = useState("");
  const [edit, setEdit] = useState<{ page: string; row: Row }>();
  const [selected, setSelected] = useState("");
  const [overview, setOverview] = useState(false);
  const admin = user.role === "admin";
  async function reload() {
    setError("");
    setData(undefined);
    try {
      const [leads, projects, units, owners] = await Promise.all([
        all("leads"),
        api<Row[]>("projects"),
        all("units"),
        admin ? api<Row[]>("users") : [],
      ]);
      setData({ leads, projects, units, owners });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  useEffect(() => {
    void reload();
  }, []);
  function cell(row: Row, key: string) {
    switch (key) {
      case "unit":
        return row.building + "-" + row.number;
      case "project":
        return data?.projects.find((p) => p.id === row.project_id)?.name ?? "—";
      case "budget":
        return money(row.budget_inr);
      case "price":
        return money(row.price_inr);
      case "area":
        return row.area_sqft + " sq ft";
      case "next_followup":
        return date(row.next_followup);
      case "status":
      case "stage":
        return pretty(row[key]);
      default:
        return row[key] || "—";
    }
  }
  const rows = (data?.[page] ?? []).filter(
    (r) =>
      (!filter || filter === (r.stage || r.status)) &&
      columns[page].some((k) =>
        cell(r, k).toLowerCase().includes(q.trim().toLowerCase()),
      ),
  );
  if (sort) {
    const key = sort.replace("-", "");
    const raw = (r: Row) =>
      String(
        r[
          (
            {
              price: "price_inr",
              budget: "budget_inr",
              area: "area_sqft",
            } as Record<string, string>
          )[key] || key
        ] ?? cell(r, key),
      );
    rows.sort(
      (a, b) =>
        raw(a).localeCompare(raw(b), "en", { numeric: true }) *
        (sort.startsWith("-") ? -1 : 1),
    );
  }
  const writable = admin || page === "leads";
  return (
    <div className="workspace">
      <nav>
        <Brand />
        <button
          aria-current={overview ? "page" : undefined}
          onClick={() => setOverview(true)}
        >
          <ChartColumn size={19} />
          Overview
        </button>
        {Object.entries(pages).map(([name, Icon]) => (
          <button
            key={name}
            aria-current={!overview && page === name ? "page" : undefined}
            onClick={() => {
              setOverview(false);
              setPage(name as Page);
              setIndex(0);
              setFilter("");
              setQ("");
              setSort("");
            }}
          >
            <Icon size={19} />
            {pretty(name)}
          </button>
        ))}
        <button
          className="mt-auto"
          onClick={async () => {
            try {
              await api("logout", {});
              exit();
            } catch {
              setError("Sign out failed. Retry.");
            }
          }}
        >
          <LogOut size={18} />
          Sign out
        </button>
      </nav>
      <main>
        <header>
          {admin && <Team refresh={reload} />}
          <span className="tag">Demo data</span>
          <span>
            {user.username} · {pretty(user.role)}
          </span>
        </header>
        <article>
          {overview && data ? (
            <Dashboard data={data} />
          ) : (
            <>
              <div className="flex justify-between items-center gap-2">
                <div>
                  <p className="eyebrow">SALES WORKSPACE</p>
                  <h1>{pretty(page)}</h1>
                </div>
                {writable && data && (
                  <button onClick={() => setEdit({ page, row: {} })}>
                    <Plus size={17} />
                    Add {page.slice(0, -1)}
                  </button>
                )}
              </div>
              {error && (
                <p role="alert">
                  {error} <button onClick={reload}>Retry</button>
                </p>
              )}
              {!data && !error && <p role="status">Loading…</p>}
              {data && (
                <section className="panel">
                  {page === "projects" && (
                    <>
                      <label className="block m-5">
                        Brochures{" "}
                        <select
                          value={selected}
                          onChange={(e) => setSelected(e.target.value)}
                        >
                          <option value="">Select project</option>
                          {data.projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {data.projects
                        .filter((p) => p.id === selected)
                        .map((p) => (
                          <Knowledge key={p.id} project={p} admin={admin} />
                        ))}
                    </>
                  )}
                  {admin && page !== "projects" && (
                    <Transfer
                      key={page}
                      page={page}
                      rows={rows}
                      reload={reload}
                    />
                  )}
                  <div className="tools">
                    <label>
                      <Search size={16} />
                      <input
                        type="search"
                        aria-label="Search"
                        placeholder={"Search " + page}
                        value={q}
                        onChange={(e) => {
                          setQ(e.target.value);
                          setIndex(0);
                        }}
                      />
                    </label>
                    {page !== "projects" && (
                      <select
                        aria-label="Filter"
                        value={filter}
                        onChange={(e) => {
                          setFilter(e.target.value);
                          setIndex(0);
                        }}
                      >
                        <option value="">
                          All {page === "leads" ? "stages" : "statuses"}
                        </option>
                        {(page === "leads" ? stages : statuses).map((v) => (
                          <option key={v} value={v}>
                            {pretty(v)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table>
                      <thead>
                        <tr>
                          {columns[page].map((k) => (
                            <th key={k}>
                              <button
                                className="quiet"
                                onClick={() =>
                                  setSort(sort === k ? "-" + k : k)
                                }
                              >
                                {pretty(k)}
                                {sort === k
                                  ? " ↑"
                                  : sort === "-" + k
                                    ? " ↓"
                                    : ""}
                              </button>
                            </th>
                          ))}
                          {writable && <th>Actions</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(index, index + 10).map((row) => (
                          <tr key={row.id}>
                            {columns[page].map((k) => (
                              <td key={k}>
                                {["stage", "status"].includes(k) ? (
                                  <span className={"badge " + row[k]}>
                                    {cell(row, k)}
                                  </span>
                                ) : (
                                  cell(row, k)
                                )}
                              </td>
                            ))}
                            {writable && (
                              <td>
                                <div className="flex">
                                  {page === "leads" && (
                                    <button
                                      className="quiet"
                                      aria-label={"Call history " + row.name}
                                      onClick={() =>
                                        setEdit({ page: "calls", row })
                                      }
                                    >
                                      <Phone size={16} />
                                    </button>
                                  )}
                                  <button
                                    className="quiet"
                                    aria-label={
                                      "Edit " + cell(row, columns[page][0])
                                    }
                                    onClick={() => setEdit({ page, row })}
                                  >
                                    <Pencil size={16} />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!rows.length && (
                    <p className="p-8 text-center">No matching {page}</p>
                  )}
                  <footer>
                    {rows.length} results · Page {index / 10 + 1}{" "}
                    <button
                      className="quiet"
                      aria-label="Previous"
                      disabled={!index}
                      onClick={() => setIndex(index - 10)}
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <button
                      className="quiet"
                      aria-label="Next"
                      disabled={index + 10 >= rows.length}
                      onClick={() => setIndex(index + 10)}
                    >
                      <ChevronRight size={18} />
                    </button>
                  </footer>
                </section>
              )}
              {edit && data && (
                <Editor
                  {...edit}
                  owners={data.owners}
                  projects={data.projects}
                  close={() => setEdit(undefined)}
                  saved={() => {
                    setEdit(undefined);
                    setIndex(0);
                    void reload();
                  }}
                />
              )}
            </>
          )}
        </article>
      </main>
    </div>
  );
}

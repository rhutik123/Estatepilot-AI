import {
  BookOpen,
  Bot,
  MessageSquare,
  Receipt,
  ShieldCheck,
  Users,
  Wallet,
  Workflow,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, date, type Row } from "./api";
import Bills from "./Bills";
import Knowledge from "./Knowledge";
import Payroll from "./Payroll";

type Section =
  | "team"
  | "payroll"
  | "bills"
  | "knowledge"
  | "automation"
  | "whatsapp"
  | "ai"
  | "privacy";

export default function Settings({
  projects,
  reload,
}: {
  projects: Row[];
  reload: () => void;
}) {
  const [section, setSection] = useState<Section>("team");
  const [selectedProject, setSelectedProject] = useState(projects[0]?.id ?? "");
  const [accounts, setAccounts] = useState<(Row & { active: boolean })[]>([]);
  const [pairs, setPairs] = useState<{ pair: Row[]; matches: string[] }[]>([]);
  const [archived, setArchived] = useState<Row[]>([]);
  const [audit, setAudit] = useState<Row[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditOffset, setAuditOffset] = useState(0);
  const [privacy, setPrivacy] = useState<{
    expired_sessions: number;
    old_read_notifications: number;
    anonymizable_leads: number;
  }>();
  const [plans, setPlans] = useState<
    { id: string; name: string; enabled: boolean; steps: unknown[] }[]
  >([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingAccess, setEditingAccess] = useState<{
    id: string;
    username: string;
    roles: string[];
    permissions: string[];
    project_ids: string[];
    must_change_password: boolean;
  }>();

  async function loadTeam() {
    setAccounts(await api("accounts"));
    setPairs(await api("duplicates"));
  }

  async function loadPrivacy(offset = auditOffset) {
    setArchived(await api<Row[]>("leads/archived"));
    setPrivacy(await api("privacy/status"));
    const res = await api<{ total: number; items: Row[] }>(
      `audit/search?offset=${offset}&limit=25`,
    );
    setAudit(res.items);
    setAuditTotal(res.total);
  }

  useEffect(() => {
    setError("");
    setMsg("");
    if (section === "team" || section === "payroll")
      void loadTeam().catch((e) => setError(e.message));
    if (section === "privacy")
      void loadPrivacy(0).catch((e) => setError(e.message));
    if (section === "automation")
      void api<
        { id: string; name: string; enabled: boolean; steps: unknown[] }[]
      >("automation/plans")
        .then(setPlans)
        .catch((e) => setError(e.message));
  }, [section]);

  const items: { id: Section; label: string; icon: typeof Users }[] = [
    { id: "team", label: "Users & salespeople", icon: Users },
    { id: "payroll", label: "Payroll", icon: Wallet },
    { id: "bills", label: "Bills & invoices", icon: Receipt },
    { id: "knowledge", label: "Knowledge base", icon: BookOpen },
    { id: "automation", label: "Follow-up automation", icon: Workflow },
    { id: "whatsapp", label: "WhatsApp settings", icon: MessageSquare },
    { id: "ai", label: "AI settings", icon: Bot },
    { id: "privacy", label: "Audit & privacy", icon: ShieldCheck },
  ];

  const activeProject = projects.find((p) => p.id === selectedProject);

  return (
    <div className="flex flex-col gap-5">
      <div className="ep-page-head">
        <div>
          <h1>Settings & administration</h1>
          <p>
            Manage team access, property brochures, automation rules, and
            privacy controls.
          </p>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
      {msg && <p role="status">{msg}</p>}

      <div className="ep-settings-layout">
        <nav className="ep-settings-nav" aria-label="Settings sections">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                aria-current={section === item.id ? "page" : undefined}
                onClick={() => setSection(item.id)}
              >
                <Icon size={16} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col gap-4">
          {section === "payroll" && <Payroll accounts={accounts} />}
          {section === "bills" && <Bills projects={projects} />}
          {section === "team" && (
            <>
              <section className="ep-card ep-card-pad">
                <div className="ep-card-head">
                  <h2>Add salesperson</h2>
                </div>
                <form
                  className="grid gap-3 sm:grid-cols-3 items-end"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    setBusy(true);
                    setError("");
                    setMsg("");
                    try {
                      await api("users", Object.fromEntries(new FormData(form)));
                      form.reset();
                      setMsg("Salesperson account created.");
                      await loadTeam();
                      reload();
                    } catch (err) {
                      setError((err as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <label>
                    Username
                    <input
                      name="username"
                      required
                      minLength={3}
                      maxLength={40}
                      pattern="[a-z][a-z0-9_-]{2,39}"
                      placeholder="e.g. anita_sales"
                    />
                  </label>
                  <label>
                    Initial password (14+ chars)
                    <input
                      type="password"
                      name="password"
                      required
                      minLength={14}
                      autoComplete="new-password"
                    />
                  </label>
                  <button disabled={busy}>Create account</button>
                </form>
              </section>

              <section className="ep-card ep-card-pad">
                <div className="ep-card-head">
                  <h2>Sales accounts</h2>
                </div>
                {accounts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0 text-sm"
                  >
                    <span>
                      <strong>{a.username}</strong>{" "}
                      <span className="ep-chip ml-2">
                        {a.active ? "Active" : "Disabled"}
                      </span>
                    </span>
                    <div className="flex gap-2">
                      <button
                        className="ep-btn-secondary"
                        disabled={busy}
                        onClick={async () => {
                          setError("");
                          try {
                            const info = await api<{
                              id: string;
                              username: string;
                              roles: string[];
                              permissions: string[];
                              project_ids: string[];
                              must_change_password: boolean;
                            }>(`rbac/users/${a.id}`);
                            setEditingAccess(info);
                          } catch (err) {
                            setError((err as Error).message);
                          }
                        }}
                      >
                        Roles & access
                      </button>
                      <button
                        className="ep-btn-secondary"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await api(
                              `accounts/${a.id}/${a.active ? "disable" : "enable"}`,
                              {},
                            );
                            await loadTeam();
                            reload();
                          } catch (err) {
                            setError((err as Error).message);
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {a.active ? "Disable" : "Enable"}
                      </button>
                    </div>
                  </div>
                ))}
              </section>

              {editingAccess && (
                <section className="ep-card ep-card-pad">
                  <div className="ep-card-head">
                    <h2>Roles & project access · {editingAccess.username}</h2>
                    <button
                      className="ep-btn-secondary"
                      onClick={() => setEditingAccess(undefined)}
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3 text-sm">
                    <div>
                      <strong className="block mb-2">Roles</strong>
                      {["admin", "sales", "accounts", "attendance"].map((r) => (
                        <label key={r} className="flex items-center gap-2 py-1">
                          <input
                            type="checkbox"
                            checked={editingAccess.roles.includes(r)}
                            onChange={(e) =>
                              setEditingAccess({
                                ...editingAccess,
                                roles: e.target.checked
                                  ? [...editingAccess.roles, r]
                                  : editingAccess.roles.filter((x) => x !== r),
                              })
                            }
                          />
                          {r}
                        </label>
                      ))}
                    </div>
                    <div>
                      <strong className="block mb-2">Permissions</strong>
                      {["view", "create", "edit", "approve", "archive", "export"].map((perm) => (
                        <label key={perm} className="flex items-center gap-2 py-1">
                          <input
                            type="checkbox"
                            checked={editingAccess.permissions.includes(perm)}
                            onChange={(e) =>
                              setEditingAccess({
                                ...editingAccess,
                                permissions: e.target.checked
                                  ? [...editingAccess.permissions, perm]
                                  : editingAccess.permissions.filter((x) => x !== perm),
                              })
                            }
                          />
                          {perm}
                        </label>
                      ))}
                    </div>
                    <div>
                      <strong className="block mb-2">Project scope</strong>
                      <p className="text-xs text-stone-500 m-0 mb-1">
                        Leave all unchecked for unrestricted access.
                      </p>
                      {projects.map((p) => (
                        <label key={p.id} className="flex items-center gap-2 py-1">
                          <input
                            type="checkbox"
                            checked={editingAccess.project_ids.includes(p.id)}
                            onChange={(e) =>
                              setEditingAccess({
                                ...editingAccess,
                                project_ids: e.target.checked
                                  ? [...editingAccess.project_ids, p.id]
                                  : editingAccess.project_ids.filter((x) => x !== p.id),
                              })
                            }
                          />
                          {p.name}
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-center gap-2 mt-3 text-sm">
                    <input
                      type="checkbox"
                      checked={editingAccess.must_change_password}
                      onChange={(e) =>
                        setEditingAccess({
                          ...editingAccess,
                          must_change_password: e.target.checked,
                        })
                      }
                    />
                    Require password change at next sign-in
                  </label>
                  <button
                    className="mt-4"
                    disabled={busy || editingAccess.roles.length === 0}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      try {
                        await api(`rbac/users/${editingAccess.id}`, {
                          roles: editingAccess.roles,
                          permissions: editingAccess.permissions,
                          project_ids: editingAccess.project_ids,
                          must_change_password: editingAccess.must_change_password,
                        }, "PUT");
                        setMsg(`Updated access for ${editingAccess.username}.`);
                        setEditingAccess(undefined);
                      } catch (err) {
                        setError((err as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Save access settings
                  </button>
                </section>
              )}

              <section className="ep-card ep-card-pad">
                <div className="ep-card-head">
                  <h2>Possible duplicate leads</h2>
                </div>
                {pairs.length === 0 ? (
                  <p className="text-sm text-slate-500 m-0">
                    No duplicate candidates detected.
                  </p>
                ) : (
                  pairs.map(({ pair, matches }) => (
                    <div
                      key={pair.map((x) => x.id).join()}
                      className="p-3 my-2 rounded-lg bg-slate-50 border border-slate-200 text-sm"
                    >
                      <strong>Matched on: {matches.join(", ")}</strong>
                      {pair.map((r) => (
                        <p key={r.id} className="my-1">
                          {r.name} · {r.source} · {r.stage}
                        </p>
                      ))}
                      <button
                        className="ep-btn-secondary mt-2"
                        onClick={async () => {
                          await api(
                            `duplicates/${pair[0].id}/${pair[1].id}/distinct`,
                            {},
                          );
                          await loadTeam();
                        }}
                      >
                        Keep separate
                      </button>
                    </div>
                  ))
                )}
              </section>
            </>
          )}

          {section === "knowledge" && (
            <section className="ep-card ep-card-pad">
              <div className="ep-card-head">
                <h2>Property brochures & documents</h2>
                <select
                  aria-label="Select project"
                  value={selectedProject}
                  onChange={(e) => setSelectedProject(e.target.value)}
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              {activeProject ? (
                <Knowledge project={activeProject} admin />
              ) : (
                <p className="text-sm text-slate-500">
                  Add a project first to upload brochures.
                </p>
              )}
            </section>
          )}

          {section === "automation" && (
            <section className="ep-card ep-card-pad">
              <div className="ep-card-head">
                <h2>Follow-up automation</h2>
                <span className="ep-chip demo">Simulator mode</span>
              </div>
              <p className="text-sm text-slate-600">
                Follow-up sequences automatically schedule reminders and
                simulated WhatsApp messages after customer consent is recorded.
                You can edit or assign sequences directly inside any lead’s
                details page.
              </p>
              {plans.length === 0 ? (
                <p className="text-sm text-slate-500">No sequences yet.</p>
              ) : (
                plans.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 my-2 rounded-lg border border-slate-200 text-sm flex justify-between"
                  >
                    <strong>{p.name}</strong>
                    <span className="text-slate-600">
                      {p.steps.length} steps · {p.enabled ? "Active" : "Paused"}
                    </span>
                  </div>
                ))
              )}
            </section>
          )}

          {section === "whatsapp" && (
            <section className="ep-card ep-card-pad flex flex-col gap-3">
              <div className="ep-card-head">
                <h2>WhatsApp configuration</h2>
                <span className="ep-chip demo">Simulator mode</span>
              </div>
              <p className="text-sm text-slate-700 m-0">
                Live WhatsApp messaging is currently{" "}
                <strong>disabled for safety</strong> in this environment. All
                outbound follow-ups and customer replies run in the local
                simulator.
              </p>
              <p className="text-sm text-slate-600 m-0">
                To connect the official Meta WhatsApp Business Cloud API later,
                configure your credentials in the private environment file (never
                in the browser) and complete Phase 24 setup.
              </p>
            </section>
          )}

          {section === "ai" && (
            <section className="ep-card ep-card-pad flex flex-col gap-3">
              <div className="ep-card-head">
                <h2>AI assistant settings</h2>
                <span className="ep-chip ai">Private & local</span>
              </div>
              <p className="text-sm text-slate-700 m-0">
                EstatePilot runs its AI assistant privately on your local server
                — customer inquiries and property brochures are never sent to
                external AI APIs.
              </p>
              <p className="text-sm text-slate-600 m-0">
                AI suggestions (lead summaries, property matches, and draft
                replies) always require human review before updating customer
                records or sending messages.
              </p>
            </section>
          )}

          {section === "privacy" && (
            <>
              <section className="ep-card ep-card-pad">
                <div className="ep-card-head">
                  <h2>Data retention & privacy</h2>
                </div>
                {privacy && (
                  <p className="text-sm text-slate-700">
                    Expired sessions: <strong>{privacy.expired_sessions}</strong>{" "}
                    · Old read notifications (90d+):{" "}
                    <strong>{privacy.old_read_notifications}</strong> ·
                    Anonymizable archived leads:{" "}
                    <strong>{privacy.anonymizable_leads}</strong>
                  </p>
                )}
                <button
                  className="ep-btn-secondary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const res = await api<{
                        expired_sessions: number;
                        old_read_notifications: number;
                      }>("privacy/purge", {
                        dry_run: true,
                        notification_days: 90,
                      });
                      setMsg(
                        `Dry run: would remove ${res.expired_sessions} expired sessions and ${res.old_read_notifications} old read notifications.`,
                      );
                    } catch (err) {
                      setError((err as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Preview cleanup
                </button>
              </section>

              <section className="ep-card ep-card-pad">
                <div className="ep-card-head">
                  <h2>Archived leads</h2>
                </div>
                {archived.length === 0 ? (
                  <p className="text-sm text-slate-500 m-0">
                    No archived leads.
                  </p>
                ) : (
                  archived.map((a) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-100 last:border-0 text-sm"
                    >
                      <span>{a.name}</span>
                      <div className="flex gap-2">
                        <button
                          className="ep-btn-secondary"
                          onClick={async () => {
                            await api(`leads/${a.id}/archive/restore`, {});
                            await loadPrivacy();
                            reload();
                          }}
                        >
                          Restore paused
                        </button>
                        {!String(a.name).startsWith("Anonymized Lead ") && (
                          <button
                            className="ep-btn-secondary"
                            onClick={async () => {
                              if (
                                !confirm(
                                  "Permanently scrub personal information for this archived lead?",
                                )
                              )
                                return;
                              await api(`privacy/leads/${a.id}/anonymize`, {});
                              await loadPrivacy();
                              reload();
                            }}
                          >
                            Anonymize PII
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </section>

              <section className="ep-card ep-card-pad">
                <div className="ep-card-head">
                  <h2>Audit log</h2>
                  <span className="text-xs text-slate-500">
                    {auditTotal} entries
                  </span>
                </div>
                {audit.map((r, i) => (
                  <p
                    key={i}
                    className="border-b border-slate-100 py-2 text-sm m-0"
                  >
                    {date(r.created_at)} ·{" "}
                    <strong>{r.username || "System"}</strong> · {r.action} ·{" "}
                    {r.entity} <small>{r.record_id?.slice(0, 8)}</small>
                  </p>
                ))}
                <div className="flex justify-between pt-3 text-sm">
                  <button
                    className="ep-btn-secondary"
                    disabled={!auditOffset}
                    onClick={() => {
                      const next = Math.max(0, auditOffset - 25);
                      setAuditOffset(next);
                      void loadPrivacy(next);
                    }}
                  >
                    Previous
                  </button>
                  <button
                    className="ep-btn-secondary"
                    disabled={auditOffset + 25 >= auditTotal}
                    onClick={() => {
                      const next = auditOffset + 25;
                      setAuditOffset(next);
                      void loadPrivacy(next);
                    }}
                  >
                    Next
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

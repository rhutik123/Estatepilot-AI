import { Camera, CheckCircle2, MapPin, RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, date, pretty, type Row } from "./api";

export default function Attendance({
  projects,
  admin,
  revision,
}: {
  projects: Row[];
  admin: boolean;
  revision: number;
}) {
  const [tab, setTab] = useState<"mark" | "review">("mark");
  const [myRows, setMyRows] = useState<Row[]>([]);
  const [adminRows, setAdminRows] = useState<Row[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [projectId, setProjectId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [localRev, setLocalRev] = useState(0);

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState("");

  // GPS state
  const [gps, setGps] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [gpsMsg, setGpsMsg] = useState("");

  // Photo preview modal
  const [previewUrl, setPreviewUrl] = useState("");

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setCameraOn(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  useEffect(() => {
    let stale = false;
    api<{ items: Row[] }>("attendance/my")
      .then((res) => {
        if (!stale) setMyRows(res.items ?? []);
      })
      .catch((err: Error) => {
        if (!stale) setError(err.message);
      });
    if (admin) {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      api<{ items: Row[] }>(`attendance/admin${qs}`)
        .then((res) => {
          if (!stale) setAdminRows(res.items ?? []);
        })
        .catch(() => {});
    }
    return () => {
      stale = true;
    };
  }, [admin, revision, localRev, statusFilter]);

  async function startCamera() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not available in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 0);
    } catch {
      setError("Camera permission denied or no camera detected.");
    }
  }

  function captureSelfie() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    const w = Math.min(video.videoWidth || 480, 480);
    const h = Math.round(((video.videoHeight || 360) / (video.videoWidth || 480)) * w);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    setPhotoDataUrl(canvas.toDataURL("image/jpeg", 0.78));
    stopCamera();
  }

  function captureGps() {
    setGpsMsg("Fetching location…");
    if (!navigator.geolocation) {
      setGpsMsg("Geolocation not supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          acc: Math.round(pos.coords.accuracy),
        });
        setGpsMsg("");
      },
      () => {
        setGpsMsg("Location permission denied or unavailable.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function mark(action: "check_in" | "check_out") {
    setError("");
    setMsg("");
    setBusy(true);
    try {
      await api("attendance/mark", {
        action,
        project_id: projectId || null,
        latitude: gps?.lat ?? null,
        longitude: gps?.lng ?? null,
        accuracy_m: gps?.acc ?? null,
        photo_base64: photoDataUrl || null,
        notes: notes.trim(),
      });
      setMsg(action === "check_in" ? "Checked in successfully." : "Checked out successfully.");
      setPhotoDataUrl("");
      setNotes("");
      setLocalRev((v) => v + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function review(id: string, status: "approved" | "flagged" | "rejected") {
    setError("");
    setMsg("");
    const note = status === "approved" ? "" : (window.prompt(`Note for marking ${status}:`) ?? "");
    try {
      await api(`attendance/${id}/review`, { status, note });
      setMsg(`Attendance marked ${status}.`);
      setLocalRev((v) => v + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="ep-page-head">
        <div>
          <h1>Attendance</h1>
          <p>Check in or out with a live selfie and GPS location.</p>
        </div>
      </div>

      {admin && (
        <div className="ep-tabs" role="tablist" aria-label="Attendance views">
          <button
            role="tab"
            aria-selected={tab === "mark"}
            onClick={() => setTab("mark")}
          >
            <Camera size={15} /> Mark & my history
          </button>
          <button
            role="tab"
            aria-selected={tab === "review"}
            onClick={() => setTab("review")}
          >
            <ShieldCheck size={15} /> Admin review ({adminRows.length})
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700 m-0">
          {error}
        </p>
      )}
      {msg && (
        <p role="status" className="text-sm text-emerald-700 m-0">
          {msg}
        </p>
      )}

      {tab === "mark" ? (
        <div className="flex flex-col gap-5">
          <section className="ep-card ep-card-pad grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="flex flex-col gap-3">
              <div className="ep-card-head">
                <h2>Live selfie capture</h2>
              </div>
              {cameraOn ? (
                <div className="flex flex-col gap-2">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full max-w-sm rounded-lg border border-stone-200 bg-black"
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={captureSelfie}>
                      <Camera size={15} /> Capture selfie
                    </button>
                    <button type="button" className="ep-btn-secondary" onClick={stopCamera}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : photoDataUrl ? (
                <div className="flex flex-col gap-2">
                  <img
                    src={photoDataUrl}
                    alt="Captured attendance selfie"
                    className="w-full max-w-sm rounded-lg border border-stone-200"
                  />
                  <button
                    type="button"
                    className="ep-btn-secondary self-start"
                    onClick={() => {
                      setPhotoDataUrl("");
                      void startCamera();
                    }}
                  >
                    <RefreshCw size={14} /> Retake selfie
                  </button>
                </div>
              ) : (
                <div className="border border-dashed border-stone-300 rounded-lg p-6 text-center bg-stone-50/70">
                  <Camera size={24} className="mx-auto text-stone-400 mb-2" />
                  <p className="text-sm text-stone-600 mb-3">
                    Use your device camera to attach a live selfie (optional if unavailable).
                  </p>
                  <button type="button" className="ep-btn-secondary" onClick={() => void startCamera()}>
                    Start camera
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3">
              <div className="ep-card-head">
                <h2>Location & details</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="ep-btn-secondary" onClick={captureGps}>
                  <MapPin size={15} /> Get GPS location
                </button>
                {gps && (
                  <span className="text-xs text-emerald-700 font-medium">
                    {gps.lat}, {gps.lng} (±{gps.acc}m)
                  </span>
                )}
                {gpsMsg && <span className="text-xs text-stone-500">{gpsMsg}</span>}
              </div>

              <label className="flex flex-col gap-1 text-sm">
                Site / project (optional)
                <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">General / office</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-sm">
                Note (optional)
                <input
                  type="text"
                  maxLength={300}
                  placeholder="e.g. Morning site visit"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>

              <div className="flex flex-wrap gap-2 pt-2">
                <button type="button" disabled={busy} onClick={() => void mark("check_in")}>
                  <CheckCircle2 size={15} /> Check in
                </button>
                <button
                  type="button"
                  className="ep-btn-secondary"
                  disabled={busy}
                  onClick={() => void mark("check_out")}
                >
                  Check out
                </button>
              </div>
            </div>
          </section>

          <section className="ep-card">
            <div className="ep-card-head px-5 pt-4 pb-3 border-b border-stone-200/80 mb-0">
              <h2>My attendance history</h2>
            </div>
            {myRows.length === 0 ? (
              <div className="ep-empty">
                <h3>No attendance records yet</h3>
                <p>Use Check in above to log your first entry.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table aria-label="My attendance">
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Time</th>
                      <th>Project</th>
                      <th>GPS</th>
                      <th>Photo</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myRows.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{pretty(r.action)}</strong></td>
                        <td>{date(r.recorded_at)}</td>
                        <td>{r.project_name || "—"}</td>
                        <td>
                          {r.latitude != null && r.longitude != null
                            ? `${r.latitude}, ${r.longitude}`
                            : "—"}
                        </td>
                        <td>
                          {r.has_photo ? (
                            <button
                              className="ux-link-btn"
                              onClick={() => setPreviewUrl(`/api/v1/attendance/${r.id}/photo`)}
                            >
                              View
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td><span className={"badge " + r.status}>{pretty(r.status)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="ep-card">
          <div className="ep-card-head px-5 pt-4 pb-3 border-b border-stone-200/80 mb-0 flex items-center justify-between">
            <h2>Team attendance review</h2>
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="flagged">Flagged</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          {adminRows.length === 0 ? (
            <div className="ep-empty">
              <h3>No records to review</h3>
              <p>Team check-ins and check-outs will appear here.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table aria-label="Attendance review">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Action</th>
                    <th>Time</th>
                    <th>Project</th>
                    <th>GPS</th>
                    <th>Photo</th>
                    <th>Status</th>
                    <th>Review</th>
                  </tr>
                </thead>
                <tbody>
                  {adminRows.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.username}</strong></td>
                      <td>{pretty(r.action)}</td>
                      <td>{date(r.recorded_at)}</td>
                      <td>{r.project_name || "—"}</td>
                      <td>
                        {r.latitude != null && r.longitude != null
                          ? `${r.latitude}, ${r.longitude}`
                          : "—"}
                      </td>
                      <td>
                        {r.has_photo ? (
                          <button
                            className="ux-link-btn"
                            onClick={() => setPreviewUrl(`/api/v1/attendance/${r.id}/photo`)}
                          >
                            View
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td><span className={"badge " + r.status}>{pretty(r.status)}</span></td>
                      <td>
                        <div className="flex items-center gap-2">
                          <button className="ux-link-btn" onClick={() => void review(r.id, "approved")}>
                            Approve
                          </button>
                          <button className="ux-link-btn subtle" onClick={() => void review(r.id, "flagged")}>
                            Flag
                          </button>
                          <button className="ux-link-btn subtle" onClick={() => void review(r.id, "rejected")}>
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setPreviewUrl("")}
        >
          <div className="ep-card ep-card-pad max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <img src={previewUrl} alt="Attendance selfie" className="w-full rounded-lg mb-3" />
            <button className="ep-btn-secondary w-full" onClick={() => setPreviewUrl("")}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

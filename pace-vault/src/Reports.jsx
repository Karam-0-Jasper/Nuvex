// Shows work reports and their files. Used on "My work" and "Team".
import { useRef, useState } from "react";
import { filesApi } from "./supabase.js";
import { typeOf } from "./config.js";
import { formatBytes, dayLabel } from "./util.js";
import { resumeUpload, useUploads } from "./uploader.js";

function FileRow({ f, mine }) {
  const jobs = useUploads();
  const picker = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const live = Object.values(jobs).some((j) => j.fileId === f.id && !["done", "error"].includes(j.status));
  const isVideo = f.mime.startsWith("video/");

  async function open(inline) {
    setBusy(true);
    setErr("");
    // open the tab first (phones block pop-ups opened after a wait), then point it at the signed link
    const tab = inline ? window.open("", "_blank") : null;
    try {
      const { url } = await filesApi("link", { fileId: f.id, inline });
      if (tab) tab.location.href = url; else location.href = url;
    } catch (e) {
      tab?.close();
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  function onResume(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try { resumeUpload(f, file); setErr(""); } catch (x) { setErr(x.message); }
  }

  return (
    <li className="file">
      <div className="thumb" aria-hidden="true">
        {f.thumb ? <img src={f.thumb} alt="" loading="lazy" /> : <span>{isVideo ? "🎥" : f.mime.startsWith("image/") ? "📷" : "📄"}</span>}
        {f.thumb && isVideo && <span className="play">▶</span>}
      </div>
      <div className="file-info">
        <div className="file-name">{f.file_name}</div>
        <div className="muted small">{formatBytes(Number(f.size_bytes))}</div>
        {f.status === "ready" ? (
          <div className="row gap">
            <button className="btn small" disabled={busy} onClick={() => open(true)}>{isVideo ? "Play" : "View"}</button>
            <button className="btn small ghost" disabled={busy} onClick={() => open(false)}>Download</button>
          </div>
        ) : live ? (
          <div className="muted small">Uploading… see progress at the top</div>
        ) : mine ? (
          <div className="stack tight">
            <div className="warn small">Upload not finished. Pick the same file to continue where it stopped.</div>
            <button className="btn small" onClick={() => picker.current.click()}>Resume upload</button>
            <input ref={picker} type="file" hidden onChange={onResume} />
          </div>
        ) : (
          <div className="warn small">Still uploading</div>
        )}
        {err && <div className="error small">{err}</div>}
      </div>
    </li>
  );
}

function ReportCard({ r, me, owner, onDeleted }) {
  const t = typeOf(r.work_type);
  const mine = r.owner_id === me;
  const canDelete = mine && Date.now() - new Date(r.created_at).getTime() < 24 * 3600 * 1000;
  const [busy, setBusy] = useState(false);
  const files = [...(r.submission_files || [])].sort((a, b) => a.created_at.localeCompare(b.created_at));

  async function remove() {
    if (!confirm(`Delete "${r.title}" and its ${files.length} file(s)? This can't be undone.`)) return;
    setBusy(true);
    try { await filesApi("deleteReport", { submissionId: r.id }); onDeleted?.(); }
    catch (e) { alert(e.message); setBusy(false); }
  }

  return (
    <article className="card report">
      <header className="row between">
        <span className="chip">{t.icon} {t.label}</span>
        <span className="muted small">{dayLabel(r.work_date)}</span>
      </header>
      <h3>{r.title}</h3>
      {owner && <div className="small"><strong>{owner.full_name}</strong> <span className="muted">· {owner.title}</span></div>}
      {r.client && <div className="small">Client: <strong>{r.client}</strong></div>}
      {r.note && <p className="note">{r.note}</p>}
      {r.link && <a className="small" href={r.link} target="_blank" rel="noopener noreferrer">{r.link.replace(/^https?:\/\//, "").slice(0, 60)}</a>}
      {files.length > 0 && <ul className="files">{files.map((f) => <FileRow key={f.id} f={f} mine={mine} />)}</ul>}
      {canDelete && (
        <button className="link danger small" disabled={busy} onClick={remove}>
          {busy ? "Deleting…" : "Delete (allowed for 24 hours after submitting)"}
        </button>
      )}
    </article>
  );
}

export default function Reports({ reports, me, membersById, onDeleted, empty }) {
  if (!reports.length) return <p className="muted empty">{empty}</p>;
  return (
    <div className="stack">
      {reports.map((r) => (
        <ReportCard key={r.id} r={r} me={me} owner={membersById && r.owner_id !== me ? membersById[r.owner_id] : null} onDeleted={onDeleted} />
      ))}
    </div>
  );
}

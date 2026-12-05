import { useEffect, useState } from "react";
import { supabase } from "./supabase.js";
import { REASON_AFTER_DAYS, WORK_TYPES } from "./config.js";
import { addDays, daysFromToday, formatBytes, isoDate } from "./util.js";
import { startUploads } from "./uploader.js";
import { loadLinkableContracts } from "./Contracts.jsx";

const BIG = 500 * 1024 * 1024;

export default function Submit({ me, onDone }) {
  const [stage, setStage] = useState("done"); // done | in_progress
  const [due, setDue] = useState(isoDate(addDays(new Date(), 2)));
  const [reason, setReason] = useState("");
  const [type, setType] = useState("");
  const [contracts, setContracts] = useState([]);
  const [contractId, setContractId] = useState("");
  useEffect(() => { loadLinkableContracts().then(setContracts).catch(() => setContracts([])); }, []);
  const [title, setTitle] = useState("");
  const [client, setClient] = useState("");
  const [date, setDate] = useState(isoDate());
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const total = files.reduce((s, f) => s + f.size, 0);
  const ongoing = stage === "in_progress";
  const needsReason = ongoing && due && daysFromToday(due) > REASON_AFTER_DAYS;

  function addFiles(e) {
    const picked = [...(e.target.files || [])];
    e.target.value = "";
    setFiles((cur) => [...cur, ...picked.filter((p) => !cur.some((c) => c.name === p.name && c.size === p.size))]);
  }

  async function submit(e) {
    e.preventDefault();
    if (!type) return setError("Pick what kind of work this is.");
    const cleanLink = link.trim();
    if (cleanLink && !/^https?:\/\//i.test(cleanLink)) return setError("The link must start with http:// or https://");
    if (!ongoing && date > isoDate()) return setError("The date can't be in the future.");
    if (ongoing && (!due || due < isoDate())) return setError("Pick a due date from today onwards.");
    if (needsReason && reason.trim().length < 10) return setError(`It's due more than ${REASON_AFTER_DAYS} days from now, so write a short reason Jac can read.`);
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.from("submissions").insert({
      owner_id: me, work_type: type, title: title.trim(), client: client.trim(), note: note.trim(), link: cleanLink,
      work_date: ongoing ? isoDate() : date, contract_id: contractId || null,
      ...(ongoing ? { status: "in_progress", due_date: due, delay_reason: needsReason ? reason.trim() : "" } : {}),
    }).select("id").single();
    if (err) {
      setBusy(false);
      return setError(/PACE_REASON_REQUIRED/.test(err.message) ? "Due dates more than 3 days away need a reason of at least 10 characters."
        : /PACE_CONTRACT_NOT_YOURS/.test(err.message) ? "You can only pick contracts you lead." : err.message);
    }
    if (files.length) startUploads(data.id, files);
    onDone(files.length, ongoing);
  }

  return (
    <form className="stack" onSubmit={submit}>
      <h2>Report work</h2>
      <div className="segmented" role="radiogroup" aria-label="Is the work finished?">
        <button type="button" role="radio" aria-checked={!ongoing} className={!ongoing ? "on" : ""} onClick={() => setStage("done")}>Finished</button>
        <button type="button" role="radio" aria-checked={ongoing} className={ongoing ? "on" : ""} onClick={() => setStage("in_progress")}>Still working on it</button>
      </div>
      <fieldset className="types">
        <legend>What did you do?</legend>
        {WORK_TYPES.map((t) => (
          <button type="button" key={t.id} className={`type ${type === t.id ? "on" : ""}`} aria-pressed={type === t.id} onClick={() => setType(t.id)}>
            <span aria-hidden="true">{t.icon}</span>{t.label}
          </button>
        ))}
      </fieldset>
      {contracts.length > 0 && (
        <label>Which contract is this for? <span className="muted">(optional)</span>
          <select value={contractId} onChange={(e) => setContractId(e.target.value)}>
            <option value="">Not for a contract</option>
            {contracts.map((c) => <option key={c.id} value={c.id}>{c.client}: {c.title}</option>)}
          </select>
        </label>
      )}
      <label>Title
        <input required maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Product shoot for new menu" />
      </label>
      <div className="grid2">
        <label>Client or project
          <input maxLength={120} value={client} onChange={(e) => setClient(e.target.value)} placeholder="Who is it for?" />
        </label>
        {ongoing ? (
          <label>Due date
            <input type="date" required min={isoDate()} value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        ) : (
          <label>Date done
            <input type="date" required max={isoDate()} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        )}
      </div>
      {needsReason && (
        <label className="reason">
          <span>Why will it take more than {REASON_AFTER_DAYS} days? <span className="muted">(Jac reads this)</span></span>
          <textarea rows={2} required minLength={10} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Client sends the last photos on Monday" />
        </label>
      )}
      <label><span>Notes <span className="muted">(optional)</span></span>
        <textarea rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was delivered, anything Jac should know" />
      </label>
      <label><span>Link <span className="muted">(optional: Instagram post, Drive folder, YouTube…)</span></span>
        <input type="url" inputMode="url" maxLength={500} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
      </label>

      <div className="card stack tight">
        <div className="row between">
          <strong>Files</strong>
          <label className="btn small">
            + Add files
            <input type="file" multiple hidden onChange={addFiles} />
          </label>
        </div>
        {files.length === 0 && <p className="muted small">{ongoing ? "Optional now: you can add files later when you mark it submitted." : "Photos, videos, designs, any size. Big files upload in pieces and can resume if the connection drops."}</p>}
        <ul className="picked">
          {files.map((f) => (
            <li key={f.name + f.size} className="row between">
              <span className="ellipsis">{f.name}</span>
              <span className="row gap">
                <span className="muted small">{formatBytes(f.size)}</span>
                <button type="button" className="link danger" aria-label={`Remove ${f.name}`} onClick={() => setFiles((c) => c.filter((x) => x !== f))}>✕</button>
              </span>
            </li>
          ))}
        </ul>
        {files.length > 0 && <div className="small">Total: <strong>{formatBytes(total)}</strong></div>}
        {total > BIG && <p className="warn small">That's a big upload. Use Wi-Fi if you can, and keep this app open until it finishes.</p>}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" disabled={busy}>{busy ? "Saving…" : ongoing ? "Save project & deadline" : files.length ? `Submit & upload ${files.length} file${files.length > 1 ? "s" : ""}` : "Submit report"}</button>
    </form>
  );
}

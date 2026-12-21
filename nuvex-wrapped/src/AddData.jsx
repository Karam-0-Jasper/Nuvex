import { useState } from "react";
import { importFiles, importPasted, keyFromDate } from "./importers.js";

const GUIDES = [
  {
    id: "photos",
    title: "Photos & videos",
    accept: "image/*,video/*",
    body: "Pick photos from your gallery (select all from a month at a time works well). Only the date each one was taken is kept; the pictures never leave your phone.",
  },
  {
    id: "whatsapp",
    title: "WhatsApp chats",
    accept: ".txt,.zip,text/plain,application/zip",
    body: (
      <ol>
        <li>Open a chat in WhatsApp.</li>
        <li><b>Android:</b> ⋮ → More → Export chat → <b>Without media</b> → save to Files or Drive.<br />
          <b>iPhone:</b> tap the name at the top → Export Chat → <b>Without Media</b> → Save to Files.</li>
        <li>Come back here and pick the file. Do it for the chats that matter most (family, work, best friend, groups).</li>
      </ol>
    ),
  },
  {
    id: "notes",
    title: "Notes & diary files",
    accept: ".txt,.md,text/plain,text/markdown",
    body: "Text files from a notes or diary app. Lines like “March 14, 2027” or “2027-03-14” start a new day. If your notes app can't save files, paste the text below instead.",
  },
  {
    id: "social",
    title: "Facebook & Instagram",
    accept: ".zip,.json,application/zip,application/json",
    body: (
      <ol>
        <li>In Facebook or Instagram: Settings → Accounts Center → Your information and permissions → <b>Download your information</b>.</li>
        <li>Choose <b>JSON</b> format (not HTML), pick the year as the date range, and low media quality to keep it small.</li>
        <li>When the download is ready (can take hours), pick the zip here. Your posts and comments are read; messages are skipped.</li>
      </ol>
    ),
  },
];

export default function AddData({ settings, sources, setSources }) {
  const [busy, setBusy] = useState("");
  const [log, setLog] = useState([]);
  const [paste, setPaste] = useState("");
  const [pasteDay, setPasteDay] = useState(keyFromDate(new Date()));

  async function onPick(e) {
    const files = e.target.files;
    if (!files?.length) return;
    setBusy("Reading…");
    try {
      const r = await importFiles(files, { dateOrder: settings.dateOrder, onProgress: setBusy });
      setSources((prev) => {
        const next = { ...prev };
        for (const s of r.sources) next[s.id] = { ...s, addedAt: Date.now() }; // the same chat added again replaces the old copy
        if (r.media) {
          const m = next.media || { id: "media", kind: "media", label: "Photos & videos", seen: {} };
          next.media = { ...m, seen: { ...m.seen, ...r.media.seen }, addedAt: Date.now() }; // same photo twice is counted once
        }
        return next;
      });
      setLog(r.messages);
    } catch (err) {
      setLog([err.message || "Something went wrong reading those files."]);
    } finally {
      setBusy("");
      e.target.value = "";
    }
  }

  function addPasted() {
    const s = importPasted(paste, pasteDay, settings.dateOrder);
    if (!s) { setLog(["Nothing to add: the box is empty."]); return; }
    setSources((prev) => ({ ...prev, [s.id]: { ...s, addedAt: Date.now() } }));
    setLog([`Added ${s.meta.count} note entr${s.meta.count === 1 ? "y" : "ies"}.`]);
    setPaste("");
  }

  const list = Object.values(sources).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  const describe = (s) => s.kind === "media" ? `${Object.keys(s.seen || {}).length.toLocaleString()} photos & videos`
    : s.kind === "chat" ? `WhatsApp, ${s.meta.count.toLocaleString()} messages`
    : s.kind === "social" ? `${s.meta.count} posts/comments` : `${s.meta.count} note entries`;

  return (
    <div className="page">
      <header className="top"><div><div className="eyebrow">Add data</div><h1 className="year">Your sources</h1></div></header>
      <p className="hint">Everything is read on this phone. Nothing is uploaded here.</p>

      {(busy || log.length > 0) && (
        <section className="card status" aria-live="polite">
          {busy ? <p>{busy}</p> : <ul className="plain">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
        </section>
      )}

      {GUIDES.map((g) => (
        <section key={g.id} className="card source">
          <h2>{g.title}</h2>
          <div className="guide">{g.body}</div>
          <label className={`btn primary file ${busy ? "disabled" : ""}`}>
            Choose files
            <input type="file" multiple accept={g.accept} onChange={onPick} disabled={!!busy} />
          </label>
        </section>
      ))}

      <section className="card source">
        <h2>Paste notes</h2>
        <p className="guide">For Google Keep, Samsung Notes and others: copy a note and paste it. Text without a date heading goes on the day you pick.</p>
        <textarea rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste here" />
        <div className="row">
          <input type="date" value={pasteDay} max={keyFromDate(new Date())} onChange={(e) => setPasteDay(e.target.value)} aria-label="Date for notes without a date" />
          <button className="btn primary" onClick={addPasted} disabled={!paste.trim()}>Add</button>
        </div>
      </section>

      {list.length > 0 && (
        <section className="card">
          <h2>Added so far</h2>
          <ul className="sources">
            {list.map((s) => (
              <li key={s.id}>
                <div><b>{s.label}</b><small>{describe(s)}{s.meta?.guessedOrder ? " · dates assumed month/day" : ""}</small></div>
                <button className="btn sm" onClick={() => {
                  if (confirm(`Remove “${s.label}” from this app? (Your original files aren't touched.)`)) {
                    setSources((prev) => { const n = { ...prev }; delete n[s.id]; return n; });
                  }
                }}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

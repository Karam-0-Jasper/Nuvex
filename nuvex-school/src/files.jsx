// Scanned papers and other files for one student or one staff member (birth certificate, old report cards,
// contracts…). The file goes to private Supabase Storage; a row in `files` says whose it is, and the database's
// rules decide who may open it (see the files section of supabase/schema.sql).
import { useCallback, useEffect, useRef, useState } from "react";
import { from, refresh, run, useLoad } from "./db.js";
import { supabase } from "./supabase.js";
import { Empty, Field, Form, Row, Sheet, Status, useSchool } from "./ui.jsx";
import { fileSize, longDate, shortDate, shrinkScan, uid } from "./util.js";

const BUCKET = "school-files";
const MAX_PDF = 10 * 1024 * 1024; // the bucket refuses anything bigger
const MAX_PAGES = 20;

export const FILE_KINDS = {
  birth_certificate: "Birth certificate",
  past_results: "Old report card or results",
  transcript: "Transcript",
  transfer_letter: "Transfer letter",
  exam_result: "National exam result (WAEC)",
  id_document: "ID card or passport",
  medical: "Medical paper",
  photo: "Photo",
  letter: "Letter",
  cv: "CV",
  qualification: "Diploma or certificate",
  contract: "Contract",
  other: "Something else",
};
const STUDENT_KINDS = ["birth_certificate", "past_results", "transcript", "transfer_letter", "exam_result", "id_document", "medical", "photo", "letter", "other"];
const STAFF_KINDS = ["contract", "cv", "qualification", "id_document", "letter", "other"];

/** <Files studentId=… /> or <Files staffId=… />. Shows only what the signed-in person's role may see. */
export default function Files({ studentId, staffId }) {
  const { school, can } = useSchool();
  const col = staffId ? "staff_id" : "student_id";
  const owner = staffId || studentId;
  const kinds = staffId ? STAFF_KINDS : can("admin", "registrar") ? STUDENT_KINDS : ["medical"];
  const q = useLoad(`${school.id}:files:${owner}`, () => run(from("files").select("*").eq("school_id", school.id).eq(col, owner).order("created_at", { ascending: false })));
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(null);
  const done = useCallback(() => { refresh(`${school.id}:files:`); }, [school.id]);
  const closeAdd = useCallback(() => setAdding(false), []);
  const closeView = useCallback(() => setOpen(null), []);
  return (
    <div className="block">
      <p className="note">
        {staffId ? "Only administrators can see these files." : can("admin", "registrar") ? "Only administrators and the registrar can see these files. Medical papers are also visible to the nurse." : "You can see and add medical papers only."}
      </p>
      <div className="actions"><button className="btn pri" onClick={() => setAdding(true)}>Add a scan or file</button></div>
      <Status q={q} empty="No files yet. Take a photo of a paper, or pick a PDF.">
        <ul className="list">
          {(q.data || []).map((f) => (
            <Row key={f.id} onClick={() => setOpen(f)} lead={<span className="file-ic" aria-hidden="true">{f.mime === "application/pdf" ? "PDF" : "IMG"}</span>}
              title={f.title} sub={[FILE_KINDS[f.kind], shortDate(f.created_at), fileSize(f.bytes)].join(" · ")} right="›" />
          ))}
        </ul>
      </Status>
      {adding ? <AddFiles kinds={kinds} col={col} owner={owner} onClose={closeAdd} onDone={done} /> : null}
      {open ? <ViewFile file={open} kinds={kinds} onClose={closeView} onDone={() => { setOpen(null); done(); }} /> : null}
    </div>
  );
}

/** Pick one or more pages (camera or files), then save them all. Several pages of one paper are saved as "(page 1 of 3)"… */
function AddFiles({ kinds, col, owner, onClose, onDone }) {
  const { school } = useSchool();
  const [kind, setKind] = useState(kinds[0]);
  const [title, setTitle] = useState("");
  const [pages, setPages] = useState([]); // [{ id, file, url (preview, images only) }]
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const pagesRef = useRef(pages); pagesRef.current = pages;
  useEffect(() => () => pagesRef.current.forEach((p) => p.url && URL.revokeObjectURL(p.url)), []);
  // The sheet re-focuses itself when onClose changes, so keep it the same function (and ignore it while saving).
  const busyRef = useRef(busy); busyRef.current = busy;
  const close = useCallback(() => { if (!busyRef.current) onClose(); }, [onClose]);

  function pick(e) {
    const picked = [...e.target.files]; e.target.value = "";
    setErr("");
    const ok = [];
    for (const f of picked) {
      if (f.type === "application/pdf") {
        if (f.size > MAX_PDF) { setErr(`“${f.name}” is bigger than 10 MB. Try a smaller PDF, or take photos of the pages instead.`); continue; }
        ok.push({ id: uid(), file: f });
      } else if (f.type.startsWith("image/")) ok.push({ id: uid(), file: f, url: URL.createObjectURL(f) });
      else setErr(`“${f.name}” is not a picture or a PDF.`);
    }
    setPages((p) => [...p, ...ok].slice(0, MAX_PAGES));
  }
  function drop(id) {
    setPages((p) => { const x = p.find((y) => y.id === id); if (x?.url) URL.revokeObjectURL(x.url); return p.filter((y) => y.id !== id); });
  }

  async function save(e) {
    e.preventDefault();
    const name = title.trim() || FILE_KINDS[kind];
    setErr("");
    let saved = 0;
    try {
      for (let i = 0; i < pages.length; i++) {
        setBusy(`Saving ${i + 1} of ${pages.length}…`);
        const { file } = pages[i];
        const pdf = file.type === "application/pdf";
        const blob = pdf ? file : await shrinkScan(file);
        const path = `${school.id}/${uid()}.${pdf ? "pdf" : "jpg"}`;
        await run(supabase.storage.from(BUCKET).upload(path, blob, { contentType: pdf ? "application/pdf" : "image/jpeg", upsert: false }));
        try {
          await run(from("files").insert({ school_id: school.id, [col]: owner, kind, path, bytes: blob.size, mime: blob.type,
            title: pages.length > 1 ? `${name} (page ${i + 1} of ${pages.length})` : name }));
        } catch (e2) {
          await supabase.storage.from(BUCKET).remove([path]).catch(() => {}); // don't leave a file nobody can find
          throw e2;
        }
        saved++;
      }
      onDone(); onClose();
    } catch (e2) {
      // Keep only the pages that were not saved, so trying again doesn't make copies.
      setPages((p) => p.slice(saved));
      setErr((saved ? `${saved} saved. ` : "") + e2.message);
      setBusy("");
      if (saved) onDone();
    }
  }

  return (
    <Sheet title="Add a scan or file" onClose={close}>
      <form className="form" onSubmit={save}>
        <Field label="What is it?" half>
          <select value={kind} onChange={(e) => setKind(e.target.value)} disabled={Boolean(busy)}>
            {kinds.map((k) => <option key={k} value={k}>{FILE_KINDS[k]}</option>)}
          </select>
        </Field>
        <Field label="Name" hint="Leave empty to use the kind above." half>
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={FILE_KINDS[kind]} disabled={Boolean(busy)} />
        </Field>
        <div className="actions">
          <label className="btn">Take a photo<input type="file" accept="image/*" capture="environment" hidden onChange={pick} disabled={Boolean(busy)} /></label>
          <label className="btn">Choose pictures or PDF<input type="file" accept="image/*,application/pdf" multiple hidden onChange={pick} disabled={Boolean(busy)} /></label>
        </div>
        <p className="field-h">Lay the paper flat in good light and fill the screen with it. Photos are made smaller on your phone before sending, so a page costs only a few hundred KB of data. A paper with several pages: take a photo of each page.</p>
        {pages.length ? (
          <ul className="pages">
            {pages.map((p, i) => (
              <li key={p.id}>
                {p.url ? <img src={p.url} alt={`Page ${i + 1}`} /> : <span className="file-ic big">PDF</span>}
                <span>{p.url ? `Page ${i + 1}` : p.file.name}</span>
                {!busy ? <button type="button" className="btn ghost bad-ink" onClick={() => drop(p.id)} aria-label={`Remove page ${i + 1}`}>Remove</button> : null}
              </li>
            ))}
          </ul>
        ) : <Empty>Nothing picked yet.</Empty>}
        {pages.length >= MAX_PAGES ? <p className="field-h">{MAX_PAGES} pages at a time at most.</p> : null}
        {err ? <p className="err" role="alert">{err}</p> : null}
        <button className="btn pri" disabled={Boolean(busy) || !pages.length}>{busy || (pages.length > 1 ? `Save ${pages.length} pages` : "Save")}</button>
      </form>
    </Sheet>
  );
}

/** Look at one file, download it, rename it or delete it. The link to the file works for 10 minutes only. */
function ViewFile({ file, kinds, onClose, onDone }) {
  const [url, setUrl] = useState("");
  const [down, setDown] = useState("");
  const [err, setErr] = useState("");
  const pdf = file.mime === "application/pdf";
  useEffect(() => {
    let live = true;
    const store = supabase.storage.from(BUCKET);
    const name = file.title.replace(/[^\w ()-]+/g, " ").trim().slice(0, 80) + (pdf ? ".pdf" : ".jpg");
    Promise.all([run(store.createSignedUrl(file.path, 600)), run(store.createSignedUrl(file.path, 600, { download: name }))])
      .then(([a, b]) => { if (live) { setUrl(a.signedUrl); setDown(b.signedUrl); } })
      .catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [file.path, file.title, pdf]);

  return (
    <Sheet title={file.title} onClose={onClose} wide>
      <div className="block">
        <p className="note">{FILE_KINDS[file.kind]} · added {longDate(file.created_at)} · {fileSize(file.bytes)}</p>
        {err ? <p className="err" role="alert">{err}</p> : !url ? <p className="note">Loading…</p> : (
          <>
            {pdf ? null : <a href={url} target="_blank" rel="noreferrer"><img className="scan" src={url} alt={file.title} /></a>}
            <div className="actions">
              <a className="btn pri" href={url} target="_blank" rel="noreferrer">{pdf ? "Open the PDF" : "Open full size"}</a>
              <a className="btn" href={down}>Download</a>
            </div>
          </>
        )}
        <h2 className="h">Details</h2>
        <Form initial={file} deleteLabel="Delete file"
          fields={[{ k: "kind", label: "What is it?", type: "select", required: true, options: kinds.includes(file.kind) ? kinds.map((k) => [k, FILE_KINDS[k]]) : [[file.kind, FILE_KINDS[file.kind]]] },
            { k: "title", label: "Name", required: true }]}
          onSubmit={async (v) => { await run(from("files").update(v).eq("id", file.id)); onDone(); }}
          onDelete={async () => {
            // The file first, then its row: if the second step fails, the row is still there to try again.
            await run(supabase.storage.from(BUCKET).remove([file.path]));
            await run(from("files").delete().eq("id", file.id));
            onDone();
          }}>
          <p className="field-h">Deleting removes the scan for good. It is recorded in the audit log.</p>
        </Form>
      </div>
    </Sheet>
  );
}

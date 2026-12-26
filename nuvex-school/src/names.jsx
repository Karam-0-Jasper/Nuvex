// A box for a list of students' names: typed, pasted, or read off a photo of the paper list. What a photo gives is only put
// in the box to be checked; nothing is saved until the person adds the names.
import { useState } from "react";
import { supabase } from "./supabase.js";
import { Field } from "./ui.jsx";
import { shrinkScan } from "./util.js";

export const nameList = (text) => {
  const seen = new Set();
  return text.split("\n").map((n) => n.trim().replace(/\s+/g, " ").slice(0, 120)).filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
};

const HEADING = /\b(class|grade|list|names?|students?|school|teacher|sponsor|subject|roster|register|date|semester|period|no|sex|total)\b/i;
/** Lines read off a photo → names: takes off line numbers, student numbers and ticks, and drops headings and smudges. */
export function namesFrom(lines) {
  return lines.map((l) => l.replace(/^[\s\W\d_]*(?=\p{L})/u, "").replace(/[\s|_\-–—.,:;~*'"/\\()[\]\d]+$/u, "").replace(/\s+[MFmf]$/, "").replace(/\s+/g, " ").trim())
    .filter((l) => { const words = l.split(" ").filter((x) => /\p{L}{2,}/u.test(x)); return words.length >= 2 && !/\d/.test(l) && !HEADING.test(l) && (l.match(/[\p{L}\s.'’-]/gu) || []).length / l.length > 0.9; });
}

const base64 = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1]); r.onerror = reject; r.readAsDataURL(blob); });

/** Ask our own server to read it (handwriting too). null = the server can't, so read it here. */
async function readOnline(blob) {
  try {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/names", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ image: await base64(blob) }) });
    return res.ok ? (await res.json()).names : null;
  } catch { return null; }
}
/** Read it on the phone. The reader is downloaded the first time (about 5 MB) and kept by the browser after that. */
async function readHere(blob, say) {
  const [{ createWorker }, worker, core] = await Promise.all([import("tesseract.js"), import("tesseract.js/dist/worker.min.js?url"), import("tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url")]);
  const w = await createWorker("eng", 1, {
    workerPath: new URL(worker.default, location.href).href, corePath: new URL(core.default, location.href).href, langPath: new URL("/ocr", location.href).href, workerBlobURL: false,
    logger: (m) => say(m.status === "recognizing text" ? `Reading… ${Math.round(m.progress * 100)}%` : "Getting the reader ready (about 5 MB the first time)…"),
  });
  try {
    await w.setParameters({ tessedit_pageseg_mode: "4" }); // one column of lines of different sizes
    return namesFrom((await w.recognize(blob)).data.text.split("\n"));
  } finally { w.terminate(); }
}

export function NameBox({ value, onChange, rows = 9, label = "Names, one on each line", hint }) {
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState(null); // { bad, text }
  async function photo(e) {
    const files = [...e.target.files]; e.target.value = "";
    if (!files.length) return;
    setNote(null);
    let got = [], here = false;
    try {
      for (const f of files.slice(0, 5)) {
        setBusy("Looking at the photo…");
        const blob = await shrinkScan(f, 1800, 0.8);
        let names = await readOnline(blob);
        if (!names) { here = true; names = await readHere(blob, setBusy); }
        got = got.concat(names);
      }
      if (got.length) onChange([value.trim(), ...got].filter(Boolean).join("\n"));
      setNote(got.length ? { text: `${got.length} name${got.length === 1 ? "" : "s"} read. Check every one against the paper and fix the spelling before you add them.${here ? " Your phone read this one, which works for printed lists; handwriting comes out badly." : " Unsure ones end with a ?."}` }
        : { bad: true, text: "No names could be read. Take the photo straight from above, in good light, with only the list in it." + (here ? " Handwriting can't be read on the phone itself." : "") });
    } catch { setNote({ bad: true, text: "The photo could not be read. Check your signal and try again, or type the names." }); }
    setBusy("");
  }
  const n = nameList(value).length;
  return (
    <div className="stack">
      <Field label={label} hint={hint}><textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={"Ann Doe\nBen Kpan"} /></Field>
      <div className="bar wrap">
        <label className={"btn is-file" + (busy ? " is-busy" : "")}>{busy || "Take a picture of the names"}<input type="file" accept="image/*" multiple disabled={Boolean(busy)} onChange={photo} /></label>
        <span className="field-h" role="status">{n ? `${n} name${n === 1 ? "" : "s"}` : ""}</span>
      </div>
      {note ? <p className={"note" + (note.bad ? " bad-ink" : "")} role="status">{note.text}</p> : null}
    </div>
  );
}

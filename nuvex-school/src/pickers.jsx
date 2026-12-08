import { useEffect, useState } from "react";
import { from, run } from "./db.js";
import { Row, useSchool } from "./ui.jsx";

/** Type a name, tap the student. Searches on the server, so it works for schools with thousands of students. */
export function StudentPicker({ onPick, label = "Find the student" }) {
  const { school } = useSchool();
  const [find, setFind] = useState("");
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const term = find.trim();
    if (term.length < 2) { setRows(null); return; }
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await run(from("students").select("*").eq("school_id", school.id).ilike("name", `*${term.replace(/[*,()]/g, " ")}*`).order("name").limit(20));
        if (live) { setRows(r); setErr(""); }
      } catch (e) { if (live) setErr(e.message); }
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [find, school.id]);
  return (
    <div className="picker">
      <label className="field"><span className="field-l">{label}</span>
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Type at least 2 letters of the name" autoFocus /></label>
      {err ? <p className="err">{err}</p> : null}
      {rows ? (rows.length ? <ul className="list">{rows.map((s) => <Row key={s.id} title={s.name} sub={s.student_no} onClick={() => onPick(s)} right="Choose" />)}</ul> : <p className="empty">Nobody by that name.</p>) : null}
    </div>
  );
}

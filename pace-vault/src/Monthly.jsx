// Monthly report: everything logged in one month, for Jac or anyone he gives "review everyone" access.
// The database privacy rules decide what rows come back, so a report never shows more than its maker may see.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import { COMPANY, WORK_TYPES, typeOf } from "./config.js";
import { dayLabel, formatBytes, isoDate } from "./util.js";

const LIMIT = 2000; // far above a month's work for an 11-person team; warn if ever reached

const monthStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const monthName = (d) => d.toLocaleDateString(undefined, { month: "long", year: "numeric" });

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function Monthly({ members, everyone }) {
  const [start, setStart] = useState(monthStart());
  const [reports, setReports] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let stale = false;
    setReports(null);
    setError("");
    setNote("");
    supabase.from("submissions")
      .select("id, owner_id, work_type, title, client, note, link, work_date, created_at, submission_files(id, size_bytes, status)")
      .eq("status", "done") // finished work only; projects in progress show on Home
      .gte("work_date", isoDate(start)).lt("work_date", isoDate(addMonths(start, 1)))
      .order("work_date", { ascending: true }).order("created_at", { ascending: true })
      .range(0, LIMIT - 1)
      .then(({ data, error: err }) => {
        if (stale) return;
        if (err) setError(err.message); else setReports(data);
      });
    return () => { stale = true; };
  }, [start]);

  const byId = useMemo(() => Object.fromEntries(members.map((m) => [m.user_id, m])), [members]);
  const stats = useMemo(() => {
    if (!reports) return null;
    const people = {};
    const types = {};
    const clients = {};
    let files = 0;
    let bytes = 0;
    for (const r of reports) {
      const p = (people[r.owner_id] ||= { id: r.owner_id, list: [], types: {} });
      p.list.push(r);
      p.types[r.work_type] = (p.types[r.work_type] || 0) + 1;
      types[r.work_type] = (types[r.work_type] || 0) + 1;
      const c = r.client.trim();
      if (c) clients[c] = (clients[c] || 0) + 1;
      for (const f of r.submission_files || []) { files += 1; bytes += Number(f.size_bytes); }
    }
    const ranked = Object.values(people).sort((a, b) => b.list.length - a.list.length);
    const quiet = everyone ? members.filter((m) => m.active && m.user_id && !people[m.user_id]) : [];
    return {
      ranked, quiet, files, bytes,
      types: WORK_TYPES.filter((t) => types[t.id]).map((t) => ({ ...t, n: types[t.id] })).sort((a, b) => b.n - a.n),
      clients: Object.entries(clients).sort((a, b) => b[1] - a[1]),
    };
  }, [reports, members, everyone]);

  const nameOf = (id) => byId[id]?.full_name || "Former member";
  const month = monthName(start);
  const isThisMonth = isoDate(start) === isoDate(monthStart());

  function summaryText() {
    const lines = [`${COMPANY}: work report, ${month}`, `${reports.length} reports · ${stats.files} files (${formatBytes(stats.bytes)})`, "", "By person:"];
    for (const p of stats.ranked) {
      lines.push(`• ${nameOf(p.id)}: ${p.list.length} (${Object.entries(p.types).map(([t, n]) => `${typeOf(t).label.toLowerCase()} ${n}`).join(", ")})`);
    }
    if (stats.quiet.length) lines.push(`• Nothing logged: ${stats.quiet.map((m) => m.full_name).join(", ")}`);
    if (stats.types.length) lines.push("", "By type:", ...stats.types.map((t) => `• ${t.label}: ${t.n}`));
    if (stats.clients.length) lines.push("", "Top clients:", ...stats.clients.slice(0, 5).map(([c, n]) => `• ${c}: ${n}`));
    return lines.join("\n");
  }

  async function share() {
    const text = summaryText();
    setNote("");
    try {
      if (navigator.share) { await navigator.share({ title: `${COMPANY} report, ${month}`, text }); return; }
    } catch (e) {
      if (e?.name === "AbortError") return; // person closed the share sheet
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  function download() {
    const head = ["Date", "Person", "Role", "Type", "Title", "Client", "Notes", "Link", "Files", "Total size"];
    const rows = reports.map((r) => {
      const f = r.submission_files || [];
      return [r.work_date, nameOf(r.owner_id), byId[r.owner_id]?.title || "", typeOf(r.work_type).label, r.title, r.client, r.note, r.link,
        f.length, formatBytes(f.reduce((s, x) => s + Number(x.size_bytes), 0))];
    });
    // the BOM makes Excel read names with accents correctly
    const csv = "﻿" + [head, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `pace-kreatyv-${isoDate(start).slice(0, 7)}.csv` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setNote("Spreadsheet downloaded. Open it with Excel or Google Sheets.");
  }

  return (
    <section className="stack monthly">
      <div className="week-nav no-print">
        <button className="btn small ghost" aria-label="Previous month" onClick={() => setStart(addMonths(start, -1))}>‹</button>
        <strong>{month}</strong>
        <button className="btn small ghost" aria-label="Next month" disabled={isThisMonth} onClick={() => setStart(addMonths(start, 1))}>›</button>
      </div>
      <h2 className="print-only">{COMPANY}: work report, {month}</h2>
      {!everyone && <p className="muted small">This report only covers the people you've been given access to review.</p>}

      {error && <p className="error">{error}</p>}
      {!reports && !error && <p className="muted">Loading…</p>}
      {reports && stats && (
        <>
          {reports.length >= LIMIT && <p className="warn small">Showing the first {LIMIT} reports only.</p>}
          <div className="stats">
            <div><b>{reports.length}</b><span>reports</span></div>
            <div><b>{stats.files}</b><span>files · {formatBytes(stats.bytes)}</span></div>
            <div><b>{stats.ranked.length}</b><span>people logged</span></div>
          </div>

          <div className="row gap wrap no-print">
            <button className="btn primary small" disabled={!reports.length} onClick={share}>Share summary</button>
            <button className="btn small" disabled={!reports.length} onClick={download}>Download spreadsheet</button>
            <button className="btn small ghost" disabled={!reports.length} onClick={() => window.print()}>Print / PDF</button>
          </div>
          {note && <p className="ok small" role="status">{note}</p>}

          {!reports.length ? (
            <p className="muted empty">Nothing was logged in {month}.</p>
          ) : (
            <>
              <div className="card">
                <h3>By person</h3>
                <table className="table">
                  <thead><tr><th>Person</th><th>Work</th><th className="num">Total</th></tr></thead>
                  <tbody>
                    {stats.ranked.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{nameOf(p.id)}</strong><span className="muted small block">{byId[p.id]?.title}</span></td>
                        <td className="small">{Object.entries(p.types).map(([t, n]) => `${typeOf(t).icon} ${n}`).join("  ")}</td>
                        <td className="num"><strong>{p.list.length}</strong></td>
                      </tr>
                    ))}
                    {stats.quiet.map((m) => (
                      <tr key={m.user_id} className="faded">
                        <td><strong>{m.full_name}</strong><span className="muted small block">{m.title}</span></td>
                        <td className="small">Nothing logged</td>
                        <td className="num">0</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid2">
                <div className="card">
                  <h3>By type</h3>
                  <ul className="bars">
                    {stats.types.map((t) => (
                      <li key={t.id}>
                        <span className="small">{t.icon} {t.label}</span>
                        <span className="bar"><i style={{ width: `${(t.n / stats.types[0].n) * 100}%` }} /></span>
                        <strong className="small">{t.n}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="card">
                  <h3>Clients</h3>
                  {stats.clients.length ? (
                    <ul className="plain">
                      {stats.clients.slice(0, 10).map(([c, n]) => <li key={c} className="row between small"><span className="ellipsis">{c}</span><strong>{n}</strong></li>)}
                    </ul>
                  ) : <p className="muted small">No clients entered this month.</p>}
                </div>
              </div>

              <h3>All work</h3>
              {stats.ranked.map((p) => (
                <div key={p.id} className="card">
                  <strong>{nameOf(p.id)}</strong> <span className="muted small">· {p.list.length}</span>
                  <ul className="plain log">
                    {p.list.map((r) => (
                      <li key={r.id}>
                        <span className="muted small">{dayLabel(r.work_date)}</span>
                        <span>{typeOf(r.work_type).icon} {r.title}{r.client && <span className="muted"> · {r.client}</span>}</span>
                        {(r.submission_files || []).length > 0 && <span className="muted small">{r.submission_files.length} file{r.submission_files.length > 1 ? "s" : ""}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}

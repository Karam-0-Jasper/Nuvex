// Small shared building blocks: bottom sheet, form, searchable list with add/edit, tabs, notices.
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { from, run, useLoad } from "./db.js";

export const SchoolCtx = createContext(null);
/** { school, role, me, can(...roles), w (words), years, year (current), cur (currency), reloadSchool } */
export const useSchool = () => useContext(SchoolCtx);

export function Sheet({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [onClose]);
  return createPortal(
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={"sheet" + (wide ? " is-wide" : "")} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="btn ghost" onClick={onClose}>Close</button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}

/** size: "half" or "quarter" of the row (half is short for size="half"). */
export function Field({ label, hint, children, half, size = half ? "half" : "" }) {
  return (
    <label className={"field" + (size ? " " + size : "")}>
      <span className="field-l">{label}</span>
      {children}
      {hint ? <span className="field-h">{hint}</span> : null}
    </label>
  );
}

/**
 * fields: [{ k, label, type?: text|number|money|date|time|tel|email|textarea|select|check, options?: [[value, label]],
 *            required?, hint?, half?, placeholder? }]
 */
export function Form({ fields, initial = {}, submit = "Save", onSubmit, onDelete, deleteLabel = "Delete", children }) {
  const [v, setV] = useState(() => ({ ...initial }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  const set = (k, val) => setV((o) => ({ ...o, [k]: val }));
  async function go(e) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const out = {};
      for (const f of fields) {
        let x = v[f.k];
        if (f.type === "check") x = Boolean(x);
        else if (typeof x === "string") x = x.trim();
        if (x === "" || x === undefined) x = null;
        if ((f.type === "number" || f.type === "money") && x != null) x = Number(x);
        out[f.k] = x;
      }
      await onSubmit(out);
      if (live.current) setBusy(false); // forms that stay open after saving become usable again
    } catch (e2) { if (live.current) { setErr(e2.message); setBusy(false); } }
  }
  async function del() {
    setBusy(true); setErr("");
    try { await onDelete(); } catch (e2) { setErr(e2.message); setBusy(false); setSure(false); }
  }
  return (
    <form className="form" onSubmit={go}>
      {fields.map((f) => {
        const common = { value: v[f.k] ?? "", onChange: (e) => set(f.k, e.target.value), required: f.required, placeholder: f.placeholder };
        return (
          <Field key={f.k} label={f.label + (f.required ? "" : "")} hint={f.hint} half={f.half}>
            {f.type === "select" ? (
              <select {...common}>
                {f.required && v[f.k] ? null : <option value="">{f.empty || "—"}</option>}
                {f.options.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
              </select>
            ) : f.type === "textarea" ? (
              <textarea rows={f.rows || 3} {...common} />
            ) : f.type === "check" ? (
              <input type="checkbox" checked={Boolean(v[f.k])} onChange={(e) => set(f.k, e.target.checked)} />
            ) : (
              <input type={f.type === "money" ? "number" : f.type || "text"} inputMode={f.type === "money" ? "decimal" : f.type === "number" ? "numeric" : undefined}
                step={f.type === "money" ? "0.01" : f.step} min={f.min} max={f.max} autoComplete="off" {...common} />
            )}
          </Field>
        );
      })}
      {children}
      {err ? <p className="err" role="alert">{err}</p> : null}
      <div className="form-foot">
        <button className="btn pri" disabled={busy}>{busy ? "Saving…" : submit}</button>
        {onDelete ? (sure
          ? <button type="button" className="btn bad" disabled={busy} onClick={del}>Yes, {deleteLabel.toLowerCase()} for good</button>
          : <button type="button" className="btn ghost bad-ink" onClick={() => setSure(true)}>{deleteLabel}</button>) : null}
      </div>
    </form>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([id, label]) => (
        <button key={id} role="tab" type="button" aria-selected={value === id} className={"tab" + (value === id ? " is-on" : "")} onClick={() => onChange(id)}>{label}</button>
      ))}
    </div>
  );
}

export function Page({ title, back, actions, children, sub }) {
  return (
    <section className="page">
      <header className="page-head">
        {back ? <a className="back" href={"#/" + back} aria-label="Back"><Icon name="back" /></a> : null}
        <div className="page-t">
          <h1>{title}</h1>
          {sub ? <p className="sub">{sub}</p> : null}
        </div>
        <div className="page-a">{actions}</div>
      </header>
      {children}
    </section>
  );
}

export function Status({ q, empty, children }) {
  if (q.error && q.data == null) return <p className="note bad-ink" role="alert">{q.error} <button className="link" onClick={q.reload}>Try again</button></p>;
  if (q.data == null) return <p className="note">Loading…</p>;
  return (
    <>
      {q.stale ? <p className="note warn">No connection: showing the last saved copy.</p> : null}
      {Array.isArray(q.data) && !q.data.length && empty ? <p className="empty">{empty}</p> : children}
    </>
  );
}

export const Empty = ({ children }) => <p className="empty">{children}</p>;
export const Pill = ({ tone, children }) => <span className={"pill" + (tone ? " " + tone : "")}>{children}</span>;

// Line icons, all drawn on the same 24 grid (see .ic in styles.css).
const ICONS = {
  back: "M15 4 7 12l8 8", next: "m9 5 7 7-7 7", search: "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm4.8 11.3L20.5 20.5", person: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 21v-1c0-3 2.5-5 5-5h5c2.5 0 5 2 5 5v1",
};
export const Icon = ({ name, size = 22 }) => <svg className="ic" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={ICONS[name]} /></svg>;

/** A row in a list: big tap target with a title, a small line under it and something on the right ("›" = an arrow). */
export function Row({ title, sub, right, onClick, href, lead }) {
  const inner = (
    <>
      {lead}
      <span className="row-m"><span className="row-t">{title}</span>{sub ? <span className="row-s">{sub}</span> : null}</span>
      {right != null ? <span className="row-r">{right === "›" ? <Icon name="next" size={18} /> : right}</span> : null}
    </>
  );
  if (href) return <li><a className="row" href={href}>{inner}</a></li>;
  if (onClick) return <li><button type="button" className="row" onClick={onClick}>{inner}</button></li>;
  return <li><div className="row">{inner}</div></li>;
}

/**
 * A whole add / edit / delete screen for one simple table, scoped to the current school.
 * props: table, cacheKey, fields, title(row), sub(row), right(row), order, canWrite, addLabel, emptyText,
 *        defaults, filter(query) → query, search(row) → text, toRow(values) → extra columns,
 *        extra(row) → more to show under the form when editing a saved row
 */
export function Crud({ table, cacheKey, fields, title, sub, right, order = "name", asc = true, canWrite, addLabel = "Add", emptyText, defaults, filter, noun = "record", searchable = true, limit = 1000, after, extra }) {
  const { school } = useSchool();
  const key = `${school.id}:${cacheKey || table}`;
  const q = useLoad(key, () => {
    let b = from(table).select("*").eq("school_id", school.id);
    if (filter) b = filter(b);
    return run(b.order(order, { ascending: asc }).limit(limit));
  });
  const [edit, setEdit] = useState(null); // {} for new, row for edit
  const [find, setFind] = useState("");
  const rows = useMemo(() => {
    const t = find.trim().toLowerCase();
    return !t ? q.data || [] : (q.data || []).filter((r) => (String(title(r)) + " " + (sub?.(r) || "")).toLowerCase().includes(t));
  }, [q.data, find]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(values) {
    if (edit.id) await run(from(table).update(values).eq("id", edit.id));
    else await run(from(table).insert({ ...values, school_id: school.id }));
    setEdit(null); q.reload(); after?.();
  }
  async function remove() {
    await run(from(table).delete().eq("id", edit.id));
    setEdit(null); q.reload(); after?.();
  }
  return (
    <>
      <div className="bar">
        {searchable && (q.data || []).length > 6 ? <input className="search" type="search" placeholder="Search" aria-label="Search" value={find} onChange={(e) => setFind(e.target.value)} /> : <span />}
        {canWrite ? <button className="btn pri" onClick={() => setEdit({ ...(typeof defaults === "function" ? defaults() : defaults) })}>{addLabel}</button> : null}
      </div>
      <Status q={q} empty={emptyText || `No ${noun}s yet.`}>
        <ul className="list">
          {rows.map((r) => <Row key={r.id} title={title(r)} sub={sub?.(r)} right={right?.(r)} onClick={canWrite ? () => setEdit(r) : undefined} />)}
        </ul>
        {find && !rows.length ? <Empty>Nothing matches “{find}”.</Empty> : null}
      </Status>
      {edit ? (
        <Sheet title={edit.id ? `Edit ${noun}` : `New ${noun}`} onClose={() => setEdit(null)}>
          <Form fields={fields} initial={edit} onSubmit={save} onDelete={edit.id ? remove : undefined} />
          {edit.id && extra ? extra(edit) : null}
        </Sheet>
      ) : null}
    </>
  );
}

/** Renders children into a print-only layer on <body>; the app itself is hidden while printing. */
export function PrintArea({ children }) {
  return createPortal(<div className="print-only">{children}</div>, document.body);
}

export function Toast({ text, onDone }) {
  useEffect(() => { if (!text) return; const t = setTimeout(onDone, 3200); return () => clearTimeout(t); }, [text, onDone]);
  return text ? createPortal(<div className="toast" role="status">{text}</div>, document.body) : null;
}

export function useLabelId() { return useId(); }

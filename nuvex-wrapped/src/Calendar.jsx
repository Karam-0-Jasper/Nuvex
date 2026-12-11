import { useEffect, useMemo, useRef, useState } from "react";
import { dayKey, keyFromDate } from "./importers.js";
import { MONTH_NAMES, dayScore, isMe, plural, prettyDate } from "./year.js";

export default function Calendar({ year, days, setOpenDay }) {
  const today = keyFromDate(new Date());
  const max = useMemo(() => Math.max(1, ...Object.values(days).map(dayScore)), [days]);
  return (
    <div className="page">
      <header className="top">
        <div><div className="eyebrow">Day by day</div><h1 className="year">{year}</h1></div>
      </header>
      <p className="hint">Brighter days have more going on. Tap any day to see what's recorded and to write what you did.</p>
      <div className="cal">
        {MONTH_NAMES.map((name, mi) => {
          const first = new Date(year, mi, 1).getDay();
          const count = new Date(year, mi + 1, 0).getDate();
          return (
            <section key={name} className="month">
              <h2>{name}</h2>
              <div className="grid">
                {Array.from({ length: first }, (_, i) => <span key={`b${i}`} />)}
                {Array.from({ length: count }, (_, i) => {
                  const k = dayKey(year, mi + 1, i + 1);
                  const d = days[k];
                  const level = d ? Math.sqrt(dayScore(d) / max) : 0;
                  return (
                    <button
                      key={k}
                      disabled={k > today}
                      className={`${k === today ? "is-today" : ""} ${d?.journal ? "has-note" : ""}`}
                      style={{ "--lvl": level.toFixed(2) }}
                      onClick={() => setOpenDay(k)}
                      aria-label={`${prettyDate(k)}${d ? ", has records" : ""}`}
                    >{i + 1}</button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function DaySheet({ dayKey: k, day, journalText, aiNote, myName, onSave, onClose, isFuture }) {
  const [text, setText] = useState(journalText);
  const [saved, setSaved] = useState(false);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const close = () => { if (text !== journalText) onSave(text); onClose(); };
  const d = day || { photos: 0, videos: 0, msgs: 0, mine: 0, late: 0, chats: {}, snips: [], notes: [], posts: 0, postTexts: [] };
  const chats = Object.entries(d.chats).sort((a, b) => b[1] - a[1]);
  const nothing = !d.photos && !d.videos && !d.msgs && !d.posts && !d.notes.length;

  return (
    <div className="sheet-bg" onClick={close}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={prettyDate(k)} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && close()}>
        <header>
          <h2 ref={ref} tabIndex={-1}>{prettyDate(k)}</h2>
          <button className="x" onClick={close} aria-label="Close">×</button>
        </header>
        {aiNote && <p className="ai-note">{aiNote}</p>}

        {nothing ? <p className="hint">Nothing from your phone for this day.</p> : (
          <ul className="facts">
            {(d.photos > 0 || d.videos > 0) && <li>📷 {[d.photos && plural(d.photos, "photo"), d.videos && plural(d.videos, "video")].filter(Boolean).join(", ")}</li>}
            {d.msgs > 0 && <li>💬 {plural(d.msgs, "message")}{d.mine ? ` (${d.mine} from you)` : ""}: {chats.map(([c, n]) => `${c} ${n}`).join(", ")}</li>}
            {d.late > 0 && <li>🌙 {plural(d.late, "message")} after midnight</li>}
            {d.posts > 0 && <li>📣 {plural(d.posts, "post or comment", "posts or comments")}{d.postTexts.length ? ":" : ""}
              {d.postTexts.map((t, i) => <blockquote key={i}>{t}</blockquote>)}</li>}
            {d.notes.map((t, i) => <li key={`n${i}`}>📝 <blockquote>{t}</blockquote></li>)}
          </ul>
        )}
        {d.snips.length > 0 && (
          <details className="preview">
            <summary>Message excerpts (kept on this phone)</summary>
            <ul className="snips">{d.snips.map(([c, s, t], i) => <li key={i}><b>{isMe(s, myName) ? "You" : s}</b> <small>in {c}</small><br />{t}</li>)}</ul>
          </details>
        )}

        {isFuture ? <p className="hint">This day hasn't happened yet.</p> : (
          <>
            <label className="field-label" htmlFor="journal">What did you do this day?</label>
            <textarea id="journal" rows={5} value={text} onChange={(e) => { setText(e.target.value); setSaved(false); }}
              placeholder="Where you went, who you saw, what you worked on, how it felt." />
            <div className="row">
              <button className="btn primary" onClick={() => { onSave(text); setSaved(true); }}>{saved ? "Saved" : "Save"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

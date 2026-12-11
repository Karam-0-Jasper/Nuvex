import { useMemo, useState } from "react";
import { keyFromDate } from "./importers.js";
import { buildDigest, plainWrap, prettyDate } from "./year.js";

export default function Wrap({ settings, update, sources, journal, writeJournal, wraps, setWraps, year, years, days, stats, setOpenDay, setTab }) {
  const today = keyFromDate(new Date());
  const isThisYear = year === new Date().getFullYear();
  const saved = wraps[year];
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const sourceList = Object.values(sources).map((s) =>
    s.kind === "media" ? "photo & video dates" : s.kind === "chat" ? `WhatsApp chat "${s.label}"` : s.kind === "social" ? `social data (${s.label})` : `notes (${s.label})`);
  const digest = useMemo(
    () => (asking ? buildDigest({ days, stats, year, settings, sourceList }) : ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [asking, days, stats, year, settings.includeText, settings.includeSnippets, settings.myName, sources],
  );

  async function makeWrap() {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/wrap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ year, digest }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `The server answered ${res.status}.`);
      setWraps((w) => ({ ...w, [year]: { result: data, at: Date.now() } }));
      setAsking(false);
    } catch (e) {
      setError(e instanceof TypeError ? "No connection. Your data is safe here; try again when you're online." : e.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="page">
      <header className="top">
        <div>
          <div className="eyebrow">Wrapped</div>
          <h1 className="year">{year}</h1>
        </div>
        {years.length > 1 && (
          <select aria-label="Year" value={year} onChange={(e) => update({ year: +e.target.value })}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
      </header>

      {isThisYear && (
        <section className="card today">
          <h2>Today, {prettyDate(today)}</h2>
          <textarea
            rows={3}
            placeholder="What did you do today? Who did you see? What went well or badly?"
            defaultValue={journal[today] || ""}
            key={today}
            onBlur={(e) => writeJournal(today, e.target.value)}
          />
          <p className="hint">Saved on this phone when you tap away. Write a line a day and your wrap gets far more accurate.</p>
        </section>
      )}

      <section className="card numbers">
        <h2>The numbers</h2>
        {stats.activeDays ? (
          <>
            <div className="stats">
              <Stat n={stats.activeDays} label="days recorded" />
              <Stat n={stats.photos} label="photos" />
              <Stat n={stats.msgs} label="messages" />
              <Stat n={stats.journalDays} label="diary days" />
            </div>
            <ul className="plain">{plainWrap(stats, year).slice(1).map((l) => <li key={l}>{l}</li>)}</ul>
            {stats.topDay && (
              <button className="link" onClick={() => setOpenDay(stats.topDay)}>Your biggest day: {prettyDate(stats.topDay)} →</button>
            )}
          </>
        ) : (
          <div className="empty">
            <p>Nothing here for {year} yet.</p>
            <button className="btn" onClick={() => setTab("add")}>Add photos, chats or notes</button>
          </div>
        )}
      </section>

      {!saved && !asking && stats.activeDays > 0 && (
        <section className="card cta">
          <h2>Get your AI review</h2>
          <p>A story of your year, the days that stood out, what went well, what went wrong, and what to keep, stop and start in {year + 1}.</p>
          {isThisYear && <p className="hint">The year isn't over. You can make it now and make it again later.</p>}
          <button className="btn primary" onClick={() => setAsking(true)}>Make my wrap</button>
        </section>
      )}

      {asking && (
        <section className="card">
          <h2>Check what gets sent</h2>
          <p>Only text goes to the AI, never photos or files. You choose how much:</p>
          <label className="check">
            <input type="checkbox" checked={settings.includeText} onChange={(e) => update({ includeText: e.target.checked })} />
            <span>Include my notes and post text <small>(your diary is always included; it's the point)</small></span>
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.includeSnippets} onChange={(e) => update({ includeSnippets: e.target.checked })} />
            <span>Include short excerpts of WhatsApp messages <small>(more accurate, less private; other people's words too)</small></span>
          </label>
          <details className="preview">
            <summary>See exactly what will be sent ({Math.round(digest.length / 1000)}k characters)</summary>
            <pre>{digest}</pre>
          </details>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            <button className="btn" onClick={() => setAsking(false)} disabled={busy}>Cancel</button>
            <button className="btn primary" onClick={makeWrap} disabled={busy}>{busy ? "Writing your wrap… (up to a minute)" : "Send & make my wrap"}</button>
          </div>
        </section>
      )}

      {saved && <AiWrap wrap={saved.result} at={saved.at} year={year} setOpenDay={setOpenDay} onRedo={() => setAsking(true)} />}
    </div>
  );
}

const Stat = ({ n, label }) => (
  <div className="stat"><b>{n.toLocaleString()}</b><span>{label}</span></div>
);

function wrapAsText(w, year) {
  const sec = (title, items) => (items?.length ? `\n${title}\n${items.map((i) => `- ${i}`).join("\n")}\n` : "");
  return `${w.title} (${year})\n${w.headline}\n\n${w.story}\n` +
    sec("What went well", w.wins) +
    sec("What went wrong", w.mistakes.map((m) => `${m.what} (${m.evidence})`)) +
    sec(`Keep doing in ${year + 1}`, w.keep) + sec("Stop", w.stop) + sec("Start", w.start) +
    (w.oneThing ? `\nThe one thing: ${w.oneThing}\n` : "");
}

function AiWrap({ wrap: w, at, year, setOpenDay, onRedo }) {
  const [copied, setCopied] = useState("");
  async function share() {
    const text = wrapAsText(w, year);
    try {
      if (navigator.share) { await navigator.share({ title: `My ${year} wrapped`, text }); return; }
      await navigator.clipboard.writeText(text);
      setCopied("Copied");
    } catch { /* closed the share sheet */ }
  }
  return (
    <div className="wrap">
      <section className="slide s1">
        <div className="eyebrow">Your {year}</div>
        <h2 className="big">{w.title}</h2>
        <p className="lead">{w.headline}</p>
      </section>
      <section className="slide s2"><p className="story">{w.story}</p></section>

      {w.keyDays.length > 0 && (
        <section className="card">
          <h2>Days that stood out</h2>
          <ul className="days">
            {w.keyDays.map((d) => (
              <li key={d.date}><button onClick={() => setOpenDay(d.date)}><b>{prettyDate(d.date)}</b><span>{d.what}</span></button></li>
            ))}
          </ul>
        </section>
      )}

      {w.months.length > 0 && (
        <section className="card">
          <h2>Month by month</h2>
          <dl className="months">{w.months.map((m) => <div key={m.month}><dt>{m.month}</dt><dd>{m.summary}</dd></div>)}</dl>
        </section>
      )}

      <section className="card good"><h2>What went well</h2><ul>{w.wins.map((x) => <li key={x}>{x}</li>)}</ul></section>
      {w.mistakes.length > 0 && (
        <section className="card bad">
          <h2>What went wrong</h2>
          <ul>{w.mistakes.map((m) => <li key={m.what}>{m.what}<small>{m.evidence}</small></li>)}</ul>
        </section>
      )}
      {w.patterns.length > 0 && <section className="card"><h2>Your patterns</h2><ul>{w.patterns.map((x) => <li key={x}>{x}</li>)}</ul></section>}

      <section className="card next">
        <h2>Going into {year + 1}</h2>
        <div className="kss">
          <div><h3>Keep</h3><ul>{w.keep.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><h3>Stop</h3><ul>{w.stop.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><h3>Start</h3><ul>{w.start.map((x) => <li key={x}>{x}</li>)}</ul></div>
        </div>
      </section>
      {w.oneThing && <section className="slide s3"><div className="eyebrow">If you change one thing</div><p className="lead">{w.oneThing}</p></section>}

      <p className="hint">{w.dataNote} Made {new Date(at).toLocaleDateString()}. Written by AI from your data; it can be wrong.</p>
      <div className="row">
        <button className="btn" onClick={onRedo}>Make it again</button>
        <button className="btn primary" onClick={share}>{copied || "Share as text"}</button>
      </div>
    </div>
  );
}

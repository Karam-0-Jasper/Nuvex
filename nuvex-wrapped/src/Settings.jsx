import { useMemo } from "react";
import { senderList } from "./year.js";

export default function Settings({ settings, update, sources, onWipe }) {
  const senders = useMemo(() => senderList(sources), [sources]);
  return (
    <div className="page">
      <header className="top"><div><div className="eyebrow">Settings</div><h1 className="year">You</h1></div></header>

      <section className="card">
        <h2>Your name in WhatsApp</h2>
        <p className="guide">So the app knows which messages are yours (for “sent by you” and late-night counts).</p>
        {senders.length > 0 ? (
          <select value={settings.myName} onChange={(e) => update({ myName: e.target.value })} aria-label="Your name in chats">
            <option value="">Pick your name…</option>
            {senders.slice(0, 50).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        ) : <p className="hint">Add a WhatsApp chat first.</p>}
        {senders[0] && !settings.myName && <p className="hint">Probably “{senders[0]}”: it's in the most chats.</p>}
      </section>

      <section className="card">
        <h2>Dates like 03/04</h2>
        <p className="guide">Is that 3 April or March 4? Usually worked out automatically. Changes apply to files you add after this, so re-add a chat to fix it.</p>
        <select value={settings.dateOrder} onChange={(e) => update({ dateOrder: e.target.value })} aria-label="Date order">
          <option value="auto">Work it out (default)</option>
          <option value="mdy">Month first (03/04 = March 4)</option>
          <option value="dmy">Day first (03/04 = 3 April)</option>
        </select>
      </section>

      <section className="card">
        <h2>Privacy</h2>
        <label className="check">
          <input type="checkbox" checked={settings.includeText} onChange={(e) => update({ includeText: e.target.checked })} />
          <span>Send my notes and post text to the AI</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.includeSnippets} onChange={(e) => update({ includeSnippets: e.target.checked })} />
          <span>Send short WhatsApp excerpts to the AI</span>
        </label>
      </section>

      <section className="card danger">
        <h2>Delete everything</h2>
        <p className="guide">Removes every source, diary entry and wrap from this phone. This can't be undone.</p>
        <button className="btn bad" onClick={() => confirm("Delete all your Wrapped data from this phone? This can't be undone.") && onWipe()}>
          Delete all my data
        </button>
      </section>
    </div>
  );
}

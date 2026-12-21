import { useState } from "react";

export default function Consent({ onAgree }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="consent">
      <div className="hero">
        <div className="eyebrow">Nuvex Wrapped</div>
        <h1>Your year,<br />wrapped.</h1>
        <p>Look back at what you actually did, day by day, and get an honest review of what to keep, stop and start next year.</p>
      </div>

      <section className="card">
        <h2>Before you start</h2>
        <ul className="plain">
          <li><b>You choose what it sees.</b> Your phone doesn't let any app read WhatsApp, Facebook or your gallery on its own, so you hand over files yourself: photos you pick, chats you export, your notes. Nothing is read until you pick it.</li>
          <li><b>It stays on this phone.</b> Files are read here. From photos, only the date each one was taken is kept, never the picture.</li>
          <li><b>The AI review is optional.</b> When you ask for it, a text summary (counts per day, your notes and diary) is sent to Claude, an AI by Anthropic, through our server. You see exactly what gets sent first. We don't store it.</li>
          <li><b>You can delete everything</b> anytime in Settings.</li>
        </ul>
      </section>

      <label className="check">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>I understand and I'm choosing to use my own data.</span>
      </label>
      <button className="btn primary big" disabled={!ok} onClick={onAgree}>Start</button>
    </div>
  );
}

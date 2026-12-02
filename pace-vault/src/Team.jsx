// The team wall on the home screen: everyone's face (initials), role, and this week's count.
// Tapping opens that person's page, for people this viewer is allowed to see (the database also enforces it).
const PALETTE = ["#f5b301", "#ff6b4a", "#4ec9b0", "#6c8cff", "#e86fd3", "#59c36a", "#ff9f43", "#3fb5e8"];

export const initials = (name) => name.replace(/\(.*?\)/g, "").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
export function colorFor(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function Avatar({ name, size = 48 }) {
  return (
    <span className="avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.36, background: colorFor(name) }}>
      {initials(name)}
    </span>
  );
}

export default function TeamWall({ members, me, canSee, weekCounts, openCounts, onOpen }) {
  const list = members.filter((m) => m.active).sort((a, b) => (b.is_boss - a.is_boss) || a.full_name.localeCompare(b.full_name));
  return (
    <ul className="wall">
      {list.map((m) => {
        const open = m.user_id && canSee(m.user_id);
        const week = weekCounts[m.user_id];
        const due = openCounts[m.user_id];
        const body = (
          <>
            <Avatar name={m.full_name} size={52} />
            <span className="wall-name">{m.full_name.replace(/\s*\(.*\)/, "")}{m.user_id === me && <span className="muted"> (you)</span>}</span>
            <span className="wall-role">{m.title}</span>
            <span className="wall-meta">
              {!m.user_id ? <span className="muted">Not signed up yet</span> : open ? (
                <>
                  <span>{week || 0} this week</span>
                  {due ? <span className="pill">{due} due</span> : null}
                </>
              ) : null}
            </span>
          </>
        );
        return (
          <li key={m.email}>
            {open
              ? <button className="wall-card" onClick={() => onOpen(m)} aria-label={`Open ${m.full_name}'s work`}>{body}</button>
              : <div className="wall-card static">{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}

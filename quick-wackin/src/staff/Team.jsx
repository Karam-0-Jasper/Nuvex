import { Err, ROLE, Wait, db, run, staffCall, useDo, useLoad } from "./lib.jsx";

const CAN = { owner: "Everything", manager: "Everything except this page", kitchen: "Orders, counter, food, stock", rider: "Only their deliveries" };
export default function Team({ me }) {
  const { data, error, again } = useLoad(() => run(db.from("staff").select("*").order("created_at")));
  const { act, busy, error: failed } = useDo(again);
  if (!data) return <Wait error={error} />;
  const change = (p, patch) => act(() => staffCall({ action: "change", user_id: p.user_id, ...patch }));
  const add = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (await act(() => staffCall({ action: "add", ...Object.fromEntries(new FormData(form)) }))) form.reset();
  };
  return (
    <>
      <Err>{error || failed}</Err>
      <ul className="foods team">{data.map((p) => (
        <li key={p.user_id} className={p.active ? "" : "off"}><div>
          <h2 className="dish">{p.name}</h2>
          <p>{p.active ? CAN[p.role] : "Switched off, cannot sign in here"}</p>
          <p className="acts">
            {p.user_id === me.user_id ? <span>You, {ROLE[p.role].toLowerCase()}</span> : <>
              <select aria-label={`${p.name}'s job`} value={p.role} disabled={busy} onChange={(e) => change(p, { role: e.target.value })}>{Object.entries(ROLE).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
              <button disabled={busy} onClick={() => (!p.active || confirm(`Switch off ${p.name}? They can't use the staff pages until you switch them on.`)) && change(p, { active: !p.active })}>{p.active ? "Switch off" : "Switch on"}</button>
            </>}
            <button disabled={busy} onClick={() => { const v = prompt(`New password for ${p.name}, at least 8 characters`); if (v) change(p, { password: v }); }}>New password</button>
          </p>
        </div></li>
      ))}</ul>
      <form className="login" onSubmit={add}>
        <h2 className="sub">Add someone</h2>
        <label className="field">Name<input id="t-name" name="name" required maxLength="60" autoComplete="off" /></label>
        <label className="field">Job<select id="t-role" name="role" defaultValue="kitchen">{Object.entries(ROLE).map(([id, l]) => <option key={id} value={id}>{l}: {CAN[id].toLowerCase()}</option>)}</select></label>
        <label className="field">Email they sign in with<input id="t-email" name="email" type="email" required autoComplete="off" /></label>
        <label className="field">First password<input id="t-pass" name="password" required minLength="8" autoComplete="off" /></label>
        <button className="go" disabled={busy}>Add</button>
        <p className="fine">No email is sent. Tell them the password yourself.</p>
      </form>
    </>
  );
}

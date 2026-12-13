import { useMemo, useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Empty, Field, Form, Page, Pill, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { useMembers } from "../data.js";
import { ROLE_HELP, ROLES } from "../config.js";
import { FONTS, PALETTES, SHAPES, themeId, themeParts, themeVars, THEME_COUNT } from "../themes.js";
import { appUrl, go, groupCode, longDate, shrinkImage } from "../util.js";

export default function Settings({ tab = "profile" }) {
  const { can } = useSchool();
  if (!can("admin")) return <Page title="About this school" back="more"><About /></Page>;
  return (
    <Page title="School settings" back="more">
      <Tabs tabs={[["profile", "Details"], ["look", "Look"], ["year", "School year"], ["access", "Online"]]} value={tab} onChange={(t) => go(`settings/${t}`)} />
      {tab === "profile" ? <Profile /> : null}
      {tab === "look" ? <Look /> : null}
      {tab === "year" ? <Years /> : null}
      {tab === "access" ? <Online /> : null}
    </Page>
  );
}

function About() {
  const { school } = useSchool();
  return <dl className="info">{[["Name", school.name], ["School code", school.code], ["Motto", school.motto], ["Address", school.address], ["Phone", school.phone], ["Email", school.email], ["Head of school", school.head_name], ["Look", themeParts(school.theme).name]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

const save = async (school, v, reload) => { await run(from("schools").update(v).eq("id", school.id)); await reload(); };

function Profile() {
  const { school, reloadSchool } = useSchool();
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  async function logo(e) {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { await save(school, { logo: await shrinkImage(f, 200, 0.9, "image/png") }, reloadSchool); setErr(""); } catch (e2) { setErr(e2.message); }
  }
  return (
    <>
      <div className="who">
        {school.logo ? <img className="logo-big" src={school.logo} alt="School logo" /> : <span className="logo-big">{school.name[0]}</span>}
        <div className="stack">
          <label className="btn">{school.logo ? "Change logo" : "Add logo"}<input type="file" accept="image/*" hidden onChange={logo} /></label>
          {school.logo ? <button className="btn ghost" onClick={() => save(school, { logo: null }, reloadSchool)}>Remove logo</button> : null}
        </div>
      </div>
      {err ? <p className="err" role="alert">{err}</p> : null}
      <Form key={school.id + school.name} initial={school} submit={ok ? "Saved ✓" : "Save details"} fields={[
        { k: "name", label: "School name", required: true },
        { k: "code", label: "School code", required: true, hint: "Changing it breaks links you have already shared (applications and portal)." },
        { k: "kind", label: "Kind of school", type: "select", required: true, options: [["high", "High school"], ["university", "University or college"]] },
        { k: "motto", label: "Motto" }, { k: "address", label: "Address" },
        { k: "phone", label: "Phone", type: "tel", half: true }, { k: "email", label: "Email", type: "email", half: true },
        { k: "head_name", label: "Name of the head of school", hint: "Printed under the signature line on documents." },
        { k: "pass_mark", label: "Pass mark", type: "number", required: true, min: 1, max: 100, half: true },
        { k: "currency", label: "Money", type: "select", required: true, options: [["USD", "US dollars ($)"], ["LRD", "Liberian dollars (L$)"]], half: true },
      ]} onSubmit={async (v) => { v.code = String(v.code).toLowerCase(); await save(school, v, reloadSchool); setOk(true); }} />
    </>
  );
}

/** Choose one of the 1,000 looks: by parts (colour, letters, shape, light/dark), or by number, or "surprise me". */
function Look() {
  const { school, reloadSchool } = useSchool();
  const start = themeParts(school.theme);
  const [p, setP] = useState(PALETTES.indexOf(start.palette));
  const [f, setF] = useState(FONTS.indexOf(start.font));
  const [s, setS] = useState(SHAPES.indexOf(start.shape));
  const [dark, setDark] = useState(start.dark);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const id = themeId(p, f, s, dark);
  const parts = themeParts(id);
  const changed = id !== school.theme;
  const setId = (n) => { const t = themeParts(n); setP(PALETTES.indexOf(t.palette)); setF(FONTS.indexOf(t.font)); setS(SHAPES.indexOf(t.shape)); setDark(t.dark); };
  async function apply() {
    setBusy(true); setErr("");
    try { await save(school, { theme: id }, reloadSchool); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const preview = useMemo(() => themeVars(id), [id]);
  return (
    <>
      <p className="note">{THEME_COUNT.toLocaleString()} looks. Everyone at the school sees the one you choose, and it colours report cards, letters and ID cards too.</p>
      <div className="preview" style={preview} data-shape={parts.shape.id}>
        <div className="pv-top">{school.logo ? <img src={school.logo} alt="" /> : <span className="brand-mark">{school.name[0]}</span>}<b>{school.name}</b></div>
        <div className="pv-body">
          <h3>Look no. {id + 1}</h3>
          <p>{parts.name}</p>
          <div className="pv-row"><span className="btn pri">Save</span><span className="btn">Cancel</span><span className="pill">active</span></div>
          <div className="pv-card"><b>Grade 10A</b><span>34 students · 96% present</span></div>
        </div>
      </div>
      <h2 className="h">Colour</h2>
      <div className="swatches" role="radiogroup" aria-label="Colour">
        {PALETTES.map((pal, i) => (
          <button key={pal.name} role="radio" aria-checked={p === i} title={pal.name} aria-label={pal.name} className={"sw" + (p === i ? " is-on" : "")}
            style={{ background: `hsl(${pal.h} ${pal.s}% ${dark ? 66 : 36}%)` }} onClick={() => setP(i)} />
        ))}
      </div>
      <p className="field-h">{PALETTES[p].name}</p>
      <h2 className="h">Letters</h2>
      <div className="chips">{FONTS.map((x, i) => <button key={x.name} className={"chip" + (f === i ? " is-on" : "")} style={{ fontFamily: x.body }} onClick={() => setF(i)}>{x.name}</button>)}</div>
      <h2 className="h">Shape</h2>
      <div className="chips">{SHAPES.map((x, i) => <button key={x.name} className={"chip" + (s === i ? " is-on" : "")} style={{ borderRadius: x.radius }} onClick={() => setS(i)}>{x.name}</button>)}</div>
      <h2 className="h">Light or dark</h2>
      <p className="field-h">Used on the school's public pages, the parent portal and printed papers. Inside the app, everyone sees pure white or pure black (following their phone, or the button at the top), with the school's colour, letters and corners.</p>
      <div className="chips"><button className={"chip" + (!dark ? " is-on" : "")} onClick={() => setDark(false)}>Light</button><button className={"chip" + (dark ? " is-on" : "")} onClick={() => setDark(true)}>Dark</button></div>
      <div className="bar wrap">
        <label className="field"><span className="field-l">Or type a look number (1 to {THEME_COUNT})</span>
          <input type="number" min={1} max={THEME_COUNT} value={id + 1} onChange={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= THEME_COUNT) setId(n - 1); }} /></label>
        <button className="btn" onClick={() => setId(Math.floor(Math.random() * THEME_COUNT))}>Surprise me</button>
      </div>
      {err ? <p className="err" role="alert">{err}</p> : null}
      <div className="actions"><button className="btn pri" disabled={!changed || busy} onClick={apply}>{busy ? "Saving…" : changed ? "Use this look" : "This is your look now"}</button></div>
    </>
  );
}

function Years() {
  const { school, years, year, reloadYears } = useSchool();
  const [name, setName] = useState("");
  const [copy, setCopy] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  async function start(e) {
    e.preventDefault();
    if (!sure) return setSure(true);
    setBusy(true); setErr("");
    try { await rpc("new_year", { p_school: school.id, p_name: name.trim(), p_copy: copy }); await reloadYears(); refresh(`${school.id}:`); setName(""); setSure(false); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }
  async function makeCurrent(y) {
    setErr("");
    try {
      await run(from("years").update({ is_current: false }).eq("school_id", school.id));
      await run(from("years").update({ is_current: true }).eq("id", y.id));
      await reloadYears(); refresh(`${school.id}:`);
    } catch (e2) { setErr(e2.message); }
  }
  return (
    <>
      <p className="note">The current school year is <b>{year?.name || "not set"}</b>. Fees, classes and the home screen follow it. Old years and their records stay for transcripts.</p>
      <ul className="list">{years.map((y) => <Row key={y.id} title={y.name} right={y.is_current ? <Pill tone="good">current</Pill> : <button className="btn" onClick={() => makeCurrent(y)}>Make current</button>} />)}</ul>
      <h2 className="h">Start a new school year</h2>
      <form className="form" onSubmit={start}>
        <Field label="Name"><input required maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setSure(false); }} placeholder="2027/2028" /></Field>
        <label className="check"><input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} /> Copy this year's classes and subjects (without students or marks)</label>
        {err ? <p className="err" role="alert">{err}</p> : null}
        <button className="btn pri" disabled={busy || !name.trim()}>{sure ? `Yes, start ${name.trim()} now` : "Start new year"}</button>
        {sure ? <p className="field-h">After this, move each class's students into their new class (Classes → a class → Setup → Move everyone).</p> : null}
      </form>
    </>
  );
}

function Online() {
  const { school, reloadSchool } = useSchool();
  const links = [["Applications", appUrl(`apply/${school.code}`)], ["Student and parent portal", appUrl(`portal/${school.code}`)], ["Check a document", appUrl("verify")]];
  return (
    <>
      <Form key={String(school.admissions_on) + school.portal_on} initial={school} submit="Save" fields={[
        { k: "admissions_on", label: "Take applications online", type: "check" },
        { k: "portal_on", label: "Let students and parents use the portal", type: "check" },
      ]} onSubmit={(v) => save(school, v, reloadSchool)} />
      <h2 className="h">Links to share</h2>
      <ul className="list">{links.map(([k, v]) => <Row key={k} title={k} sub={v} right={<button className="btn" onClick={() => navigator.clipboard?.writeText(v)}>Copy</button>} />)}</ul>
    </>
  );
}

/** Logins: who can sign in to the school and with which role. People join with a one-time code. */
export function Team() {
  const { school, me, can } = useSchool();
  const members = useMembers();
  const codes = useLoad(`${school.id}:codes`, () => run(from("join_codes").select("*").eq("school_id", school.id).is("used_by", null).order("expires_at", { ascending: false })));
  const [adding, setAdding] = useState(false);
  const [made, setMade] = useState(null);
  const [edit, setEdit] = useState(null);
  if (!can("admin")) return <Page title="Logins & roles" back="more"><Empty>Only administrators manage logins.</Empty></Page>;
  const roleOpts = Object.entries(ROLES);
  const msg = (c) => `You've been added to ${school.name} on Nuvex School as ${ROLES[c.role]}.\n1. Open ${appUrl("")}\n2. Create a login with your email\n3. Choose “I have a join code” and type: ${c.code}\nThe code works once and runs out on ${longDate(c.expires_at)}.`;
  return (
    <Page title="Logins & roles" back="more" actions={<button className="btn pri" onClick={() => { setMade(null); setAdding(true); }}>Add a person</button>}>
      <Status q={members}>
        <ul className="list">{(members.data || []).map((m) => (
          <Row key={m.user_id} title={m.name + (m.user_id === me.id ? " (you)" : "")} sub={ROLES[m.role]} right={m.user_id === me.id ? "" : "Change"} onClick={m.user_id === me.id ? undefined : () => setEdit(m)} />
        ))}</ul>
      </Status>
      {(codes.data || []).length ? (
        <>
          <h2 className="h">Waiting to join</h2>
          <ul className="list">{codes.data.map((c) => <Row key={c.code} title={c.name} sub={`${ROLES[c.role]} · code ${groupCode(c.code)} · until ${longDate(c.expires_at)}`}
            right={<button className="btn ghost" onClick={async () => { await run(from("join_codes").delete().eq("code", c.code)); codes.reload(); }}>Cancel</button>} />)}</ul>
        </>
      ) : null}
      <h2 className="h">What each role can do</h2>
      <dl className="info">{roleOpts.map(([k, v]) => <div key={k}><dt>{v}</dt><dd>{ROLE_HELP[k]}</dd></div>)}</dl>
      {adding ? (
        <Sheet title="Add a person" onClose={() => setAdding(false)}>
          {made ? (
            <div className="pinbox">
              <span>Join code for {made.name}</span><b>{groupCode(made.code)}</b><small>Works once, for 14 days.</small>
              <a className="btn pri" href={`https://wa.me/?text=${encodeURIComponent(msg(made))}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
              <button className="btn" onClick={() => navigator.clipboard?.writeText(msg(made))}>Copy the message</button>
            </div>
          ) : (
            <Form submit="Make a join code" initial={{ role: "teacher" }} fields={[
              { k: "name", label: "Their name", required: true },
              { k: "role", label: "Role", type: "select", required: true, options: roleOpts, hint: "You can change it later." },
            ]} onSubmit={async (v) => {
              const code = await rpc("make_join_code", { p_school: school.id, p_role: v.role, p_name: v.name });
              setMade({ ...v, code, expires_at: new Date(Date.now() + 14 * 864e5).toISOString() }); codes.reload();
            }} />
          )}
        </Sheet>
      ) : null}
      {edit ? (
        <Sheet title={edit.name} onClose={() => setEdit(null)}>
          <Form initial={edit} deleteLabel="Remove from the school" fields={[{ k: "name", label: "Name", required: true }, { k: "role", label: "Role", type: "select", required: true, options: roleOpts }]}
            onSubmit={async (v) => { await run(from("members").update(v).eq("school_id", school.id).eq("user_id", edit.user_id)); setEdit(null); members.reload(); }}
            onDelete={async () => { await run(from("members").delete().eq("school_id", school.id).eq("user_id", edit.user_id)); setEdit(null); members.reload(); }}>
            <p className="field-h">Removing someone stops their access at once. Marks and records they entered stay.</p>
          </Form>
        </Sheet>
      ) : null}
    </Page>
  );
}

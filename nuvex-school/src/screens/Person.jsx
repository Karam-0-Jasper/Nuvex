// One login's profile: a page the whole staff can open. Each person fills in their own; the admin sets name and role.
import { useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Empty, Form, Icon, Page, Row, Sheet, Status, useSchool } from "../ui.jsx";
import { useClasses, useMembers } from "../data.js";
import { ROLES } from "../config.js";
import { shrinkImage } from "../util.js";

export default function Person({ id, back }) {
  const { school, me, can, year, w, reloadSchool } = useSchool();
  const mine = id === me.id;
  const members = useMembers();
  const classes = useClasses();
  const p = members.data?.find((m) => m.user_id === id);
  const photo = useLoad(`${school.id}:face:${id}`, async () => (await run(from("member_photos").select("data").eq("school_id", school.id).eq("user_id", id)))[0]?.data || "");
  const teaches = useLoad(`${school.id}:subjects:of:${id}`, () => run(from("subjects").select("id, name, class_id").eq("school_id", school.id).eq("teacher_id", id).order("name")));
  const [edit, setEdit] = useState(false);
  const [err, setErr] = useState("");
  if (!p) return <Page title="Profile" back={back}><Status q={members}><Empty>That person is no longer at the school.</Empty></Status></Page>;
  async function pick(e) {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { await run(from("member_photos").upsert({ school_id: school.id, user_id: me.id, data: await shrinkImage(f, 260, 0.72) }, { onConflict: "school_id,user_id" })); photo.reload(); setErr(""); } catch (e2) { setErr(e2.message); }
  }
  const face = photo.data ? <img src={photo.data} alt={`Photo of ${p.name}`} /> : <Icon name="person" size={40} />;
  const cls = (cid) => classes.data?.find((c) => c.id === cid);
  const now = (teaches.data || []).filter((s) => cls(s.class_id)?.year_id === year?.id);
  const sponsors = (classes.data || []).filter((c) => c.sponsor_id === id && c.year_id === year?.id);
  const opens = mine || can("admin", "registrar");
  return (
    <Page title={p.name} back={back} sub={[p.title, ROLES[p.role]].filter(Boolean).join(" · ")}>
      <div className="who">
        {mine ? <label className="photo is-file">{face}<span className={photo.data ? "photo-c" : ""}>{photo.data ? "Change" : "Add photo"}</span><input type="file" accept="image/*" aria-label="Your photo" onChange={pick} /></label> : <span className="photo">{face}</span>}
        <div className="who-m">
          <p><b>{school.name}</b><span>{ROLES[p.role]}</span></p>
          {p.phone ? <p><b><a href={`tel:${p.phone}`}>{p.phone}</a></b><span>Phone</span></p> : null}
          {mine ? <button className="btn" onClick={() => setEdit(true)}>Edit my profile</button> : null}
        </div>
      </div>
      {err ? <p className="err" role="alert">{err}</p> : null}
      {p.about ? <><h2 className="h">About</h2><p className="pre">{p.about}</p></> : null}
      {now.length || sponsors.length ? (
        <><h2 className="h">Teaches this year</h2>
          <ul className="list">
            {now.map((s) => <Row key={s.id} href={opens ? `#/gradebook/${s.id}` : `#/class/${s.class_id}`} title={cls(s.class_id).name} sub={s.name} right={opens ? "Gradebook" : "›"} />)}
            {sponsors.map((c) => <Row key={c.id} href={`#/class/${c.id}`} title={c.name} sub={w.sponsor} right="›" />)}
          </ul></>
      ) : mine && can("teacher") ? <Empty>No {w.classes} with your name on them yet. <a href="#/gradebook">Start one in your gradebook</a>.</Empty> : null}
      {edit ? (
        <Sheet title="My profile" onClose={() => setEdit(false)}>
          <Form initial={p} fields={[
            ...(can("admin") ? [{ k: "name", label: "Name", required: true }] : []),
            { k: "title", label: "Job title", placeholder: "Mathematics teacher" }, { k: "phone", label: "Phone", type: "tel", hint: "Staff at your school can see it." },
            { k: "about", label: "About you", type: "textarea", placeholder: "What you studied, what you teach, when to reach you" },
          ]} onSubmit={async (v) => { await rpc("save_my_profile", { p_school: school.id, p: v }); await Promise.all([members.reload(), reloadSchool()]); refresh(`${school.id}:members`); setEdit(false); }}>
            {can("admin") ? null : <p className="field-h">Your name is set by the school's administrator, because it stands on papers.</p>}
          </Form>
        </Sheet>
      ) : null}
    </Page>
  );
}

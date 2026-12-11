import { useEffect, useMemo, useState } from "react";
import { load, save, wipeAll, DEFAULT_SETTINGS } from "./store.js";
import { keyFromDate } from "./importers.js";
import { mergeYear, yearStats } from "./year.js";
import Consent from "./Consent.jsx";
import Wrap from "./Wrap.jsx";
import Calendar, { DaySheet } from "./Calendar.jsx";
import AddData from "./AddData.jsx";
import Settings from "./Settings.jsx";

const TABS = [
  { id: "wrap", label: "Wrap", icon: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" },
  { id: "days", label: "Days", icon: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4" },
  { id: "add", label: "Add data", icon: "M12 5v14M5 12h14" },
  { id: "settings", label: "Settings", icon: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4" },
];

const initial = load();

export default function App() {
  const [settings, setSettings] = useState(initial.settings);
  const [sources, setSources] = useState(initial.sources);
  const [journal, setJournal] = useState(initial.journal);
  const [wraps, setWraps] = useState(initial.wraps);
  const [tab, setTab] = useState("wrap");
  const [openDay, setOpenDay] = useState(null);
  const [saveError, setSaveError] = useState(null);

  // Save each part when it changes; show a banner if the phone's storage is full.
  const persist = (fn, value) => { const e = fn(value); setSaveError(e); };
  useEffect(() => persist(save.settings, settings), [settings]);
  useEffect(() => persist(save.sources, sources), [sources]);
  useEffect(() => persist(save.journal, journal), [journal]);
  useEffect(() => persist(save.wraps, wraps), [wraps]);

  const year = settings.year;
  const days = useMemo(() => mergeYear(sources, journal, year, settings.myName), [sources, journal, year, settings.myName]);
  const stats = useMemo(() => yearStats(days, year), [days, year]);

  // Years that have any data, plus this year.
  const years = useMemo(() => {
    const ys = new Set([new Date().getFullYear()]);
    const addKey = (k) => ys.add(+k.slice(0, 4));
    Object.keys(journal).forEach(addKey);
    for (const s of Object.values(sources)) {
      if (s.kind === "media") Object.values(s.seen || {}).forEach(([k]) => addKey(k));
      else Object.keys(s.days || {}).forEach(addKey);
    }
    return [...ys].filter((y) => y >= 2000 && y <= new Date().getFullYear()).sort((a, b) => b - a);
  }, [sources, journal]);

  const update = (patch) => setSettings((s) => ({ ...s, ...patch }));
  const writeJournal = (key, text) => setJournal((j) => {
    const next = { ...j };
    if (text.trim()) next[key] = text; else delete next[key];
    return next;
  });

  if (!settings.consent) return <Consent onAgree={() => update({ consent: true })} />;

  const props = { settings, update, sources, setSources, journal, writeJournal, wraps, setWraps, year, years, days, stats, setOpenDay, setTab };
  return (
    <div className="app">
      {saveError && <div className="banner" role="alert">{saveError}</div>}
      <main className="main">
        {tab === "wrap" && <Wrap {...props} />}
        {tab === "days" && <Calendar {...props} />}
        {tab === "add" && <AddData {...props} />}
        {tab === "settings" && (
          <Settings {...props} onWipe={() => {
            wipeAll();
            setSources({}); setJournal({}); setWraps({}); setSettings({ ...DEFAULT_SETTINGS });
          }} />
        )}
      </main>
      <nav className="tabs" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={t.icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {openDay && (
        <DaySheet
          dayKey={openDay}
          day={days[openDay]}
          journalText={journal[openDay] || ""}
          aiNote={wraps[year]?.result?.keyDays?.find((d) => d.date === openDay)?.what}
          myName={settings.myName}
          onSave={(t) => writeJournal(openDay, t)}
          onClose={() => setOpenDay(null)}
          isFuture={openDay > keyFromDate(new Date())}
        />
      )}
    </div>
  );
}

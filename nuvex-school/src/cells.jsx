// One box in a table of marks: type a number, it saves when you leave it, Enter goes down to the next student.
import { useState } from "react";
import { parseScore } from "./grades.js";

/** parse(text) gives a number, null for empty, or undefined for something that is not allowed. */
export function ScoreInput({ value, fail, label, row, slot, onSave, parse = parseScore, max = 3 }) {
  const [text, setText] = useState(null); // null = not being edited
  const [bad, setBad] = useState(false);
  function commit() {
    if (text == null) return;
    const n = parse(text);
    if (n === undefined) { setBad(true); setText(null); setTimeout(() => setBad(false), 1500); return; }
    if (n !== (value ?? null)) onSave(n);
    setText(null);
  }
  return (
    <input className={"score" + (fail ? " is-fail" : "") + (bad ? " is-bad" : "")} inputMode={max > 3 ? "decimal" : "numeric"} maxLength={max} aria-label={label} aria-invalid={bad || undefined} data-cell={`${row}:${slot}`}
      value={text ?? (value ?? "")} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); commit(); document.querySelector(`[data-cell="${row + 1}:${slot}"]`)?.focus(); }
        if (e.key === "Escape") { setText(null); e.target.blur(); }
      }} />
  );
}

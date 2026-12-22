import { useEffect, useRef } from "react";
// A panel over the page. The browser's own dialog keeps the keyboard and screen readers inside it.
export default function Sheet({ label, close, children }) {
  const box = useRef(null);
  useEffect(() => { const d = box.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={box} className="sheet" onCancel={close} onClick={(e) => e.target === box.current && close()} aria-label={label}>
      <div className="inner"><button className="x" onClick={close}>Close</button>{children}</div>
    </dialog>
  );
}

// Half-written papers kept on this phone (see useWriting in write.jsx, which also saves them to the person's account).
export const draftKey = (school, type) => `ns.write.${school.id}.${type}`;
export const readDraft = (key) => { try { const d = JSON.parse(localStorage.getItem(key)); return d?.v ? d : null; } catch { return null; } };
/** Has this person started this kind of paper on this phone? */
export const isStarted = (school, type) => Boolean(readDraft(draftKey(school, type)));

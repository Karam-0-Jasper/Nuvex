// Exam helpers that need no database: reading the room list and handing out seats.

/** "Hall A, 60" / "Room 4 30" per line → [{ name, seats }]. Returns { rooms, bad } (bad = lines that could not be read). */
export function parseRooms(text) {
  const rooms = [], bad = [];
  for (const line of String(text || "").split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = /^(.*?)[\s,:;-]+(\d{1,4})$/.exec(line);
    if (m && m[1].trim() && Number(m[2]) > 0) rooms.push({ name: m[1].trim().slice(0, 60), seats: Number(m[2]) });
    else bad.push(line);
  }
  return { rooms: rooms.slice(0, 100), bad };
}
export const roomsText = (rooms) => (rooms || []).map((r) => `${r.name}, ${r.seats}`).join("\n");

/**
 * Seat everyone. Classes are taken in turns (one from Grade 10A, one from 10B, one from 10A…), so the people next to
 * each other usually sit different papers. Rooms fill in the order they are listed. The same students and rooms always
 * give the same seats, so cards and room lists printed at different times agree, as long as nobody is added in between.
 * students: [{ id, name, class_id, … }], classes: [{ id, name }] in the order to use, rooms: [{ name, seats }]
 * → { byStudent: { id: { room, seat } }, rooms: [{ name, seats, list: [{ student, seat, className }] }], unseated: [student] }
 */
export function seatPlan(students, classes, rooms) {
  const queues = classes.map((c) => students.filter((s) => s.class_id === c.id).sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ s, className: c.name })));
  const order = [];
  for (let i = 0; queues.some((q) => i < q.length); i++) for (const q of queues) if (i < q.length) order.push(q[i]);
  const out = rooms.map((r) => ({ name: r.name, seats: r.seats, list: [] }));
  const byStudent = {};
  let k = 0;
  for (const room of out) {
    for (let seat = 1; seat <= room.seats && k < order.length; seat++, k++) {
      room.list.push({ student: order[k].s, seat, className: order[k].className });
      byStudent[order[k].s.id] = { room: room.name, seat };
    }
  }
  return { byStudent, rooms: out, unseated: order.slice(k).map((x) => x.s) };
}

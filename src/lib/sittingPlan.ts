/**
 * Sitting Plan rules (safe in the browser and on the server).
 * Only Form 2 and Form 4 have a sitting plan. Each class has its own plan: its students are sorted by
 * examination number and fill room 1, then room 2, ...
 *
 * A room is a set of seat COLUMNS, each with its own number of seats, e.g. [7, 8, 8, 8, 9]
 * (the door takes room at the top of the first column, the invigilator's table at the top of the others).
 * Seats end at the same line at the back of the room. Numbers snake through the room:
 * column 1 runs from its top seat down, column 2 from the bottom seat up, column 3 down, column 4 up, ...
 */
export const MAX_PER_ROOM = 40;
export const MAX_ROOMS = 6;
export const MAX_ROWS = 20; // most seats in one column
export const MAX_COLS = 20;
export const DEFAULT_COLS = 5;
/** A walking aisle after every this many columns (0 = no aisle). */
export const DEFAULT_AISLE_EVERY = 2;

export const DOOR_POSITIONS = ["front-left", "front-right", "back-left", "back-right"] as const;
export const TABLE_POSITIONS = ["front-left", "front-center", "front-right"] as const;
export type DoorPosition = (typeof DOOR_POSITIONS)[number];
export type TablePosition = (typeof TABLE_POSITIONS)[number];

export const DOOR_LABELS: Record<DoorPosition, string> = {
  "front-left": "Front, left",
  "front-right": "Front, right",
  "back-left": "Back, left",
  "back-right": "Back, right",
};
export const TABLE_LABELS: Record<TablePosition, string> = {
  "front-left": "Front, left",
  "front-center": "Front, center",
  "front-right": "Front, right",
};

export type RoomConfig = { colCounts: number[]; aisleEvery: number; door: DoorPosition; table: TablePosition };
export type Seat = { row: number; col: number; studentId: number };

/** Sitting plans are for Form 2 and Form 4 only. */
export function isSittingPlanClass(name: string): boolean {
  return /^\s*(form|f)\s*[-.]?\s*(2|4|two|four)\s*$/i.test(name);
}

export function minRooms(total: number): number {
  return Math.max(1, Math.ceil(total / MAX_PER_ROOM));
}

/** Share students evenly between rooms (51 students, 2 rooms -> 26 and 25). */
export function splitEvenly(total: number, rooms: number): number[] {
  const base = Math.floor(total / rooms);
  const extra = total % rooms;
  return Array.from({ length: rooms }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Seats per column for a room: even, with any extra seats on the last columns (26 in 5 columns -> 5,5,5,5,6). */
export function splitColumns(count: number, cols: number = DEFAULT_COLS): number[] {
  const n = Math.max(1, Math.min(cols, Math.max(count, 1)));
  const base = Math.floor(count / n);
  const extra = count % n;
  return Array.from({ length: n }, (_, i) => base + (i >= n - extra ? 1 : 0));
}

export function roomStudents(r: Pick<RoomConfig, "colCounts">): number {
  return r.colCounts.reduce((a, b) => a + b, 0);
}

/** Number of seat rows = the longest column. */
export function roomRows(r: Pick<RoomConfig, "colCounts">): number {
  return r.colCounts.length === 0 ? 0 : Math.max(...r.colCounts);
}

/** "7, 8,8 8" -> [7, 8, 8, 8] (anything that is not a number becomes NaN and is reported by validateRooms). */
export function parseColCounts(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(Number);
}

function isInt(n: number): boolean {
  return Number.isInteger(n);
}

/** Returns a message for the first problem, or null when the rooms are fine for this many students. */
export function validateRooms(rooms: readonly RoomConfig[], total: number): string | null {
  if (rooms.length < 1 || rooms.length > MAX_ROOMS) return `Use between 1 and ${MAX_ROOMS} rooms.`;
  let sum = 0;
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    const label = `Room ${i + 1}`;
    if (r.colCounts.length < 1) return `${label}: type the seats of each column, like 7,8,8,8,9.`;
    if (r.colCounts.length > MAX_COLS) return `${label}: at most ${MAX_COLS} columns.`;
    if (!r.colCounts.every(isInt)) return `${label}: seats per column must be whole numbers, like 7,8,8,8,9.`;
    if (r.colCounts.some((n) => n < 1)) return `${label}: every column needs at least 1 seat.`;
    if (r.colCounts.some((n) => n > MAX_ROWS)) return `${label}: a column holds at most ${MAX_ROWS} seats.`;
    const students = roomStudents(r);
    if (students > MAX_PER_ROOM) return `${label}: a room holds at most ${MAX_PER_ROOM} students (it has ${students}).`;
    if (!isInt(r.aisleEvery) || r.aisleEvery < 0 || r.aisleEvery > MAX_COLS) return `${label}: the aisle must be after every 1 to ${MAX_COLS} columns, or none.`;
    if (!(DOOR_POSITIONS as readonly string[]).includes(r.door)) return `${label}: choose the door position.`;
    if (!(TABLE_POSITIONS as readonly string[]).includes(r.table)) return `${label}: choose the invigilation table position.`;
    sum += students;
  }
  if (sum !== total) return `The rooms hold ${sum} students but the class has ${total}. They must be equal.`;
  return null;
}

export function sortByExamNumber<T extends { examNumber: string }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => a.examNumber.localeCompare(b.examNumber, undefined, { numeric: true }));
}

/**
 * Seats for each room. "sorted" must already be in examination number order.
 * row 1 = the top seat row (nearest the front); a column with fewer seats than the longest column starts lower.
 * Odd columns are numbered from their top seat down, even columns from their bottom seat up.
 */
export function assignSeats(sorted: readonly { id: number }[], rooms: readonly RoomConfig[]): Seat[][] {
  let next = 0;
  return rooms.map((r) => {
    const rows = roomRows(r);
    const seats: Seat[] = [];
    r.colCounts.forEach((count, ci) => {
      const col = ci + 1;
      const top = rows - count + 1;
      for (let k = 0; k < count; k++) {
        const s = sorted[next++];
        if (!s) return;
        seats.push({ row: col % 2 === 1 ? top + k : rows - k, col, studentId: s.id });
      }
    });
    return seats;
  });
}

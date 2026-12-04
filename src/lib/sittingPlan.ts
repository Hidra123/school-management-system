/**
 * Sitting Plan rules (safe in the browser and on the server).
 * Only Form 2 and Form 4 have a sitting plan. Each class has its own plan: its students are sorted by
 * examination number and fill room 1, then room 2, ... row by row (left to right, front row first).
 */
export const MAX_PER_ROOM = 40;
export const MAX_ROOMS = 6;
export const MAX_ROWS = 20;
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

export type RoomConfig = { studentCount: number; rows: number; cols: number; aisleEvery: number; door: DoorPosition; table: TablePosition };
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

export function defaultRows(count: number, cols: number): number {
  return Math.max(1, Math.ceil(count / Math.max(cols, 1)));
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
    if (![r.studentCount, r.rows, r.cols, r.aisleEvery].every(isInt)) return `${label}: students, rows and columns must be whole numbers.`;
    if (r.studentCount < 1) return `${label}: needs at least 1 student.`;
    if (r.studentCount > MAX_PER_ROOM) return `${label}: a room holds at most ${MAX_PER_ROOM} students.`;
    if (r.rows < 1 || r.rows > MAX_ROWS || r.cols < 1 || r.cols > MAX_COLS) return `${label}: rows and columns must be from 1 to ${MAX_ROWS}.`;
    if (r.aisleEvery < 0 || r.aisleEvery > MAX_COLS) return `${label}: the aisle must be after every 1 to ${MAX_COLS} columns, or none.`;
    if (r.rows * r.cols < r.studentCount) return `${label}: ${r.rows} rows x ${r.cols} columns gives ${r.rows * r.cols} seats, but it has ${r.studentCount} students.`;
    if (!(DOOR_POSITIONS as readonly string[]).includes(r.door)) return `${label}: choose the door position.`;
    if (!(TABLE_POSITIONS as readonly string[]).includes(r.table)) return `${label}: choose the invigilation table position.`;
    sum += r.studentCount;
  }
  if (sum !== total) return `The rooms hold ${sum} students but the class has ${total}. They must be equal.`;
  return null;
}

export function sortByExamNumber<T extends { examNumber: string }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => a.examNumber.localeCompare(b.examNumber, undefined, { numeric: true }));
}

/** Seats for each room, filled row by row. "sorted" must already be in examination number order. */
export function assignSeats(sorted: readonly { id: number }[], rooms: readonly RoomConfig[]): Seat[][] {
  let next = 0;
  return rooms.map((r) => {
    const seats: Seat[] = [];
    for (let i = 0; i < r.studentCount; i++) {
      const s = sorted[next++];
      if (!s) break;
      seats.push({ row: Math.floor(i / r.cols) + 1, col: (i % r.cols) + 1, studentId: s.id });
    }
    return seats;
  });
}

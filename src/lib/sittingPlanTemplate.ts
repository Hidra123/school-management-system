import { DOOR_LABELS, roomRows, roomStudents, type RoomConfig, type TablePosition } from "@/lib/sittingPlan";
import { escapeHtml } from "@/lib/reportCardTemplate";

export const SITTING_PLAN_CSS = `
.sp-title{text-align:center;font-family:Arial,Helvetica,sans-serif;font-weight:800;font-size:17px;text-transform:uppercase;border-bottom:2px solid #111;padding-bottom:5px;margin-bottom:8px;}
.sp-fields{display:grid;grid-template-columns:1.3fr 1fr;gap:8px 28px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:800;text-transform:uppercase;}
.sp-field{display:flex;gap:8px;align-items:baseline;border-bottom:1.5px solid #111;padding-bottom:2px;min-height:20px;}
.sp-k{white-space:nowrap;}
.sp-v{flex:1;text-align:center;}
.sp-roombox{border:2px solid #111;text-align:center;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:17px;text-transform:uppercase;padding:4px;margin:10px 0 8px;letter-spacing:.5px;}
.sp-room{font-family:Arial,Helvetica,sans-serif;color:#111;}
.sp-meta{font-size:12px;font-weight:700;margin:6px 0 10px;display:flex;flex-wrap:wrap;gap:4px 18px;}
.sp-grid{display:grid;gap:10px 6px;align-items:stretch;}
.sp-tag{border:1.5px solid #111;border-radius:4px;padding:6px 8px;font-size:10px;font-weight:800;text-align:center;text-transform:uppercase;display:flex;align-items:center;justify-content:center;min-height:36px;}
.sp-tag-table{background:#fde68a;}
.sp-tag-door{background:#111;color:#fff;}
.sp-edge{font-size:9px;letter-spacing:2px;color:#666;font-weight:700;text-align:center;margin-top:10px;}
.sp-seat{border:1.2px solid #111;border-radius:4px;padding:4px 3px;min-height:50px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.15;overflow:hidden;background:#fff;}
.sp-seat b{font-size:11px;}
.sp-seat span{font-size:8.5px;word-break:break-word;}
.sp-foot{margin-top:18px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;display:grid;gap:12px;}
.sp-foot-row{display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;}
.sp-foot-row.sp-between{justify-content:space-between;}
.sp-line{display:inline-block;border-bottom:1.5px solid #111;height:14px;}
`;

export type SeatCell = { examNumber: string; name: string };

/** Top of every sitting plan page: examination name, the school fields and the boxed room title. */
export function examSheetHeaderHtml(a: {
  title: string;
  schoolName: string;
  className: string;
  district: string;
  centreNo: string;
  board: string;
  examName: string;
  subject: string;
  code: string;
  roomNo: number;
}): string {
  const e = escapeHtml;
  const field = (k: string, v: string) => `<div class="sp-field"><span class="sp-k">${e(k)}</span><span class="sp-v">${e(v)}</span></div>`;
  return (
    `<div class="sp-title">${e(a.title)}</div><div class="sp-fields">` +
    field("School name:", a.schoolName) +
    field("Form:", a.className) +
    field("District:", a.district) +
    field("Centre No:", a.centreNo) +
    field("Examination board:", a.board) +
    field("Examination name:", a.examName) +
    field("Subject:", a.subject) +
    field("Code No:", a.code) +
    `</div><div class="sp-roombox">Sitting plan: Room ${String(a.roomNo).padStart(2, "0")}</div>`
  );
}

/** Bottom of every sitting plan page: absentees, teacher, signature, phone and date (to fill by hand). */
export const SITTING_PLAN_FOOTER_HTML =
  `<div class="sp-foot">` +
  `<div class="sp-foot-row"><span>Total No. of Absentees:</span><span class="sp-line" style="width:170px"></span></div>` +
  `<div class="sp-foot-row"><span>Name of Teacher</span><span class="sp-line" style="width:260px"></span><span>Signature</span><span class="sp-line" style="width:150px"></span></div>` +
  `<div class="sp-foot-row sp-between"><div class="sp-foot-row"><span>Mob No:</span><span class="sp-line" style="width:170px"></span></div>` +
  `<div class="sp-foot-row"><span>Date</span><span class="sp-line" style="width:150px"></span></div></div>` +
  `</div>`;

/** The columns the invigilation table spans: 2 or 3 columns, at the left, center or right of the room. */
function tableSpan(n: number, table: TablePosition): [number, number] {
  const w = Math.min(n, n % 2 === 1 ? 3 : 2);
  const start = table === "front-left" ? 1 : table === "front-right" ? n - w + 1 : Math.floor((n - w) / 2) + 1;
  return [start, start + w - 1];
}

/**
 * One room, drawn like the sheets schools use: the invigilation table and the door in the free cells at the top,
 * seat columns of different lengths ending on the same line at the back. cells are keyed "row-col".
 */
export function roomPlanHtml(args: { roomNo: number; totalRooms: number; config: RoomConfig; cells: Record<string, SeatCell> }): string {
  const e = escapeHtml;
  const c = args.config;
  const n = c.colCounts.length;
  const rows = roomRows(c);

  // An empty column between groups of seats is the walking aisle.
  const aisle = c.aisleEvery > 0 ? c.aisleEvery : 0;
  const tracks: string[] = [];
  for (let col = 1; col <= n; col++) {
    tracks.push("1fr");
    if (aisle > 0 && col % aisle === 0 && col < n) tracks.push("26px");
  }
  const gridCol = (col: number) => col + (aisle > 0 ? Math.floor((col - 1) / aisle) : 0);

  const doorCol = c.door.endsWith("left") ? 1 : n;
  const doorFront = c.door.startsWith("front");
  let [a, b] = tableSpan(n, c.table);
  if (doorFront && doorCol >= a && doorCol <= b) {
    if (doorCol === 1 && b < n) {
      a++;
      b++;
    } else if (doorCol === n && a > 1) {
      a--;
      b--;
    }
  }
  const doorClashes = doorFront && doorCol >= a && doorCol <= b; // very narrow room: the door is only written in the title line

  let html = `<div class="sp-tag sp-tag-table" style="grid-column:${gridCol(a)} / ${gridCol(b) + 1};grid-row:1">Invigilator&#39;s table + chair</div>`;
  if (doorFront && !doorClashes) html += `<div class="sp-tag sp-tag-door" style="grid-column:${gridCol(doorCol)};grid-row:1">Door</div>`;

  for (let r = 1; r <= rows; r++) {
    for (let col = 1; col <= n; col++) {
      const cell = args.cells[`${r}-${col}`];
      if (!cell) continue;
      html += `<div class="sp-seat" style="grid-column:${gridCol(col)};grid-row:${r + 1}"><b>${e(cell.examNumber)}</b><span>${e(cell.name)}</span></div>`;
    }
  }
  if (!doorFront) html += `<div class="sp-tag sp-tag-door" style="grid-column:${gridCol(doorCol)};grid-row:${rows + 2}">Door</div>`;

  return (
    `<div class="sp-room"><div class="sp-meta"><span>Room ${args.roomNo} of ${args.totalRooms}</span>` +
    `<span>Students: ${roomStudents(c)}</span><span>Seats per column: ${c.colCounts.join(", ")}</span><span>Door: ${e(DOOR_LABELS[c.door])}</span></div>` +
    `<div class="sp-grid" style="grid-template-columns:${tracks.join(" ")}">${html}</div>` +
    `<div class="sp-edge">BACK OF ROOM</div></div>`
  );
}

import { DOOR_LABELS, type RoomConfig } from "@/lib/sittingPlan";
import { escapeHtml } from "@/lib/reportCardTemplate";

export const SITTING_PLAN_CSS = `
.sp-title{text-align:center;font-family:Arial,Helvetica,sans-serif;font-weight:800;font-size:17px;text-transform:uppercase;border-bottom:2px solid #111;padding-bottom:5px;margin-bottom:8px;}
.sp-fields{display:grid;grid-template-columns:1.3fr 1fr;gap:8px 28px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:800;text-transform:uppercase;}
.sp-field{display:flex;gap:8px;align-items:baseline;border-bottom:1.5px solid #111;padding-bottom:2px;min-height:20px;}
.sp-k{white-space:nowrap;}
.sp-v{flex:1;text-align:center;}
.sp-room{font-family:Arial,Helvetica,sans-serif;color:#111;}
.sp-meta{font-size:12px;font-weight:700;margin:10px 0 8px;display:flex;flex-wrap:wrap;gap:4px 18px;}
.sp-bar{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin:8px 0;min-height:30px;align-items:center;}
.sp-slot{display:flex;flex-direction:column;gap:3px;align-items:center;justify-content:center;}
.sp-tag{border:1.5px solid #111;border-radius:4px;padding:4px 8px;font-size:10px;font-weight:800;text-align:center;text-transform:uppercase;}
.sp-tag-table{background:#fde68a;}
.sp-tag-door{background:#111;color:#fff;}
.sp-edge{font-size:9px;letter-spacing:2px;color:#666;font-weight:700;}
.sp-grid{display:grid;gap:10px 6px;}
.sp-seat{border:1.2px solid #111;border-radius:4px;padding:4px 3px;min-height:50px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.15;overflow:hidden;background:#fff;}
.sp-seat b{font-size:11px;}
.sp-seat span{font-size:8.5px;word-break:break-word;}
.sp-empty{border-style:dashed;border-color:#bbb;background:#fafafa;}
.sp-foot{margin-top:18px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;display:grid;gap:12px;}
.sp-foot-row{display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;}
.sp-foot-row.sp-between{justify-content:space-between;}
.sp-line{display:inline-block;border-bottom:1.5px solid #111;height:14px;}
`;

export type SeatCell = { examNumber: string; name: string };

/** Top of every sitting plan page: examination name (typed by the user) and the school fields. */
export function examSheetHeaderHtml(a: { title: string; schoolName: string; className: string; district: string; centreNo: string }): string {
  const e = escapeHtml;
  const field = (k: string, v: string) => `<div class="sp-field"><span class="sp-k">${e(k)}</span><span class="sp-v">${e(v)}</span></div>`;
  return (
    `<div class="sp-title">${e(a.title)}</div><div class="sp-fields">` +
    field("School name:", a.schoolName) +
    field("Form:", a.className) +
    field("District:", a.district) +
    field("Centre No:", a.centreNo) +
    `</div>`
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

/** One room: meta line, front bar (invigilation table / door), the seats with walking aisles, back bar. cells are keyed "row-col". */
export function roomPlanHtml(args: {
  className: string;
  roomNo: number;
  totalRooms: number;
  config: RoomConfig;
  cells: Record<string, SeatCell>;
}): string {
  const e = escapeHtml;
  const { config: c } = args;

  const slotFor = (pos: "left" | "center" | "right", front: boolean): string => {
    const tags: string[] = [];
    if (front && c.table === `front-${pos}`) tags.push(`<div class="sp-tag sp-tag-table">Invigilation table + chair</div>`);
    if (c.door === `${front ? "front" : "back"}-${pos}`) tags.push(`<div class="sp-tag sp-tag-door">Door</div>`);
    if (tags.length === 0 && pos === "center") tags.push(`<div class="sp-edge">${front ? "FRONT OF ROOM" : "BACK OF ROOM"}</div>`);
    return `<div class="sp-slot">${tags.join("")}</div>`;
  };
  const bar = (front: boolean) => `<div class="sp-bar">${slotFor("left", front)}${slotFor("center", front)}${slotFor("right", front)}</div>`;

  // An empty column between groups of seats is the walking aisle.
  const aisle = c.aisleEvery > 0 ? c.aisleEvery : 0;
  const tracks: string[] = [];
  for (let col = 1; col <= c.cols; col++) {
    tracks.push("1fr");
    if (aisle > 0 && col % aisle === 0 && col < c.cols) tracks.push("26px");
  }
  const gridCol = (col: number) => col + (aisle > 0 ? Math.floor((col - 1) / aisle) : 0);

  let seats = "";
  for (let r = 1; r <= c.rows; r++) {
    for (let col = 1; col <= c.cols; col++) {
      const place = `grid-column:${gridCol(col)};grid-row:${r}`;
      const cell = args.cells[`${r}-${col}`];
      seats += cell
        ? `<div class="sp-seat" style="${place}"><b>${e(cell.examNumber)}</b><span>${e(cell.name)}</span></div>`
        : `<div class="sp-seat sp-empty" style="${place}"></div>`;
    }
  }

  return (
    `<div class="sp-room"><div class="sp-meta"><span>Room ${args.roomNo} of ${args.totalRooms}</span>` +
    `<span>Students: ${c.studentCount}</span><span>${c.rows} rows x ${c.cols} columns</span><span>Door: ${e(DOOR_LABELS[c.door])}</span></div>` +
    bar(true) +
    `<div class="sp-grid" style="grid-template-columns:${tracks.join(" ")}">${seats}</div>` +
    bar(false) +
    `</div>`
  );
}

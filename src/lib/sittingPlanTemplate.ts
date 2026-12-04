import { DOOR_LABELS, type RoomConfig } from "@/lib/sittingPlan";
import { escapeHtml } from "@/lib/reportCardTemplate";

export const SITTING_PLAN_CSS = `
.sp-room{font-family:Arial,Helvetica,sans-serif;color:#111;}
.sp-meta{font-size:12px;font-weight:700;margin:8px 0;display:flex;flex-wrap:wrap;gap:4px 18px;}
.sp-bar{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin:6px 0;min-height:30px;align-items:center;}
.sp-slot{display:flex;flex-direction:column;gap:3px;align-items:center;justify-content:center;}
.sp-tag{border:1.5px solid #111;border-radius:4px;padding:4px 8px;font-size:10px;font-weight:800;text-align:center;text-transform:uppercase;}
.sp-tag-table{background:#fde68a;}
.sp-tag-door{background:#111;color:#fff;}
.sp-edge{font-size:9px;letter-spacing:2px;color:#666;font-weight:700;}
.sp-grid{display:grid;gap:5px;}
.sp-seat{border:1.2px solid #111;border-radius:4px;padding:4px 3px;min-height:46px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.15;overflow:hidden;background:#fff;}
.sp-seat b{font-size:11px;}
.sp-seat span{font-size:8.5px;word-break:break-word;}
.sp-empty{border-style:dashed;border-color:#bbb;background:#fafafa;}
.sp-sign{margin-top:14px;font-size:11px;display:flex;gap:30px;}
`;

export type SeatCell = { examNumber: string; name: string };

/** One room: meta line, front bar (invigilation table / door), the seats, back bar. cells are keyed "row-col". */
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

  let seats = "";
  for (let r = 1; r <= c.rows; r++) {
    for (let col = 1; col <= c.cols; col++) {
      const cell = args.cells[`${r}-${col}`];
      seats += cell
        ? `<div class="sp-seat"><b>${e(cell.examNumber)}</b><span>${e(cell.name)}</span></div>`
        : `<div class="sp-seat sp-empty"></div>`;
    }
  }

  return (
    `<div class="sp-room"><div class="sp-meta"><span>Class: ${e(args.className)}</span><span>Room ${args.roomNo} of ${args.totalRooms}</span>` +
    `<span>Students: ${c.studentCount}</span><span>${c.rows} rows x ${c.cols} columns</span><span>Door: ${e(DOOR_LABELS[c.door])}</span></div>` +
    bar(true) +
    `<div class="sp-grid" style="grid-template-columns:repeat(${c.cols},1fr)">${seats}</div>` +
    bar(false) +
    `</div>`
  );
}

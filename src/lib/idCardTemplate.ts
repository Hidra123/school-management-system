import { escapeHtml } from "@/lib/reportCardTemplate";

/**
 * The student ID card (90mm x 60mm, 8 per A4 page). It has NO class and NO academic year, so it stays
 * correct when the student moves up; it is valid until the expiry date.
 * Everything is drawn on a 1536 x 1024 grid and scaled with the card width (cqw), so the preview,
 * the print and any image export look the same at any size.
 */
export type IdCardData = {
  schoolName: string;
  logo: string;
  signature: string;
  footerText: string;
  name: string;
  registrationNo: string;
  dob: string;
  gender: "male" | "female";
  admissionNo: string;
  photo: string;
  validYears: number | null;
  validUntil: string;
  qrSvg: string;
  barcodeSvg: string;
};

export const ID_CARD_CSS = `
.xl-id-sheet{display:grid;grid-template-columns:90mm 90mm;grid-auto-rows:60mm;gap:6mm;justify-content:center;}
.idc{position:relative;width:90mm;aspect-ratio:3/2;container-type:inline-size;overflow:hidden;border-radius:3.4%/5.1%;font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.idc.idc-fluid{width:100%;max-width:540px;}
.idc *{box-sizing:border-box;}
.idc-bg{position:absolute;inset:0;width:100%;height:100%;display:block;}
.idc-a{position:absolute;display:flex;}
.idc-t{white-space:nowrap;line-height:1;font-weight:800;}
.idc-lbl{font-size:2.3cqw;font-weight:800;color:#0b2f8a;}
.idc-val{font-size:4.5cqw;font-weight:800;color:#111;}
.idc-logo{width:100%;height:100%;object-fit:contain;}
.idc-logoframe{align-items:center;justify-content:center;background:#fff;border:0.55cqw solid #ffd200;border-radius:50%;padding:1.3cqw;overflow:hidden;box-sizing:border-box;}
.idc-photo{width:100%;height:100%;object-fit:cover;border-radius:1.6cqw;display:block;}
.idc svg.idc-fit{width:100%;height:100%;display:block;}
`;

/** Position a box using pixels of the 1536 x 1024 grid. */
function box(x: number, y: number, w: number, h: number): string {
  return `left:${(x / 15.36).toFixed(3)}%;top:${(y / 10.24).toFixed(3)}%;width:${(w / 15.36).toFixed(3)}%;height:${(h / 10.24).toFixed(3)}%`;
}

function glyph(kind: "person" | "hash" | "calendar" | "male" | "female", cx: number, cy: number): string {
  const w = `fill="#fff"`;
  const line = `fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case "person":
      return `<circle cx="${cx}" cy="${cy - 9}" r="12" ${w}/><path d="M${cx - 21} ${cy + 25}c0-18 10-26 21-26s21 8 21 26z" ${w}/>`;
    case "hash":
      return `<text x="${cx}" y="${cy + 14}" font-size="44" font-weight="800" text-anchor="middle" ${w} font-family="Arial,Helvetica,sans-serif">#</text>`;
    case "calendar":
      return (
        `<rect x="${cx - 19}" y="${cy - 16}" width="38" height="35" rx="5" ${line}/><rect x="${cx - 19}" y="${cy - 16}" width="38" height="10" ${w}/>` +
        [-10, 0, 10].map((dx) => [4, 13].map((dy) => `<rect x="${cx + dx - 3}" y="${cy + dy - 3}" width="6" height="5" ${w}/>`).join("")).join("")
      );
    case "male":
      return `<circle cx="${cx - 5}" cy="${cy + 6}" r="12" ${line}/><path d="M${cx + 4} ${cy - 3}L${cx + 19} ${cy - 18}M${cx + 7} ${cy - 18}H${cx + 19}V${cy - 6}" ${line}/>`;
    case "female":
      return `<circle cx="${cx}" cy="${cy - 7}" r="12" ${line}/><path d="M${cx} ${cy + 5}V${cy + 24}M${cx - 9} ${cy + 15}H${cx + 9}" ${line}/>`;
  }
}

const NAVY = "#0a2f80";
const BLUE = "#0b3a9e";
const GOLD = "#f7c600";

function backgroundSvg(gender: "male" | "female"): string {
  const centers = [295, 413, 528, 643];
  const icons: ("person" | "hash" | "calendar" | "male" | "female")[] = ["person", "hash", "calendar", gender];
  const circles = centers
    .map((cy, i) => `<circle cx="514" cy="${cy}" r="41" fill="${BLUE}"/>${glyph(icons[i], 514, cy)}`)
    .join("");
  return (
    `<svg class="idc-bg" viewBox="0 0 1536 1024" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">` +
    `<defs><linearGradient id="idcBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3edfa"/></linearGradient>` +
    `<linearGradient id="idcHd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b3a9e"/><stop offset="1" stop-color="#071f5c"/></linearGradient></defs>` +
    `<rect width="1536" height="1024" fill="url(#idcBg)"/>` +
    `<path d="M0 0H1536V160C1250 215 900 232 600 218C350 207 150 205 0 205Z" fill="url(#idcHd)"/>` +
    `<path d="M0 205C150 205 350 207 600 218C900 232 1250 215 1536 160" fill="none" stroke="${GOLD}" stroke-width="12"/>` +
    `<path d="M0 1024V938C300 905 700 950 1100 925C1300 913 1450 918 1536 930V1024Z" fill="url(#idcHd)"/>` +
    `<path d="M0 938C300 905 700 950 1100 925C1300 913 1450 918 1536 930" fill="none" stroke="${GOLD}" stroke-width="10"/>` +
    `<line x1="340" y1="165" x2="498" y2="165" stroke="#ffd200" stroke-width="4"/><line x1="1246" y1="165" x2="1410" y2="165" stroke="#ffd200" stroke-width="4"/>` +
    `<rect x="518" y="132" width="708" height="66" rx="33" fill="#ffd200"/>` +
    `<line x1="320" y1="962" x2="526" y2="962" stroke="#fff" stroke-width="2" opacity=".7"/><line x1="1010" y1="962" x2="1216" y2="962" stroke="#fff" stroke-width="2" opacity=".7"/>` +
    `<rect x="44" y="240" width="388" height="465" rx="28" fill="#0aa0ee" stroke="${BLUE}" stroke-width="5"/>` +
    circles +
    `<rect x="1204" y="263" width="278" height="262" rx="22" fill="#fff" stroke="${BLUE}" stroke-width="6"/>` +
    `<rect x="1200" y="542" width="288" height="46" rx="23" fill="${NAVY}"/>` +
    `<rect x="40" y="725" width="608" height="168" rx="24" fill="#fff" stroke="${BLUE}" stroke-width="5"/>` +
    `<rect x="690" y="702" width="450" height="191" rx="26" fill="#e0f1ff" stroke="#1b8fe6" stroke-width="5"/>` +
    `<path d="M690 728a26 26 0 0 1 26-26H1114a26 26 0 0 1 26 26V754H690Z" fill="${NAVY}"/>` +
    `<line x1="1170" y1="828" x2="1500" y2="828" stroke="${BLUE}" stroke-width="4"/>` +
    `<rect x="3" y="3" width="1530" height="1018" rx="52" fill="none" stroke="${BLUE}" stroke-width="6"/>` +
    `</svg>`
  );
}

const NO_PHOTO =
  `<svg class="idc-fit" viewBox="0 0 100 120" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">` +
  `<rect width="100" height="120" fill="#0aa0ee"/><circle cx="50" cy="44" r="19" fill="#fff"/><path d="M12 120c0-34 16-48 38-48s38 14 38 48z" fill="#fff"/></svg>`;

/** Text size that keeps a value on one line next to the QR code (smaller for long text, never below 2.5). */
function fitSize(len: number, max: number): number {
  return Math.max(2.5, Math.min(max, 52 / Math.max(len, 1)));
}

/** One ID card as an html string. */
export function idCardHtml(d: IdCardData, fluid = false): string {
  const e = escapeHtml;
  const school = (d.schoolName || "School").toUpperCase();
  const schoolSize = Math.min(5.2, 102 / Math.max(school.length, 1));
  const name = d.name.toUpperCase();
  const row = (top: number, label: string, value: string, size: number, wrap = false) =>
    `<div class="idc-a" style="${box(583, top, 607, 118)};flex-direction:column;justify-content:flex-start;gap:0.5cqw">` +
    `<div class="idc-t idc-lbl">${e(label)}</div>` +
    `<div class="idc-t idc-val" style="font-size:${size}cqw;${wrap ? "white-space:normal;line-height:1.05;" : ""}">${e(value)}</div></div>`;
  const years = d.validYears === null ? "—" : `${d.validYears} ${d.validYears === 1 ? "YEAR" : "YEARS"}`;
  const until = d.validUntil ? `(Until ${e(d.validUntil)})` : "(Set in ID Card Settings)";

  return (
    `<div class="idc${fluid ? " idc-fluid" : ""}">${backgroundSvg(d.gender)}` +
    // header
    (d.logo
      ? `<div class="idc-a idc-logoframe" style="${box(70, 12, 186, 186)}"><img class="idc-logo" src="${e(d.logo)}" alt="" /></div>`
      : "") +
    `<div class="idc-a" style="${box(330, 22, 1170, 104)};align-items:center;justify-content:center"><div class="idc-t" style="font-size:${schoolSize}cqw;color:#fff;letter-spacing:-0.02em">${e(school)}</div></div>` +
    `<div class="idc-a" style="${box(518, 132, 708, 66)};align-items:center;justify-content:center"><div class="idc-t" style="font-size:3.6cqw;color:${BLUE}">STUDENT ID CARD</div></div>` +
    // photo
    `<div class="idc-a" style="${box(50, 246, 376, 453)}">${d.photo ? `<img class="idc-photo" src="${e(d.photo)}" alt="" />` : NO_PHOTO}</div>` +
    // details
    row(238, "Student Name:", name, fitSize(name.length, 4.5), name.length > 22) +
    row(356, "Registration No:", d.registrationNo || "—", fitSize(d.registrationNo.length, 4.3)) +
    row(471, "Date of Birth:", d.dob || "—", 4.5) +
    row(586, "Sex:", d.gender === "female" ? "Female" : "Male", 4.5) +
    // QR
    `<div class="idc-a" style="${box(1228, 279, 230, 230)}">${d.qrSvg}</div>` +
    `<div class="idc-a" style="${box(1200, 542, 288, 46)};align-items:center;justify-content:center"><div class="idc-t" style="font-size:1.9cqw;color:#fff">SCAN TO VERIFY</div></div>` +
    // barcode + adm no
    `<div class="idc-a" style="${box(76, 742, 536, 96)}">${d.barcodeSvg}</div>` +
    `<div class="idc-a" style="${box(40, 842, 608, 50)};align-items:center;justify-content:center"><div class="idc-t" style="font-size:2.6cqw;color:${NAVY}">Adm No: ${e(d.admissionNo)}</div></div>` +
    // validity
    `<div class="idc-a" style="${box(690, 702, 450, 52)};align-items:center;justify-content:center"><div class="idc-t" style="font-size:2.2cqw;color:#fff">VALID FOR</div></div>` +
    `<div class="idc-a" style="${box(690, 760, 450, 130)};flex-direction:column;align-items:center;justify-content:center;gap:1cqw">` +
    `<div class="idc-t" style="font-size:4.4cqw;color:${BLUE}">${e(years)}</div><div class="idc-t" style="font-size:1.9cqw;color:#222;font-weight:700">${until}</div></div>` +
    // signature
    `<div class="idc-a" style="${box(1190, 730, 290, 94)};align-items:flex-end;justify-content:center">${d.signature ? `<img class="idc-logo" src="${e(d.signature)}" alt="" />` : ""}</div>` +
    `<div class="idc-a" style="${box(1170, 838, 330, 50)};align-items:center;justify-content:center"><div class="idc-t" style="font-size:2.2cqw;color:${BLUE}">HEAD MASTER</div></div>` +
    // footer
    `<div class="idc-a" style="${box(520, 940, 500, 70)};align-items:center;justify-content:center"><div class="idc-t" style="font-size:2.6cqw;color:#fff;font-style:italic;font-weight:600;font-family:Georgia,'Times New Roman',serif">${e(d.footerText)}</div></div>` +
    `</div>`
  );
}

/**
 * QR code (school name + student name, works offline) and CODE128 barcode (admission number) as svg strings.
 * Runs in the browser only.
 */
export async function buildCardCodes(schoolName: string, studentName: string, admissionNo: string): Promise<{ qrSvg: string; barcodeSvg: string }> {
  const QRCode = (await import("qrcode")).default;
  const qrRaw: string = await QRCode.toString(`${schoolName}\n${studentName}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  const qrSvg = qrRaw.replace("<svg ", `<svg class="idc-fit" preserveAspectRatio="xMidYMid meet" `);

  let barcodeSvg = "";
  if (admissionNo.trim()) {
    const JsBarcode = (await import("jsbarcode")).default;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    JsBarcode(svg, admissionNo.trim(), { format: "CODE128", displayValue: false, margin: 0, width: 2, height: 100, background: "#ffffff", lineColor: "#000000" });
    const w = parseFloat(svg.getAttribute("width") ?? "0");
    const h = parseFloat(svg.getAttribute("height") ?? "0");
    if (!svg.getAttribute("viewBox") && w > 0 && h > 0) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("class", "idc-fit");
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    svg.removeAttribute("style");
    barcodeSvg = svg.outerHTML;
  }
  return { qrSvg, barcodeSvg };
}

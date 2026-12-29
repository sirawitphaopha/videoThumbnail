// ตัวตรวจป้าย (Label) กับซีรีส์ในคลังหนังผู้ใหญ่ (BUGS ข้อ 584.143)
// พี่กัน "เราอยากได้ด้วย เเละกดกรองจากรายละเอียดหนังได้ด้วย"
// อ่านซอร์ส ไม่ต้องเปิดโปรแกรม · --rev <commit> อ่านไฟล์จาก git รุ่นนั้น ใช้พิสูจน์ว่าตัวตรวจแดงกับโค้ดก่อนแก้
// ใช้: node scripts/check-jav-label-filter.mjs [--rev HEAD]
import { javCss } from "./lib/css-parts.mjs";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const i = process.argv.indexOf("--rev");
const rev = i > 0 ? process.argv[i + 1] : "";
const read = (p) => {
  try {
    return rev
      ? execFileSync("git", ["show", `${rev}:${p}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      : readFileSync(p, "utf8");
  } catch {
    return "";
  }
};

// ตัวเลือกกับการนับย้ายไป useJavFilterOpts.ts (BUGS ข้อ 1012.1) · จัดบรรทัดแล้วแตกบรรทัด ยุบก่อนค้น
const bar = (
  read("src/pages/shelf/JavFilterBar.tsx") +
  read("src/pages/shelf/JavMore.tsx") +
  read("src/pages/shelf/useJavFilterOpts.ts")
).replace(/\s+/g, " ");
const card = read("src/pages/shelf/JavParts.tsx");
const shelf = read("src/pages/shelf/useJavShelf.ts").replace(/\s+/g, " "); // จัดบรรทัดด้วย Prettier แล้ว รายการแตกบรรทัด
const page = read("src/pages/shelf/ShelfDetail.tsx");
const detail =
  read("src/pages/shelf/Detail.tsx") +
  read("src/pages/shelf/DetailCover.tsx") +
  read("src/pages/shelf/DetailActions.tsx");
const css = javCss();

const shelfCss = (read("src/styles/app/shelf.css") + read("src/styles/app/shelf-detail.css")).replace(/\s+/g, " "); // จัดบรรทัดด้วย Prettier แล้วกฎแตกหลายบรรทัด ยุบก่อนค้น (BUGS ข้อ 728)
const checks = [
  [
    "ชิปค่าย ป้าย ซีรีส์ และป้ายค่ายใต้โปสเตอร์ สีฟ้าทั้งชิป ตัวแปรที่โทนไม่แปลง (BUGS ข้อ 584.170 เดิมพื้นกับตัวหนังสือชมพู ขอบฟ้า)",
    /--jav-blue-bg: #e4effb;/.test(css) &&
      /\.javchip\.studio \{ background: var\(--jav-blue-bg\); border-color: var\(--jav-blue-line\); color: var\(--jav-blue-ink\);/.test(
        css,
      ) &&
      /\.javmeta-studio \{[^}]*background: var\(--jav-blue-bg\); border: 1px solid var\(--jav-blue-line\); color: var\(--jav-blue-ink\);/.test(
        css,
      ) &&
      !/\.javchip\.studio \{[^}]*--info/.test(css) &&
      !/jav-blue/.test(
        ["tones", "tones/color", "tones/paint", "tones/list"].map((f) => read(`src/lib/${f}.ts`)).join(""),
      ),
  ],
  [
    "เรื่องที่สลับปกได้ พื้นที่ปกสูงคงที่ 300 ห้ามหด (แผงเป็นกล่องยืดหด เคยบีบเหลือ 215) ชื่อเรื่องไม่ขยับ (BUGS ข้อ 584.166.1)",
    /className=\{"dcover" \+ \(other \? " flip" : ""\)\}/.test(detail) &&
      /\.dcover\.flip \{ height: var\(--cover-h, 300px\); flex: none;/.test(shelfCss),
  ],
  [
    "ปกนอนในแผงรายละเอียดกว้างเต็มแผง ไม่ล็อก 290 (BUGS ข้อ 584.166)",
    /\.detail \.dpbig:has\(> \.dposter\.wide\) \{ width: 100%; \}/.test(shelfCss) &&
      /\.detail \.dpbig \.dposter\.wide \{ width: 100%; max-width: none; \}/.test(shelfCss),
  ],
  [
    "ปุ่มในแผงรายละเอียดชื่อ ดึงข้อมูลจากรหัสหนัง (BUGS ข้อ 584.160)",
    /<IcDownload size=\{13\} \/>\s*ดึงข้อมูลจากรหัสหนัง\s*<\/button>/.test(card),
  ],
  [
    "ปุ่มถัดไปบนปกในแผงรายละเอียด สลับปกตั้งกับปกนอน ขึ้นเฉพาะเรื่องที่มีอีกแบบ มีไอคอน (BUGS ข้อ 584.161)",
    /c\.orient !== m0\.shownLink\?\.orient/.test(detail) &&
      /\{other && \(/.test(detail) &&
      /data-dcover-next/.test(detail) &&
      /<IbNext size=\{16\} \/>/.test(detail) &&
      /\.dcover-next \{/.test(shelfCss),
  ],
  [
    "แผงรายละเอียดกว้าง 420 เฉพาะหน้าต่างตั้งแต่ 1800 จุด จอเล็กคง 320 (BUGS ข้อ 584.146)",
    /\.detail \{ width: 320px;/.test(shelfCss) &&
      /@media \(min-width: 1800px\) \{ \.detail \{ width: 420px; \} \}/.test(shelfCss),
  ],
  ["ชนิดตัวกรองมีช่อง label กับ series", /export type JavFilter = \{[^}]*label: string; series: string/.test(bar)],
  ["มีค่าไม่กรอง NO_JAV_FILTER ที่ล้างป้ายกับซีรีส์ด้วย", /NO_JAV_FILTER: JavFilter = \{[^}]*label: ""[^}]*series: ""/.test(bar)],
  ["ปุ่มล้างตัวกรองใช้ NO_JAV_FILTER", /onChange\(NO_JAV_FILTER\)/.test(bar)],
  ["ปุ่มล้างนับป้ายกับซีรีส์ว่ากรองอยู่", /p\.filter\.label \|\| p\.filter\.series/.test(bar)],
  ["ดรอปดาวน์กรองป้าย", /label="กรองป้าย"[^>]*value=\{p\.filter\.label\}/.test(bar)],
  ["ดรอปดาวน์กรองซีรีส์", /label="กรองซีรีส์"[^>]*value=\{p\.filter\.series\}/.test(bar)],
  ["ป้ายกับซีรีส์นับแบบไม่สนตัวพิมพ์เหมือนค่าย", /lblN = caseTally/.test(bar) && /serN = caseTally/.test(bar)],
  [
    "ตัวกรองเทียบป้ายแบบไม่สนตัวพิมพ์",
    /f\.label && \(x\?\.label \?\? ""\)\.trim\(\)\.toLowerCase\(\) !== f\.label\.toLowerCase\(\)/.test(shelf),
  ],
  [
    "ตัวกรองเทียบซีรีส์แบบไม่สนตัวพิมพ์",
    /f\.series && \(x\?\.series \?\? ""\)\.trim\(\)\.toLowerCase\(\) !== f\.series\.toLowerCase\(\)/.test(shelf),
  ],
  ["ช่องค้นหาค้นป้ายกับซีรีส์ด้วย", /studioWords\(x\.studio\), x\.label, x\.series/.test(shelf)],
  [
    "หน้ารายละเอียดมีปุ่มป้าย กดแล้วกรอง",
    /data-jav-chip-label/.test(card) && /onClick=\{\(\) => p\.onFilterLabel\?\.\(meta\.label\)\}/.test(card),
  ],
  [
    "หน้ารายละเอียดมีปุ่มซีรีส์ กดแล้วกรอง",
    /data-jav-chip-series/.test(card) && /onClick=\{\(\) => p\.onFilterSeries\?\.\(meta\.series\)\}/.test(card),
  ],
  ["ป้ายชื่อเดียวกับค่ายไม่ขึ้นซ้ำ", /studioKey\(meta\.label\) !== studioKey\(meta\.studio\)/.test(card)],
  [
    "ปุ่มทั้งสามมีคำนำหน้า ค่าย ป้าย ซีรีส์",
    ["ค่าย", "ป้าย", "ซีรีส์"].every((k) => card.includes(`<span className="javchip-k">${k}</span>`)),
  ],
  [
    "สไตล์คำนำหน้าในปุ่ม ไม่ตัดบรรทัด ไม่โดนบีบ (ซีรีส์ชื่อยาวเคยแตก ซี กับ รีส์ เป็นสองบรรทัด)",
    /\.javchip-k \{[^}]*white-space: nowrap;[^}]*flex-shrink: 0;/.test(css),
  ],
  [
    "ปุ่มที่กรองอยู่ไฮไลต์ กดซ้ำเลิกกรอง",
    /p\.active\?\.label === meta\.label \? " on"/.test(card) &&
      /p\.active\?\.series === meta\.series \? " on"/.test(card),
  ],
  ["หน้าชั้นวางต่อสายป้าย กดซ้ำเลิกกรอง", /label: f\.label === name \? "" : name/.test(page)],
  ["หน้าชั้นวางต่อสายซีรีส์ กดซ้ำเลิกกรอง", /series: f\.series === name \? "" : name/.test(page)],
  [
    "แผงรายละเอียดส่งต่อป้ายกับซีรีส์ถึงการ์ด",
    /onFilterLabel=\{p\.onFilterLabel\}\s+onFilterSeries=\{p\.onFilterSeries\}/.test(detail),
  ],
];

let bad = 0;
for (const [name, ok] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}`);
}
console.log(`\nผ่าน ${checks.length - bad} จาก ${checks.length}${rev ? ` (อ่านจาก ${rev})` : ""}`);
process.exit(bad ? 1 : 0);

// ตัวตรวจการ์ดทดสอบเว็บดึงข้อมูลทุกวัน (BUGS ข้อ 584.130)
// พี่กัน "มีหน้าเเสดงเรื่องนี้ว่า วันีนนี้ดุงเเล้วเป้นยังไง 1 เดือนย้อนหลังเป็นยังไง เอาไว้ที่หน้าตั้งค่า" · "เอามาเลย เเละลองทุกเว็บ"
// อ่านซอร์ส ไม่ต้องเปิดโปรแกรม · ตรรกะฝั่ง Rust (จัดกลุ่มข้อความผิดพลาด นับช่อง เก็บ 31 วัน วันตามเครื่อง) อยู่ site_health_tests.rs
// --rev <commit> อ่านไฟล์จาก git รุ่นนั้น ใช้พิสูจน์ว่าแดงกับโค้ดก่อนแก้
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

const card = read("src/pages/settings/SetSiteHealth.tsx");
const hook = read("src/lib/siteHealth.ts");
const css = javCss();
const rs = read("src-tauri/src/app/javmeta/site_health.rs");
const adult = read("src/pages/settings/SetAdult.tsx");

const checks = [
  ["การ์ดอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่", /SetSiteHealth/.test(adult)],
  [
    "ปุ่มทดสอบตอนนี้มีไอคอน บอกเว็บที่กำลังลองและลำดับ",
    /data-site-health-run/.test(card) &&
      /<IcRefresh/.test(card) &&
      /กำลังลอง \$\{busy\.site\} \(\$\{busy\.n\} จาก \$\{busy\.total\}\)/.test(card),
  ],
  ["ตารางผลวันนี้ ช่องที่ได้ เต็ม 5", /data-site-health-today/.test(card) && /จาก 5/.test(card)],
  ["ตารางย้อนหลังรายวัน", /data-site-health-month/.test(card)],
  ["คำอธิบายสถานะครบหกแบบ", /\["ok", "broken", "notfound", "blocked", "down", "skip"\]/.test(card)],
  [
    "ตารางย้อนหลังกว้างเท่าเนื้อหา ไม่ยืดเต็มการ์ด (จุดเคยไปอยู่ขวาสุดห่างชื่อเว็บ)",
    /\.sitehealth-grid table \{[^}]*width: auto;/.test(css),
  ],
  [
    "จุดในตารางย้อนหลังใช้สีเข้มของแต่ละสถานะ (สีพื้นอ่อนจางจนมองไม่เห็น)",
    ["ok", "notfound", "blocked", "down"].every((k) => new RegExp(`\\.sh-dot\\.sh-${k} \\{ background: #`).test(css)),
  ],
  [
    "ลองเองวันละครั้งเมื่อวันนี้ยังไม่ได้ลอง ใช้วันตามเครื่อง",
    /log\.days\[todayYmd\(\)\]/.test(hook) && /d\.getFullYear\(\)/.test(hook),
  ],
  [
    "ฝั่งโปรแกรมจดผลด้วยวันตามนาฬิกาเครื่อง ตรงกับหน้าจอ (เดิมเวลาสากล ช่วงตีห้าถึงเจ็ดโมงได้วันก่อน)",
    /fn run_day\(\)[^}]*now_local\(\)\.ymd\(\)/.test(rs) && /let today = run_day\(\);/.test(rs),
  ],
  [
    "ข้อความหาเว็บไม่เจอที่พ่วงคำว่า Cloudflare นับเป็นเว็บล่ม ไม่ใช่โดนกัน",
    rs.indexOf('"หาเว็บปลายทางไม่เจอ"') > 0 && rs.indexOf('"หาเว็บปลายทางไม่เจอ"') < rs.indexOf('e.contains("cloudflare")'),
  ],
];

let bad = 0;
for (const [name, ok] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}`);
}
console.log(`\nผ่าน ${checks.length - bad} จาก ${checks.length}${rev ? ` (อ่านจาก ${rev})` : ""}`);
process.exit(bad ? 1 : 0);

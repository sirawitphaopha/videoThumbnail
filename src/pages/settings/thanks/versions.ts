/* ประวัติรุ่นของทุกอย่างในหน้าขอบคุณที่มีเลขรุ่น (BUGS ข้อ 728.2)
   ตัวแปลงเสียงกับ FFmpeg อยู่ encHistoryData.ts ที่เดียว ที่นี่เก็บเครื่องมืออื่นกับของที่ใช้สร้างโปรแกรม แล้วรวมตามวันที่
   วันที่กับรุ่นเอามาจากประวัติ git ของ package-lock.json Cargo.lock README.md และ vendor/README.md
   🔴 อัปเดตตัวไหน เติมแถวบนสุดของตารางนี้ด้วย ตัวเช็ก scripts/check-thanks-versions.mjs ฟ้องเมื่อรุ่นล่าสุดไม่ตรงกับการ์ด */
import { ENC_HISTORY, type EncHistoryRow } from "../encHistoryData";

const USE = "เริ่มใช้";

const OTHERS: EncHistoryRow[] = [
  {
    date: "23 ธ.ค. 2569",
    iso: "2026-12-23",
    changes: [
      { tool: "nnedi3", to: "12", first: USE },
      { tool: "gifski", to: "1.34.0", first: USE },
    ],
  },
  {
    date: "21 ธ.ค. 2569",
    iso: "2026-12-21",
    changes: [
      { tool: "Chart.js", to: "4.6.3", first: USE },
      { tool: "three.js", to: "0.188.0", first: USE },
      { tool: "MakeHuman", to: "1.3.0", first: USE },
      { tool: "jpn-atlas", to: "1.0.2", first: USE },
    ],
  },
  {
    date: "19 ธ.ค. 2569",
    iso: "2026-12-19",
    changes: [
      { tool: "MediaInfo", from: "26.10", to: "26.12" },
      { tool: "Tauri", from: "2.12.5", to: "2.13.1" },
      { tool: "TypeScript", from: "7.0.2", to: "7.1.2" },
      { tool: "Vite", from: "8.3.6", to: "8.4.4", note: "ปิดช่องโหว่ของรุ่นเดิม" },
      { tool: "Lucide", from: "1.92.0", to: "1.94.0" },
      { tool: "Playwright", from: "1.65.1", to: "1.66.1" },
      { tool: "Prettier", to: "3.10.3", first: USE },
      { tool: "oxlint", to: "1.98.0", first: USE },
      { tool: "proptest", to: "1.12.0", first: USE },
      { tool: "Vitest", to: "5.1.2", first: USE },
      { tool: "fast-check", to: "5.0.1", first: USE },
      { tool: "cargo-nextest", to: "0.9.154", first: USE },
      { tool: "cargo-llvm-cov", to: "0.9.4", first: USE },
      { tool: "cargo-mutants", to: "27.1.0", first: USE },
      { tool: "cargo-deny", to: "0.22.3", first: USE },
      { tool: "cargo-machete", to: "0.10.1", first: USE },
      { tool: "knip", to: "6.56.2", first: USE },
      { tool: "jscpd", to: "5.4.4", first: USE },
      { tool: "typos", to: "1.53.0", first: USE },
    ],
  },
  { date: "15 ธ.ค. 2569", iso: "2026-12-15", changes: [{ tool: "Lucide", to: "1.92.0", first: USE }] },
  {
    date: "14 ธ.ค. 2569",
    iso: "2026-12-14",
    changes: [
      { tool: "just", to: "1.59.0", first: USE },
      { tool: "cargo-audit", to: "0.23.0", first: USE },
    ],
  },
  {
    date: "13 ธ.ค. 2569",
    iso: "2026-12-13",
    changes: [{ tool: "Rust", from: "1.99.1", to: "1.100.1", note: "ตอนตั้งเครื่องบ้าน" }],
  },
  {
    date: "7 ธ.ค. 2569",
    iso: "2026-12-07",
    changes: [
      { tool: "kham", to: "0.8.2", first: USE },
      { tool: "nlpo3", to: "1.4.0", first: USE },
    ],
  },
  { date: "24 พ.ย. 2569", iso: "2026-11-24", changes: [{ tool: "Playwright", to: "1.65.1", first: USE }] },
  {
    date: "16 พ.ย. 2569",
    iso: "2026-11-16",
    changes: [
      { tool: "ONNX Runtime", to: "1.32.0" },
      { tool: "Tesseract", to: "5.5.3" },
    ],
  },
  {
    date: "15 พ.ย. 2569",
    iso: "2026-11-15",
    changes: [
      { tool: "SUPer", to: "0.3.0" },
      { tool: "Subtitle Edit", to: "5.4.0" },
      { tool: "BDSup2Sub++", to: "1.0.5" },
    ],
  },
  {
    date: "14 พ.ย. 2569",
    iso: "2026-11-14",
    changes: [
      { tool: "mpv (libmpv)", to: "0.42.0" },
      { tool: "Aegisub", to: "3.5.1", first: "เริ่มแปลวิธีจากซอร์สมาใช้" },
    ],
  },
  {
    date: "9 พ.ย. 2569",
    iso: "2026-11-09",
    changes: [
      { tool: "libheif", to: "1.23.7" },
      { tool: "libde265", to: "1.1.3" },
      { tool: "x265", to: "3.5" },
      { tool: "aom", to: "3.15.3" },
      { tool: "dav1d", to: "1.5.4" },
      { tool: "libsharpyuv", to: "1.6.0" },
      { tool: "Visual C++ Runtime", to: "14.51" },
    ],
  },
  {
    date: "6 พ.ย. 2569",
    iso: "2026-11-06",
    changes: [
      { tool: "MKVToolNix", to: "103.0" },
      { tool: "MediaInfo", to: "26.10" },
      { tool: "Rust", to: "1.99.1", first: USE },
      { tool: "Tauri", to: "2.12.5", first: USE },
      { tool: "TypeScript", to: "7.0.2", first: USE },
      { tool: "React", to: "19.3.1", first: USE },
      { tool: "Vite", to: "8.3.6", first: USE },
      { tool: "image (Rust)", to: "0.25.10", first: USE },
    ],
  },
];

/** รวมสองตารางตามวันที่ วันเดียวกันเป็นแถวเดียว เรียงจากล่าสุดลงไป */
function merge(a: EncHistoryRow[], b: EncHistoryRow[]): EncHistoryRow[] {
  const days = new Map<string, EncHistoryRow>();
  for (const r of [...a, ...b]) {
    const had = days.get(r.iso);
    days.set(r.iso, had ? { ...had, changes: [...had.changes, ...r.changes] } : r);
  }
  return [...days.values()].sort((x, y) => y.iso.localeCompare(x.iso));
}

export const VERSION_HISTORY = merge(ENC_HISTORY, OTHERS);

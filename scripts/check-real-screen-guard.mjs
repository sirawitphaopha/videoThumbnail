// ตัวตรวจของตัวบังคับให้ลองในโปรแกรมจริง (BUGS ข้อ 1261 · scripts/hooks/real-screen-guard.mjs) ไม่เปิดหน้าต่าง
// node scripts/check-real-screen-guard.mjs
import { readFileSync } from "node:fs";
import { untested } from "./hooks/real-screen-guard.mjs";

let bad = 0;
const check = (name, ok, got = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const f = (path, at = 100) => ({ path, at }),
  film = f("src/pages/watch/WatchFrame.tsx"),
  shelf = f("src/pages/shelf/ShelfGrid.tsx");
const count = (...a) => {
  const { film, other } = untested(...a);
  return [film.length, other.length].join();
};
check("แก้หน้าดูหนังหลังตรวจ โดนกัน แม้เพิ่งต่อโปรแกรมจริงด้วยตัวตรวจอื่น", count([film], 200, 50) === "1,0", count([film], 200, 50));
check("ตรวจชุดหน้าดูหนังหลังแก้แล้ว ผ่าน", count([film], 200, 150) === "0,0");
check(
  "หน้าอื่น ต่อโปรแกรมจริงหลังแก้แล้ว ผ่าน ยังไม่ต่อ โดนกัน",
  count([shelf], 150, 0) === "0,0" && count([shelf], 50, 0) === "0,1",
);
const shared = [
  "src/lib/mpvHoles.ts",
  "src/lib/mpvView.ts",
  "src/lib/coverScan.ts",
  "src/components/CtxMenu.tsx",
  "src/styles/watch.css",
];
check(
  "ของที่ใช้ช่องในภาพหนังร่วมกัน นับเป็นหน้าดูหนังทุกตัว",
  count(
    shared.map((p) => f(p)),
    200,
    0,
  ) === "5,0",
);
const skip = [
  "src/lib/mpvHoles.test.ts",
  "src/generated/fileTree.json",
  "src/mockups/ocr/OcrMock.tsx",
  "scripts/check-x.mjs",
  "docs/a.md",
];
check(
  "เทส ข้อมูลที่สร้างเอง มอคอัป สคริปต์ เอกสาร ไม่กัน",
  count(
    skip.map((p) => f(p)),
    0,
    0,
  ) === "0,0",
);
const stop = JSON.parse(readFileSync(".claude/settings.json", "utf8")).hooks.Stop.flatMap((x) => x.hooks);
check(
  "ผูกไว้ที่จังหวะก่อนจบคำตอบ",
  stop.some((h) => h.command.includes("real-screen-guard.mjs")),
);
process.exit(bad ? 1 : 0);

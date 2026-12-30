// ตัวตรวจของตัวบังคับให้ลองในโปรแกรมจริง (BUGS ข้อ 1261 · scripts/hooks/real-screen-guard.mjs) ไม่เปิดหน้าต่าง
// node scripts/check-real-screen-guard.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
// รันตัวบังคับจริงกับที่เก็บจำลองที่มีไฟล์หน้าจอแก้ค้างอยู่ (BUGS ข้อ 1419)
const hook = resolve(process.env.MS_GUARD ?? "scripts/hooks/real-screen-guard.mjs"),
  root = mkdtempSync(join(tmpdir(), "real-guard-"));
try {
  execFileSync("git", ["init", "-q"], { cwd: root, windowsHide: true });
  mkdirSync(join(root, "src/pages/shelf"), { recursive: true });
  writeFileSync(join(root, "src/pages/shelf/A.tsx"), "x");
  const blocked = (last_assistant_message) =>
    /"block"/.test(
      spawnSync(process.execPath, [hook], {
        input: JSON.stringify({ last_assistant_message }),
        encoding: "utf8",
        windowsHide: true,
        env: { ...process.env, MS_REAL_ROOT: root, MS_REAL_STAMP: join(root, "stamp") },
      }).stdout,
    );
  check(
    "คำตอบบอกแล้วว่ายังไม่ได้ลองในโปรแกรมจริง จบได้ ไม่เด้งซ้ำ",
    !blocked("หน้าจอที่แก้ยังไม่ได้ลองในโปรแกรมจริงค่ะ") && !blocked("**ยังไม่ได้ลอง**ในโปรแกรมจริง"),
  );
  check(
    "ไม่บอก บอกว่าผ่าน หรือบอกว่าลองแล้ว ทั้งที่ยังไม่ได้ลอง ยังโดนกัน",
    ["แก้เสร็จแล้วค่ะ", "ลองในโปรแกรมจริงแล้ว ผ่าน", "ยังไม่ได้ลองกับหนังยาว", undefined].every(blocked),
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
const stop = JSON.parse(readFileSync(".claude/settings.json", "utf8")).hooks.Stop.flatMap((x) => x.hooks);
check(
  "ผูกไว้ที่จังหวะก่อนจบคำตอบ",
  stop.some((h) => h.command.includes("real-screen-guard.mjs")),
);
process.exit(bad ? 1 : 0);

// ตัวตรวจ AUDIT ข้อ 47 ในโปรแกรมจริง ไฟล์ที่ปกแนบเสีย คลังจดช่อง cover_error แยกจาก error แผงขวาไม่ขึ้นว่าอ่านข้อมูลไฟล์ไม่ได้ และอ่านโฟลเดอร์ซ้ำแล้วไม่อ่านไฟล์นั้นใหม่
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit47-real.mjs
// ทำ MKV ทดสอบด้วย mkvmerge แนบไฟล์ cover.jpg ที่เป็นข้อมูลขยะ ลง D:\dev\tmp\ชั้นเทสปกเสีย ตั้งเป็นโฟลเดอร์หนังชั่วคราว แล้วคืนเดิมตอนจบ
import { mkdirSync, rmSync, writeFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  DIR = "D:/dev/tmp/ชั้นเทสปกเสีย",
  MOV = `${DIR}/ปกเสีย (2025).mkv`;
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const junk = Buffer.alloc(40000);
junk.write("\xFF\xD8\xFF\xE0", 0, "latin1");
for (let i = 4; i < junk.length; i++) junk[i] = (i * 7919) & 255;
writeFileSync(`${DIR}/cover.jpg`, junk);
execFileSync(`${T}/mkvmerge.exe`, [
  "-q",
  "-o",
  MOV,
  "--attachment-mime-type",
  "image/jpeg",
  "--attachment-name",
  "cover.jpg",
  "--attach-file",
  `${DIR}/cover.jpg`,
  "D:/dev/tmp/ชั้นเทสเฟรมพิเศษ/DVD จอกว้าง (2025).mkv",
]);
rmSync(`${DIR}/cover.jpg`);
const win = (p) => p.split("/").join("\\");
const c = await connect();
const inv = (cmd, a = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { folders: [win(DIR)] } });
  const find = async () => {
    await inv("scan_library");
    for (let i = 0; i < 100; i++) {
      const r = await inv("get_library");
      const m = !r.scanning ? r.movies.find((x) => x.path.includes("ปกเสีย")) : null;
      if (m) return m;
      await sleep(300);
    }
    return null;
  };
  const m = await find();
  console.log(
    "   ช่องของเรื่อง",
    JSON.stringify({
      error: m?.error ?? null,
      cover_error: m?.cover_error ?? m?.coverError ?? null,
      cover: m?.cover ?? null,
      poster: m?.poster ?? null,
    }).slice(0, 300),
  );
  check(
    "AUDIT 47 คลังจดว่าปกเสียในช่อง cover_error แยกจาก error ของไฟล์",
    !!m && !m.error && !!(m.cover_error ?? m.coverError),
    JSON.stringify({ error: m?.error, cover_error: m?.cover_error ?? m?.coverError }),
  );
  const ce = String(m?.cover_error ?? m?.coverError ?? "");
  check("174.10 ข้อความปกเสียพูดถึงรูปปก ไม่บอกว่าไฟล์หนังเสีย", /รูปปก/.test(ce) && !/ไฟล์หนังเสีย/.test(ce), ce);
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await c.evaluate(
    `[...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ชั้นวางหนัง")?.click(); true`,
  );
  await sleep(1200);
  await c.click(`[data-mid="${m.id}"]`).catch(() => {});
  await sleep(1200);
  const det = await c.evaluate(`(document.querySelector("[data-detail]")?.innerText ?? "").replace(/\\s+/g, " ")`);
  check(
    "AUDIT 47 แผงขวาไม่ขึ้นว่าอ่านข้อมูลไฟล์ไม่ได้",
    !!det && !/อ่านข้อมูลไฟล์ไม่ได้/.test(det),
    det.match(/ปก[^.]{0,80}/)?.[0] ?? det.slice(0, 120),
  );
  const mt = statSync(MOV).mtimeMs;
  const m2 = await find();
  check(
    "AUDIT 47 อ่านโฟลเดอร์ซ้ำ ไฟล์ไม่เปลี่ยนก็ยังจดปกเสียเหมือนเดิม ไม่หายไม่กลายเป็น error",
    !!m2 && !m2.error && !!(m2.cover_error ?? m2.coverError) && statSync(MOV).mtimeMs === mt,
    JSON.stringify({ error: m2?.error, cover_error: m2?.cover_error ?? m2?.coverError }),
  );
} finally {
  await inv("set_settings", { patch: { folders: before.folders } });
  await inv("scan_library");
  for (let i = 0; i < 100; i++) {
    const r = await inv("get_library");
    if (!r.scanning && !r.movies.some((x) => x.path.includes("ปกเสีย"))) break;
    await sleep(300);
  }
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

// ตัวตรวจ AUDIT ข้อ 126 ในโปรแกรมจริง ไฟล์ขาดท้ายจริง ตรวจละเอียดแล้วช่วงขาดท้ายติดป้าย tail และหน้าต่างผลตรวจไม่ขึ้นปุ่มดูกราฟเสียงช่วงนี้
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit126-real.mjs
// ตัดไฟล์ D:\dev\tmp\ชั้นเทสเฟรมพิเศษ\หนัง 60 เฟรม (2025).mkv เหลือ 70% ลง D:\dev\tmp\ชั้นเทสขาดท้าย ตั้งเป็นโฟลเดอร์หนังชั่วคราว แล้วคืนเดิมตอนจบ
import { mkdirSync, rmSync, openSync, readSync, writeSync, closeSync, statSync, existsSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const SRC = "D:/dev/tmp/ชั้นเทสเฟรมพิเศษ/หนัง 60 เฟรม (2025).mkv",
  DIR = "D:/dev/tmp/ชั้นเทสขาดท้าย",
  DST = `${DIR}/ขาดท้าย (2025).mkv`;
if (!existsSync(SRC)) {
  console.log("ยังไม่มีไฟล์ " + SRC);
  process.exit(2);
}
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
{
  const n = Math.floor(statSync(SRC).size * 0.7),
    buf = Buffer.alloc(1 << 20),
    a = openSync(SRC, "r"),
    b = openSync(DST, "w");
  let left = n,
    pos = 0;
  while (left > 0) {
    const k = readSync(a, buf, 0, Math.min(buf.length, left), pos);
    if (k <= 0) break;
    writeSync(b, buf, 0, k);
    pos += k;
    left -= k;
  }
  closeSync(a);
  closeSync(b);
}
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
  await inv("scan_library");
  let m = null;
  for (let i = 0; i < 100 && !m; i++) {
    const r = await inv("get_library");
    m = !r.scanning ? r.movies.find((x) => x.path.includes("ขาดท้าย")) : null;
    if (!m) await sleep(300);
  }
  check("เตรียม คลังเห็นไฟล์ที่ตัดท้าย", !!m);
  const at0 = m?.check?.at ?? 0;
  await inv("check_start", { ids: [m.id], mode: "full" });
  let ck = null;
  for (let i = 0; i < 400; i++) {
    const r = await inv("get_library");
    const x = r.movies.find((y) => y.id === m.id);
    if (x?.check && x.check.at !== at0 && x.check.mode === "full") {
      ck = x.check;
      break;
    }
    await sleep(500);
  }
  const spans = ck?.spans ?? [];
  console.log(
    `   ผลตรวจ ${ck?.result} ${ck?.summary ?? ""} ช่วง ${JSON.stringify(spans.map((s) => ({ from: s.from, tail: s.tail, what: s.what })))}`.slice(
      0,
      600,
    ),
  );
  check(
    "AUDIT 126 ตรวจละเอียดไฟล์ขาดท้ายได้ผลว่าไฟล์มีปัญหา และมีช่วงขาดท้ายติดป้าย tail",
    !!ck && ck.result !== "ok" && spans.some((s) => s.tail),
    ck?.result,
  );
  const sound = spans.find((sp) => !sp.tail && String(sp.what).includes("เสียง"));
  check(
    "AUDIT 126 ไม่มีช่วงเสียงเสียที่ไม่ใช่ช่วงขาดท้าย ปุ่มดูกราฟเสียงช่วงนี้จึงไม่ขึ้น (เงื่อนไขเดียวกับ ResultDialog.tsx)",
    !sound,
    JSON.stringify(sound ?? null),
  );
} finally {
  await inv("set_settings", { patch: { folders: before.folders } });
  await inv("scan_library");
  for (let i = 0; i < 100; i++) {
    const r = await inv("get_library");
    if (!r.scanning && !r.movies.some((x) => x.path.includes("ขาดท้าย"))) break;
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

// ตัวตรวจ AUDIT ข้อ 62 ในโปรแกรมจริง ยืนยันปกแบบข้างไฟล์หนังซ้ำ ไฟล์ปกรุ่นก่อนลงถังขยะ ไม่ลบถาวร
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit62-real.mjs
// ลอกหนังทดสอบไป D:\dev\tmp\ชั้นเทสปกซ้ำ ทำรูปสองรูปด้วย ffmpeg ตั้งเป็นโฟลเดอร์หนังชั่วคราว จับคู่รูปแรก ยืนยัน แล้วเปิดแถวจากชั้นวาง จับคู่รูปที่สอง ยืนยันอีกรอบ
// ดูถังขยะของ Windows ผ่าน Shell.Application ว่ามีปกรุ่นแรกที่มาจากโฟลเดอร์นี้ · คืนค่าตั้งเดิม เอาปกออก แล้วลบโฟลเดอร์ตอนจบ
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdirSync, rmSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  DIR = "D:\\dev\\tmp\\ชั้นเทสปกซ้ำ",
  STEM = "ปกซ้ำ (2025)";
const MOV = `${DIR}\\${STEM}.mkv`,
  IMG = `${DIR}\\รูป`,
  POSTER = `${DIR}\\${STEM}-poster.jpg`;
rmSync(DIR, { recursive: true, force: true });
mkdirSync(IMG, { recursive: true });
copyFileSync("D:\\dev\\tmp\\ชั้นเทสเฟรมพิเศษ\\DVD จอกว้าง (2025).mkv", MOV);
for (const [n, col] of [
  ["ปกแรก", "red"],
  ["ปกสอง", "blue"],
])
  execFileSync(`${T}/ffmpeg.exe`, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=${col}:s=600x900:d=1`,
    "-frames:v",
    "1",
    `${IMG}\\${n}.jpg`,
  ]);
const md5 = (p) => createHash("md5").update(readFileSync(p)).digest("hex");
const c = await connect();
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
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
// รายการในถังขยะที่ลบจากโฟลเดอร์นี้ (ชื่อที่ Explorer แสดงกับนามสกุลจริงของไฟล์)
const PS1 = join(tmpdir(), "medikammer-bin62.ps1"); // สคริปต์ชั่วคราว อยู่โฟลเดอร์ชั่วคราวของเครื่องที่รัน ไม่ผูกกับเครื่องใด
writeFileSync(
  PS1,
  "\uFEFF" +
    [
      "param([string]$dir)",
      "[Console]::OutputEncoding = [Text.Encoding]::UTF8",
      "$ns = (New-Object -ComObject Shell.Application).NameSpace(10)",
      "$out = @(); foreach ($i in $ns.Items()) { $from = $ns.GetDetailsOf($i, 1); if ($from -eq $dir) { $out += [pscustomobject]@{ name = $i.Name; file = [IO.Path]::GetFileName($i.Path) } } }",
      "ConvertTo-Json -InputObject @($out) -Compress",
    ].join("\r\n"),
  "utf8",
);
const bin = () =>
  JSON.parse(
    execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", PS1, DIR], { windowsHide: true })
      .toString("utf8")
      .trim() || "[]",
  );
const before = (await inv("get_settings")).settings;
let id = null;
try {
  await inv("set_settings", { patch: { folders: [DIR], linkStores: ["beside"], posterFormat: "jpg", jpgQuality: 90 } });
  await inv("scan_library");
  let m = null;
  for (let i = 0; i < 100 && !m; i++) {
    const r = await inv("get_library");
    m = !r.scanning ? r.movies.find((x) => x.path === MOV) : null;
    if (!m) await sleep(300);
  }
  id = m?.id;
  check("ชุดทดสอบขึ้นคลัง", !!id);
  // ---------- ยืนยันรอบแรก ----------
  await inv("link_open_row", { id });
  const p1 = await inv("link_pair", { id, paths: [`${IMG}\\ปกแรก.jpg`], via: "explorer" });
  const c1 = await inv("link_confirm", { which: id });
  const h1 = existsSync(POSTER) ? md5(POSTER) : null;
  check(
    "ยืนยันรอบแรก ได้ไฟล์ปกข้างหนัง",
    !p1.error && !c1.error && c1.done === 1 && !!h1,
    JSON.stringify({ e1: p1.error, e2: c1.error, done: c1.done, notes: c1.notes }),
  );
  const bin0 = bin();
  // ---------- ยืนยันรอบสอง ----------
  const o2 = await inv("link_open_row", { id });
  const p2 = await inv("link_pair", { id, paths: [`${IMG}\\ปกสอง.jpg`], via: "explorer" });
  const c2 = await inv("link_confirm", { which: id });
  const h2 = existsSync(POSTER) ? md5(POSTER) : null;
  check(
    "ยืนยันรอบสอง ไฟล์ปกข้างหนังเป็นรูปใหม่",
    !o2.error && !p2.error && !c2.error && c2.done === 1 && !!h2 && h2 !== h1,
    JSON.stringify({ e: o2.error ?? p2.error ?? c2.error, done: c2.done, notes: c2.notes }),
  );
  await sleep(800);
  const added = bin().filter((x) => !bin0.some((y) => y.file === x.file));
  console.log("   ของที่ลงถังขยะจากโฟลเดอร์นี้", JSON.stringify(added));
  check(
    "AUDIT 62 ปกรุ่นแรกลงถังขยะ กู้คืนได้ ไม่ลบถาวร",
    added.length === 1 && /poster/.test(added[0].name),
    JSON.stringify(added),
  );
  check(
    "174.13 ปกรุ่นแรกในถังขยะยังเป็นไฟล์ .jpg กู้คืนแล้วเปิดเป็นรูปได้",
    added.length === 1 && /\.jpg$/i.test(added[0].file),
    added[0]?.file ?? "",
  );
  const lib = (await inv("get_library")).movies.find((x) => x.id === id);
  check(
    "คลังจดปกจับคู่เดียว ไม่มีของรุ่นแรกค้าง",
    lib?.linked?.length === 1 && lib.linked[0].store === "beside",
    JSON.stringify(lib?.linked ?? null).slice(0, 200),
  );
} finally {
  if (id) {
    await inv("link_unsave", { id }).catch(() => {});
  }
  await inv("set_settings", {
    patch: {
      folders: before.folders,
      linkStores: before.linkStores,
      posterFormat: before.posterFormat,
      jpgQuality: before.jpgQuality,
    },
  });
  await inv("scan_library");
  for (let i = 0; i < 100; i++) {
    const r = await inv("get_library");
    if (!r.scanning && !r.movies.some((x) => x.path.startsWith(DIR))) break;
    await sleep(300);
  }
  await inv("dev_clear_parked").catch(() => {});
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

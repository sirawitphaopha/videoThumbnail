// ตัวตรวจทะเบียนไฟล์ทำค้างในโปรแกรมจริง (BUGS ข้อ 162.4) สองจังหวะ
//   node scripts/check-inflight-real.mjs start   เริ่มแปลงเพลงยาว 40 นาทีเป็น Monkey's Audio ระดับ Insane ในโปรแกรมที่เปิดอยู่ แล้วเช็กว่ามีไฟล์ .partial และทะเบียน inflight.json จดไว้
//   (ปิดโปรแกรมกลางงาน ไม่ใช่ปิดแบบปกติ แล้วเปิดใหม่)
//   node scripts/check-inflight-real.mjs after   เช็กว่าโปรแกรมที่เปิดใหม่ลบไฟล์ .partial ที่ค้าง ทะเบียนว่าง และบันทึกการใช้งานจดว่าเก็บกวาด
// ไฟล์ทดสอบใน D:\dev\tmp\ชั้นเทสไฟล์ค้าง (สร้างด้วย ffmpeg anoisesrc) · ไม่แตะไฟล์ของผู้ใช้
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const D = "D:\\dev\\tmp\\ชั้นเทสไฟล์ค้าง";
const LEDGER = `${process.env.LOCALAPPDATA}\\com.pkh.medikammer\\inflight.json`;
const mode = process.argv[2] ?? "start";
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
const partials = () => readdirSync(D).filter((f) => /partial/i.test(f));
const ledger = () => {
  try {
    return readFileSync(LEDGER, "utf8").replace(/\r\n/g, "\n");
  } catch (e) {
    return "อ่านไม่ได้ " + e.code;
  }
};

const c = await connect();
if (mode === "start") {
  const req = {
    id: "inflight-test",
    path: `${D}\\เพลงยาว.wav`,
    outDir: null,
    spec: {
      codec: "ape",
      encoder: "native",
      channels: null,
      bits: null,
      rate: null,
      gain: 0,
      loudnorm: false,
      speed: null,
      p: { level: "Insane" },
    },
  };
  await c.evaluate(
    `window.__convRes = null; window.__TAURI_INTERNALS__.invoke("convert_one", { req: ${JSON.stringify(req)} }).then((r) => { window.__convRes = r; }, (e) => { window.__convRes = { error: String(e) }; }); true`,
  );
  let ok = false;
  for (let i = 0; i < 60 && !ok; i++) {
    await sleep(500);
    ok = partials().length > 0 && /partial/i.test(ledger());
  }
  check(
    "162.4 ระหว่างแปลงมีไฟล์ทำค้างข้างเพลง และทะเบียน inflight.json จดชื่อไว้",
    ok,
    `${partials().join(" | ")} · ${ledger().slice(0, 240)}`,
  );
  const res = await c.evaluate("window.__convRes");
  check("162.4 งานแปลงยังไม่จบ (ปิดโปรแกรมกลางงานได้)", !res, JSON.stringify(res));
} else {
  const left = partials();
  check("162.4 เปิดโปรแกรมใหม่แล้วไฟล์ .partial ที่ค้างจากรอบก่อนถูกลบ", left.length === 0, left.join(" | ") || "ไม่เหลือ");
  check("162.4 ทะเบียน inflight.json รอบใหม่ไม่มีชื่อค้าง", !/partial/i.test(ledger()), ledger().slice(0, 200));
  check("162.4 ไฟล์เพลงต้นฉบับยังอยู่ ไม่โดนลบ", existsSync(`${D}\\เพลงยาว.wav`));
  const logDir = `${process.env.LOCALAPPDATA}\\com.pkh.medikammer\\logs`;
  const logs = existsSync(logDir)
    ? readdirSync(logDir)
        .filter((f) => f.endsWith(".log"))
        .sort()
    : [];
  const last = logs.length
    ? readFileSync(`${logDir}\\${logs[logs.length - 1]}`, "utf8")
        .replace(/\r\n/g, "\n")
        .split(/\r?\n/)
        .filter((l) => /เก็บกวาด/.test(l))
        .slice(-2)
    : [];
  check("162.4 บันทึกการใช้งานจดว่าเก็บกวาดไฟล์ค้าง", last.length > 0, last.join(" / ").slice(0, 300));
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

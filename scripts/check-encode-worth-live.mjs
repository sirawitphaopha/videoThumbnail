// หาเรื่องที่คุ้มกับคลังจริงของโปรแกรม ทุกเรื่องมีที่ไป ไม่มี H.265 หรือ AV1 ขึ้นมา ตอบไม่เกินหนึ่งวินาที (แผน encode ชั้น 4.3)
// ใช้: node scripts/check-encode-worth-live.mjs · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · อ่านอย่างเดียว ไม่ใส่คิว ไม่แก้ค่าตั้ง
//   --engine ใช้คลังแต่งของ Rust จำลองแทนโปรแกรม ไว้พิสูจน์ตัวตรวจเอง · --red ให้ตอบผิดทีละแบบแล้วต้องแดง
// 🔴 คลังจริงเป็นของส่วนตัว พิมพ์แค่จำนวนกับเลขแถว ไม่พิมพ์ชื่อเรื่อง และถ่ายภาพเฉพาะคลังทั่วไป
import { mkdirSync } from "node:fs";
import { WRONGS, fakeProgram, redLive } from "./check-encode-worth/live-engine.mjs";
import { answerWrong } from "./check-encode-worth/right.mjs";
import { scopeOf, scopeRules } from "../src/lib/adultScope.ts";

if (process.argv.includes("--red")) process.exit((await redLive()) ? 1 : 0);

const LIMIT_MS = 1000,
  SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-4.3-จริง",
  broken = WRONGS[process.argv.find((a) => a.startsWith("--case="))?.slice(7)],
  onEngine = !!broken || process.argv.includes("--engine");
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
  return !!ok;
};
const over = () => {
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}${onEngine ? " · คลังแต่ง ไม่ใช่โปรแกรม" : ""}`);
  process.exit(fail ? 1 : 0);
};
const GB = (n) => (n / 2 ** 30).toFixed(0);

/** ask จับเวลาในหน้าจอเอง ไม่รวมเวลาที่ตัวตรวจคุยกับโปรแกรม คืน { ms, answer } */
async function library({ invoke, ask }) {
  const { movies } = await invoke("get_library"),
    { settings } = await invoke("get_settings"),
    rules = scopeRules(settings);
  for (const [name, adult, scope] of [
    ["คลังทั่วไป", false, "regular"],
    ["คลังผู้ใหญ่", true, "adult"],
  ]) {
    const mine = movies.filter((m) => scopeOf(m, rules) === scope),
      { ms, answer } = await ask(adult),
      wrong = answerWrong(answer, mine),
      { rows, skipped, to, real } = answer;
    console.log(`\n── ${name} ${mine.length} เรื่อง`);
    check(`ตอบภายในหนึ่งวินาที ใช้ ${ms.toFixed(0)} มิลลิวินาที`, ms <= LIMIT_MS, ms);
    check("ทุกเรื่องมีที่ไป ช่วงที่คืน เหตุผล และลำดับถูกตามสัญญา", !wrong.length, { ผิด: wrong.length, ตัวอย่าง: wrong.slice(0, 6) });
    const again = (await ask(adult)).answer;
    check("ถามซ้ำได้คำตอบเดิม", JSON.stringify(again) === JSON.stringify(answer));
    const [low, high] = ["low", "high"].map((k) => GB(rows.reduce((n, r) => n + r.gain[k], 0)));
    console.log(`  ขึ้น ${rows.length} เรื่อง คืนรวมราว ${low} ถึง ${high} GB คิดเป็น ${to} ค่ากลางจากไฟล์จริง ${real} ไฟล์`);
    console.log(`  ข้าม ${skipped.map((s) => `${s.why} ${s.count}`).join(" · ")}`);
  }
}

if (onEngine) {
  await library(fakeProgram(broken?.wrong));
  over();
}

const { invoker } = await import("./check-encode-live/guard.mjs"),
  { kit } = await import("./check-encode-live/kit.mjs"),
  { connect } = await import("./lib/cdp-client.mjs"),
  { screen } = await import("./check-encode-worth/live-screen.mjs"),
  c = await connect(),
  invoke = invoker(c.evaluate);
mkdirSync(SHOTS, { recursive: true });
try {
  await library({
    invoke,
    ask: (adult) =>
      c.evaluate(`(async () => {
        const from = performance.now(),
          answer = await window.__TAURI_INTERNALS__.invoke("venc_worth", { adult: ${adult} });
        return { ms: performance.now() - from, answer };
      })()`),
  });
  await screen({ c, t: kit(c), check, SHOTS });
} catch (e) {
  check("ทำจนจบ", false, e.message.slice(0, 300));
} finally {
  c.close();
}
over();

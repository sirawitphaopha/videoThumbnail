// หมายเหตุนักแสดงที่ไม่มีชื่อญี่ปุ่นหรือคำอ่าน ในหน้านักแสดงของโปรแกรมจริง และชื่อโรมันทั้งคลังไม่มีเสียงยาวค้าง (BUGS ข้อ 1436.1 1436.2)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-name-gap-live.mjs · SHOT=<โฟลเดอร์> เก็บภาพ · อ่านอย่างเดียว ไม่แก้ข้อมูล
import { connect, sleep } from "./lib/cdp-client.mjs";

const SHOT = process.env.SHOT;
const c = await connect();
let bad = 0;
const check = (name, ok, got = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const press = (text) =>
  c.evaluate(`(() => { const e = [...document.querySelectorAll("button, [role=button], a")].find((x) => x.offsetParent && x.textContent.trim().startsWith(${JSON.stringify(text)}));
    e?.click(); return !!e; })()`);

const long = await c.evaluate(`(async () => { const { shortLong } = await import("/src/lib/longVowel.ts");
  const l = await window.__TAURI_INTERNALS__.invoke("jav_meta_list");
  return [...new Set(l.flatMap((m) => m.actresses).filter((a) => shortLong(a.romaji, a.kanji) !== a.romaji).map((a) => a.romaji))]; })()`);
check("ชื่อโรมันทั้งคลังไม่มีเสียงยาวค้าง", long.length === 0, long);

await press("คลังหนังผู้ใหญ่");
await sleep(2000);
await press("นักแสดง");
await sleep(1500);
await press("กลับหน้านักแสดงทั้งหมด");
await sleep(3000);
const cards =
  await c.evaluate(`[...document.querySelectorAll(".javact-card")].map((x) => { const g = x.querySelector("[data-jav-name-gap]"), i = x.querySelector(".javact-info").getBoundingClientRect(), r = g?.getBoundingClientRect();
  return { ชื่อ: x.querySelector(".javact-name").textContent, คันจิ: x.querySelector("[data-jav-act-kanji]")?.textContent ?? "", ขาด: g?.dataset.javNameGap ?? "", บน: Math.round(x.getBoundingClientRect().top), สูง: Math.round(x.getBoundingClientRect().height), ล้น: !!r && r.right > i.right }; })`);
/** มีชื่อญี่ปุ่น มีหมายเหตุ หรือเป็นชื่อในวงการคำเดียวที่เขียนตัวอังกฤษ เช่น AIKA JULIA */
const told = (x) => x.คันจิ || x.ขาด === "kanji" || /^[A-Za-z]+$/.test(x.ชื่อ);
const gaps = cards.filter((x) => x.ขาด);
check("มีการ์ดนักแสดงให้ดู", cards.length > 0, cards.length);
check("การ์ดที่ไม่มีชื่อญี่ปุ่นมีหมายเหตุทุกใบ", cards.every(told), {
  หมายเหตุ: gaps.length,
  ไม่มี: cards.filter((x) => !told(x)).map((x) => [x.ชื่อ, x.ขาด]),
});
check(
  "หมายเหตุไม่ล้นการ์ด",
  gaps.every((x) => !x.ล้น),
);
const rows = Object.groupBy(cards, (x) => x.บน);
check(
  "การ์ดในแถวเดียวกันสูงเท่ากัน",
  Object.values(rows).every((r) => new Set(r.map((x) => x.สูง)).size === 1),
);
for (const kind of ["kanji", "kana"]) {
  const who = gaps.find((x) => x.ขาด === kind)?.ชื่อ;
  if (!who) {
    console.log(`   ไม่มีใครขาด ${kind} ให้ลอง`);
    continue;
  }
  await c.evaluate(
    `(() => { const e = [...document.querySelectorAll(".javact-card")].find((x) => x.querySelector(".javact-name").textContent === ${JSON.stringify(who)}); e.scrollIntoView({ block: "center" }); e.dataset.gapShot = ${JSON.stringify(kind)}; })()`,
  );
  await sleep(500);
  if (SHOT) await c.shot(`${SHOT}/การ์ด-${kind}.png`, `[data-gap-shot="${kind}"] .javact-info`);
  // กดการ์ดแล้วหน้าเปลี่ยนเป็นหนังของคนนั้น แผงขวาเปิด
  await c.evaluate(`document.querySelector('[data-gap-shot="${kind}"]').click()`);
  await sleep(1200);
  const note =
    await c.evaluate(`(() => { const e = document.querySelector("[data-jav-actress-detail] [data-jav-name-gap]"); if (!e) return null;
    const r = document.createRange(); r.selectNodeContents(e); return { บอก: e.textContent, บรรทัด: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size }; })()`);
  check(`แผงของคนที่ขาด ${kind} บอกว่าชื่ออาจสะกดไม่ถูก`, /อาจสะกดไม่ถูก/.test(note?.บอก) && note.บรรทัด === 1, note);
  if (SHOT) await c.shot(`${SHOT}/แผง-${kind}.png`, "[data-jav-actress-detail] [data-jav-name-gap]");
  await press("กลับหน้านักแสดงทั้งหมด");
  await sleep(1500);
}
await c.evaluate(`document.querySelector("[data-jav-actress-detail] .dclose")?.click()`);
console.log(bad ? `❌ ไม่ผ่าน ${bad} ข้อ` : "✅ ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);

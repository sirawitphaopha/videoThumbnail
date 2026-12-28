// ตัวตรวจ 651: กดดูหนังแล้วเล่นทันทีไม่รอตารางเฟรม และปิดแล้วกลับหน้าที่เปิดมา
// ใช้กับโปรแกรมโหมดพัฒนาที่เปิดอยู่ผ่าน CDP · node scripts/check-watch-origin.mjs
// เปิด mpv ชั่วคราว (ปิดเสียงระหว่างทดสอบ) แล้วปิดทุกกรณี
import { connect, sleep } from "./lib/cdp-client.mjs";
import { sampleAdult } from "./lib/sample-adult.mjs";

const c = await connect();
let pass = 0,
  fail = 0;
const ok = (cond, name, detail = "") => {
  console.log(cond ? "✅" : "❌", name, detail);
  if (cond) pass++;
  else fail++;
};
const ev = (fn) => c.evaluate(`(${fn})()`);
const waitFor = async (body, ms) => {
  for (let t = 0; t < ms; t += 150) {
    try {
      if (await c.evaluate(`(() => { ${body} })()`)) return true;
    } catch {
      /* ยังโหลด */
    }
    await sleep(150);
  }
  return false;
};
const nav = async (text) =>
  c.evaluate(
    `(() => { const b=[...document.querySelectorAll('.nav')].find(x=>x.innerText.includes(${JSON.stringify(text)})); if(b) b.click(); return !!b; })()`,
  );
const visibleSlot = () =>
  ev(() =>
    [...document.querySelectorAll("[data-pageslot]")]
      .filter((e) => getComputedStyle(e).display !== "none")
      .map((e) => e.getAttribute("data-pageslot")),
  );
const closeWatch = async () => {
  await ev(() => {
    const b = document.querySelector("[data-wclose]");
    if (b) b.click();
  });
  await waitFor("return !document.querySelector('[data-watch]') || !window.__watch?.().movie", 3000);
};
const oldVol = await ev(() => localStorage.getItem("watch-vol"));
const sample = await sampleAdult(c);
try {
  await ev(() => {
    localStorage.setItem("watch-vol", "0");
    location.reload();
  });
  await waitFor("return !!document.querySelector('[data-navbar]')", 8000);
  await sleep(500);

  // เปิดจากคลังหนังผู้ใหญ่ · ต้องเล่นทันทีแล้วปิดกลับคลังหนังผู้ใหญ่
  await nav("คลังหนังผู้ใหญ่");
  await sleep(500);
  await sample.show("DEMO");
  const adult = sample.movies.first;
  if (!adult) throw new Error("ไม่พบหนังในคลังผู้ใหญ่");
  await c.click(`.book[data-mid=${JSON.stringify(adult)}]`);
  await sleep(500);
  await c.clickStill("[data-detail-watch]");
  const playing = await waitFor("return window.__watch?.().playing === true", 8000);
  ok(
    playing,
    "651 กดดูหนังแล้ว mpv เล่นทันที",
    JSON.stringify(
      await ev(() => ({
        p: window.__watch?.().playing,
        load: window.__watch?.().load,
        err: window.__watch?.().mpvErr,
      })),
    ),
  );
  await closeWatch();
  await sleep(300);
  ok(
    (await visibleSlot()).includes("adult") &&
      (await ev(() => !!document.querySelector("[data-pageslot=adult] [data-detail]"))),
    "651 ปิดหนังจากคลังผู้ใหญ่แล้วกลับคลังผู้ใหญ่",
    JSON.stringify(await visibleSlot()),
  );

  // เปิดจากชั้นวางปกติ · ต้องกลับชั้นวาง
  await nav("ชั้นวางหนัง");
  await sleep(500);
  await sample.show("ตัวอย่างหนังปกติ");
  const shelf = sample.movies.plain;
  if (!shelf) throw new Error("ไม่พบหนังในชั้นวาง");
  await c.click(`.book[data-mid=${JSON.stringify(shelf)}]`);
  await sleep(500);
  await c.clickStill("[data-detail-watch]");
  const playing2 = await waitFor("return window.__watch?.().playing === true", 8000);
  ok(
    playing2,
    "651 เปิดจากชั้นวางแล้วเล่นทันที",
    JSON.stringify(
      await ev(() => ({
        p: window.__watch?.().playing,
        load: window.__watch?.().load,
        err: window.__watch?.().mpvErr,
      })),
    ),
  );
  await closeWatch();
  await sleep(300);
  ok(
    (await visibleSlot()).includes("shelf") &&
      (await ev(() => !!document.querySelector("[data-pageslot=shelf] [data-detail]"))),
    "651 ปิดหนังจากชั้นวางแล้วกลับชั้นวาง",
    JSON.stringify(await visibleSlot()),
  );
} catch (e) {
  console.log("FAILED", String(e));
  fail++;
} finally {
  try {
    await closeWatch();
  } catch {
    /* */
  }
  await sample.restore();
  if (oldVol === null) await c.evaluate("localStorage.removeItem('watch-vol')");
  else await c.evaluate(`localStorage.setItem('watch-vol', ${JSON.stringify(oldVol)})`);
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
  c.close();
  if (fail) process.exitCode = 1;
}

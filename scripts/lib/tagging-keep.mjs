// เทสกับหนังที่พี่กันเปิดอยู่ในหน้าติดแท็ก แล้วคืนทุกอย่างให้เหมือนก่อนเทส แท็ก ช่วงใหม่ที่เลือกค้าง เวลา ขนาดช่อง (BUGS ข้อ 1374)
// แท็กเทียบทั้งก้อนกับก่อนเทส ไม่ตรงเขียนของเดิมกลับ · ไม่แตะไฟล์หนัง
import { sleep } from "./cdp-client.mjs";

const FRESH = "[data-tg-fresh]",
  ENDS = `document.querySelector("[data-tg-ends]")?.dataset.tgEnds`,
  /** ช่วงที่ใช้เทสห่างจากแท็กเดิมอย่างน้อยเท่านี้ วินาที */
  CLEAR_SEC = 120;
const bodyOf = ({ spans, pins, cuts, done }) => ({ spans, pins, cuts, done });

/** js รันในหน้าโปรแกรม · คืน film ที่อยู่หนัง · spot เวลาที่ไม่มีแท็กใกล้ ๆ · go(วินาที) · restore() คืนทุกอย่าง บอกว่าแท็กเหมือนเดิมไหม */
export async function keepTagging(js) {
  const until = async (s, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await js(`!!(${s})`)) return true;
    return false;
  };
  const was = await js(
    `(()=>{const w=window.__watch(),f=document.querySelector("[data-tagpage]")?.dataset.tgFilm;
      return f&&w.movie===f&&w.table&&document.querySelector("[data-tg-dock] [data-sp-strip]")?{path:f,movie:w.id,at:w.posMs/1000}:null})()`,
  );
  if (!was) throw new Error("เปิดหนังในหน้าติดแท็กให้จอเล่นขึ้นก่อน แล้วรันใหม่ ตัวตรวจนี้เทสกับหนังที่เปิดอยู่");
  const who = JSON.stringify({ path: was.path, movie: was.movie }),
    ask = async () => (await js(`window.__TAURI_INTERNALS__.invoke("filmtag_open",${who})`)).tags,
    count = () => js(`document.querySelectorAll("${FRESH}").length`),
    nth = (i, what) => js(`(()=>{const e=document.querySelectorAll("${FRESH}")[${i}];return e&&(${what})})()`);
  const go = async (at) => {
    await js(`import("/src/lib/encodeBus.ts").then((m)=>m.sendTagging(${JSON.stringify({ ...was, at })}))`);
    await sleep(900);
  };
  /** แถบเวลาวาดเฉพาะช่วงที่อยู่ในจอ นับหรือล้างต้องเห็นทั้งเรื่องก่อน */
  const whole = async () => {
    await js(
      `[...document.querySelectorAll("[data-tg-dock] [data-sp-fit]")].find((b)=>b.textContent.includes("ทั้งเรื่อง")).click()`,
    );
    await sleep(400);
  };
  const clear = async () => {
    await whole();
    for (let left = await count(); left > 0; left--) {
      // ช่วงแคบมีกากบาทเฉพาะตอนเลือกอยู่
      if ((await nth(0, "e.dataset.tgFresh")) !== "on") {
        await nth(0, "e.click()");
        await sleep(150);
      }
      await js(`document.querySelector("[data-tg-freshx]")?.click()`);
      await sleep(150);
    }
  };
  await whole();
  const first = await ask(),
    tags = bodyOf(first),
    long = await js(`window.__watch().table.times.at(-1)/1000`),
    drafts = [],
    chosen = await js(`[...document.querySelectorAll("${FRESH}")].findIndex((e)=>e.dataset.tgFresh==="on")`);
  for (let i = 0, n = await count(); i < n; i++) {
    if ((await nth(i, "e.dataset.tgFresh")) !== "on") {
      await nth(i, "e.click()");
      await sleep(250);
    }
    drafts.push((await js(ENDS)).split("-").map(Number));
  }
  await clear();

  const busy = (t) =>
    tags.spans.some((s) => s.from < t + CLEAR_SEC && s.to > t - CLEAR_SEC) ||
    tags.pins.some((p) => Math.abs(p.at - t) < CLEAR_SEC);
  const spot = Array.from({ length: Math.floor(long / 60) }, (_, i) => (was.at + i * 60) % long).find(
    (t) => t > CLEAR_SEC && t < long - CLEAR_SEC && !busy(t),
  );
  if (spot === undefined) throw new Error("เรื่องนี้ติดแท็กเต็มแล้ว ไม่มีที่ว่างให้เทส เปิดเรื่องอื่น");

  const mark = (t) =>
    js(
      `[...document.querySelectorAll("[data-tg-dock] button")].find((b)=>b.offsetWidth&&b.textContent.trim()==="${t}").click()`,
    );
  /** ไปให้ถึงเฟรมนั้นก่อนกดปุ่มเริ่มหรือจบ */
  const onto = async (n) => {
    await go(await js(`(()=>{const t=window.__watch().table;return (t.times[${n}]+t.base)/1000-t.start-0.0005})()`));
    await until(`+document.querySelector("[data-sp-stage]").dataset.frame===${n}`, 4000);
  };
  const restore = async () => {
    await until(`window.__watch().movie===${JSON.stringify(was.path)}&&window.__watch().table`, 40_000);
    await clear();
    const now = await ask();
    if (JSON.stringify(bodyOf(now)) !== JSON.stringify(tags))
      await js(
        `window.__TAURI_INTERNALS__.invoke("filmtag_save",${JSON.stringify({ path: was.path, movie: was.movie, rev: now.rev, body: tags })})`,
      );
    for (const [a, b] of drafts) {
      await onto(a);
      // มีช่วงเลือกอยู่ ปุ่มเริ่มจะขยับช่วงนั้นแทน
      await js(`document.querySelector('[data-tg-fresh="on"]')?.click()`);
      await sleep(200);
      await mark("เริ่ม");
      await sleep(250);
      await onto(b);
      await mark("จบ");
      await sleep(250);
    }
    if (chosen >= 0 && (await nth(chosen, "e.dataset.tgFresh")) === "off") await nth(chosen, "e.click()");
    await whole();
    const got = {
      แท็กเหมือนเดิม: JSON.stringify(bodyOf(await ask())) === JSON.stringify(tags),
      ช่วงใหม่: [await count(), drafts.length],
    };
    await js(
      `[...document.querySelectorAll("[data-tg-dock] [data-sp-fit]")].find((b)=>b.textContent.includes("หนึ่งนาที")).click()`,
    );
    await go(was.at);
    return got;
  };
  return { film: was.path, spot, go, restore };
}

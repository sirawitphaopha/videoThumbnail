// ฉากของ check-scene-find.mjs ส่วนค้นบทพูด ไปตรงประโยค ลืมสลับแป้น ผลเก่ามาทีหลัง สองคลัง (ข้อตกลง 2.6 · รายงานข้อ 14.16.3)
import {
  LINES,
  SF,
  arrived,
  choose,
  clock,
  hidden,
  openPanel,
  rowsMatch,
  said,
  says,
  searched,
  span,
  truth,
  type,
  until,
  visible,
} from "./kit.mjs";
import { HARBOR_FILM, NORTH_FILM, SECRET, SECRET_FILM } from "./sim-films.mjs";
import { show } from "./sim.mjs";

const NORTH = NORTH_FILM.path,
  HARBOR = HARBOR_FILM.path;
const finds = (t) => t.calls("scene_lines_find");
/** กดไปตรงประโยคของแถวหนึ่ง */
async function jump(t, name, hit, i) {
  await t.one(SF.go(i)).click();
  const off = await arrived(t, hit.path, span(hit)[0]);
  t.check(`${name} ภาพไปตรงประโยค`, !off, { ...off, ต้องอยู่: span(hit)[0] });
}

async function here(t) {
  await openPanel(t, "lines");
  await choose(t, "movie");
  const { hits, total } = await searched(t, "คำไทย เรื่องนี้", "ทะเล", { scope: NORTH });
  const { args } = (await finds(t)).at(-1);
  t.same("ถามเฉพาะเรื่องนี้ในคลังของเรื่องนี้", [args.q, args.scope, args.adult], ["ทะเล", NORTH, false]);
  t.check("บอกว่าเจอกี่ประโยค", await says(t, "[data-sf-total]", new RegExp(`(^|\\D)${total}(\\D|$)`)));
  for (const [i, h] of hits.entries()) {
    const row = await said(t, SF.hit(i));
    t.check(`แถว ${i + 1} บอกเวลากับภาษา`, clock(h.from).test(row) && row.includes("ไทย"), row);
  }
  await t.shot("ค้น เรื่องนี้");
  for (const i of [1, 0]) await jump(t, `แถว ${i + 1}`, hits[i], i);
  await searched(t, "เว้นวรรคไม่ต้องตรง", "ไปทะเลกัน", { scope: NORTH });
  await searched(t, "วรรณยุกต์สลับลำดับ", "นำ้เย็น", { scope: NORTH });
  const sea = await searched(t, "ภาษาญี่ปุ่น", "海", { scope: NORTH });
  t.check("แถวญี่ปุ่นบอกชื่อภาษา", (await said(t, SF.hit(0))).includes("ญี่ปุ่น"), await said(t, SF.hit(0)));
  await jump(t, "ญี่ปุ่น", sea.hits[1], 1);
}

async function across(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  const { hits } = await searched(t, "ทุกเรื่อง", "ทะเล");
  t.same("ถามทั้งคลัง", (await finds(t)).at(-1).args.scope, null);
  const at = hits.findIndex((h) => h.path === HARBOR);
  for (const [i, h] of hits.entries())
    t.check(`แถว ${i + 1} บอกว่าเรื่องไหน`, (await said(t, SF.hit(i))).includes(h.title), await said(t, SF.hit(i)));
  await t.shot("ค้น ทุกเรื่อง");
  await jump(t, "ประโยคของเรื่องอื่น", hits[at], at);
  t.check("ไปเรื่องอื่นแล้วผลค้นยังอยู่", !(await rowsMatch(t, await truth(t, "ทะเล"))));
  await jump(t, "กลับมาเรื่องแรก", hits[0], 0);
  await searched(t, "ภาษาอังกฤษ ตัวใหญ่ตัวเล็กไม่ต้องตรง", "HARBOR");
  await searched(t, "เครื่องหมายไม่ต้องตรง", "dont you");
}

async function keyboard(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  for (const [name, typed, meant] of [
    ["ลืมสลับแป้น พิมพ์ไทยแต่แป้นอังกฤษ", "mtg]", "ทะเล"],
    ["ลืมสลับแป้น พิมพ์อังกฤษแต่แป้นไทย", "้ฟพินพ", "harbor"],
  ]) {
    await type(t, typed);
    const bad = await rowsMatch(t, await truth(t, meant));
    t.check(`${name} เจอเหมือนพิมพ์ถูก`, !bad, bad);
    t.check(`${name} บอกคำที่ใช้ค้นจริง`, await says(t, "[data-sf-used]", new RegExp(meant)));
  }
  await t.shot("ค้น ลืมสลับแป้น");
  await type(t, "ทะเล");
  t.check("พิมพ์ถูกแป้นแล้วไม่บอกว่าแปลง", await hidden(t, "[data-sf-used]"));
}

/** ตัวหนังสือที่พิมพ์ต้องไม่ไปสั่งตัวเล่น */
async function typing(t) {
  await openPanel(t, "lines");
  const was = await t.eva(() => window.__watch().posMs);
  await type(t, "i o , . hello");
  await t.page.keyboard.press("ArrowLeft");
  await t.page.keyboard.press("ArrowRight");
  await until(t, (css) => document.querySelector(css).value === "i o , . hello", SF.q);
  await t.drawn();
  const { posMs, playing } = await t.eva(() => window.__watch());
  t.same("พิมพ์ในช่องค้นแล้วหนังไม่ขยับ ไม่เล่น", [posMs, playing], [was, false]);
  t.same("ไม่ตั้งช่วงฉากใหม่", await t.count("[data-sp-draft]"), 0);
}

async function race(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  // คำขอแรกของ ทะเล ตอบช้า คำถัดไปตอบทันที
  await t.eva(() => (window.__scene.waits.scene_lines_find = [900]));
  await type(t, "ทะเล");
  await until(t, () => window.__scene.calls.some((c) => c.cmd === "scene_lines_find"));
  const want = await searched(t, "คำที่พิมพ์ทีหลัง", "ดาว");
  await until(t, () => window.__scene.calls.filter((c) => c.cmd === "scene_lines_find").every((c) => c.ok !== null));
  await t.drawn();
  const bad = await rowsMatch(t, want);
  t.check("ผลเก่ามาทีหลังไม่ทับผลใหม่", !bad, bad);
  await t.eva(() => (window.__find.wait = true));
  await type(t, "ทะเล");
  await until(t, () =>
    window.__scene.calls.some((c) => c.cmd === "scene_lines_find" && c.args.q === "ทะเล" && c.ok === null),
  );
  await t.drawn();
  t.same("ยังไม่ได้คำตอบ ไม่บอกว่าไม่พบ", await t.count(SF.state("empty")), 0);
  await t.eva(() => (window.__find.wait = false));
  const late = await rowsMatch(t, await truth(t, "ทะเล"));
  t.check("ได้คำตอบแล้วแถวขึ้น", !late, late);
  await type(t, "");
  t.check("ลบคำค้นแล้วแถวหายหมด", await hidden(t, SF.hit()));
  t.same("ลบคำค้นแล้วไม่บอกว่าไม่พบ", await t.count(SF.state()), 0);
  await t.eva(() => (window.__scene.fails = { scene_lines_find: "อ่านดัชนีไม่ได้ ไดรฟ์ไม่ตอบ" }));
  await type(t, "ทะเล");
  t.check("ค้นไม่สำเร็จแล้วบอกเหตุ", await says(t, LINES, /ไดรฟ์ไม่ตอบ/), await said(t, LINES));
  t.same("ค้นไม่สำเร็จไม่ใช่ไม่พบ", await t.count(SF.state("empty")), 0);
}

const leaked = (t) =>
  t.eva((word) => document.body.innerText.replace(/[\u200b\u2060\u00ad]/g, "").includes(word), SECRET);
async function libraries(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  await searched(t, "คลังทั่วไป", "ทะเล");
  t.check("คลังทั่วไป ไม่มีของคลังผู้ใหญ่บนจอ", !(await leaked(t)));
  const asked = (await finds(t)).length;
  await show(t.page, SECRET_FILM);
  const want = await truth(t, "ทะเล", { adult: true }),
    bad = await rowsMatch(t, want);
  t.check("เปิดเรื่องคลังผู้ใหญ่ ผลเป็นของคลังผู้ใหญ่ทั้งหมด", !bad && want.total === 2, bad);
  const after = (await finds(t)).slice(asked);
  t.check("ทุกคำถามหลังเปลี่ยนคลังบอกว่าคลังผู้ใหญ่", after.length && after.every((c) => c.args.adult === true), after);
  await t.shot("ค้น คลังผู้ใหญ่");
  await show(t.page, NORTH_FILM);
  const back = await rowsMatch(t, await truth(t, "ทะเล"));
  t.check("กลับคลังทั่วไป ผลเป็นของคลังทั่วไป", !back, back);
  t.check("กลับคลังทั่วไป ไม่มีของคลังผู้ใหญ่ค้าง", !(await leaked(t)));
}

/** คลังพันเรื่อง เรื่องละสองประโยค · ไม่วางบนชั้น หน้าชั้นวางของระบบจำลองจะช้าไปด้วยโดยไม่เกี่ยวกับการค้น */
const crowd = Array.from({ length: 1000 }, (_, i) => ({
  ...HARBOR_FILM,
  id: `c${i}`,
  offShelf: true,
  title: `เรื่องที่ ${i + 1}`,
  path: `D:\\หนัง\\เรื่องที่ ${i + 1}.mkv`,
  tracks: [
    { track: 2, lang: "tha", lines: [0, 1].map((n) => [10 + n * 20.3, 12 + n * 20.3, `ทะเลครั้งที่ ${i * 2 + n + 1}`]) },
  ],
}));
async function thousand(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  await type(t, "ทะเ");
  await visible(t, SF.hit(0));
  // จับตั้งแต่พิมพ์ตัวสุดท้ายจนแถวใหม่ขึ้นจอ เวลาค้นของ Rust ไม่รวม เพราะเป็น Rust จำลอง
  await t.eva(() => {
    window.__from = null;
    addEventListener("input", () => (window.__from ??= performance.now()), true);
    const look = () =>
      document.querySelector("[data-sf-hit] :is(mark, .hl)")?.textContent.includes("ทะเล")
        ? (window.__took = performance.now() - window.__from)
        : requestAnimationFrame(look);
    look();
  });
  await t.one(SF.q).press("End");
  await t.page.keyboard.type("ล");
  await until(t, () => window.__took !== undefined);
  const took = Math.round(await t.eva(() => window.__took));
  t.check("ผลสองพันประโยคขึ้นจอทัน", took < 1000, `${took} มิลลิวินาที`);
  const { total } = await truth(t, "ทะเล");
  t.check(
    "บอกจำนวนที่เจอทั้งหมด ไม่ใช่จำนวนแถว",
    total > 2000 && (await says(t, "[data-sf-total]", new RegExp(total.toLocaleString("en-US")))),
    await said(t, "[data-sf-total]"),
  );
  const { limit } = (await finds(t)).at(-1).args;
  t.check("ไม่ขอทีเดียวทั้งสองพันแถว", limit <= 500, limit);
}

export const lineScenes = [
  { name: "ค้น เรื่องนี้", run: here },
  { name: "ค้น ทุกเรื่อง", run: across },
  { name: "ค้น ลืมสลับแป้น", run: keyboard },
  { name: "ค้น พิมพ์แล้วหนังไม่ขยับ", run: typing },
  { name: "ค้น พิมพ์เร็ว", run: race },
  { name: "ค้น สองคลัง", run: libraries },
  { name: "ค้น พันเรื่อง", alone: true, sim: { films: [NORTH_FILM, ...crowd] }, run: thousand },
];

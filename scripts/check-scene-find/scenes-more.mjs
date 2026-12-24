// ฉากของ check-scene-find.mjs ส่วนที่เจอหรือคิดได้ตอนทำหน้าจอจริง เปิดอย่างอื่นระหว่างเล่นตามแท็ก เรื่องที่ค้นไม่ได้ ท่ากับหัวใจ รายการของสองคลัง (แผน encode ชั้น 2.6)
import {
  LINES,
  PLAYER,
  SF,
  TAGS,
  arrived,
  choose,
  hidden,
  measured,
  openPanel,
  record,
  said,
  searched,
  span,
  type,
  until,
  visible,
} from "./kit.mjs";
import { HARBOR_FILM, NORTH_FILM, SECRET, SECRET_FILM, TAG, tagged } from "./sim-films.mjs";
import { show } from "./sim.mjs";

const NORTH = NORTH_FILM.path,
  HARBOR = HARBOR_FILM.path;
const at = (attr, path) => `[${attr}="${path.replaceAll("\\", "\\\\")}"]`;
const start = async (t, tag = TAG) => {
  await openPanel(t, "tags");
  await record(t);
  await t.one(SF.play(tag)).click();
  if (!(await visible(t, SF.at))) throw new Error("กดเล่นแล้วแถบไม่ขึ้น");
};
const stays = async (t, name, path, frame) => {
  const off = await arrived(t, path, frame);
  t.check(name, !off, off);
};
const over = async (t, name) => t.check(`${name} เลิกเล่น`, await hidden(t, PLAYER));

/** เปิดอย่างอื่นเองระหว่างเล่น ต้องอยู่ตรงที่กด ไม่ดึงกลับ และไม่พาไปฉากถัดไป */
async function leaving(t) {
  await start(t);
  await t.one('[data-sp-block="other"]').click();
  await over(t, "กดฉากบนเส้นเวลา");
  await stays(t, "กดฉากบนเส้นเวลา อยู่ที่ฉากที่กด", NORTH, 80 * 24);
  await start(t);
  await openPanel(t, "lines");
  await choose(t, "all");
  const { hits } = await searched(t, "ค้นระหว่างเล่น", "ทะเล"),
    i = hits.findIndex((h) => h.path === HARBOR);
  t.check("ไปแท็บอื่นแล้วแถบตอนเล่นยังอยู่", await visible(t, PLAYER));
  await t.one(SF.go(i)).click();
  await over(t, "กดประโยค");
  await stays(t, "กดประโยค อยู่ที่ประโยค", HARBOR, span(hits[i])[0]);
  await start(t);
  await t.one("[data-sp-other]").click();
  await t.one(at("data-sp-movie", HARBOR)).click();
  await over(t, "เปิดเรื่องอื่น");
  t.check("เปิดเรื่องอื่น อยู่เรื่องที่เปิด", await until(t, (path) => window.__watch().movie === path, HARBOR));
}

async function halting(t) {
  await start(t);
  await t.page.keyboard.press("Escape");
  await over(t, "Esc");
  await stays(t, "Esc กลับที่เดิม", NORTH, 120);
  // ฉากของอีกเรื่องสั่งเปิดแบบเล่นเลย หยุดก่อนเปิดเสร็จแล้วต้องไม่เล่นเอง
  await start(t);
  const film = () => t.eva(() => window.__watch().movie);
  for (let n = 0; n < 5 && (await film()) !== HARBOR; n++) {
    await t.one("[data-sf-skip]").click();
    await t.drawn();
  }
  t.same("ถึงฉากของอีกเรื่องแล้ว", await film(), HARBOR);
  await t.one("[data-sf-stop]").click();
  await stays(t, "หยุดระหว่างเปิดเรื่องถัดไป กลับที่เดิมและหยุดอยู่", NORTH, 120);
  await start(t);
  await t.one(SF.play("ภูเขา")).click();
  t.check("เปลี่ยนแท็กระหว่างเล่น", await until(t, (css) => document.querySelector(css)?.dataset.sfAt === "other", SF.at));
  await t.one(SF.play("ภูเขา")).click();
  await stays(t, "กดแท็กที่เล่นอยู่คือหยุด กลับที่เดิมก่อนกดเล่นครั้งแรก", NORTH, 120);
  await openPanel(t, "lines");
  await type(t, "ทะเล");
  await visible(t, SF.hit(0));
  await t.page.keyboard.press("Escape");
  t.same("Esc ในช่องค้นล้างคำ แผงยังอยู่", [await t.one(SF.q).inputValue(), await t.count(LINES)], ["", 1]);
}

async function joining(t) {
  for (const id of ["n1", "n2"]) await t.one(`[data-sp-row="${id}"] [data-sp-check]`).click();
  await start(t);
  await t.one('[data-sf-open="scenes"]').click();
  await t.one("[data-sp-join]").click();
  t.check("เปิดแผงรวม แถบตอนเล่นหาย", (await visible(t, "[data-sc-join]")) && (await hidden(t, PLAYER)));
  await stays(t, "เปิดแผงรวม กลับที่เดิม", NORTH, 120);
  await t.one("[data-sc-play]").click();
  t.check("เล่นในแผงรวมได้", await visible(t, '[data-sc-join-row="n1"][aria-current]'));
}

async function poses(t) {
  await openPanel(t, "tags");
  await visible(t, SF.play("Cowgirl"));
  t.check("ท่ารวมทุกแบบย่อย", (await said(t, SF.play("Cowgirl"))).includes("2 ฉาก"), await said(t, TAGS));
  await measured(t, TAGS, "ท่า");
  await t.shot("แท็ก ท่า");
  await t.one("[data-sf-loved]").click();
  t.check(
    "เฉพาะหัวใจ นับใหม่",
    await until(t, (css) => document.querySelector(css)?.innerText.includes("1"), SF.play("Cowgirl")),
  );
  await t.shot("แท็ก เฉพาะหัวใจ");
  await t.one(SF.play("Cowgirl")).click();
  await visible(t, SF.at);
  t.check("เฉพาะหัวใจ เล่นเท่าที่นับ", /ฉากที่ 1 จาก 1(\D|$)/.test(await said(t, SF.at)), await said(t, SF.at));
}

async function blindFilms(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  await type(t, "คำที่ไม่มีใครพูด");
  await visible(t, SF.state("empty"));
  await t.one("[data-sf-blind-open]").click();
  await measured(t, LINES, "กางรายชื่อเรื่องที่ค้นไม่ได้");
  const words = await said(t, LINES);
  t.check(
    "บอกครบว่าเรื่องไหนค้นไม่ได้เพราะอะไร",
    /Paper Kites \(2012\) มีแต่ซับภาพ/.test(words) &&
      /ฝนสุดท้ายของฤดู \(2019\) ไฟล์ซับเสีย/.test(words) &&
      /ไม่มีซับ 1 เรื่อง/.test(words),
    words,
  );
  await t.shot("เรื่องที่ค้นไม่ได้");
}

/** รอนาน ล้ม แล้วลองใหม่ */
async function waiting(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  await t.eva(() => (window.__find.wait = true));
  await type(t, "ทะเล");
  t.check("รอนานขึ้นโครงจาง", await visible(t, "[data-sf-wait]"));
  await t.shot("ค้น โครงจาง");
  await t.eva(() => (window.__find.wait = false));
  t.check("ได้คำตอบแล้วแถวมาแทน", (await visible(t, SF.hit(0))) && !(await t.count("[data-sf-wait]")));
  await t.eva(() => (window.__scene.fails = { scene_lines_find: "อ่านดัชนีไม่ได้ ไดรฟ์ไม่ตอบ" }));
  await type(t, "ดาว");
  await visible(t, "[data-sf-error]");
  await measured(t, LINES, "ค้นไม่สำเร็จ");
  await t.shot("ค้น ไม่สำเร็จ");
  await t.eva(() => (window.__scene.fails = {}));
  await t.one("[data-sf-again]").click();
  t.check("ลองอีกครั้งแล้วได้", await visible(t, SF.hit(0)));
}

async function marked(t) {
  await openPanel(t, "lines");
  const { hits } = await searched(t, "ค้น", "ทะเล", { scope: NORTH });
  await t.one(SF.go(0)).click();
  await stays(t, "กดประโยค", NORTH, span(hits[0])[0]);
  t.same(
    "แถวที่หนังอยู่เด่นขึ้นแถวเดียว",
    await t.eva((css) => [...document.querySelectorAll(css)].map((e) => e.classList.contains("on")), SF.hit()),
    hits.map((_, i) => !i),
  );
  await t.one("[data-sf-snap]").click();
  await t.one(SF.keep(0)).click();
  const done = (css) => document.querySelector(css).innerText.includes("เป็นฉากแล้ว");
  t.check("ตั้งแบบขยายแล้วแถวบอกว่าเป็นฉากแล้ว", await until(t, done, SF.keep(0)), await said(t, SF.keep(0)));
  await t.shot("ค้น เป็นฉากแล้ว");
  await t.one(SF.keep(0)).click();
  t.check("กดซ้ำพาไปรายละเอียดของฉากนั้น", await visible(t, "[data-sp-detail]"));
  t.same("กดซ้ำแล้วไม่จำซ้ำ", (await t.calls("scene_add")).length, 1);
  await t.one("[data-sp-undo]").click();
  await openPanel(t, "lines");
  t.check(
    "เลิกทำแล้วตั้งใหม่ได้",
    await until(t, (css) => document.querySelector(css)?.innerText.includes("ตั้งเป็นฉาก"), SF.keep(0)),
  );
}

/** สีของคำที่ค้นเจอเทียบกับพื้นของแถว โทนมืดเคยจางกว่าตัวหนังสือรอบข้าง */
async function highlight(t) {
  await openPanel(t, "lines");
  await searched(t, "ค้น", "ทะเล", { scope: NORTH });
  const seen = await t.eva(() => {
    const { ground, light, over, rgba, style } = window.__see,
      gap = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05),
      mark = document.querySelector("[data-sf-hit] :is(mark, .hl)"),
      bg = ground(mark);
    return { ตัวหนังสือ: gap(over(rgba(style(mark).color), bg), bg), พื้น: gap(bg, ground(mark.closest("[data-sf-hit]"))) };
  });
  t.check("คำที่เจออ่านออก", seen.ตัวหนังสือ >= 4.5, seen);
  t.check("พื้นของคำที่เจอเห็นชัดจากแถว", seen.พื้น >= 1.15, seen);
}

const SAVED = [
  { id: "a", name: `${SECRET} รวม`, made: 1, scenes: ["s1", "s2"], joins: [{ fade: 0, curve: "tri" }] },
  { id: "b", name: "ทะเลทั่วไป", made: 2, scenes: ["n1", "h1"], joins: [{ fade: 0, curve: "tri" }] },
];
/** รายการที่บันทึกไว้กับเมนูเปิดเรื่องอื่นมีชื่อเรื่องอยู่ ต้องแยกคลังด้วย (BUGS ข้อ 1145) */
async function sides(t) {
  const lists = () => [...document.querySelectorAll("[data-sc-playlist]")].map((e) => e.dataset.scPlaylist).join();
  t.check("หนังทั่วไปเห็นเฉพาะรายการของคลังทั่วไป", await until(t, lists), await t.eva(lists));
  t.same("รายการของคลังทั่วไป", await t.eva(lists), "b");
  await t.one("[data-sp-other]").click();
  await visible(t, "[data-sp-movie]");
  t.check(
    "ทั้งหน้าไม่มีชื่อของคลังผู้ใหญ่ รวมคำตอนชี้",
    await t.eva(
      (w) =>
        !document.querySelector("[data-scenepage]").innerHTML.includes(w) &&
        !document.querySelector("[data-sp-menu]").innerHTML.includes(w),
      SECRET,
    ),
  );
  await t.page.keyboard.press("Escape");
  await show(t.page, SECRET_FILM);
  t.check(
    "เรื่องของคลังผู้ใหญ่เห็นรายการของคลังนั้น",
    await until(
      t,
      () => [...document.querySelectorAll("[data-sc-playlist]")].map((e) => e.dataset.scPlaylist).join() === "a",
    ),
  );
}

const posed = tagged().map((s) =>
  s.adult ? { ...s, poses: s.key === "s1" ? ["Cowgirl/Anal", "Missionary"] : ["Cowgirl"] } : s,
);
export const moreScenes = [
  { name: "แท็ก เปิดอย่างอื่นระหว่างเล่น", run: leaving },
  { name: "แท็ก หยุดหลายทาง", run: halting },
  { name: "แท็ก เปิดแผงรวมระหว่างเล่น", run: joining },
  { name: "แท็ก ท่ากับเฉพาะหัวใจ", sim: { film: SECRET_FILM, scenes: posed }, run: poses },
  { name: "ค้น เรื่องที่ค้นไม่ได้ทั้งคลัง", run: blindFilms },
  { name: "ค้น รอนานและไม่สำเร็จ", run: waiting },
  { name: "ค้น ประโยคที่เป็นฉากแล้ว", run: marked },
  { name: "ค้น คำที่เจอเห็นชัด", run: highlight },
  { name: "ค้น คำที่เจอเห็นชัด มืด", tone: "night", run: highlight },
  { name: "สองคลัง รายการกับเมนู", sim: { lists: SAVED }, run: sides },
];

// ฉากของ check-scene-find.mjs ส่วนเล่นทุกฉากของแท็กต่อกัน ครบไม่ซ้ำ ข้าม สุ่ม ปิด เก็บเป็นรายการ (ข้อตกลง 2.6 · รายงานข้อ 14.17.3)
import {
  PLAYER,
  SF,
  TAGS,
  arrived,
  ended,
  hidden,
  openPanel,
  orderOf,
  played,
  record,
  said,
  scenesOf,
  tidy,
  until,
  visible,
} from "./kit.mjs";
import { HARBOR_FILM, HEART, NORTH_FILM, SECRET, SECRET_FILM, TAG, many, tagged } from "./sim-films.mjs";

const sorted = (list) => [...list].sort();
const start = async (t, tag) => {
  await record(t);
  await t.one(SF.play(tag)).click();
  if (!(await visible(t, SF.at))) throw new Error("กดเล่นแล้วแถบไม่ขึ้น");
};
/** ดูจนจบแล้วเทียบกับฉากของแท็ก */
async function whole(t, name, scenes) {
  t.check(`${name} เล่นจบเอง`, await ended(t));
  const { log, stall } = await played(t),
    order = orderOf(log),
    // ปกติตัดทันในครึ่งวินาที หน้าค้างนานเท่าไหร่เผื่อให้สามเท่าของนั้น
    slack = 12 + Math.ceil((stall / 1000) * 24 * 3);
  t.same(`${name} ครบทุกฉาก ไม่ซ้ำ`, sorted(order), sorted(scenes.map((s) => s.id)));
  t.check(`${name} เรื่องเดียวกันเล่นติดกันตามเวลา`, order.length && tidy(order, scenes), order);
  for (const s of scenes) {
    const [a, b] = s.frames,
      mine = log.filter((x) => x.id === s.id && x.path === s.file.path).map((x) => x.frame),
      within = mine.filter((f) => f >= a && f <= b),
      inside = new Set(within).size;
    // ตอนเปลี่ยนฉากเลขไปถึงก่อนภาพ เห็นเฟรมเดียวจึงยังไม่นับว่าเล่นจริง
    t.check(`${name} ${s.id} ภาพอยู่ในฉากจริง`, inside >= 4, { ช่วง: [a, b], เห็น: mine.slice(0, 8) });
    // ฉากเดิมเล่นซ้ำติดกัน รหัสบนแถบไม่เปลี่ยน เห็นได้จากเฟรมที่ย้อนกลับเท่านั้น
    t.check(`${name} ${s.id} เล่นรอบเดียว`, !within.some((f, i) => i && f < within[i - 1] - 3), within);
    t.check(`${name} ${s.id} ไม่เล่นเลยท้ายฉาก`, !mine.some((f) => f > b + slack && f < b + 240), mine.slice(-6));
  }
  /** ข้อความแถบตอนเริ่มแต่ละฉาก */
  const told = log.filter((x) => x.said).filter((x, i, all) => x.id !== all[i - 1]?.id),
    wrong = told.filter(({ id, said }, i) => {
      const [now, total] = said.match(/\d+/g) ?? [];
      return (
        Number(now) !== i + 1 ||
        Number(total) !== scenes.length ||
        !said.includes(scenes.find((s) => s.id === id)?.title)
      );
    });
  t.check(`${name} บอกว่าฉากที่เท่าไหร่จากเท่าไหร่ เรื่องอะไร`, told.length === scenes.length && !wrong.length, wrong);
}
const home = async (t, name) => {
  // เปิดไว้ที่วินาทีที่ห้าของดาวเหนือ
  const off = await arrived(t, NORTH_FILM.path, 120);
  t.check(`${name} ตัวเล่นกลับเรื่องเดิมเวลาเดิม`, !off, off);
};

async function playing(t) {
  await openPanel(t, "tags");
  const offered = await t.eva(() => [...document.querySelectorAll("[data-sf-play]")].map((e) => e.dataset.sfPlay));
  t.same("แท็กให้เลือกครบ มีแต่ของคลังนี้", sorted(offered), sorted([HEART, TAG, "ท่าเรือ", "ภูเขา"]));
  const scenes = await scenesOf(t, TAG);
  t.check(
    "บอกว่าแท็กนี้มีกี่ฉาก",
    new RegExp(`\\D${scenes.length}(\\D|$)`).test(await said(t, SF.play(TAG))),
    await said(t, TAGS),
  );
  await t.shot("แท็ก");
  await t.eva(() =>
    window.__TAURI_INTERNALS__.invoke("scene_set", { id: "other", change: { tags: ["ภูเขา", "เพิ่งติด"] } }),
  );
  t.check("ติดแท็กใหม่แล้วขึ้นให้เลือกเอง", await visible(t, SF.play("เพิ่งติด")));
  await start(t, TAG);
  await t.shot("แท็ก กำลังเล่น");
  await whole(t, "แท็ก", scenes);
  await home(t, "เล่นจบ");
}

async function grown(t) {
  await openPanel(t, "tags");
  t.check("แท็กของคลังผู้ใหญ่ขึ้น", await visible(t, SF.play(`${SECRET}แท็ก`)));
  t.same("แท็กของคลังทั่วไปไม่ขึ้น", await t.count(SF.play("ภูเขา")), 0);
  await start(t, TAG);
  await whole(t, "คลังผู้ใหญ่", await scenesOf(t, TAG, true));
}

async function hearts(t) {
  await openPanel(t, "tags");
  const scenes = await scenesOf(t, HEART),
    here = scenes.filter((s) => s.file.path !== HARBOR_FILM.path);
  await start(t, HEART);
  t.check(
    "หนังหาย บอกว่าข้ามกี่ฉาก",
    new RegExp(`(^|\\D)${scenes.length - here.length}(\\D|$)`).test(await said(t, "[data-sf-lost]")),
    await said(t, PLAYER),
  );
  await t.shot("แท็ก หนังหาย");
  await whole(t, "หัวใจ", here);
}

/** กดข้ามจนแถบหาย รอให้แถบเปลี่ยนฉากก่อนกดครั้งถัดไป · fourth ทำตอนอยู่ฉากที่สี่ */
async function skipAll(t, count, fourth) {
  for (let i = 1; i <= count * 2; i++) {
    const now = await t.eva((css) => document.querySelector(css)?.dataset.sfAt, SF.at);
    if (!now) break;
    if (i === 4) await fourth?.();
    await t.one("[data-sf-skip]").click();
    await until(t, ([css, now]) => document.querySelector(css)?.dataset.sfAt !== now, [SF.at, now]);
  }
  await ended(t);
  return orderOf((await played(t)).log);
}
const toggle = async (t) => {
  await t.one("[data-sf-shuffle]").click();
  await until(t, () => document.querySelector("[data-sf-shuffle]").matches("[aria-pressed=true], [aria-checked=true]"));
};
async function shuffled(t) {
  await openPanel(t, "tags");
  const ids = (await scenesOf(t, "เยอะ")).map((s) => s.id);
  await start(t, "เยอะ");
  t.same("ข้ามจนหมด ครบทุกฉากตามลำดับ", await skipAll(t, ids.length), ids);
  await home(t, "ข้ามจนหมด");
  await start(t, "เยอะ");
  const midway = await skipAll(t, ids.length, () => toggle(t));
  t.same("เปิดสุ่มกลางทาง ครบทุกฉาก ไม่ซ้ำ", sorted(midway), ids);
  t.same("เปิดสุ่มกลางทาง ที่เล่นไปแล้วไม่เปลี่ยน", midway.slice(0, 4), ids.slice(0, 4));
  await start(t, "เยอะ");
  const order = await skipAll(t, ids.length);
  t.same("สุ่ม ครบทุกฉาก ไม่ซ้ำ", sorted(order), ids);
  // บังเอิญได้ลำดับเดิมหนึ่งในสี่หมื่นครั้ง
  t.check("สุ่มแล้วลำดับเปลี่ยน", order.join() !== ids.join(), order);
}

async function stopping(t) {
  await openPanel(t, "tags");
  await start(t, TAG);
  const first = await t.one(SF.at).getAttribute("data-sf-at");
  await until(t, ([css, id]) => document.querySelector(css)?.dataset.sfAt !== id, [SF.at, first]);
  await t.one("[data-sf-save]").click();
  const { list } = await t.sent("scene_list_save"),
    scenes = await scenesOf(t, TAG);
  t.same("เก็บเป็นรายการใหม่ ครบทุกฉาก", [list.id, sorted(list.scenes)], ["", sorted(scenes.map((s) => s.id))]);
  t.check("ลำดับในรายการคือลำดับที่เล่น", tidy(list.scenes, scenes) && list.scenes[0] === first, list.scenes);
  t.same("รอยต่อน้อยกว่าฉากหนึ่ง และชื่อบอกแท็ก", [list.joins.length, list.name.includes(TAG)], [scenes.length - 1, true]);
  t.check("รายการลงไฟล์แล้ว", await until(t, () => window.__join.lists().length === 1));
  await t.one("[data-sf-stop]").click();
  t.check("กดปิดแล้วแถบหาย", await hidden(t, SF.at));
  await home(t, "กดปิดกลางทาง");
  // ตัวจับเวลาของฉากที่เล่นค้างต้องเลิกด้วย ฉากละหนึ่งวินาที เห็นนาฬิกาเดินเลยไปแล้วหนังยังอยู่ที่เดิมจึงเชื่อได้
  const from = await t.eva(() => performance.now());
  await until(t, (from) => performance.now() - from > 1300, from);
  await home(t, "ปิดแล้วครู่หนึ่ง");
}

async function bare(t) {
  await openPanel(t, "tags");
  const { on, why } = await t.able(SF.play(HEART));
  t.check("ยังไม่มีฉากที่กดหัวใจ กดไม่ได้และบอกเหตุ", !on && why.length > 5, { on, why });
  t.check("ไม่มีแท็กเลย บอกว่าไม่มี", /แท็ก/.test((await said(t, TAGS)).replace(/เล่นฉากตามแท็ก/, "")), await said(t, TAGS));
  await t.shot("แท็ก ว่าง");
}

export const tagScenes = [
  { name: "แท็ก เล่นครบ", run: playing },
  { name: "แท็ก คลังผู้ใหญ่", sim: { film: SECRET_FILM }, run: grown },
  { name: "แท็ก หัวใจ หนังหาย", sim: { lost: [HARBOR_FILM.path] }, run: hearts },
  { name: "แท็ก ข้ามและสุ่ม", sim: { scenes: many() }, run: shuffled },
  { name: "แท็ก ปิดและเก็บ", run: stopping },
  { name: "แท็ก ว่าง", sim: { scenes: tagged().map((s) => ({ ...s, tags: [], liked: false })) }, run: bare },
];

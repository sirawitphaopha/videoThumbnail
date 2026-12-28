// ฉากตรวจแผนที่ภาพ ซูม จอเล่น และเร่งความเร็ว (BUGS ข้อ 1229 · แผนขั้น 3) · แผนที่จำลองช่องละสีมีเวลาเขียนกำกับ
import { mapNow, player, playAt, TAG_ICONS, tagsOf, TG } from "./kit.mjs";
import { openTagging } from "./sim.mjs";

export const page = (name, sim, run, more = {}) => ({ name, open: openTagging, sim, icons: TAG_ICONS, run, ...more });
const near = (a, b, by) => Math.abs(a - b) <= by;
const BOTH = [
  ["1280 สว่าง", {}],
  ["1280 มืด", { tone: "night" }],
  ["2K", { size: [2560, 1440] }],
  ["2K มืด", { size: [2560, 1440], tone: "night" }],
];

/** ทั้งหน้าไม่มีอะไรล้นออกนอกจอ และกรอบแผนที่กับจอเล่นไม่ทับกัน */
async function fits(t) {
  const over = await t.eva(
    () => document.documentElement.scrollWidth - innerWidth + document.documentElement.scrollHeight - innerHeight,
  );
  t.check("ไม่มีอะไรล้นออกนอกจอ", over <= 0, over);
  const map = await t.box(TG.map);
  t.check("แผนที่สูงพอดู", map.height >= 180, map);
  if (!(await t.count(TG.dock))) return;
  const dock = await t.box(TG.dock);
  t.check("จอเล่นอยู่ใต้แผนที่ ไม่ทับ", dock.y >= map.y + map.height - 1 && dock.y + dock.height <= t.height + 1, {
    map,
    dock,
  });
}

const whole = BOTH.map(([size, more]) =>
  page(
    `ทั้งเรื่อง ${size}`,
    { film: "a2" },
    async (t) => {
      const m = await mapNow(t);
      t.same("เปิดมาช่องละ 20 วินาที", m.sec, 20);
      t.same("ไม่มีช่องว่างบนจอ", m.blank, []);
      t.same("หัวซีนครบหกซีน", new Set(m.heads.map((h) => h.n)).size, 6);
      t.check("หัวซีนบอกเวลาเริ่มกับความยาว", /ซีนที่ 2 .*0:10:10.*นาที/.test(m.heads[1]?.text ?? ""), m.heads[1]);
      await fits(t);
      await t.shot(`ทั้งเรื่อง-${size}`);
      await playAt(t, m.seen[8]);
      const on = await mapNow(t);
      t.check("ช่องที่กดเป็นช่องที่เลือก", near(on.on, m.seen[8], 0.01), [on.on, m.seen[8]]);
      await fits(t);
      await t.shot(`จอเล่น-${size}`);
    },
    more,
  ),
);

export const mapScenes = [
  ...whole,
  page("ซูมที่ช่องที่เลือก", { film: "a2" }, async (t) => {
    const at = (await mapNow(t)).seen[4],
      zoom = async (dir) => {
        await t.one(TG.zoom(dir)).click();
        await t.drawn();
      };
    await playAt(t, at);
    const first = await mapNow(t),
      y = (await t.box(`[data-tg-cell="${at}"]`)).y;
    await zoom("in");
    const in1 = await mapNow(t);
    t.same("กดหนึ่งครั้งเป็นช่องละ 10 วินาที", in1.sec, 10);
    t.check("ภาพที่เลือกอยู่ความสูงเดิม", near((await t.box(`[data-tg-cell="${at}"]`)).y, y, 60), y);
    t.same("ยังเห็นหัวซีนครบทั้งเรื่อง", new Set(in1.heads.map((h) => h.n)).size, 6);
    await zoom("in");
    const said = await t.until(
      () => document.querySelector("[data-tg-sharpening]") && document.querySelector("[data-tg-sharp]"),
      null,
      3000,
    );
    t.check("ระหว่างเก็บภาพตรงเวลามีข้อความกับวงหมุนบอก", said);
    const in2 = await mapNow(t);
    t.same("อีกครั้งเป็นช่องละ 5 วินาที", in2.sec, 5);
    t.check(
      "ภาพตรงเวลามาทับภาพหยาบ",
      await t.until(() => document.querySelectorAll("[data-tg-exact]:not(.wait)").length > 8, null, 8000),
    );
    t.check(
      "เก็บครบแล้วข้อความหาย",
      await t.until(() => !document.querySelector("[data-tg-sharpening], [data-tg-sharp]"), null, 8000),
    );
    await t.shot("ซูมสุด");
    const { on, why } = await t.able(TG.zoom("in"));
    t.check("ละเอียดสุดแล้วปุ่มบอกเหตุผล", !on && !!why, { on, why });
    await zoom("out");
    await zoom("out");
    const out = await mapNow(t);
    t.same("กดกลับสองครั้งได้ทั้งเรื่องเท่าเดิม", [out.sec, out.high], [20, first.high]);
  }),
  page("ซูมจากปุ่ม", { film: "a2" }, async (t) => {
    await t.one(TG.zoom("in")).click();
    await t.drawn();
    t.same("ปุ่มซูมเข้า", (await mapNow(t)).sec, 10);
    await t.one("[data-tg-fold]").click();
    await t.drawn();
    t.same("ย่อกลับ", (await mapNow(t)).sec, 20);
    await t.one(TG.zoom("out")).click();
    await t.drawn();
    t.same("ซูมออกสุดเป็นช่องละหนึ่งนาที", (await mapNow(t)).sec, 60);
    const { on, why } = await t.able(TG.zoom("out"));
    t.check("ออกสุดแล้วปุ่มบอกเหตุผล", !on && /หยาบสุด/.test(why), { on, why });
  }),
  page("ล้อเมาส์เลื่อนขึ้นลง ไม่ซูม", { film: "a1" }, async (t) => {
    const b = await t.box(TG.map);
    await t.page.mouse.move(b.x + 300, b.y + 150);
    await t.page.mouse.wheel(0, 400);
    await t.until(([sel]) => document.querySelector(sel).scrollTop > 100, [TG.map], 3000);
    await t.drawn();
    const m = await mapNow(t);
    t.check("เลื่อนลงโดยไม่ซูม", m.sec === 20 && m.top > 100, [m.sec, m.top]);
    t.same("แถวที่เลื่อนไปถึงมีภาพครบ", m.blank, []);
    t.check("วาดเฉพาะแถวใกล้จอ", m.drawn < 360, m.drawn);
  }),
  page("หัวเล่นลากช่องไปด้วย", { film: "a1" }, async (t) => {
    const { seen } = await mapNow(t);
    await playAt(t, seen[3]);
    await t.eva((to) => window.__tag.jumpTo(to), seen[3] + 41);
    await t.one("[data-sp-play]").click();
    t.check(
      "หนังเดินแล้วช่องวิ่งตาม",
      await t.until(
        ([from]) => Number(document.querySelector(".tg-cell.on")?.dataset.tgCell) > from + 30,
        [seen[3]],
        5000,
      ),
      (await mapNow(t)).on,
    );
  }),
  page("เร่งความเร็วแล้วเงียบ", { film: "a1" }, async (t) => {
    const { seen } = await mapNow(t);
    await playAt(t, seen[2]);
    const loud = (await player(t)).volume;
    for (const v of [4, 8, 16]) {
      await t.one(TG.fast(v)).click();
      const ok = await t.until(([v]) => window.__tag.player.speed === v, [v]);
      t.check(`เร็ว ${v} เท่า และไม่มีเสียง`, ok && (await player(t)).volume === 0, await player(t));
    }
    await t.shot("เร็ว-16-เท่า", TG.dock);
    await t.one(TG.fast(16)).click();
    t.check(
      "กดซ้ำกลับเป็นปกติ เสียงเท่าเดิม",
      await t.until(([loud]) => window.__tag.player.speed === 1 && window.__tag.player.volume === loud, [loud]),
      await player(t),
    );
    await t.one(TG.fast(8)).click();
    await t.until(() => window.__tag.player.speed === 8, null);
    await t.one("[data-tg-close]").click();
    t.check(
      "ปิดจอเล่นแล้วไม่ทิ้งความเร็วไว้ให้หน้าอื่น",
      await t.until(([loud]) => window.__tag.player.speed === 1 && window.__tag.player.volume === loud, [loud]),
      await player(t),
    );
  }),
  page("ติดครบแล้ว เลิกทำ ทำซ้ำ", { film: "a1" }, async (t) => {
    const done = async (id = "a1") => (await tagsOf(t, id)).done,
      wait = (v) => t.until(([v]) => window.__tag.tags("a1").done === v, [v]);
    await t.one(TG.done).click();
    t.check("กดแล้วลงไฟล์", (await wait(true)) && (await done()));
    await t.one(TG.step("undo")).click();
    t.check("เลิกทำ", await wait(false));
    await t.one(TG.step("redo")).click();
    t.check("ทำซ้ำ", await wait(true));
    await t.one("[data-tg-other]").click();
    await t.page.waitForSelector('[data-tg-film="a1"][data-stage="done"]');
    t.check("รายชื่อขึ้นว่าติดครบแล้ว", true);
  }),
];

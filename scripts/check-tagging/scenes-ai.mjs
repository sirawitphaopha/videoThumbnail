// ฉากตรวจ AI แนะนำช่วง แถวคำแนะนำ จุดเสียง แผงบนแถบชื่อ และแท็บคิว (BUGS ข้อ 1231 · แผนขั้น 6 กับ 7)
import { playAt, TAG_ICONS, tagsOf, TG } from "./kit.mjs";
import { HINTS, MODELS, openAi } from "./sim-ai.mjs";
import { DIR, labels } from "./sim.mjs";

const AI = {
  btn: "[data-tg-ai]",
  panel: "[data-tg-aipanel]",
  hint: (id) => `[data-tg-hint="${id}"]`,
  heard: (id) => `[data-tg-heard="${id}"]`,
  row: (id) => `[data-tg-pindo="${id}"]`,
  do: (id) => `[data-tg-aido="${id}"]`,
  q: (id) => `[data-tg-qdo="${id}"]`,
};
const page = (name, sim, run, more = {}) => ({ name, open: openAi, sim, icons: TAG_ICONS, run, ...more });
const saved = (t) => t.until(() => !document.querySelector('[data-tg-saved="busy"]'));
const poses = async (t) => {
  await saved(t);
  return (await tagsOf(t, "a1")).spans.map((s) => [s.name, s.from, s.to]);
};
const calls = (t, name) => t.eva((n) => window.__ai.calls.filter((c) => c[0] === n).map((c) => c[1]), name);
/** รอจนมีคำสั่งนี้ไปถึง Rust แล้วคืนทุกครั้งที่เรียก */
const called = async (t, name) => {
  await t.until((n) => window.__ai.calls.some((c) => c[0] === n), name);
  return calls(t, name);
};
/** แผนที่ขึ้นภาพแล้วจึงถ่าย */
const shoot = async (t, name) => {
  await t.until(() => !document.querySelector("[data-tg-map] [data-tg-wait]"), null, 8000);
  await t.shot(name);
};
/** เปิดจอเล่นแล้วเห็นสองนาทีรอบวินาทีที่ 1800 */
const near = async (t) => {
  await playAt(t, 1800);
  await t.page.locator("[data-tg-dock] button", { hasText: "หนึ่งนาที" }).first().click();
  await t.drawn();
};
const a1 = { film: "a1", ai: { hints: HINTS } };

export const aiScenes = [
  ...[
    ["1280", {}],
    ["2K มืด", { size: [2560, 1440], tone: "night" }],
  ].map(([size, more]) =>
    page(
      `AI แนะนำบนเส้นเวลา ${size}`,
      a1,
      async (t) => {
        t.same("ปุ่มบอกจำนวนที่แนะนำ", (await t.text(AI.btn)).trim(), "AI แนะนำ 5 ช่วง");
        await near(t);
        t.same(
          "ท่าแรกที่ไม่ได้ยินคำว่าใส่เป็นแค่เดา",
          await t.eva(() => document.querySelector('[data-tg-hint="h1"]')?.dataset.grade),
          "guess",
        );
        t.same("ยังไม่ลงแท็กเอง", await poses(t), []);
        await shoot(t, `คำแนะนำ-${size}`);
        await t.one(AI.hint("h2")).click();
        await shoot(t, `การ์ดคำแนะนำ-${size}`);
        await t.one(AI.row("take")).click();
        t.same("รับแล้วลงแถวท่า", await poses(t), [["Cowgirl", 1795, 1815]]);
        t.same("คำแนะนำที่รับแล้วหายไป", await t.count(AI.hint("h2")), 0);
        await t.one(TG.step("undo")).click();
        t.same("เลิกทำแล้วช่วงหายไป", await poses(t), []);
        t.same("เลิกทำแล้วคำแนะนำกลับมา", await t.count(AI.hint("h2")), 1);
        await t.one(AI.hint("h3")).click();
        await t.one(AI.row("toss")).click();
        t.same("กดไม่ใช่แล้วหายไป", await t.count(AI.hint("h3")), 0);
        t.same(
          "จำไว้ว่าทิ้งแล้ว",
          (await called(t, "filmhint_settle")).map((c) => c.ids),
          [["h3"]],
        );
        await t.one("[data-tg-takeall]").click();
        t.same("รับที่ค่อนข้างแน่ทั้งหมด ท่าที่เดาไม่ลง", await poses(t), [
          ["Cowgirl", 1795, 1815],
          ["Lotus", 3000, 3300],
        ]);
        await t.one(TG.step("undo")).click();
        t.same("เลิกทำครั้งเดียวคืนครบ", await poses(t), []);
      },
      more,
    ),
  ),
  page("รับแล้วไม่ทับที่ติดเอง", { ...a1, marks: { a1: labels([["Spooning", 1810, 1850]]) } }, async (t) => {
    await near(t);
    t.same("ช่วงที่ติดเองเกือบทั้งช่วงไม่แนะนำ", await t.count(AI.hint("h3")), 0);
    await t.one(AI.hint("h2")).click();
    await t.one(AI.row("edit")).click();
    t.same("ใส่เฉพาะที่ว่าง ของเดิมอยู่ครบ", await poses(t), [
      ["Cowgirl", 1795, 1810],
      ["Spooning", 1810, 1850],
    ]);
    t.same("รับแล้วแก้ต่อ เลือกช่วงไว้ให้", await t.count('[data-tg-span="ai-h2"].on'), 1);
  }),
  page("จุดเสียงที่ AI ได้ยิน", a1, async (t) => {
    await near(t);
    await t.one(AI.heard("m2")).click();
    t.check("การ์ดบอกคำและข้อความ", /อิคุ/.test(await t.text("[data-tg-heardcard]")), await t.text("[data-tg-heardcard]"));
    await shoot(t, "จุดเสียง");
    await t.one(AI.row("see")).click();
    t.check("ไปก่อนคำนั้นสามวินาที", await t.until(() => Math.abs(window.__tag.player.t - 1819) < 0.1));
    await t.one(AI.heard("m1")).click();
    await t.one(AI.row("toss")).click();
    t.same("กดไม่ใช่แล้วจุดหายไป", await t.count(AI.heard("m1")), 0);
  }),
  page("แผง AI สั่งดูแล้วได้ผล", { film: "a1" }, async (t) => {
    await t.one(AI.btn).click();
    t.check(
      "บอกเวลาที่คาดก่อนกด",
      await t.until(() => document.querySelector("[data-tg-guess]")?.dataset.tgGuess === "1320"),
    );
    await shoot(t, "แผง AI ยังไม่เคยดู");
    await t.one(AI.do("start")).click();
    t.same("ใส่คิวด้วยแบบปกติ", (await called(t, "filmhint_add"))[0].set, { look: 5, hear: "one", sounds: false });
    t.same("เริ่มเลย", (await called(t, "filmhint_run"))[0], { on: true });
    await t.eva(() => window.__ai.step({ state: "work", step: "look", share: 0.42, left: 350 }));
    t.check(
      "บอกว่าถึงไหน",
      await t.until(() => /กำลังดูภาพ 42% เหลือราว 6 นาที/.test(document.querySelector("[data-tg-aipanel]").innerText)),
    );
    await shoot(t, "แผง AI กำลังดู");
    await t.eva((h) => {
      window.__ai.put("a1", h);
      window.__ai.step({ state: "done", share: 1 });
    }, HINTS);
    t.check("เสร็จแล้วขึ้นรายการช่วง", await t.until(() => document.querySelectorAll("[data-tg-aigo]").length === 5));
    await shoot(t, "แผง AI ดูเสร็จ");
    await t.one('[data-tg-aigo="h4"]').click();
    t.check("กดช่วงแล้วเปิดจอเล่นตรงนั้น", await t.until(() => Math.abs((window.__tag.player?.t ?? 0) - 3000) < 0.2));
  }),
  page(
    "โมเดลยังไม่มีในเครื่อง",
    {
      film: "a1",
      ai: { nvidia: false, models: MODELS.map((m) => (m.state === "have" ? { ...m, state: "none" } : m)) },
    },
    async (t) => {
      await t.one(AI.btn).click();
      await t.page.waitForSelector("[data-tg-need]");
      t.same(
        "ใช้ตัวฟังของ CPU",
        await t.eva(() => document.querySelector("[data-tg-need]").dataset.tgNeed),
        "whisper-cpu anime",
      );
      t.same("เตือนว่าไม่มีการ์ดจอ NVIDIA", await t.count("[data-tg-nogpu]"), 1);
      t.check("ปุ่มบอกขนาดก่อนโหลด", /1\.55 GB/.test(await t.text("[data-tg-get]")), await t.text("[data-tg-get]"));
      await shoot(t, "แผง AI ต้องโหลดโมเดล");
      await t.one(AI.do("start")).click({ force: true });
      // คำสั่งออกหลังกดไปหนึ่งจังหวะ นับทันทีจะผ่านทั้งที่หน้าจอส่งไปแล้ว
      await t.page.waitForTimeout(500);
      t.same("ยังไม่มีโมเดล กดแล้วไม่ใส่คิว", (await calls(t, "filmhint_add")).length, 0);
      await t.one("[data-tg-get]").click();
      await t.eva(() => window.__emit("film-hint-failed", "เน็ตหลุดกลางทาง"));
      t.check("โหลดล้มแล้วบอกเหตุผล", await t.until(() => document.body.innerText.includes("เน็ตหลุดกลางทาง")));
      t.same("โหลดเฉพาะที่ขาด", (await called(t, "filmhint_get"))[0], { ids: ["whisper-cpu", "anime"] });
      await t.eva(() => window.__ai.ready(["whisper-cpu", "anime"]));
      t.check("โหลดเสร็จแล้วกดได้", await t.until(() => !document.querySelector('[data-tg-aido="start"]').ariaDisabled));
      await t.page.locator(".seg button", { hasText: "ปรับเอง" }).click();
      await shoot(t, "แผง AI ปรับเอง");
      await t.page.locator(".seg button", { hasText: "เร็ว" }).click();
      t.same("แบบเร็วไม่ฟัง ไม่เตือนเรื่องการ์ดจอ", await t.count("[data-tg-nogpu]"), 0);
    },
  ),
  page(
    "อ่านคำแนะนำเดิมไม่ได้",
    { film: "a1", ai: { broken: "ไฟล์ไม่ครบ", fail: { filmhint_add: "เขียนไฟล์คิวไม่ได้" } } },
    async (t) => {
      await t.one(AI.btn).click();
      t.same("บอกว่าอ่านไม่ได้", await t.count(`${AI.panel} .tg-aiwarn`), 1);
      await t.page.waitForSelector("[data-tg-guess]");
      await t.one(AI.do("start")).click();
      t.check("สั่งไม่สำเร็จบอกเหตุผล", await t.until(() => document.body.innerText.includes("เขียนไฟล์คิวไม่ได้")));
    },
  ),
  ...queueScenes(),
];

function queueScenes() {
  const job = (id, name, more) => ({
    id,
    path: `${DIR}\\${name}.mkv`,
    movie: `a${name.at(-1)}`,
    title: name,
    set: { look: 5, hear: "one", sounds: false },
    state: "wait",
    step: null,
    share: 0,
    left: null,
    why: null,
    ...more,
  });
  const jobs = [
    job("j1", "DEMO-001", { state: "work", step: "hear", share: 0.63, left: 5400 }),
    job("j2", "DEMO-002"),
    job("j3", "DEMO-003", { state: "done", share: 1 }),
    job("j4", "DEMO-004", { state: "failed", why: "หาไฟล์หนังไม่เจอ" }),
  ];
  const tab = (t) => t.page.locator("[data-tg-pickbar] .seg button", { hasText: "คิว AI" }).click();
  return [
    ...[
      ["1280", {}],
      ["2K มืด", { size: [2560, 1440], tone: "night" }],
    ].map(([size, more]) =>
      page(
        `คิว AI ${size}`,
        { ai: { jobs, running: true } },
        async (t) => {
          await tab(t);
          t.same("ครบทุกเรื่อง", await t.count("[data-tg-job]"), 4);
          t.check(
            "เรื่องที่ทำอยู่บอกเวลาที่เหลือ",
            /กำลังฟังคำพูด 63% เหลือราว 1 ชั่วโมง 30 นาที/.test(await t.text('[data-tg-job="j1"]')),
          );
          await shoot(t, `คิว AI-${size}`);
          await t.one(AI.q("pause")).click();
          t.check("พักแล้วปุ่มเป็นเริ่ม", await t.until(() => !!document.querySelector('[data-tg-qdo="run"]')));
          await t.one(AI.q("clear")).click();
          t.check("เอาที่จบแล้วออก เหลือที่รอ", await t.until(() => document.querySelectorAll("[data-tg-job]").length === 2));
          await t.one('[data-tg-forget="anime"]').click();
          t.same("ลบโมเดลต้องกดสองครั้ง", (await calls(t, "filmhint_forget")).length, 0);
          await t.one('[data-tg-forget="anime"]').click();
          t.same("กดยืนยันแล้วลบ", await called(t, "filmhint_forget"), [{ id: "anime" }]);
          await t.one('[data-tg-job="j2"] .tg-jobopen').click();
          t.check("กดเรื่องแล้วเปิดในหน้าติดแท็ก", await t.until(() => !!document.querySelector("[data-tg-top]")));
        },
        more,
      ),
    ),
    page("ส่งจากชั้นเข้าคิว AI", {}, async (t) => {
      await t.one('[data-nav="adult"]').click();
      const book = (id) => t.page.locator(`[data-mid="${id}"]`).first();
      await book("a1").waitFor({ state: "visible" });
      await book("a1").click({ modifiers: ["Control"] });
      await book("a2").click({ modifiers: ["Control"] });
      await book("a2").click({ button: "right" });
      await shoot(t, "ส่งจากชั้นเข้าคิว");
      await t.page.locator('[data-multimenu] [data-mm="aiHint"]').click();
      t.check("บอกว่าใส่แล้วกี่เรื่อง", await t.until(() => document.body.innerText.includes("ใส่คิว AI แล้ว 2 เรื่อง")));
      t.same(
        "ใส่ครบทั้งสองเรื่อง",
        (await called(t, "filmhint_add"))[0].films.map((f) => f.movie),
        ["a1", "a2"],
      );
      t.same("ยังไม่เริ่มเอง", (await calls(t, "filmhint_run")).length, 0);
    }),
    page("คิว AI ว่าง", {}, async (t) => {
      await tab(t);
      t.same("บอกว่าใส่เรื่องยังไง", await t.count("[data-tg-qempty]"), 1);
      await shoot(t, "คิว AI ว่าง");
    }),
    page("คิว AI รอแปลงวิดีโอ", { ai: { jobs, running: true, waits: "รอให้แปลงวิดีโอเสร็จก่อน" } }, async (t) => {
      await tab(t);
      t.check("บอกว่ารออะไร", (await t.text(".tg-aiwait")).includes("รอให้แปลงวิดีโอเสร็จก่อน"));
    }),
  ];
}

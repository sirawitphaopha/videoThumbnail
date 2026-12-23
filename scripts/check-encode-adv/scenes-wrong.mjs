// ใส่ค่าผิดต้องบอกติดช่องทันที กดใช้ไม่ได้ และไม่หลุดไปถึง ffmpeg · ค่าแม่ปิดแล้วลูกจาง · preset กับ tune เปลี่ยนค่าตั้งต้นที่โชว์ (BUGS ข้อ 1061.5 1075)
import { valuesOf } from "../check-encode/adv-check.mjs";
import { FIELDS } from "../check-encode/adv-data.mjs";
import { DLG, IN, UI, WIN } from "./names.mjs";

const one = { seed: [{ file: "main" }] };
const x265 = { seed: [{ file: "main" }] };

/** ผิดหนึ่งแบบ · why คือคำที่เหตุผลต้องมี */
const WRONG = [
  { name: "ref", tab: "frame", text: "99", say: "เกินช่วง", why: /1 ถึง 8/ },
  { name: "ref", tab: "frame", text: "-3", say: "ต่ำกว่าช่วง", why: /1 ถึง 8/ },
  { name: "ref", tab: "frame", text: "สาม", say: "ตัวหนังสือในช่องเลข", why: /ตัวเลข/ },
  { name: "ref", tab: "frame", text: "", say: "ช่องว่าง", why: /ยังไม่ได้ใส่ค่า/ },
  { name: "bframes", tab: "frame", text: "4x", say: "เลขปนตัวหนังสือ", why: /ตัวเลข/ },
  { name: "crf", tab: "main", text: "77", say: "crf เกินช่วง", why: /0 ถึง 51/ },
];

async function wrongOne(t, { name, tab, text, say, why }) {
  await t.tab(tab);
  const css = UI.row(name),
    before = await t.settled(),
    sent = await t.lastJob();
  if (!text) await t.type(css, "4");
  await t.type(css, text);
  const told = await t.until(
    ([css, why]) => new RegExp(why).test(window.__adv.state(css).why),
    [css, why.source],
    2000,
  );
  const now = await t.state(css);
  t.check(`${say} ${name} “${text}” บอกเหตุผลติดช่อง`, told && now.kind === "bad", now);
  t.check(`${say} กดใช้ค่านี้ไม่ได้`, (await t.page.getAttribute(UI.ok, "aria-disabled")) === "true");
  t.check(`${say} บอกเหตุผลข้างปุ่ม`, /[ก-๙]/.test(await t.text(UI.stuck)));
  await t.settled();
  const job = await t.lastJob();
  t.check(
    `${say} ค่าที่ผิดไม่อยู่ในคำสั่ง`,
    !Object.values(job.spec.video.params).includes(text || "ว่าง") && job.spec.video.rate.crf !== Number(text || NaN),
    job.spec.video.params,
  );
  if (say === "เกินช่วง") await t.shot("ผิดช่วง", DLG);
  // กดเหตุผลแล้วพาไปแถวที่ผิด แม้อยู่คนละแท็บ
  await t.tab(tab === "main" ? "misc" : "main");
  await t.page.click(UI.stuck);
  const led = await t.until((css) => window.__adv.state(css)?.inView, css, 3000);
  t.check(`${say} กดเหตุผลแล้วพาไปถึงแถวที่ผิด`, led);
  await t.page.click(UI.ok, { force: true }).catch(() => {});
  t.check(`${say} กดปุ่มใช้ทั้งที่ผิด หน้าต่างไม่ปิดและไม่ส่งเข้าคิว`, (await t.count(WIN)) === 1);
  await t.reset(css);
  t.same(`${say} คืนค่าแล้วคำสั่งเหมือนเดิม`, await t.settled(), before);
  t.check(`${say} คืนค่าแล้วกดใช้ได้`, (await t.page.getAttribute(UI.ok, "aria-disabled")) !== "true");
  t.same(`${say} คืนค่าแล้วงานเหมือนเดิม`, (await t.lastJob()).spec, sent.spec);
}

/** ค่าแม่ ตั้งให้ปิด ลูกต้องจางและบอกชื่อแม่ เปิดแล้วลูกกลับมา */
const PAIRS = [
  { id: "x265", tab: "frame", mother: "bframes", off: { value: "0" }, on: { value: "4" }, child: "b-adapt" },
  { id: "x265", tab: "analysis", mother: "rect", off: { value: "0" }, on: { value: "1" }, child: "amp" },
  {
    id: "svt-av1",
    tab: "main",
    mother: "film-grain",
    off: { value: "0" },
    on: { value: "8" },
    child: "film-grain-denoise",
  },
  {
    id: "hevc_nvenc",
    tab: "rate",
    mother: "spatial-aq",
    off: { value: "0" },
    on: { value: "1" },
    child: "aq-strength",
  },
];

/** เลขคุณภาพที่ใช้ได้กับที่ละเอียดเกิน · way คือคำในคำสั่งที่เศษไปถึงตัวเข้ารหัสจริง ตัวเลือกของ ffmpeg ตัดเศษทิ้ง (BUGS ข้อ 1100) */
const FINE = [
  { id: "svt-av1", name: "crf", good: "30.25", way: "crf=30.25", bad: "30.3", why: /ทีละ 0\.25/ },
  { id: "vvenc", name: "qp", good: "30.5", way: "qp=30.5", bad: "30.55", why: /ทีละ 0\.1/ },
  { id: "x264", name: "crf", good: "17.5", way: "-crf 17.5", bad: "17.55", why: /ทีละ 0\.1/ },
  { id: "aom", name: "cq-level", good: "31", way: "-crf 31", bad: "30.5", why: /จำนวนเต็ม/ },
  { id: "rav1e", name: "quantizer", good: "101", way: "-qp 101", bad: "100.5", why: /จำนวนเต็ม/ },
];

async function fineOne(t, { id, name, good, way, bad, why }) {
  if ((await t.page.getAttribute(WIN, "data-codec")) !== id) await t.codec(id);
  await t.tab("main");
  const css = UI.row(name);
  await t.type(css, good);
  const line = await t.settled();
  t.check(`${id} ${good} ถึงตัวเข้ารหัส`, line.includes(way), line.slice(-200));
  t.check(`${id} ${good} ไม่ฟ้อง`, (await t.state(css)).kind !== "bad", await t.state(css));
  await t.type(css, bad);
  const told = await t.until(
    ([css, why]) => new RegExp(why).test(window.__adv.state(css).why),
    [css, why.source],
    3000,
  );
  t.check(`${id} ${bad} ละเอียดเกิน บอกติดช่อง`, told, await t.state(css));
  t.check(`${id} ${bad} กดใช้ไม่ได้`, (await t.page.getAttribute(UI.ok, "aria-disabled")) === "true");
  await t.reset(css);
  await t.settled();
}

export const wrongScenes = [
  {
    name: "เลขคุณภาพทศนิยม",
    weight: 30,
    sim: one,
    async run(t) {
      await t.open(0);
      await t.full(true);
      for (const f of FINE) await t.part(`${f.id} ${f.name}`, () => fineOne(t, f));
      await t.cancel();
    },
  },
  {
    name: "ใส่ค่าผิด",
    weight: 60,
    sim: one,
    async run(t) {
      await t.open(0);
      await t.full(true);
      for (const w of WRONG) await t.part(`${w.say} ${w.name}`, () => wrongOne(t, w));
      await t.part("ค่าย่อย", async () => {
        await t.tab("frame");
        await t.put(UI.row("deblock"), "parts", { value: ["-2", "9"] });
        t.check(
          "deblock beta เกินช่วง บอกชื่อค่าย่อย",
          await t.until((css) => /beta/.test(window.__adv.state(css).why), UI.row("deblock"), 2000),
        );
        await t.reset(UI.row("deblock"));
        // พิมพ์แค่ช่องแรกแล้วเว้นช่องสอง ห้ามส่งค่าครึ่งเดียว
        await t.put(UI.row("deblock"), "parts", { value: ["-2", ""] });
        t.check(
          "deblock ใส่ช่องเดียว บอกว่าอีกช่องยังว่าง",
          await t.until((css) => window.__adv.state(css).kind === "bad", UI.row("deblock"), 2000),
        );
        await t.reset(UI.row("deblock"));
      });
      await t.cancel();
    },
  },
  {
    name: "ค่าแม่กับค่าลูก",
    weight: 40,
    sim: x265,
    async run(t) {
      await t.open(0);
      await t.full(true);
      for (const { id, tab, mother, off, on, child } of PAIRS)
        await t.part(`${id} ${mother}`, async () => {
          if ((await t.page.getAttribute(WIN, "data-codec")) !== id) await t.codec(id);
          await t.tab(tab);
          const f = t.field(id, mother),
            flip = async (want) => {
              const now = valuesOf(id, (await t.lastJob()).spec.video.params)[mother];
              if (f.kind !== "switch") await t.set(f, want);
              else if (now !== want.value) await t.set(f, want);
              await t.settled();
            };
          await t.settled();
          await flip(on);
          const lit = await t.state(UI.row(child));
          t.check(`${id} ${mother} เปิดอยู่ ${child} ไม่จาง`, !lit.off, lit);
          await flip(off);
          await t.reach(UI.row(child));
          const dim = await t.state(UI.row(child));
          t.check(`${id} ปิด ${mother} แล้ว ${child} จาง`, dim.off === mother && dim.dim < 0.95, dim);
          t.check(`${id} ${child} บอกว่าไม่มีผลเพราะ ${mother}`, dim.why.includes(mother), dim.why);
          if (mother === "bframes") await t.shot("ค่าแม่ปิด", DLG);
          await t.page.click(UI.resetAll);
          await t.settled();
        });
      await t.part("ค่าลูกย่อหน้าใต้ค่าแม่", async () => {
        await t.codec("x265");
        await t.tab("frame");
        await t.reach(UI.row("b-adapt"));
        const left = (name) =>
          t.enc((css) => {
            const row = document.querySelector(css),
              word = [...row.querySelectorAll("*")].find((e) => window.__see.hasText(e));
            return word.getBoundingClientRect().left;
          }, UI.row(name));
        const [mother, child] = [await left("bframes"), await left("b-adapt")];
        t.check("b-adapt ย่อหน้าเข้าไปใต้ bframes", child > mother + 6, { mother, child });
      });
      await t.cancel();
    },
  },
  {
    name: "ค่าตั้งต้นตาม preset กับ tune",
    weight: 30,
    sim: one,
    async run(t) {
      await t.open(0);
      await t.full(true);
      const shown = async (id, name) => {
        const f = t.field(id, name);
        await t.tab(f.tab);
        await t.reach(UI.row(name));
        return (await t.state(UI.row(name))).usual;
      };
      // ค่าจากที่ x264 กับ x265 ฝังในไฟล์จริง ไม่ใช่จำมา
      for (const { id, names } of [
        { id: "x264", names: ["ref", "bframes", "me", "subme", "rc-lookahead"] },
        { id: "x265", names: ["ref", "bframes", "me", "rd", "rc-lookahead"] },
      ])
        await t.part(id, async () => {
          await t.codec(id);
          for (const [speed, tune] of [
            ["ultrafast", ""],
            ["veryslow", ""],
            ["slow", "animation"],
          ]) {
            await t.tab("main");
            await t.set(t.field(id, "preset"), { value: speed });
            if (tune) await t.set(t.field(id, "tune"), { value: tune });
            const want = valuesOf(id, { preset: speed, ...(tune && { tune }) }),
              wrong = [];
            for (const name of names) {
              const got = await shown(id, name),
                f = t.field(id, name),
                label = f.choices?.find((c) => c.value === want[name])?.label ?? want[name];
              if (!got.includes(label)) wrong.push(`${name} โชว์ ${got} ต้องเป็น ${label}`);
            }
            t.check(`${id} ${speed} ${tune} ค่าที่ใช้จริงของ ${names.length} ช่องตรงกับตัวเข้ารหัส`, !wrong.length, wrong);
          }
          t.check(`${id} มีค่าตั้งต้นครบทุก preset`, Object.keys(FIELDS[id].defaults.speed).length >= 9);
        });
      await t.part("ตั้งเท่าค่าที่ใช้อยู่แล้วก็ยังนับว่าตั้ง", async () => {
        await t.codec("x265");
        await t.page.click(UI.resetAll);
        await t.settled();
        const now = valuesOf("x265", (await t.lastJob()).spec.video.params).bframes;
        await t.tab("frame");
        await t.type(UI.row("bframes"), now);
        await t.settled();
        t.same("bframes ลงงานทั้งที่เท่าค่าเดิม", (await t.lastJob()).spec.video.params.bframes, now);
        await t.reset(UI.row("bframes"));
        await t.settled();
        t.same("คืนค่าแล้วหายจากงาน", (await t.lastJob()).spec.video.params.bframes, undefined);
        // ค่าที่ชุดตั้งไว้ เลิกตั้งได้โดยไม่ต้องคืนทั้งหมด
        await t.tab("rate");
        await t.reach(UI.row("aq-mode"));
        await t.page.click(`${UI.row("aq-mode")} ${IN.unset}`);
        await t.settled();
        t.same("เลิกตั้ง aq-mode ที่มากับชุด", (await t.lastJob()).spec.video.params["aq-mode"], undefined);
        await t.reset(UI.row("aq-mode"));
        await t.settled();
        t.same("คืนแล้วได้ค่าของชุดกลับมา", (await t.lastJob()).spec.video.params["aq-mode"], "3");
      });
      await t.cancel();
    },
  },
];

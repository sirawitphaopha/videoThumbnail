// ฉากกดครบทุกช่องทุกหมวด ค่าที่ถึง Rust ต้องถูก ปิดแล้วกลับเป็นค่าตั้งต้น (BUGS ข้อ 1074 · ข้อตกลง 1.3 หัวข้อ 1)
// ช่องไล่จาก FIELDS ใน names.mjs ซึ่งยกมาจากข้อตกลงทุกช่อง ช่องที่ไม่มีบนจอนับเป็นตก
import { WIN } from "./kit.mjs";
import { FIELDS, PIC, TABS, dig, jobPath } from "./names.mjs";

const val = async (t, path) => dig(await t.lastJob(), jobPath(path)) ?? null;

/** กดตัวเลือกทีละตัวจนครบ ดูว่าค่าไหนถึง Rust บ้าง */
async function pickAll(t, f) {
  const list = await t.choices(f.path),
    got = [],
    silent = list.filter((c) => c.off === "ไม่บอกเหตุผล").map((c) => c.label);
  for (const c of list) {
    if (c.off) continue;
    got.push(await t.press(f.path, c));
  }
  t.check(`${f.name} ตัวเลือกที่กดไม่ได้บอกเหตุผล`, !silent.length, silent);
  const flat = (v) => f.seen?.[v] ?? v,
    seen = new Set(got.map(flat));
  if (f.values) {
    const missing = f.values.filter((v) => !seen.has(v) && !(f.mayBeOff?.includes(v) && list.some((c) => c.off))),
      strange = [...seen].filter((v) => !f.values.includes(v));
    t.check(`${f.name} กดครบ ${list.length} ตัวเลือก ค่าที่ถึง Rust ครบและไม่มีค่าแปลก`, !missing.length && !strange.length, {
      ขาด: missing,
      แปลก: strange,
      ตัวเลือก: list.map((c) => c.label),
    });
  } else
    t.check(
      `${f.name} มี ${list.length} ตัวเลือก กดแล้วได้ค่าต่างกันทุกตัว`,
      seen.size >= f.least &&
        seen.size === list.filter((c) => !c.off).length &&
        (f.has ?? []).every((v) => seen.has(v)),
      got,
    );
}

const DO = {
  pick: pickAll,
  flag: async (t, f) => {
    const got = [];
    for (const on of [true, false]) got.push(await t.put(f.path, on));
    t.same(`${f.name} เปิดแล้วปิด ค่าถึง Rust ทั้งสองครั้ง`, got, [true, false]);
  },
  num: async (t, f) => {
    const { kinds } = await t.control(f.path);
    if (f.try !== null && kinds.includes("input")) {
      await t.type(f.path, f.try);
      t.same(`${f.name} ใส่ ${f.try} แล้วถึง Rust`, await t.landed(f.path, f.try), f.try);
      await t.type(f.path, f.max * 10 + 7);
      const over = await t.landed(f.path, f.max);
      t.check(`${f.name} พิมพ์เกินช่วง ไม่ส่งค่าเกิน ${f.max}`, over <= f.max, over);
    }
    if (kinds.includes("slider")) {
      const bar = t.page
          .locator(
            `${PIC.field(f.path)}:is([role=slider], input[type=range]), ${PIC.field(f.path)} :is([role=slider], input[type=range])`,
          )
          .first(),
        ends = [];
      for (const [key, end] of [
        ["End", f.max],
        ["Home", f.min],
      ]) {
        await bar.focus();
        await t.page.keyboard.press(key);
        ends.push(await t.landed(f.path, end));
      }
      t.check(
        `${f.name} แถบเลื่อนสุดสองทางได้ ${f.max} กับ ${f.min}`,
        Math.abs(ends[0] - f.max) < 1e-6 && Math.abs(ends[1] - f.min) < 1e-6,
        ends,
      );
    }
    t.check(`${f.name} พิมพ์หรือเลื่อนได้`, kinds.includes("input") || kinds.includes("slider"), kinds);
  },
  text: async (t, f) => t.same(`${f.name} พิมพ์แล้วถึง Rust`, await t.put(f.path, f.typed), f.typed),
  file: async (t, f) => {
    t.same(`${f.name} เลือกไฟล์แล้วถึง Rust`, await t.put(f.path, f.picked), f.picked);
    await t.tap(PIC.clear(f.path));
    await t.until((path) => !path.split(".").reduce((x, k) => x?.[k], window.__enc.shots.at(-1).job), jobPath(f.path));
    t.check(`${f.name} เอาออกแล้วไม่เหลือ`, !(await val(t, f.path)), await val(t, f.path));
  },
  // เฟรมเรตเก็บเป็นเศษส่วน ช่องอาจเป็นดรอปดาวน์หรือช่องพิมพ์
  fps: async (t, f) => {
    const { kinds } = await t.control(f.path);
    if (kinds.includes("input")) await t.type(f.path, "25");
    else await pickAll(t, { ...f, least: 6, has: ["24000/1001"] });
    const got = String(await val(t, f.path));
    t.check(`${f.name} เป็นเลขหรือเศษส่วนที่ ffmpeg รับ`, /^\d+(\/\d+)?$/.test(got) && got !== "0", got);
  },
};

/** ช่องของหมวดหนึ่ง เริ่มจากค่าปิดทุกครั้ง */
const run = (from, to) => async (t) => {
  await t.open(0);
  for (const f of FIELDS.slice(from, to))
    await t.part(f.name, async () => {
      // ช่องก่อนหน้าทำไม่จบ หน้าต่างโดนปิดไปแล้ว เปิดใหม่ ช่องเดียวพังไม่ลากช่องอื่นไปด้วย
      await t.stay(0);
      await t.ready(f);
      if (!(await t.locate(f.path))) return t.check(`มีช่อง ${f.name} (${f.path}) ในหน้าต่าง`, false, PIC.field(f.path));
      const at = await t.shotsSoFar();
      await DO[f.type](t, f);
      if (!f.quiet) t.check(`${f.name} เปลี่ยนแล้วขอภาพหลังใหม่`, (await t.shotsSoFar()) > at);
      t.check(`${f.name} กดคืนค่าทั้งหน้าต่างแล้วปิดครบทุกช่อง`, await t.clear(), (await t.lastJob())?.spec.picture);
    });
  if (await t.count(WIN)) await t.cancel();
};

/** เปิดหนึ่งตัวในแต่ละหมวด จุดสีขึ้นเฉพาะหมวดนั้น กดปิดทั้งหมวดแล้วกลับเป็นค่าตั้งต้น */
const ONE = {
  crop: ["crop.top", 20],
  size: ["rotate", 90],
  scan: ["scan", "deint"],
  fps: ["fps.mode", "cfr"],
  clean: ["deband", 2],
  sharp: ["sharpen.kind", "cas"],
  color: ["color.gray", true],
  text: ["text.value", "ลอง"],
};
async function tabs(t) {
  const lit = () => t.enc((css) => window.__pic.lit(css), PIC.tab()),
    off = await t.enc(() => window.__enc.filtersOff);
  await t.open(0);
  await t.part("หมวด", async () => {
    const ids = await t.enc(
      (css) => [...document.querySelectorAll(css)].map((e) => e.getAttribute("data-pic-tab")),
      PIC.tab(),
    );
    t.same("มีครบแปดหมวดตามข้อตกลง", [...ids].sort(), Object.keys(TABS).sort());
    t.same("เปิดหน้าต่างครั้งแรก ทุกหมวดปิดอยู่ ไม่มีจุดสี", await lit(), []);
    t.same("เปิดหน้าต่างครั้งแรก ตัวกรองที่ส่งไปปิดครบทุกช่อง", (await t.lastJob()).spec.picture.filters, off);
  });
  for (const [id, [path, value]] of Object.entries(ONE))
    await t.part(`หมวด${TABS[id]}`, async () => {
      await t.stay(0);
      const base = (await t.lastJob()).spec.picture;
      await t.put(path, value);
      const only = await t.until(([css, id]) => window.__pic.lit(css).join() === id, [PIC.tab(), id]);
      t.check(`หมวด${TABS[id]} เปิดใช้แล้วมีจุดสีเฉพาะหมวดนี้`, only, await lit());
      await t.tab(id);
      await t.tap(PIC.off);
      t.check(
        `หมวด${TABS[id]} กดปิดทั้งหมวดแล้วจุดหาย`,
        await t.until((css) => !window.__pic.lit(css).length, PIC.tab()),
        await lit(),
      );
      const back = await t.until(
        (was) => JSON.stringify(window.__enc.shots.at(-1).job.spec.picture) === was,
        JSON.stringify(base),
        4000,
      );
      t.check(`หมวด${TABS[id]} ปิดแล้วค่ากลับเป็นเดิม`, back, (await t.lastJob()).spec.picture);
    });
  if (await t.count(WIN)) await t.cancel();
}

const half = (n) => Math.ceil((FIELDS.length * n) / 6);
export const fieldScenes = [
  { name: "หมวดและจุดสี", run: tabs, sim: { seed: [{ file: "main" }] } },
  ...Array.from({ length: 6 }, (_, i) => ({
    name: `ทุกช่อง ส่วนที่ ${i + 1}`,
    run: run(half(i), half(i + 1)),
    sim: { seed: [{ file: "main" }], previewMs: 15 },
  })),
];

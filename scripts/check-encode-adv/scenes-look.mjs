// หน้าตาทุกแท็บของทุกตัวเข้ารหัส 1280 × 800 กับ 2560 × 1440 เลื่อนดูทีละจอจนถึงช่องสุดท้าย (BUGS ข้อ 1061.5 1073 1075)
import { FIELDS } from "../check-encode/adv-data.mjs";
import { GPUS } from "../check-encode/sim-adv.mjs";
import { DLG, TABS, TAB_NAME, UI } from "./names.mjs";
import { fieldsIn } from "./values.mjs";

const SIZES = [
  [1280, 800],
  [2560, 1440],
];

async function lookTab(t, id, tab, size) {
  const name = `${id} ${TAB_NAME[tab]} ${size}`,
    want = fieldsIn(id, tab).map((f) => f.name);
  await t.tab(tab);
  const have = await t.enc(
    (list) => [...document.querySelectorAll(`${list} [data-adv-f]`)].map((r) => r.dataset.advF),
    UI.list,
  );
  t.same(`${name} แถวครบ ${want.length} ค่าเท่าข้อมูล`, have.toSorted(), want.toSorted());
  if (!want.length)
    t.same(
      `${name} แท็บว่างบอกว่าตัวนี้ไม่มีค่า ไม่ใช่ยังไม่ได้แก้`,
      await t.enc(() => document.querySelector("[data-adv-empty]")?.textContent.trim()),
      `${id} ไม่มีค่าในแท็บ ${TAB_NAME[tab]}`,
    );
  const seen = new Set(),
    wrong = new Map(),
    bare = [];
  await t.eachScreen(async (n) => {
    const { names, bad } = await t.enc(() => window.__adv.screen());
    names.forEach((x) => seen.add(x));
    bare.push(...bad);
    for (const [what, list] of await t.enc((css) => window.__measure.layout(css), DLG))
      if (list.length) wrong.set(what, [...(wrong.get(what) ?? []), ...list.map((x) => `จอที่ ${n + 1} ${x}`)]);
    if (!n) await t.shot(`${id}-${TAB_NAME[tab]}-${size}`, DLG);
  });
  const missed = want.filter((x) => !seen.has(x));
  t.check(`${name} เลื่อนถึงทุกช่องจนช่องสุดท้าย`, !missed.length, missed.slice(0, 8));
  t.check(`${name} ทุกแถวมี ⓘ และช่องกับเหตุผลตรงชนิด`, !bare.length, [...new Set(bare)].slice(0, 8));
  t.check(
    `${name} หน้าไม่แตก`,
    !wrong.size,
    Object.fromEntries([...wrong].map(([k, v]) => [k, [...new Set(v)].slice(0, 4)])),
  );
}

const look = (id, tone) => ({
  name: `หน้าตา ${id}${tone ? " มืด" : ""}`,
  weight: FIELDS[id].fields.length,
  sim: { seed: [{ file: "main" }], tone, gpus: GPUS.map((g) => ({ ...g, ok: true, why: "" })) },
  async run(t) {
    await t.open(0);
    await t.full(true);
    await t.codec(id);
    for (const [width, height] of tone ? [SIZES[0]] : SIZES) {
      await t.page.setViewportSize({ width, height });
      for (const tab of TABS)
        await t.part(`${id} ${TAB_NAME[tab]} ${width}`, () => lookTab(t, id, tab, tone ? "มืด" : String(width)));
    }
    await t.cancel();
  },
});
export const lookScenes = [
  ...Object.keys(FIELDS).map((id) => look(id, null)),
  look("x264", "night"),
  look("av1_qsv", "night"),
];

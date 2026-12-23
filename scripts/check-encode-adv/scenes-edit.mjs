// แก้ทุกช่องของทุกตัวเข้ารหัสจริงบนจอ คำสั่งต้องเปลี่ยนตาม จุดสีขึ้น คืนแล้วคำสั่งเหมือนเดิมทุกตัวอักษร (BUGS ข้อ 1061.5 1075)
// ตั้งหลายช่องแล้วรอคำสั่งทีเดียว รอทุกช่องใช้เวลาหลายนาที · ช่องที่เปลี่ยนวิธีคุมคุณภาพกับตารางที่ต้องเปิดหน้าต่างทำทีละช่อง
import { valuesOf } from "../check-encode/adv-check.mjs";
import { FIELDS } from "../check-encode/adv-data.mjs";
import { GPUS } from "../check-encode/sim-adv.mjs";
import { TABS, TAB_NAME, UI } from "./names.mjs";
import { chipOf, editable, fieldsIn, inJob, otherValue, steers } from "./values.mjs";

const AT_ONCE = 45;
const alone = (f) => steers(f) || f.kind === "matrix";
const batches = (list) => {
  const rest = list.filter((f) => !alone(f));
  return [
    ...list.filter(alone).map((f) => [f]),
    ...Array.from({ length: Math.ceil(rest.length / AT_ONCE) }, (_, i) => rest.slice(i * AT_ONCE, (i + 1) * AT_ONCE)),
  ];
};

async function editTab(t, id, tab) {
  const fields = fieldsIn(id, tab).filter(editable),
    miss = { set: [], dot: [], chip: [], line: [], back: [], count: [] };
  await t.tab(tab);
  const before = await t.settled(),
    base = await t.lastJob(),
    now = valuesOf(id, base.spec.video.params);
  let done = 0;
  for (const batch of batches(fields)) {
    // ตัวเข้ารหัสที่ทำได้แบบเดียวไม่มีค่าอื่นให้เลือก
    const put = batch
      .map((f) => ({ f, next: otherValue(id, f, f.bind ? inJob(base, f) : (now[f.name] ?? "")) }))
      .filter(({ next }) => next?.value !== undefined);
    if (!put.length) continue;
    let rows;
    if (put[0].f.kind === "matrix") {
      await t.set(put[0].f, put[0].next);
      rows = [await t.state(UI.row(put[0].f.name))];
    } else rows = await t.setAll(put);
    const line = await t.settled(),
      job = await t.lastJob();
    if (line !== (await t.lineFor(job))) miss.line.push(put.map(({ f }) => f.name).join(" "));
    const last = await t.enc(
      (list) => list.map((css) => window.__adv.state(css)?.why ?? ""),
      put.map(({ f }) => UI.row(f.name)),
    );
    for (const [i, { f, next }] of put.entries()) {
      const got = inJob(job, f),
        { changed, dot, why, lost, menu } = rows[i],
        // ชนิดภาพกับบิตอยู่ในชิ้นเดียวกันเมื่อตั้งทั้งคู่
        own = f.bind === "chroma" ? [UI.chip("chroma"), UI.chip("bits")] : [UI.chip(chipOf(f))],
        chip = await t.enc((css) => document.querySelector(css)?.textContent ?? null, own.join());
      if (lost) miss.set.push(`${f.name} ไม่มี ${next.label ?? next.value} ให้เลือก ${menu ?? ""}`);
      else if (got !== next.value) miss.set.push(`${f.name} ตั้ง ${next.value} ได้ ${got}`);
      if (!changed || !dot) miss.dot.push(f.name);
      if (!chip && !why && !last[i]) miss.chip.push(`${f.name}=${next.value}`);
      done++;
    }
    const marks = await t.enc((tab) => window.__adv.count(tab), tab);
    if (marks < put.length) miss.count.push(`${marks} จาก ${put.length}`);
    await t.resetAll(put);
    if ((await t.settled()) !== before) miss.back.push(put.map(({ f }) => f.name).join(" "));
  }
  const name = `${id} ${TAB_NAME[tab]}`;
  t.check(`${name} แก้บนจอครบ ${done} ช่อง ค่าลงงานตรงทุกช่อง`, !miss.set.length, miss.set.slice(0, 8));
  t.check(`${name} คำสั่งบนจอตรงกับค่าที่ตั้ง`, !miss.line.length, miss.line);
  t.check(`${name} ทุกช่องมีชิ้นของตัวเองในคำสั่ง หรือบอกข้างช่องว่าไม่มีผลเพราะอะไร`, !miss.chip.length, miss.chip.slice(0, 8));
  t.check(`${name} จุดสีขึ้นทุกช่องที่แก้`, !miss.dot.length, miss.dot.slice(0, 8));
  t.check(`${name} จำนวนบนแท็บนับช่องที่แก้`, !miss.count.length, miss.count);
  t.check(`${name} คืนค่าแล้วคำสั่งเหมือนเดิมทุกตัวอักษร`, !miss.back.length, miss.back);
}

/** VVenC มีสองร้อยกว่าช่อง แยกสองหน้า จะได้จบพร้อมตัวอื่น */
const JOBS = Object.keys(FIELDS).flatMap((id) =>
  id === "vvenc"
    ? [
        { id, tabs: ["main", "frame", "rate"] },
        { id, tabs: ["analysis", "misc"] },
      ]
    : [{ id, tabs: TABS }],
);
export const editScenes = JOBS.map(({ id, tabs }) => ({
  name: `แก้ทุกช่อง ${id}${tabs === TABS ? "" : ` ${TAB_NAME[tabs[0]]}`}`,
  weight: tabs.reduce((n, tab) => n + fieldsIn(id, tab).filter(editable).length, 0),
  // ทุกการ์ดใช้ได้ จะได้ตรวจหน้าของทุกตัว
  sim: { seed: [{ file: "main" }], gpus: GPUS.map((g) => ({ ...g, ok: true, why: "" })) },
  async run(t) {
    await t.open(0);
    await t.full(true);
    await t.codec(id);
    for (const tab of tabs)
      if (fieldsIn(id, tab).some(editable)) await t.part(`${id} ${TAB_NAME[tab]}`, () => editTab(t, id, tab));
    await t.cancel();
  },
}));

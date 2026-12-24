// ฉากของ check-scene-join.mjs ส่วนรายการเสมือน บันทึก เล่นต่อกัน ข้ามหนังที่หาย ส่งออก (ข้อตกลง 2.5 หัวข้อ 2 · ร.18.2.3)
import {
  JOIN,
  SC,
  close,
  dragRow,
  hidden,
  openPanel,
  ordered,
  planned,
  rename,
  rows,
  said,
  says,
  until,
  visible,
} from "./kit.mjs";
import { HARBOR, brief, listOf } from "./sim-films.mjs";
import { enterScene } from "./sim.mjs";

const inJoin = (css) => `${JOIN} ${css}`;
const openList = async (t, id) => {
  if (!(await visible(t, SC.list(id)))) throw new Error("ไม่เห็นรายการที่บันทึกไว้");
  const row = t.one(SC.list(id)),
    inner = row.locator("button").first();
  await ((await row.evaluate((e) => e.matches("button"))) || !(await inner.count()) ? row : inner).click();
  if (!(await visible(t, JOIN))) throw new Error("กดรายการแล้วแผงไม่ขึ้น");
};

async function keeping(t) {
  await openPanel(t, ["last", "named"]);
  await planned(t, JOIN);
  await rename(t, "ทะเลกับท้ายเรื่อง");
  await t.one(inJoin(SC.keep)).click();
  const { list } = await t.sent("scene_list_save");
  t.same("บันทึกลำดับกับชื่อที่เห็น", [list.scenes, list.name, list.joins.length], [["last", "named"], "ทะเลกับท้ายเรื่อง", 1]);
  t.same("บันทึกแบบเสมือนไม่สร้างไฟล์", (await t.calls("scene_join")).length, 0);
  await close(t, JOIN);
  t.check("รายการขึ้นในหน้าฉากพร้อมชื่อ", await says(t, SC.list(), /ทะเลกับท้ายเรื่อง/));
  await t.shot("รายการที่บันทึกไว้");
  await t.page.reload();
  await enterScene(t.page);
  t.check("ปิดแล้วเปิดโปรแกรม รายการยังอยู่", await says(t, SC.list(), /ทะเลกับท้ายเรื่อง/));
  await openList(t, "list-1");
  t.same("เปิดแล้วลำดับเดิม", await rows(t), ["last", "named"]);
  await dragRow(t, "named", "last");
  await ordered(t, ["named", "last"]);
  // บันทึกเองหรือกดบันทึกอีกครั้งก็ได้ แต่ต้องทับรายการเดิม ไม่งอกเป็นสองรายการ
  const again = t.page.locator(`${inJoin(SC.keep)}:visible`);
  if ((await again.count()) && (await t.able(inJoin(SC.keep))).on) await again.first().click();
  t.check(
    "สลับลำดับแล้วทับรายการเดิม",
    await until(t, () => window.__join.lists().length === 1 && window.__join.lists()[0].scenes.join() === "named,last"),
    await t.eva(() => window.__join.lists()),
  );
}

/** จดแถวที่กำลังเล่นกับเฟรมบนจอทุกครั้งที่เปลี่ยน จนเล่นจบ */
async function played(t) {
  await t.eva(() => {
    const log = (window.__played = []);
    window.__stall = 0;
    let last = performance.now();
    const look = () => {
      // เครื่องทำงานเต็ม หน้าได้วาดช้าแค่ไหน ใช้เผื่อเวลาตัดฉาก
      window.__stall = Math.max(window.__stall, performance.now() - last);
      last = performance.now();
      const row = document.querySelector('[data-sc-join-row][aria-current="true"]')?.dataset.scJoinRow ?? null,
        frame = Number(document.querySelector("[data-sp-stage]").dataset.frame),
        before = log.at(-1);
      if (before?.row !== row || before?.frame !== frame) log.push({ row, frame });
      requestAnimationFrame(look);
    };
    look();
  });
  await t.one(inJoin(SC.play)).click();
  const ended = await until(t, () => {
    const at = window.__played.findLastIndex((x) => x.row);
    return at >= 0 && at < window.__played.length - 1;
  });
  return { ended, ...(await t.eva(() => ({ log: window.__played, stall: window.__stall }))) };
}
async function sequence(t, want) {
  const scenes = await t.list(),
    { ended, log, stall } = await played(t),
    // ปกติตัดทันในครึ่งวินาที หน้าค้างนานเท่าไหร่เผื่อให้สามเท่าของนั้น เล่นเลยจริงจะไปไกลกว่านี้มาก
    slack = 12 + Math.ceil((stall / 1000) * 24 * 3),
    order = log.map((x) => x.row).filter((r, i, all) => r && r !== all[i - 1]);
  t.same("เล่นเรียงตามรายการ", order, want);
  t.check("เล่นจบแล้วหยุด", ended);
  for (const id of want) {
    const [a, b] = scenes.find((s) => s.id === id).frames,
      seen = log.filter((x) => x.row === id).map((x) => x.frame);
    // ตอนเปลี่ยนฉากเลขบนจอไปถึงก่อนภาพ เห็นเฟรมเดียวจึงยังไม่นับว่าเล่นจริง
    const inside = new Set(seen.filter((f) => f >= a && f <= b)).size;
    t.check(`${id} ภาพอยู่ในฉากจริง`, inside >= 4, { ช่วง: [a, b], เห็น: seen.slice(0, 8) });
    t.check(`${id} ไม่เล่นเลยท้ายฉาก`, !seen.some((f) => f > b + slack && f < b + 240), {
      เผื่อ: slack,
      เห็น: seen.slice(-8),
    });
  }
}

async function playing(t) {
  await openList(t, "sea");
  await planned(t, JOIN);
  await sequence(t, ["one", "two", "three"]);
  t.same("ไม่มีเรื่องที่ข้าม ไม่บอกอะไร", await said(t, inJoin(SC.skip)), "");
}
async function skipping(t) {
  await openList(t, "sea");
  t.check(
    "บอกว่าข้ามฉากไหนเพราะหาหนังไม่เจอ",
    await says(t, inJoin(SC.skip), /ไฟท่าเรือ|Harbor Lights/),
    await said(t, JOIN),
  );
  await t.shot("รายการ หนังหาย");
  await sequence(t, ["one", "two", "three"]);
  const { on, why } = await t.able(inJoin(SC.go));
  t.check("ส่งออกทั้งที่หนังหายไม่ได้ บอกเหตุ", !on && why.length > 5, { on, why });
}

async function exporting(t) {
  await openList(t, "sea");
  await planned(t, JOIN);
  await t.one(inJoin(SC.go)).click();
  const sent = await t.sent("scene_join");
  t.same(
    "ส่งออกรายการเป็นไฟล์ ใช้ชื่อกับลำดับของรายการ",
    [sent.ids, sent.name, sent.copy],
    [["one", "two", "three"], "ทะเลสามฉาก", true],
  );
  t.check("เสร็จแล้วบอก", await visible(t, inJoin(SC.saved)));
  await close(t, JOIN);
  await t.one(`${SC.list("sea")} [data-sc-list-remove]`).click();
  t.same("ลบรายการ", (await t.sent("scene_list_remove")).id, "sea");
  t.check("รายการหายจากหน้า", await hidden(t, SC.list("sea")));
  t.same("ลบรายการไม่ลบฉาก", (await t.list()).length, brief().length);
}

const lists = (...ids) => ({ scenes: brief(), lists: [listOf("sea", "ทะเลสามฉาก", ids)] });
export const listScenes = [
  { name: "รายการ บันทึก", run: keeping },
  { name: "รายการ เล่นต่อกัน", sim: lists("one", "two", "three"), run: playing },
  { name: "รายการ หนังหาย", sim: { ...lists("one", "gone", "two", "three"), lost: [HARBOR.path] }, run: skipping },
  { name: "รายการ ส่งออกและลบ", sim: lists("one", "two", "three"), run: exporting },
];

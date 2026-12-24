// ทางเดินของกราฟคะแนนในหน้าเทียบที่ฉากหลักไม่ได้กด ซ่อนแผงระหว่างวัด กดบนกราฟ สลับสามไฟล์ (แผน encode ชั้น 4.2)
import { SCORE } from "./names.mjs";

async function hideGraph(t) {
  await t.eva(() => (window.__cmp.scoreHold = true));
  await t.one(SCORE.go).click();
  await t.one("[data-score-step]").waitFor();
  await t.one("[data-score-close]").click();
  t.same("ซ่อนแผงแล้วงานไม่หยุด", [await t.count("[data-score-panel]"), (await t.calls("lab_stop")).length], [0, 0]);
  await t.one(SCORE.go).click();
  t.same(
    "เปิดอีกครั้งเห็นงานเดิม ไม่วัดซ้อน",
    [await t.count("[data-score-step]"), (await t.calls("cmp_score")).length],
    [1, 1],
  );
  await t.one("[data-score-hide]").click();
  await t.eva(() => (window.__cmp.scoreHold = false));
  await t.until(() => window.__cmp.scored.length === 1);
  await t.one(SCORE.go).click();
  await t.one(SCORE.graph()).waitFor();
  t.same("วัดเสร็จตอนซ่อนอยู่ เปิดแล้วเห็นผลเลย", (await t.calls("cmp_score")).length, 1);
}

async function graphClick(t) {
  const { answer } = await t.measure();
  await t.one(SCORE.graph()).waitFor();
  const tall = async () => (await t.box("[data-score-panel]")).height,
    was = await tall();
  const area = await t.box(".score-area"),
    { points, worst } = answer,
    end = points.at(-1)[0];
  await t.page.mouse.click(area.x + area.width * 0.5, area.y + 20);
  const near = await t.eva(() => Number(document.querySelector("[data-cmp-at]").dataset.cmpAt));
  t.check("กดกลางกราฟไปกลางเรื่อง", Math.abs(near - end / 2) < end * 0.02, {
    near,
    end,
  });
  await t.page.mouse.click(area.x + (worst[0].at / end) * area.width + 4, area.y + 60);
  t.same(
    "กดใกล้จุดที่แย่สุดได้จุดนั้นพอดี",
    await t.eva(() => Number(document.querySelector("[data-cmp-at]").dataset.cmpAt)),
    worst[0].at,
  );
  await t.one(SCORE.kind("vmaf")).click();
  t.same("เปลี่ยนแบบวัดแล้วยังไม่มีผล ไม่เอากราฟเดิมมาแสดง", [await t.count(SCORE.graph()), await tall()], [0, was]);
  await t.one(SCORE.kind("ssimulacra2")).click();
  t.same("กลับมาแบบเดิมผลยังอยู่ ไม่วัดใหม่", [await t.count(SCORE.graph()), (await t.calls("cmp_score")).length], [1, 1]);
  await t.eva(() => (window.__cmp.scoreFail = "หาไฟล์ต้นฉบับไม่เจอ"));
  await t.one(SCORE.go).click();
  t.check(
    "วัดใหม่แล้วไม่ได้ บอกเหตุ ไม่ใช่กราฟเก่าเงียบ ๆ",
    await t.reads("[data-score-panel]", /หาไฟล์ต้นฉบับไม่เจอ/),
    await t.shown("[data-score-panel]"),
  );
  t.same("แผงสูงเท่าเดิมทุกสภาพ", await tall(), was);
}

async function threeFiles(t) {
  await t.until(() => !document.querySelector("[data-cmp-matching]"), null, 5000);
  await t.one('[data-cmp-file="3"] [data-cmp-pick]').click();
  const { ask } = await t.measure(),
    third = await t.eva(() => document.querySelector('[data-cmp-file="3"] [data-cmp-pick]').title);
  t.same("วัดไฟล์ที่กำลังดู", ask.b, third);
  await t.one('[data-cmp-file="1"] [data-cmp-pick]').click();
  await t.page.waitForTimeout(100);
  t.same("สลับมาดูต้นฉบับ กราฟยังเป็นของไฟล์ที่เพิ่งดู", await t.count(SCORE.graph()), 1);
  await t.one('[data-cmp-file="2"] [data-cmp-pick]').click();
  await t.page.waitForTimeout(100);
  t.same("ไปไฟล์ที่ยังไม่วัด ไม่มีกราฟของไฟล์อื่น", await t.count(SCORE.graph()), 0);
}

export const pathScoreScenes = [
  {
    name: "ซ่อนกราฟ",
    weight: 8,
    on: "compare",
    files: ["main", "x265"],
    at: 48,
    run: hideGraph,
  },
  {
    name: "กดบนกราฟ",
    weight: 8,
    on: "compare",
    files: ["main", "x265"],
    at: 48,
    run: graphClick,
  },
  {
    name: "สามไฟล์",
    weight: 8,
    on: "compare",
    files: ["main", "x265", "small"],
    at: 48,
    run: threeFiles,
  },
];

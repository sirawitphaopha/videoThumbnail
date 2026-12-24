// ฉากแบบวัดหลายแบบ คะแนนห่างไม่ถึง 1 เปลี่ยนฉาก ปิดห้อง และยังไม่มีเรื่องในคิว (แผน encode ชั้น 4.2)
import { KIND, KINDS, LAB, ROOM } from "./kit.mjs";
import { WIN } from "../check-encode-adv/names.mjs";

const MAIN = [{ file: "main" }];

async function manyKinds(t) {
  await t.pickItem(0);
  await t.enter("rate.crf");
  await t.part("สี่แบบวัดพร้อมกัน", async () => {
    await t.kinds(KINDS);
    const run = await t.whole(["16", "20", "24"]);
    t.same("ส่งครบทุกแบบที่เลือก", run.ask.scores.toSorted(), KINDS.toSorted());
    const rows = await t.rowsRight("สี่แบบ", run);
    // สิบสองช่อง VMAF มีสองเลข
    await t.named(
      "สี่แบบ",
      ROOM,
      run.cells.flatMap((c) => c.scores),
      15,
    );
    const said = `${await t.shown(ROOM)} ${await t.enc((css) => window.__lab.tips(css), ROOM)}`;
    t.check("บอกว่า Butteraugli เลขน้อยดีกว่า", /Butteraugli[^A-Z]*น้อย/i.test(said), said.slice(0, 300));
    t.check(
      "แต่ละช่องมีชื่อของแบบเดียว ไม่ปนกัน",
      rows.every((r) =>
        Object.entries(r.scores).every(([k, text]) => KINDS.every((x) => (x === k) === text.includes(KIND[x]))),
      ),
      rows.map((r) => r.scores),
    );
    await t.layout("ห้องสี่แบบวัด", ROOM);
    await t.shot("สี่แบบวัด");
  });
  await t.part("ไม่เลือกแบบวัดเลย", async () => {
    await t.kinds([]);
    const run = await t.whole(["18", "22"]);
    t.same("ดูภาพกับขนาดอย่างเดียวก็ได้", run.ask.scores, []);
    await t.rowsRight("ไม่วัดคะแนน", run);
  });
}

async function tooClose(t) {
  await t.pickItem(0);
  await t.enter("rate.crf");
  const gap = ({ cells }) => {
    const [a, b] = cells.map((c) => c.scores[0].mean);
    return Math.abs(a - b);
  };
  await t.part("คะแนนห่างไม่ถึง 1", async () => {
    const run = await t.whole(["20", "21"]);
    t.check("ไฟล์เทสสองระดับนี้ห่างกันไม่ถึง 1 จริง", gap(run) < 1, gap(run));
    t.check("บอกว่าต่างกันน้อยกว่าที่ตาเห็น", await t.reads(LAB.near, /น้อยกว่าที่ตาเห็น/), await t.shown(LAB.near));
    await t.shot("ห่างไม่ถึงหนึ่ง");
  });
  await t.part("คะแนนห่างเกิน 1", async () => {
    const run = await t.whole(["16", "24"]);
    t.check("ไฟล์เทสสองระดับนี้ห่างกันเกิน 1 จริง", gap(run) > 1, gap(run));
    t.same("ไม่บอกว่าต่างกันน้อย", await t.shown(LAB.near), "");
  });
}

async function ownScene(t) {
  await t.pickItem(0);
  await t.enter("rate.crf");
  await t.part("ใช้ฉากที่จำไว้แทน", async () => {
    const [saved] = await t.enc(() => window.__enc.labSaved);
    await t.tap(LAB.swap("dark"));
    // เลือกจากรายการที่กาง หรือมีฉากเดียวแล้วเปลี่ยนให้เลย
    const option = t.page.locator('.menu [role="option"]', { hasText: saved.name });
    if (await option.count()) await option.first().click();
    t.check("ฉากที่จำไว้ขึ้นแทนฉากมืด", await t.reads(LAB.scene("saved"), new RegExp(saved.name)));
    t.same("ฉากอื่นยังอยู่", [await t.count(LAB.scene("dark")), await t.count(LAB.scene())], [0, 3]);
    const { ask } = await t.whole(["18", "22"]),
      [first] = ask.scenes;
    t.same("ส่งช่วงของฉากที่จำไว้ ไม่เกินสี่วินาที", [first.why, first.from, first.to], ["saved", saved.from, saved.from + 4]);
    await t.shot("ใช้ฉากที่จำไว้");
  });
}

async function closing(t) {
  const files = () => t.enc(() => [window.__enc.labFiles.size, window.__enc.labGone]);
  await t.open(0);
  await t.full(true);
  const inside = '[data-adv-f="crf"]';
  await t.part("Esc ปิดแค่ห้องลอง", async () => {
    await t.toRow("crf");
    await t.enter("rate.crf", inside);
    const { ask } = await t.whole(["18", "22"]);
    await t.page.keyboard.press("Escape");
    t.check("ห้องปิด", await t.until((css) => !document.querySelector(css), ROOM));
    // ปุ่มเดียวกันไปถึงหน้าต่างข้างหลังช้ากว่าได้หนึ่งจังหวะ
    await t.page.waitForTimeout(200);
    t.same("หน้าต่างตั้งค่าละเอียดยังเปิดอยู่", await t.count(WIN), 1);
    t.check("ไฟล์ลองถูกลบเมื่อปิด", await t.until((id) => window.__enc.labGone.includes(id), ask.id), await files());
  });
  await t.part("ปิดระหว่างลอง", async () => {
    await t.enter("rate.crf", inside);
    await t.enc(() => (window.__enc.labHold = "22"));
    await t.setValues(["18", "22"]);
    await t.go();
    await t.rowState("22", "work");
    await t.tap(LAB.close);
    t.check("ปิดแล้วงานหยุด", await t.until(() => window.__enc.labRuns.at(-1).state === "stop"));
    t.check("ไม่เหลือไฟล์ลอง", await t.until(() => window.__enc.labFiles.size === 0), await files());
    t.same("ไม่ขึ้นข้อผิดพลาด", await t.count(".toast.bad"), 0);
  });
  await t.part("เปิดใหม่หลังปิด", async () => {
    await t.enc(() => (window.__enc.labHold = null));
    await t.enter("rate.crf", inside);
    t.same("ไม่มีผลเก่าค้าง ภาพเก่าถูกลบไปแล้ว", (await t.rows()).length, 0);
    await t.tap(LAB.close);
  });
}

async function nothing(t) {
  await t.part("ยังไม่มีเรื่องในคิว", async () => {
    const button = await t.enc(
      (css) => {
        const e = document.querySelector(css);
        return { มีปุ่ม: !!e, กดได้: window.__lab.able(e), บอก: window.__lab.told(e) };
      },
      LAB.open("rate.crf", LAB.quality),
    );
    t.check("ปุ่มลองค่ากดไม่ได้และบอกเหตุผล", button.มีปุ่ม && !button.กดได้ && /ไฟล์|เรื่อง/.test(button.บอก), button);
  });
}

export const moreScenes = [
  { name: "หลายแบบวัด", weight: 60, sim: { seed: MAIN }, run: manyKinds },
  { name: "คะแนนใกล้กัน", weight: 30, sim: { seed: MAIN }, run: tooClose },
  { name: "ใช้ฉากที่จำไว้", weight: 25, sim: { seed: MAIN }, run: ownScene },
  { name: "ปิดห้อง", weight: 55, sim: { seed: MAIN }, run: closing },
  { name: "ยังไม่มีเรื่อง", weight: 8, sim: { seed: [] }, run: nothing },
];

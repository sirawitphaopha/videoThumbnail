// ฉากของคะแนนที่ตั้งในที่อื่น แถวคิว รายละเอียดไฟล์ หน้าตั้งค่าละเอียด ห้องลองค่า (แผน encode ชั้น 4.3)
// หนึ่งฉากคือ [ตัวเปิดหน้า, เรื่องในคิวตอนเริ่ม null คือใช้ของหน้านั้น, ตัวกด, ค่าเพิ่มของหน้าจำลอง]
import { openAim, openAimShelf } from "../check-encode-score/kit.mjs";
import { AIM } from "../check-encode-score/names.mjs";

const TWO = [{ file: "main" }, { file: "vertical" }];
const preset = (t, n = 0) => t.enc((n) => window.__enc.queue.items[n].preset, n);
/** เลขแย่สุดร้อยละหนึ่งอยู่ในข้อความนี้ ทศนิยมหนึ่งตำแหน่ง */
const lowIn = (text, { low1 }) => text.includes(`แย่สุด 1% ${low1.toFixed(1)}`);

export const shownPaths = {
  แย่สุดขึ้นคู่กับคะแนนที่หาได้: [
    openAim,
    [{ file: "long" }, { file: "main" }],
    async (t) => {
      await t.pickItem(0, 1);
      await t.by("score", 1);
      await t.pickItem(0);
      const { answer } = await t.find(),
        box = await t.shown(AIM.result);
      t.check("ในกล่องผล", lowIn(box, answer), { box, answer });
      const { id } = (await t.items())[0];
      await t.start([id]);
      await t.settle(id, "done");
      const text = await t.shown(AIM.done(id)),
        { found } = (await t.items())[0].result;
      t.check("ในแถวของเรื่องที่เสร็จ", lowIn(text, found), { text, found });
      const over = await t.enc((css) => {
        const line = document.querySelector(css).parentElement;
        return line.scrollWidth - line.clientWidth;
      }, AIM.done(id));
      t.check("แถวที่เสร็จไม่ล้นที่จอ 1280 เลขท้ายไม่โดนตัด", over <= 1, over);
      await t.layout("แถวที่เสร็จ 1280", `[data-enc-row="${id}"]`);
    },
  ],
  แย่สุดในรายละเอียดไฟล์ที่แปลง: [
    openAimShelf,
    null,
    async (t) => {
      const [first] = (await t.list()).filter((x) => x.here && !x.cut),
        found = { kind: "ssimulacra2", target: 85, crf: 22.4, got: 85.31, mean: 85.31, low1: 79.84 };
      await t.enc((found) => (window.__enc.shelfFound = found), { [first.id]: found });
      await t.open(first.id);
      await t.until((css) => window.__see.all(document, css).length > 0, AIM.made, 5000);
      const text = await t.shown(AIM.made);
      t.check("รายละเอียดไฟล์ที่แปลงบอกทั้งสองเลข", lowIn(text, found), text);
      const cut = await t.enc(
        (css) =>
          [...document.querySelectorAll(`${css} dd *`)]
            .filter((e) => e.scrollWidth > e.clientWidth + 1)
            .map((e) => e.textContent),
        AIM.made,
      );
      t.check("เลขคะแนนในรายละเอียดไม่โดนตัดที่จอ 1280", !cut.length, cut);
    },
  ],
  กลับไปกลับมา: [
    openAim,
    TWO,
    async (t) => {
      await t.pickItem(0);
      const was = await preset(t);
      await t.by("score");
      t.check("ตั้งคะแนนแล้วนับว่าแก้จากชุด", (await preset(t)) === "");
      await t.by("crf");
      t.same("กลับมาตั้ง crf แล้วได้ชุดเดิม", await preset(t), was);
      t.check("ไม่เหลือเลขคะแนนในงาน", !("score" in (await t.rate())), await t.rate());
    },
  ],
  หน้าตั้งค่าละเอียด: [
    openAim,
    TWO,
    async (t) => {
      await t.pickItem(0);
      await t.by("score");
      await t.open(0);
      const mode = await t.page.locator('[data-adv-own="rate.mode"], [data-adv-f="rate.mode"]').first().innerText();
      t.check("ช่องวิธีคุมบอกว่าตั้งคะแนนอยู่ ไม่ใช่คำว่า score", /ตั้งคะแนน/.test(mode) && !/score/.test(mode), mode);
      const crf = t.page.locator('[data-adv-f="crf"] input, [data-adv-own="rate.crf"] input').first();
      await crf.fill("17");
      await t.page.keyboard.press("Enter");
      const at = await t.apply();
      await t.sent("venc_queue_set", at);
      const rate = await t.rate();
      t.same("ใส่ crf เองแล้วเปลี่ยนมาคุมด้วย crf", [rate.mode, rate.crf, "score" in rate], ["crf", 17, false]);
    },
  ],
  ห้องลองค่าตอนตั้งคะแนน: [
    openAim,
    TWO,
    async (t) => {
      await t.pickItem(0);
      await t.by("score");
      const { answer } = await t.find();
      await t.open(0);
      await t.full(true);
      const f = t.field("x265", "bframes");
      await t.tab(f.tab);
      await t.page.locator('[data-adv-f="bframes"]').scrollIntoViewIfNeeded();
      await t.page.locator('[data-adv-f="bframes"] [data-lab-open]').click();
      await t.page.waitForSelector("[data-lab-scene]");
      const at = await t.mark();
      await t.page.click("[data-lab-go]");
      const { args } = await t.sent("lab_run", at),
        { rate } = args.spec.video;
      t.same(
        "ตรึง crf ที่หาได้ไว้ทุกระดับ ไม่ส่งวิธีตั้งคะแนนไป",
        [rate.mode, rate.crf, "score" in rate, args.job.spec.video.rate.mode],
        ["crf", answer.crf, false, "crf"],
      );
      t.same("เรื่องในคิวยังตั้งคะแนนอยู่", (await t.rate()).mode, "score");
    },
    { lab: true },
  ],
};

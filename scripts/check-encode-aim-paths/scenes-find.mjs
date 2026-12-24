// ฉากระหว่างลองหา crf ที่ check-encode-score.mjs ไม่ได้กด เปิดโปรแกรมใหม่ หยุด สลับเรื่อง จอเตี้ย คิวหาให้ (แผน encode ชั้น 4.3)
// หนึ่งฉากคือ [ตัวเปิดหน้า, เรื่องในคิวตอนเริ่ม null คือใช้ของหน้านั้น, ตัวกด, ค่าเพิ่มของหน้าจำลอง]
import { enterEncode } from "../check-encode/sim.mjs";
import { openAim } from "../check-encode-score/kit.mjs";
import { AIM } from "../check-encode-score/names.mjs";

const TWO = [{ file: "main" }, { file: "vertical" }];

export const findPaths = {
  ปิดแล้วเปิดโปรแกรมใหม่: [
    openAim,
    TWO,
    async (t) => {
      await t.pickItem(0);
      await t.by("score");
      const { answer } = await t.find();
      await t.page.reload();
      await enterEncode(t.page);
      await t.pickItem(0);
      t.check("ผลที่จดในคิวขึ้นโดยไม่ต้องหาใหม่", await t.state("done", 5000), await t.result());
      await t.resultRight("เปิดใหม่", answer);
      await t.type(90);
      await t.aimed(90);
      t.check("แก้ค่าหลังเปิดใหม่ก็ยังบอกว่าผลเดิมใช้ไม่ได้แล้ว", await t.state("old", 4000), await t.result());
    },
  ],
  หาซ้ำแล้วหยุด: [
    openAim,
    TWO,
    async (t) => {
      await t.pickItem(0);
      await t.by("score");
      const { answer } = await t.find();
      await t.enc(() => (window.__enc.findHold = 2));
      await t.go();
      await t.state("work", 3000);
      await t.press(AIM.stop);
      await t.enc(() => (window.__enc.findHold = null));
      t.check("หยุดกลางทาง ผลเดิมของค่าเดียวกันกลับมา", await t.state("done", 4000), await t.result());
      await t.resultRight("หลังหยุด", answer);
    },
  ],
  ทีละเรื่อง: [
    openAim,
    TWO,
    async (t) => {
      await t.pickItem(0, 1);
      await t.by("score", 1);
      await t.pickItem(0);
      await t.enc(() => (window.__enc.findHold = 2));
      await t.go();
      await t.pickItem(1);
      const go = await t.button(AIM.go);
      t.check("กำลังหาของอีกเรื่อง ปุ่มของเรื่องนี้กดไม่ได้และบอกเหตุ", !go.กดได้ && /อีกเรื่อง/.test(go.บอก), go);
      t.check("ไม่มีปุ่มหยุดของอีกเรื่องมาขึ้น", (await t.count(AIM.stop)) === 0);
      await t.pickItem(0, 1);
      const est = await t.button("[data-enc-est]");
      t.check("ลองคาดขนาดพร้อมกันไม่ได้ และบอกเหตุ", !est.กดได้ && /crf/.test(est.บอก), est);
      await t.enc(() => (window.__enc.findHold = null));
      await t.until(() => window.__enc.finds.at(-1).state === "done");
      t.check("หาเสร็จแล้วกลับมากดได้", await t.until(() => window.__aim.button("[data-enc-est]").กดได้, null, 3000));
    },
  ],
  "HDR กับ VMAF": [
    openAim,
    [{ file: "hdr10" }],
    async (t) => {
      await t.pickItem(0);
      await t.by("score");
      await t.press(AIM.kind("vmaf"));
      t.check("บอกใต้ช่องคะแนนว่าวัดหนัง HDR ไม่ได้", await t.reads(AIM.box, /VMAF ยังวัดหนัง HDR ไม่ได้/), await t.shown(AIM.box));
      await t.press(AIM.go);
      t.check("กดหาแล้วบอกเหตุเดียวกัน ไม่เงียบ", await t.state("fail", 3000), await t.result());
      await t.press(AIM.kind("ssimulacra2"));
      await t.find();
      t.check("กลับมา SSIMULACRA2 แล้วหาได้", await t.state("done", 3000));
    },
  ],
  กล่องผลไม่จมใต้ขอบล่าง: [
    openAim,
    TWO,
    async (t) => {
      await t.page.setViewportSize({ width: 1280, height: 720 });
      await t.pickItem(0);
      await t.by("score");
      await t.enc(() => {
        const pane = document.querySelector(".enc-setbody"),
          b = document.querySelector("[data-enc-findcrf]").getBoundingClientRect();
        pane.scrollTop += b.bottom - pane.getBoundingClientRect().bottom + 4;
        window.__enc.findHold = 3;
      });
      await t.go();
      await t.page.waitForTimeout(250);
      const [out, pane] = await t.enc(() =>
        ["[data-enc-aim]", ".enc-setbody"].map((c) => document.querySelector(c).getBoundingClientRect().bottom),
      );
      t.check("กดแล้วเห็นว่ากำลังหาโดยไม่ต้องเลื่อนเอง", out <= pane + 1, [out, pane]);
      await t.enc(() => (window.__enc.findHold = null));
      await t.state("done", 5000);
    },
  ],
  เรื่องที่คิวกำลังหา: [
    openAim,
    TWO,
    async (t) => {
      await t.pickItem(0, 1);
      await t.by("score", 1);
      await t.pickItem(0);
      await t.enc(() => (window.__enc.findHold = 3));
      await t.start();
      await t.until(() => window.__enc.finds.at(-1)?.rounds.length === 2);
      t.check("เลือกเรื่องที่คิวกำลังหา เห็นทีละรอบเหมือนกดหาเอง", await t.state("work", 3000), await t.result());
      await t.roundsRight("เรื่องที่คิวกำลังหา", { kind: "ssimulacra2", rounds: (await t.finds()).at(-1).rounds });
      t.check("ไม่มีปุ่มหยุดหาที่กดแล้วไม่มีผล หยุดที่คิวแทน", (await t.count(AIM.stop)) === 0);
      const row = await t.shown("[data-enc-row]");
      t.check("แถวไม่ขึ้นเวลาที่เหลือของขั้นหา crf คู่กับร้อยละของทั้งเรื่อง", !/เหลือราว/.test(row), row);
      await t.enc(() => (window.__enc.findHold = null));
    },
  ],
  ลองคาดขนาดหลายเรื่อง: [
    openAim,
    TWO,
    async (t) => {
      await t.pickItem(0, 1);
      await t.by("score", 1);
      await t.press("[data-enc-est]");
      t.check(
        "ได้ขนาดครบสองเรื่อง",
        await t.reads("[data-enc-est-out]", /คาดแล้ว 2 จาก 2/, 8000),
        await t.shown("[data-enc-est-out]"),
      );
    },
  ],
};

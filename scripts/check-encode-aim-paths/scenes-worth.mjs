// ฉากของหน้าต่างเรื่องที่คุ้มที่ check-encode-worth.mjs ไม่ได้กด (แผน encode ชั้น 4.3)
// หนึ่งฉากคือ [ตัวเปิดหน้า, เรื่องในคิวตอนเริ่ม null คือใช้ของหน้านั้น, ตัวกด, ค่าเพิ่มของหน้าจำลอง]
import { openWorth } from "../check-encode-worth/kit.mjs";
import { WORTH } from "../check-encode-worth/names.mjs";

export const worthPaths = {
  ไม่มีช่องว่างตอนเลื่อน: [
    openWorth,
    [],
    async (t) => {
      await t.open();
      const blank = await t.enc(async () => {
        const s = window.__worth.scroller(),
          box = s.getBoundingClientRect(),
          top = s.scrollHeight - s.clientHeight,
          bad = [];
        for (let i = 0; i <= 160; i++) {
          s.scrollTop = i % 2 ? (top * i) / 160 : top - (top * i) / 160;
          await window.__worth.frame();
          for (let y = box.top + 8; y < box.bottom - 8; y += 30)
            if (!document.elementFromPoint(box.left + 300, y)?.closest("[data-worth-row]"))
              bad.push([i, Math.round(y - box.top)]);
        }
        return bad;
      });
      t.check("กระโดดไปมาทั้งรายการ ไม่มีเฟรมไหนเห็นที่ว่างแทนแถว", !blank.length, blank.slice(0, 5));
    },
  ],
  ชุดที่ตั้งไว้คนละชนิด: [
    openWorth,
    [],
    async (t) => {
      await t.choose(
        "[data-enc-preset]",
        await t.enc(
          () =>
            window.__enc.presets.find((p) => p.spec.video.encoder === "svt-av1" || p.spec.video.encoder === "x264")
              .name,
        ),
      );
      await t.open();
      const basis = await t.shown(".worth-basis"),
        format = await t.enc(() => JSON.parse(localStorage.getItem("ms.encodeBase")).spec.video.encoder);
      t.check("บอกว่าตัวเลขคิดจากคนละชนิดกับชุดที่ตั้งไว้", format === "x265" || /แต่ค่าที่ตั้งไว้ได้/.test(basis), { basis, format });
      await t.tick((await t.answer()).rows, 0);
      const at = await t.mark();
      await t.tap(WORTH.add);
      const { args } = await t.sent("venc_queue_add", at);
      t.same("ใส่คิวด้วยชุดที่บอกไว้", args.spec.video.encoder, format);
    },
  ],
  เลิกเลือกกับอ่านใหม่: [
    openWorth,
    [],
    async (t) => {
      await t.enc(() => (window.__enc.worthFail = "ไฟล์ library.json เสีย"));
      await t.press();
      await t.reads(WORTH.fail, /เสีย/);
      await t.enc(() => (window.__enc.worthFail = null));
      await t.tap("[data-worth-retry]");
      t.check("ลองอ่านใหม่แล้วรายการขึ้น", await t.state("done", 4000));
      const { rows } = await t.answer();
      await t.until(() => window.__worth.seen().length > 0);
      await t.tick(rows, 0);
      await t.tick(rows, 400);
      await t.tap("[data-worth-clear]");
      t.check("เลิกเลือกแล้วใส่คิวไม่ได้", !(await t.button(WORTH.add)).กดได้);
      t.same("แถวที่ติ๊กไว้ไม่ติ๊กแล้ว", (await t.reach(rows, 400)).ticked, false);
      await t.page.locator(WORTH.in(rows[400].movie, "tick")).focus();
      await t.page.keyboard.press("Enter");
      t.check(
        "กด Enter ที่ช่องติ๊กก็ติ๊ก",
        await t.until(
          (css) => window.__worth.read(document.querySelector(css)).ticked,
          WORTH.row(rows[400].movie),
          2000,
        ),
      );
    },
  ],
};

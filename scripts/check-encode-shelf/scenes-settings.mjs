// แถวปกขนาดเต็มที่เก็บไว้ ในหน้าตั้งค่า กี่ภาพ กินที่เท่าไหร่ ลบที่ไม่ใช้ ลบทั้งหมด เปิดปิดการเก็บ (BUGS ข้อ 1105 · ข้อตกลง 1.5 หัวข้อ 3)
import { fmtSize } from "./expect.mjs";
import { COVERS } from "./names.mjs";

const DLG = ".dlg";
const SWITCH = `${COVERS.row} [role=switch]`;

async function settings(t) {
  const was = await t.enc(() => window.__enc.coversFull),
    unused = await t.enc(() => window.__enc.coversUnused);
  await t.part("แถวปกเต็มในหน้าตั้งค่า", async () => {
    await t.tap('[data-nav="settings"]');
    await t.tap('[data-setnav="shelf"]');
    await t.page.locator(COVERS.row).scrollIntoViewIfNeeded();
    t.check("ขึ้นตัวเลข", await t.reads(COVERS.stat, new RegExp(String(was.count))), await t.text(COVERS.stat));
    const said = await t.text(COVERS.stat);
    t.check(`บอกว่ากินที่ ${fmtSize(was.bytes)}`, said.includes(fmtSize(was.bytes)), said);
    t.check(`บอกว่าเหลืออีก ${was.left} เรื่อง`, said.includes(`${was.left} เรื่อง`), said);
    await t.layout("แถวปกเต็ม", COVERS.row);
    await t.shot("ปกเต็มในตั้งค่า", COVERS.row);
    const at = await t.mark();
    await t.tap(COVERS.folder);
    t.same("เปิดโฟลเดอร์ของปก", (await t.sent("reveal_movie", at)).args, { path: was.dir });
  });
  /** กดลบ ดูหน้าต่างถาม เลิก แล้วกดใหม่ให้ลบจริง */
  const clears = (name, button, args) =>
    t.part(name, async () => {
      const at = await t.mark();
      await t.tap(button);
      await t.page.waitForSelector(DLG);
      const said = await t.text(DLG);
      t.check(`${name} บอกว่ากู้คืนจากถังขยะได้ และไฟล์หนังไม่โดน`, /ถังขยะ/.test(said) && /ไฟล์หนัง/.test(said), said);
      await t.layout(`ถามก่อน${name}`, DLG);
      await t.poke(`ถามก่อน${name}`, DLG);
      await t.shot(`ถามก่อน${name}`, DLG);
      await t.page.keyboard.press("Escape");
      t.check(`${name} กด Esc แล้วหน้าต่างปิด`, await t.until((css) => !document.querySelector(css), DLG));
      t.same(`${name} เลิกแล้วไม่ลบอะไร`, await t.calls("venc_covers_full_clear", at), []);
      await t.tap(button);
      await t.tap(COVERS.go);
      t.same(`${name} ยืนยันแล้วลบ`, (await t.sent("venc_covers_full_clear", at)).args, args);
    });
  await clears("ลบที่ไม่ใช้", COVERS.unused, { unused: true });
  const left = was.count - unused.count;
  t.check(`จำนวนบนจอเหลือ ${left}`, await t.reads(COVERS.stat, new RegExp(String(left))), await t.text(COVERS.stat));
  await clears("ลบทั้งหมด", COVERS.all, { unused: false });
  await t.part("ลบทั้งหมดแล้ว", async () => {
    t.check("บอกว่าไม่มีปกแล้ว", await t.reads(COVERS.stat, /ยังไม่มีปก/), await t.text(COVERS.stat));
    const off = (css) => document.querySelector(css).getAttribute("aria-checked") === "false";
    t.check("สวิตช์เก็บปกปิดให้ด้วย", await t.until(off, SWITCH));
    for (const css of [COVERS.unused, COVERS.all]) {
      const { on, why } = await t.able(css);
      t.check(`${css} ไม่มีอะไรให้ลบ กดไม่ได้และบอกเหตุผล`, !on && why, { on, why });
    }
    const at = await t.mark();
    await t.tap(SWITCH);
    t.same("เปิดเก็บปกกลับได้", (await t.sent("venc_covers_full_run", at)).args, { on: true });
    await t.shot("ปกเต็มในตั้งค่า-ลบแล้ว", COVERS.row);
  });
  await t.part("อ่านไม่ได้", async () => {
    await t.enc(() => (window.__enc.fails.venc_covers_full = "อ่านโฟลเดอร์ปกไม่ได้"));
    await t.go(false);
    await t.tap('[data-nav="settings"]');
    t.check("บอกว่าอ่านไม่ได้ ไม่เขียนว่าไม่มีปก", await t.reads(COVERS.stat, /ไม่ได้/), await t.text(COVERS.stat));
  });
}

/** เก็บต่อไม่ได้ ต้องบอกเหตุ ไม่งั้นเห็นแต่ตัวเลขที่ค้าง */
const WHY = "ไดรฟ์ที่เก็บปกขนาดเต็มเหลือที่ว่างไม่ถึง 2 GB จึงหยุดเก็บไว้ก่อน";
async function stuck(t) {
  await t.part("เก็บปกต่อไม่ได้", async () => {
    await t.tap('[data-nav="settings"]');
    await t.tap('[data-setnav="shelf"]');
    await t.page.locator(COVERS.row).scrollIntoViewIfNeeded();
    t.check("บอกเหตุที่หยุดเก็บ", await t.reads(COVERS.trouble, /เหลือที่ว่างไม่ถึง 2 GB/));
    await t.layout("แถวปกเต็มที่หยุดเก็บ", COVERS.row);
    await t.shot("ปกเต็มในตั้งค่า-หยุดเก็บ", COVERS.row);
  });
}

export const settingScenes = [
  { name: "ปกเต็มในตั้งค่า", run: settings, sim: {} },
  {
    name: "ปกเต็มหยุดเก็บ",
    run: stuck,
    sim: {
      coversFull: { dir: "D:\\Medikammer\\covers-full", count: 12, bytes: 9e6, left: 30, on: true, trouble: WHY },
    },
  },
];

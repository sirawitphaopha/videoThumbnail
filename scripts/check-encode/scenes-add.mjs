// ฉากใส่ไฟล์เข้าคิว จากปุ่ม จากการลาก จากชั้นวาง และการเลือกโฟลเดอร์ครั้งแรก (BUGS ข้อ 1069 · รายงานข้อ 18.2.1 18.7.6)
import { PAGE, row } from "./kit.mjs";
import { PRESETS } from "./sim.mjs";

const ROWS = "[data-enc-row]";
const pick = (t, answer) => t.enc((answer) => (window.__pickNext = answer), answer);
const paths = (t) => t.enc(() => Object.fromEntries(Object.entries(window.__enc.files).map(([k, f]) => [k, f.path])));
const FOLDER = "D:\\หนังเทส\\โฟลเดอร์";

async function addFiles(t) {
  const F = await paths(t);
  await t.part("คิวว่าง", async () => {
    t.same("คิวว่าง หน้าอยู่สถานะว่าง", await t.page.getAttribute(PAGE, "data-view"), "empty");
    t.check("คิวว่าง มีช่องให้ลากไฟล์มาวาง", (await t.count("[data-enc-drop]")) === 1);
    const why = await t.text("[data-enc-why-not]");
    t.check("คิวว่าง ปุ่มเริ่มกดไม่ได้และบอกเหตุผลติดปุ่ม", why.length > 5, why);
    const at = await t.mark();
    await t.page.click("[data-enc-start]", { force: true });
    t.same("คิวว่าง กดเริ่มแล้วไม่ส่งคำสั่ง", (await t.calls("venc_queue_start", at)).length, 0);
    for (const css of ["[data-enc-drop]", "[data-enc-drop] button"]) {
      const from = await t.mark();
      await t.page.click(css, { position: { x: 12, y: 12 } });
      t.check(
        `คิวว่าง กด ${css === "[data-enc-drop]" ? "ช่องลากไฟล์" : "ปุ่มเลือกไฟล์จากเครื่อง"} เปิดกล่องเลือกไฟล์ครั้งเดียว`,
        (await t.sent("plugin:dialog|open", from)) && (await t.calls("plugin:dialog|open", from)).length === 1,
      );
    }
  });
  await t.part("เพิ่มไฟล์จากปุ่ม", async () => {
    await pick(t, [F.main, F.vertical]);
    const at = await t.mark();
    await t.tap("[data-enc-add]");
    const { args } = await t.sent("venc_queue_add", at),
      first = PRESETS.find((p) => p.id === "matroska-h265-hq");
    t.same(
      "ปุ่มเพิ่มไฟล์ ส่งครบสองไฟล์",
      args.files.map((f) => f.path),
      [F.main, F.vertical],
    );
    t.same("ปุ่มเพิ่มไฟล์ ใช้ชุดที่เลือกอยู่", [args.preset, args.spec.video.encoder], [first.id, first.spec.video.encoder]);
    t.check("ปุ่มเพิ่มไฟล์ ขึ้นสองแถว", await t.until(() => document.querySelectorAll("[data-enc-row]").length === 2));
    t.check("อ่านไฟล์เสร็จแล้วขึ้นข้อมูลของเดิม", await t.reads("[data-enc-from]", /1920|1080/));
    await t.agree("เพิ่มไฟล์แล้ว");
  });
  await t.part("ยกเลิกกล่องเลือกไฟล์", async () => {
    const at = await t.mark();
    await pick(t, null);
    await t.tap("[data-enc-add]");
    await t.sent("plugin:dialog|open", at);
    t.same("ยกเลิกกล่องเลือกไฟล์ ไม่มีอะไรเพิ่ม", (await t.calls("venc_queue_add", at)).length, 0);
  });
  await t.part("เพิ่มโฟลเดอร์จากปุ่ม", async () => {
    await pick(t, FOLDER);
    await t.tap("[data-enc-addir]");
    t.check(
      "ปุ่มเพิ่มโฟลเดอร์ ได้สามเรื่องข้างใน ข้ามไฟล์ .partial",
      await t.until(() => document.querySelectorAll("[data-enc-row]").length === 5),
    );
    const names = await t.page.locator("[data-enc-title]").allInnerTexts();
    t.check("ไม่มีไฟล์ .partial หรือไฟล์ที่ไม่ใช่วิดีโอในคิว", !names.some((n) => /partial|อ่านก่อน/.test(n)), names);
  });
  await t.part("ใส่ไฟล์เดิมซ้ำ", async () => {
    const at = await t.mark();
    await pick(t, [F.main]);
    await t.tap("[data-enc-add]");
    await t.sent("venc_queue_add", at);
    t.same("ใส่ไฟล์เดิมซ้ำ จำนวนแถวเท่าเดิม", await t.count(ROWS), 5);
  });
  await t.part("ลากไฟล์เข้าหน้า", async () => {
    const drag = (event, more = {}) =>
      t.enc(
        ([event, more]) => window.__emit(`tauri://drag-${event}`, { position: { x: 400, y: 400 }, ...more }),
        [event, more],
      );
    await drag("enter", { paths: [F.hdr10] });
    t.check(
      "ลากไฟล์อยู่เหนือหน้า มีเครื่องหมายบอกว่าวางได้",
      await t.until(() => !!document.querySelector("[data-enc-drop][data-over], .enc-queue.over")),
    );
    await drag("leave");
    t.check(
      "ลากออก เครื่องหมายหาย",
      await t.until(() => !document.querySelector("[data-enc-drop][data-over], .enc-queue.over")),
    );
    await drag("enter", { paths: [F.hdr10, F.unreadable] });
    await drag("drop", { paths: [F.hdr10, F.unreadable] });
    t.check("วางแล้วเพิ่มสองแถว", await t.until(() => document.querySelectorAll("[data-enc-row]").length === 7));
    t.check("ไฟล์อ่านไม่ได้ บอกเหตุผลใต้แถว", await t.reads("[data-enc-row][data-bad] [data-enc-why]", /หัวไฟล์เสีย/));
    await t.agree("ลากเข้าแล้ว");
  });
  await t.part("โฟลเดอร์ว่าง", async () => {
    const at = await t.mark();
    await pick(t, "D:\\หนังเทส\\โฟลเดอร์ว่าง");
    await t.tap("[data-enc-addir]");
    await t.sent("venc_queue_add", at);
    t.check("โฟลเดอร์ที่ไม่มีวิดีโอ บอกบนจอ", await t.reads(".toast", /ไม่มีไฟล์วิดีโอ/));
    const gap = await t.page.evaluate(
      () =>
        document.querySelector(".enc-foot").getBoundingClientRect().top -
        document.querySelector(".toast").getBoundingClientRect().bottom,
    );
    t.check("แถบแจ้งผลลอยเหนือแถบล่าง ไม่ทับปุ่มเริ่ม", gap >= 4, `ห่าง ${gap.toFixed(1)}`);
    t.same("โฟลเดอร์ว่าง จำนวนแถวเท่าเดิม", await t.count(ROWS), 7);
  });
}

/** คลิกขวาหนังบนชั้น ทีละเรื่องและหลายเรื่อง */
async function fromShelf(t) {
  const send = async (label) => {
    await t.page.locator(".ctxmenu:visible, [role=menu]:visible").getByText(label).first().click();
    await t.page.waitForSelector(PAGE, { state: "visible" });
  };
  const books = t.page.locator('[data-pageslot="shelf"] .book:visible');
  await t.part("คลิกขวาหนังบนชั้น", async () => {
    await t.tap('[data-nav="shelf"]');
    await books.nth(0).click({ button: "right" });
    await send("ใส่คิว encode");
    t.check(
      "ใส่จากชั้นวางเรื่องเดียว เปิดหน้า encode แล้วขึ้นหนึ่งแถว",
      await t.until(() => document.querySelectorAll("[data-enc-row]").length === 1),
    );
    const [item] = await t.items();
    t.check("จำว่ามาจากเรื่องไหนบนชั้น", !!item.movie && !item.adult, [item.movie, item.adult]);
  });
  await t.part("เลือกหลายเรื่องบนชั้น", async () => {
    await t.tap('[data-nav="shelf"]');
    for (const i of [1, 2, 3]) await books.nth(i).click({ modifiers: ["Control"] });
    await books.nth(2).click({ button: "right" });
    await send(/ใส่คิว encode 3 เรื่อง/);
    t.check(
      "ใส่จากชั้นวางสามเรื่องพร้อมกัน รวมเป็นสี่แถว",
      await t.until(() => document.querySelectorAll("[data-enc-row]").length === 4),
    );
    await t.agree("ใส่จากชั้นวาง");
  });
}

/** ยังไม่เคยเลือกโฟลเดอร์ กดเริ่มแล้วถามครั้งเดียว */
async function firstFolder(t) {
  await t.part("ถามโฟลเดอร์ครั้งแรก", async () => {
    t.check("ยังไม่เลือกโฟลเดอร์ แถบบนบอกว่ายังไม่เลือก", (await t.count("[data-enc-dir][data-none]")) === 1);
    await t.tap("[data-enc-start]");
    const DLG = '[data-enc-dlg="dir"]';
    await t.page.waitForSelector(DLG);
    const drives = await t.page.locator(`${DLG} [data-enc-drive]`).allInnerTexts();
    t.same("หน้าต่างเลือกโฟลเดอร์ มีครบทุกไดรฟ์", drives.length, 3);
    t.check(
      "ทุกไดรฟ์บอกที่ว่าง",
      drives.every((d) => /\d+(\.\d+)?\s*(GB|TB)/.test(d)),
      drives,
    );
    await t.layout("หน้าต่างเลือกโฟลเดอร์", ".dlg");
    await t.poke("หน้าต่างเลือกโฟลเดอร์", ".dlg");
    await t.shot("หน้าต่าง-เลือกโฟลเดอร์");
    await t.page.keyboard.press("Escape");
    t.check(
      "กด Esc แล้วปิด และยังไม่เริ่ม",
      (await t.until(() => !document.querySelector(".dlg"))) && !(await t.enc(() => window.__enc.queue.running)),
    );
    await t.tap("[data-enc-start]");
    for (const drive of await t.page.locator(`${DLG} [data-enc-drive]`).all()) await drive.click();
    await t.page.locator(`${DLG} [data-enc-drive^="D"]`).click();
    await t.tap(".dlg [data-enc-dirok]");
    t.check(
      "เลือกไดรฟ์ D แล้วจำโฟลเดอร์ที่เสนอ",
      await t.until(() => window.__enc.settings.encode.dir === "D:\\Medikammer Encode"),
      await t.enc(() => window.__enc.settings.encode.dir),
    );
    t.check(
      "เลือกโฟลเดอร์แล้วเริ่มให้เลย ไม่ต้องกดซ้ำ",
      await t.until(() => window.__enc.queue.running || window.__enc.queue.items[0].state === "done"),
    );
    t.check("แถบบนขึ้นโฟลเดอร์ที่เลือก", (await t.text("[data-enc-dir]")).includes("Medikammer Encode"));
    t.check(
      "เสร็จแล้วไฟล์อยู่ในโฟลเดอร์ที่เลือก",
      await t.until(() => window.__enc.queue.items[0].result?.path.startsWith("D:\\Medikammer Encode\\")),
    );
  });
  await t.part("เปลี่ยนโฟลเดอร์ภายหลัง", async () => {
    await t.tap("[data-enc-dirpick]");
    await t.page.waitForSelector("[data-enc-dirother]");
    await pick(t, "E:\\วิดีโอที่แปลงแล้ว");
    await t.tap("[data-enc-dirother]");
    // หน้าต่างรับโฟลเดอร์ที่เลือกช้ากว่าการกดหนึ่งจังหวะ กดก่อนชื่อขึ้นได้โฟลเดอร์เดิม
    t.check("หน้าต่างขึ้นโฟลเดอร์ที่เพิ่งเลือก", await t.reads(".dlg", /วิดีโอที่แปลงแล้ว/));
    await t.tap("[data-enc-dirok]");
    t.check("เลือกโฟลเดอร์อื่นแล้วจำไว้", await t.until(() => window.__enc.settings.encode.dir === "E:\\วิดีโอที่แปลงแล้ว"));
    t.check("ที่ว่างเปลี่ยนตามไดรฟ์ใหม่", await t.reads("[data-enc-free]", /1\.12 GB/), await t.text("[data-enc-free]"));
  });
  await t.part("ที่ว่างไม่พอ", async () => {
    await t.load([{ file: "long" }]);
    await t.tap("[data-enc-start]");
    const DLG = '[data-enc-dlg="problem"]';
    t.check("ที่ว่างไม่พอ ไม่เริ่ม บอกว่าต้องใช้เท่าไหร่มีเท่าไหร่", await t.reads(".dlg", /ไม่พอ[\s\S]*GB[\s\S]*GB/));
    await t.layout("หน้าต่างที่ว่างไม่พอ", ".dlg");
    await t.shot("หน้าต่าง-ที่ว่างไม่พอ");
    await t.page.locator(".dlg button").click();
    t.check(
      "ปิดหน้าต่างแล้วเหตุผลยังติดอยู่ข้างปุ่มเริ่ม",
      (await t.until((css) => !document.querySelector(css), DLG)) && (await t.reads("[data-enc-why-not]", /ไม่พอ/)),
    );
    t.check("ที่ว่างไม่พอ คิวยังไม่เดิน", !(await t.enc(() => window.__enc.queue.running)));
  });
}

export const addScenes = [
  { name: "ใส่ไฟล์", run: addFiles, sim: {} },
  { name: "ใส่จากชั้นวาง", run: fromShelf, sim: {} },
  { name: "โฟลเดอร์ครั้งแรก", run: firstFolder, sim: { encode: { dir: "" }, seed: [{ file: "vertical" }] } },
];
export { row };

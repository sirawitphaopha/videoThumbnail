// ฉากของชั้นไฟล์ที่แปลงตอนไม่มีของให้ดู ว่างเปล่า อ่านไม่ได้ ถามไม่สำเร็จ กำลังโหลด และรายการที่เปลี่ยนเอง (BUGS ข้อ 1105)
import { ES } from "./names.mjs";

const PAGE = ES.page(false);
const ids = (list) => list.map((x) => x.id);

async function empty(t) {
  await t.part("ยังไม่เคยแปลง", async () => {
    await t.page.waitForSelector(ES.state("empty"));
    const said = await t.text(PAGE);
    t.check("บอกว่าต้องทำอะไร", /encode/i.test(said) && said.trim().length > 20, said);
    await t.layout("ว่างเปล่า", PAGE);
    await t.shot("ว่างเปล่า");
    await t.page
      .locator(`${PAGE} button:visible`, { hasText: /encode/i })
      .first()
      .click();
    t.check("ปุ่มพาไปหน้า encode", await t.until(() => !!document.querySelector('[data-nav="encode"].on')));
    await t.go(true);
    await t.page.waitForSelector(ES.state("empty", true));
    await t.shot("ว่างเปล่า-ผู้ใหญ่");
  });
}

/** อ่าน encodes.json ไม่ได้กับถามไม่สำเร็จ ต้องไม่เหมือนยังไม่เคยแปลง */
const unreadable = (state, reason, heal) => async (t) => {
  await t.part(`อ่านรายการไม่ได้ ${state}`, async () => {
    await t.page.waitForSelector(ES.state(state));
    const said = await t.text(PAGE);
    t.check(`${state} บอกเหตุผล`, said.includes(reason), said);
    await t.layout(`อ่านไม่ได้ ${state}`, PAGE);
    await t.shot(`อ่านไม่ได้-${state}`);
    await t.enc(heal);
    await t.page
      .locator(`${PAGE} button:visible`, { hasText: /ใหม่|อีกครั้ง/ })
      .first()
      .click();
    await t.shows(`${state} กดอ่านใหม่แล้วรายการขึ้นครบ`, ids(await t.list()));
  });
};

/** ซ้ายกับกว้างของช่องปกในแถวแรก */
const firstRow = (css) => {
  const boxes = window.__see.all(document, css).map((e) => e.getBoundingClientRect());
  return boxes.filter((r) => Math.abs(r.top - boxes[0].top) < 4).map((r) => [Math.round(r.left), Math.round(r.width)]);
};
async function loading(t) {
  await t.part("กำลังโหลด", async () => {
    await t.page.waitForSelector(ES.state("loading"));
    t.check("มีโครงจางรูปร่างการ์ดรออยู่", (await t.count(`${PAGE} [data-skel]`)) > 3);
    const skeleton = await t.enc(firstRow, `${PAGE} [data-skel] > :first-child`);
    await t.shot("กำลังโหลด");
    await t.enc(() => (window.__enc.shelfHold = false));
    await t.shows("ได้คำตอบแล้วรายการขึ้นครบ", ids(await t.list()));
    t.same("โครงจางหายไปหมด", await t.count(`${PAGE} [data-skel]`), 0);
    const real = await t.enc(firstRow, `${PAGE} [data-es-card] .cover`),
      moved = real.filter(
        ([x, w], i) => Math.abs(x - (skeleton[i]?.[0] ?? -99)) > 2 || Math.abs(w - skeleton[i][1]) > 2,
      );
    t.check("โหลดเสร็จแล้วไม่มีใบไหนขยับจากโครงจาง", !moved.length, { โครงจาง: skeleton, การ์ดจริง: real });
  });
}

/** รายการเปลี่ยนเองระหว่างเปิดหน้าอยู่ ไดรฟ์ตื่น แปลงเสร็จเรื่องใหม่ */
async function live(t) {
  await t.part("ไดรฟ์ที่หลับตอบแล้ว", async () => {
    const slow = ES.card("enc-n-slow");
    t.same("ระหว่างยังไม่ตอบ การ์ดเป็นไดรฟ์ยังไม่ตอบ", await t.page.getAttribute(slow, "data-here"), "slow");
    await t.enc(() => window.__enc.shelfWake());
    t.check("ตอบแล้วการ์ดกลับเป็นปกติเอง", await t.until((css) => document.querySelector(css).dataset.here === "yes", slow));
  });
  await t.part("แปลงเสร็จเรื่องใหม่", async () => {
    const kinds = await t.enc(() => window.__enc.shelfKinds());
    await t.load([{ key: "n-new", title: "เพิ่งเสร็จ (2026)", cover: "tall", days: -1 }, ...kinds]);
    t.check("เรื่องใหม่ขึ้นใบแรกเอง", await t.until(() => window.__shelf.ids()[0] === "enc-n-new"), await t.shown());
  });
  await t.part("ไฟล์ที่ตัดมาช่วงเดียว", async () => {
    await t.load([{ key: "n-part", title: "ฉากเปิดเรื่อง", cover: "tall", cut: true }]);
    await t.shows("ขึ้นแทนรายการเดิม", ["enc-n-part"]);
    const said = await t.text(ES.card("enc-n-part"));
    t.check("บอกว่าตัดมาช่วงเดียว ไม่บอกว่าเล็กลงกี่เปอร์เซ็นต์", /ตัดมาช่วงเดียว/.test(said) && !/%/.test(said), said);
    const saved = (await t.count(ES.saved)) ? await t.text(ES.saved) : "";
    t.check("ไม่นับในยอดที่ประหยัด", !/[1-9]/.test(saved), saved);
  });
  await t.part("เปลี่ยนตอนอยู่หน้าอื่น", async () => {
    await t.go(true);
    await t.load([{ key: "n-late", title: "เสร็จตอนอยู่หน้าอื่น", cover: "tall" }]);
    await t.go(false);
    await t.shows("กลับมาแล้วเห็นของใหม่", ["enc-n-late"]);
  });
}

const BROKEN = "อ่านไฟล์ encodes.json ไม่ได้ เนื้อไฟล์เสีย บรรทัดที่ 7";
export const stateScenes = [
  { name: "ว่างเปล่า", run: empty, sim: { shelf: [] } },
  {
    name: "อ่านไม่ได้",
    run: unreadable("broken", BROKEN, () => (window.__enc.shelfBroken = null)),
    sim: { shelfBroken: BROKEN },
  },
  {
    name: "ถามไม่สำเร็จ",
    run: unreadable("failed", "คุยกับโปรแกรมไม่ได้", () => delete window.__enc.fails.venc_shelf),
    sim: { fails: { venc_shelf: { kind: "other", title: "คุยกับโปรแกรมไม่ได้", detail: ["ลองใหม่อีกครั้ง"] } } },
  },
  { name: "กำลังโหลด", run: loading, sim: { shelfHold: true } },
  { name: "เปลี่ยนเอง", run: live, sim: {} },
];

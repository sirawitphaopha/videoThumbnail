// ฉากแต่งเสียงในแผงตั้งค่าเสียง เลื่อนเวลา และป้าย Forced (แผน encode ชั้น 5.5)
import { PANEL, audio, sub } from "./kit.mjs";

const spec = (p) => p?.audio?.spec;
const row = (key) => `${PANEL} [data-polish-row="${key}"]`;

async function start(t) {
  // เลือกเรื่องเดียว จึงเห็นแทร็กทีละแทร็ก
  await t.tap("[data-enc-row] [data-enc-title]");
  await t.has(audio(1));
}
async function panel(t, n) {
  await t.page
    .locator(`${audio(n)} [data-enc-amode]`)
    .getByRole("button", { name: "แปลง", exact: true })
    .click();
  await t.has(PANEL);
}

async function polish(t) {
  await start(t);
  await panel(t, 1);
  const tall = () =>
    t.page.evaluate((css) => {
      let e = document.querySelector(css);
      while (e && !/auto|scroll/.test(getComputedStyle(e).overflowY)) e = e.parentElement;
      return e ? e.scrollHeight - e.clientHeight : 0;
    }, PANEL);
  const before = await tall();
  t.same("หุบไว้ตั้งแต่แรก", await t.page.locator(`${PANEL} [data-polish-row]`).count(), 0);
  await t.shot("แผงแปลงเสียง หุบแต่งเสียง");
  await t.page.click("[data-polish-open]");
  t.check("กางแล้วยาวขึ้นไม่เกินหนึ่งแถว", (await tall()) - before < 80, [before, await tall()]);
  const lit = () =>
    t.page.locator(`${PANEL} [data-polish-row] .seg button.on`).evaluateAll((all) => all.map((e) => e.innerText));
  t.same("ปิดไว้ทุกอย่างตั้งแต่แรก", await lit(), ["ปิด", "ปิด", "ปิด", "ปิด"]);
  t.same("ข้อความกับปุ่มไม่ล้น", await t.spills("[data-polish]"), []);
  const tops = await t.page
    .locator(`${PANEL} [data-polish-row] .seg`)
    .evaluateAll((all) => [...new Set(all.map((e) => Math.round(e.getBoundingClientRect().top)))]);
  t.same("สี่ช่องอยู่แถวเดียวกัน", tops.length, 1);
  await t.shot("แผงแปลงเสียง ปิดแต่งเสียง");
  await t.seg(row("declip"), "ซ่อม");
  await t.seg(row("denoise"), "กลาง");
  await t.seg(row("voice"), "เบา");
  await t.seg(row("squeeze"), "แรง");
  t.same("กดแล้วไฟติดตามที่เลือก", await lit(), ["ซ่อม", "กลาง", "เบา", "แรง"]);
  await t.shot("แผงแปลงเสียง เปิดแต่งเสียง");
  await t.page.click("[data-conv-use]");
  const want = { declip: true, denoise: 2, voice: 1, squeeze: 3 };
  t.same("ค่าที่แต่งไปถึงคิวครบ", spec(await t.pick(1))?.polish, want);
  t.check("ชื่อค่าของแทร็กบอกว่าแต่งเสียง", /แต่งเสียง/.test(await t.page.innerText(`${audio(1)} [data-enc-aset]`)));
  await t.page.click(`${audio(1)} [data-enc-aset]`);
  await t.has(PANEL);
  t.same("เปิดแผงซ้ำ ค่าเดิมอยู่ครบ", await lit(), ["ซ่อม", "กลาง", "เบา", "แรง"]);
  await t.page.getByRole("button", { name: "FLAC", exact: false }).first().click();
  t.check("ชนิดไม่เสียคุณภาพ บอกว่าเสียงจะต่างจากต้นฉบับ", await t.has("[data-polish-note]"));
  await t.shot("แผงแปลงเสียง FLAC แต่งเสียง");
  for (const key of ["declip", "denoise", "voice", "squeeze"]) await t.seg(row(key), "ปิด");
  const spun = await t.page
    .locator(`${PANEL} [data-polish] .infob svg`)
    .evaluateAll((all) => all.filter((e) => getComputedStyle(e).rotate !== "none").length);
  t.same("ไอคอนอธิบายไม่เอียงตามลูกศร", spun, 0);
  t.same("ปิดหมดแล้วคำเตือนหาย", await t.page.locator("[data-polish-note]").count(), 0);
  await t.page.click("[data-conv-use]");
  t.same("ปิดหมดแล้วไม่มีค่าแต่งค้าง", spec(await t.pick(1))?.polish, undefined);
}

async function delay(t) {
  await start(t);
  const clock = (css) => `${css} [data-enc-delay]`,
    line = (css) => `${css} [data-enc-delayrow]`,
    ms = async (n) => (await t.pick(n))?.delay ?? 0;
  t.same("ยังไม่เลื่อน ไม่มีช่องกาง", await t.page.locator("[data-enc-delayrow]").count(), 0);
  await t.page.click(clock(audio(1)));
  await t.has(line(audio(1)));
  await t.page.click(`${line(audio(1))} .infob`);
  t.check("ปุ่มอธิบายเลื่อนเวลาเปิดได้", await t.until(() => /ค่าบวกคือช้าลง/.test(document.body.innerText)));
  await t.page.keyboard.press("Escape");
  const plus = t.page.locator(`${line(audio(1))} .delay button`).last();
  await plus.click();
  await plus.click();
  await plus.click({ modifiers: ["Shift"] });
  t.same("บวกสองครั้งกับกด Shift อีกครั้ง", await ms(1), 210);
  t.same("ปุ่มนาฬิกาบอกค่า", (await t.page.innerText(clock(audio(1)))).trim(), "+210 ms");
  t.same("ไม่กระทบแทร็กอื่น", await ms(2), 0);
  await t.page.fill(`${line(audio(1))} input`, "-1500");
  await t.page.keyboard.press("Enter");
  t.same("พิมพ์ค่าติดลบ", [await ms(1), (await t.page.innerText(clock(audio(1)))).trim()], [-1500, "−1,500 ms"]);
  t.check("บอกว่าเร็วขึ้น", /เร็วขึ้น/.test(await t.page.innerText(line(audio(1)))));
  await t.page.fill(`${line(audio(1))} input`, "99999999");
  await t.page.keyboard.press("Enter");
  t.same("เกินสิบนาทีถูกจำกัด", await ms(1), 600_000);
  await t.page.fill(`${line(audio(1))} input`, "250");
  await t.page.keyboard.press("Enter");
  await panel(t, 1);
  await t.page.click("[data-conv-use]");
  t.same("เปลี่ยนเป็นแปลงแล้วระยะเลื่อนอยู่", [await ms(1), (await t.pick(1)).audio.mode], [250, "convert"]);
  await t.page.click(clock(sub(4)));
  await t.page
    .locator(`${line(sub(4))} .delay button`)
    .first()
    .click();
  t.same("ซับเลื่อนได้ แยกจากเสียง", [await ms(4), await ms(1)], [-100, 250]);
  for (const css of [audio(1), sub(4)]) t.same(`แถว ${css} ไม่ล้น`, await t.spills(css), []);
  const cut = await t.page
    .locator(".enc-trsub")
    .evaluateAll((all) =>
      all
        .filter((e) => e.scrollWidth > e.clientWidth)
        .map((e) => `${e.innerText} ขาด ${e.scrollWidth - e.clientWidth} จาก ${e.clientWidth}`),
    );
  t.same("รายละเอียดเสียงอ่านได้เต็มที่จอ 1280", cut, []);
  await t.shot("แทร็กที่เลื่อนเวลา", "[data-enc-tracks]");
  await t.shot("เลื่อนเวลาทั้งหน้า");
  await t.page.locator(`${sub(4)} [role=switch]`).click();
  t.same("ปิดซับ ช่องเลื่อนหุบ", await t.page.locator(line(sub(4))).count(), 0);
  await t.page.locator(`${sub(4)} [role=switch]`).click();
  t.same("เปิดซับคืน ระยะเลื่อนยังอยู่", await ms(4), -100);
}

const WHY = "มีแค่ 40 บรรทัด ขณะที่แทร็กเต็มภาษาเดียวกันมี 1,200 บรรทัด";
async function forced(t) {
  await start(t);
  await t.enc((why) => {
    const [first, second] = window.__enc.queue.items[0].source.subs;
    first.forced = true;
    second.likely = why;
    window.__enc.changed();
  }, WHY);
  const mark = (n) => `${sub(n)} [data-enc-forced]`,
    state = (n) => t.page.getAttribute(mark(n), "data-enc-forced");
  await t.has(mark(4));
  t.same("มีป้ายในไฟล์กับที่น่าจะใช่ ขึ้นต่างกัน", [await state(3), await state(4)], ["on", "offer"]);
  t.same("เป็นข้อเสนอ ยังไม่ติดให้เอง", (await t.pick(4))?.forced, undefined);
  t.same("แถวซับไม่ล้น", await t.spills(sub(4)), []);
  await t.shot("ข้อเสนอ Forced", "[data-enc-tracks]");
  await t.page
    .locator(`${sub(4)} .enc-forced`)
    .getByRole("button")
    .last()
    .click();
  t.check("กล่องอธิบายบอกเหตุผลจากไฟล์", await t.until((why) => document.body.innerText.includes(why), "มีแค่ 40 บรรทัด"));
  await t.shot("เหตุผลของ Forced");
  await t.page.keyboard.press("Escape");
  await t.page.click(mark(4));
  t.same("กดแล้วติดป้าย", [(await t.pick(4))?.forced, await state(4)], [true, "on"]);
  await t.page.click(mark(3));
  t.same("เอาป้ายเดิมออกได้", [(await t.pick(3))?.forced, await state(3)], [false, "off"]);
  await t.page.click(mark(3));
  t.same("ติดคืนได้", (await t.pick(3))?.forced, true);
}

async function sizes(t) {
  await start(t);
  await t.page.click(`${audio(1)} [data-enc-delay]`);
  await t.page.fill(`${audio(1)} [data-enc-delayrow] input`, "-12345");
  await t.page.keyboard.press("Enter");
  await panel(t, 2);
  await t.page.click("[data-polish-open]");
  await t.seg(row("denoise"), "แรง");
  await t.shot("มืด แผงแปลงเสียง");
  await t.page.click("[data-conv-use]");
  t.same("แถวเสียงไม่ล้น", await t.spills(audio(1)), []);
  await t.shot("มืด แทร็ก", "[data-enc-tracks]");
}

const scene = (name, run, look = {}) => ({
  name,
  weight: 10,
  sim: { tone: look.tone ?? null, seed: [{ file: "main" }] },
  ...look,
  run,
});
export const scenes = [
  scene("แต่งเสียง", polish),
  scene("เลื่อนเวลา", delay),
  scene("ป้าย Forced", forced),
  scene("โทนมืดจอ 2K", sizes, { w: 2560, h: 1440, tone: "night" }),
];

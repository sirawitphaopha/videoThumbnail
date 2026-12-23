// ของที่ฉากตรวจหน้าฉากใช้ร่วมกัน เลือกฉาก ลาก อ่านเลขเฟรม (BUGS ข้อ 1112)
import { FILM } from "./sim.mjs";

export const SP = {
  page: "[data-scenepage]",
  stage: "[data-sp-stage]",
  frame: "[data-sp-frame]",
  block: (id) => (id ? `[data-sp-block="${id}"]` : "[data-sp-block]"),
  window: "[data-sp-window]",
  strip: "[data-sp-strip]",
  edge: (side) => `[data-sp-edge="${side}"]`,
  head: "[data-sp-head]",
  fit: (how) => `[data-sp-fit="${how}"]`,
  row: (id) => (id ? `[data-sp-row="${id}"]` : "[data-sp-row]"),
  name: "[data-sp-name]",
  note: "[data-sp-note]",
  tag: (word) => (word ? `[data-sp-tag="${word}"]` : "[data-sp-tag]"),
};

export const at = (n) => n / FILM.fps,
  middle = (b) => b.x + b.width / 2;

/** เลือกฉากจากรายชื่อ แล้วรอรายละเอียดเป็นของฉากนั้น */
export async function pick(t, id) {
  await t.one(SP.row(id)).click();
  const { name } = (await t.list()).find((s) => s.id === id);
  await t.until(([css, name]) => document.querySelector(css)?.value === name, [`${SP.name}`, name]);
  await t.drawn();
}

/** ค่าที่ส่งไปแก้ฉากครั้งล่าสุด */
export const lastSet = async (t) => (await t.calls("scene_set")).at(-1)?.args;

/** รอจนส่งคำสั่งแก้ฉากเพิ่มจากเดิม */
export async function changed(t, act) {
  const before = (await t.calls("scene_set")).length;
  await act();
  await t.sent("scene_set", before + 1);
  return lastSet(t);
}

/** เลขเฟรมที่เผาในภาพใหญ่ กับเลขที่เขียนบนจอ */
export const seen = (t) =>
  t.eva(
    ([stage, frame]) => {
      const img = [...document.querySelectorAll(`${stage} img, ${stage}`)]
          .map((e) => e.src || e.style.backgroundImage)
          .find((s) => s?.includes("data-frame")),
        said = document.querySelector(frame)?.textContent ?? "";
      return { ภาพ: img ? window.__scene.frameOf(img) : null, เลข: Number(said.replace(/[^\d]/g, "")) };
    },
    [SP.stage, SP.frame],
  );

/** ลากจากกลางชิ้นหนึ่งไปทางขวา by จุด · hold คือแป้นที่กดค้าง · ไม่ปล่อยถ้า stay */
export async function drag(t, css, by, { hold, stay, steps = 12 } = {}) {
  const b = await t.box(css),
    y = b.y + b.height / 2;
  if (hold) await t.page.keyboard.down(hold);
  await t.page.mouse.move(middle(b), y);
  await t.page.mouse.down();
  await t.page.mouse.move(middle(b) + by, y, { steps });
  await t.drawn();
  if (stay) return;
  await t.page.mouse.up();
  if (hold) await t.page.keyboard.up(hold);
}

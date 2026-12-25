// ของที่ฉากตรวจหน้าติดแท็กใช้ร่วมกัน ชื่อจุดบนหน้า อ่านช่องที่เห็น หมุนล้อ รอหัวเล่น (BUGS ข้อ 1229)
// ใช้กับ runScenes ของ check-scene/run.mjs · scene { open: openTagging, sim: { film: "a1" }, icons: TAG_ICONS, run(t) }
export const TG = {
  page: "[data-tagpage]",
  bar: "[data-tg-bar]",
  map: "[data-tg-map]",
  cell: "[data-tg-cell]",
  on: ".tg-cell.on",
  head: "[data-tg-head]",
  dock: "[data-tg-dock]",
  zoom: (way) => `[data-tg-zoom="${way}"]`,
  fast: (v) => `[data-tg-fast="${v}"]`,
  step: (id) => `[data-tg-step="${id}"]`,
  film: (id) => (id ? `button[data-tg-film="${id}"]` : "button[data-tg-film]"),
  done: "[data-tg-done]",
  face: (id) => `[data-tg-face="${id}"]`,
};
/** ที่ที่ไล่ไอคอนของหน้านี้ · ช่องภาพเป็นรูปอยู่แล้ว ปุ่มบนเส้นเวลาเป็นเส้น */
export const TAG_ICONS = {
  root: TG.page,
  need: ".tg-title, .tg-head b, .tg-badge, .tg-hint, .tg-hush",
  skip: "[data-tg-cell], [data-sp-strip], [data-sp-over], button[data-tg-film]",
};

/** แผนที่ตอนนี้ ช่องละกี่วินาที กี่ช่องต่อแถว ช่องที่มีบนหน้า และช่องที่เห็นในกรอบ */
export const mapNow = (t) =>
  t.eva(() => {
    const box = document.querySelector("[data-tg-map]"),
      r = box.getBoundingClientRect(),
      cells = [...box.querySelectorAll("[data-tg-cell]")],
      seen = cells.filter((e) => {
        const c = e.getBoundingClientRect();
        return c.bottom > r.top && c.top < r.bottom;
      }),
      at = (e) => Number(e.dataset.tgCell);
    return {
      sec: Number(box.dataset.sec),
      cols: Number(box.dataset.cols),
      top: box.scrollTop,
      high: box.scrollHeight,
      drawn: cells.length,
      seen: seen.map(at),
      blank: seen.filter((e) => !e.querySelector("[data-tg-pic], .none, [data-tg-wait]")).map(at),
      waiting: seen.filter((e) => e.querySelector("[data-tg-wait]")).length,
      on: at(box.querySelector(".tg-cell.on") ?? { dataset: {} }) || null,
      heads: [...box.querySelectorAll("[data-tg-head]")].map((e) => ({
        n: Number(e.dataset.tgHead),
        piece: e.dataset.piece,
        from: Number(e.dataset.from),
        text: e.innerText.replace(/\s+/g, " ").trim(),
      })),
    };
  });

/** กรอบของช่องที่เวลานี้ */
export const cellBox = (t, at) => t.box(`[data-tg-cell="${at}"]`);

/** ชี้ที่ช่องนี้แล้วหมุนล้อ up จำนวนแกรก บวกคือซูมเข้า */
export async function wheelAt(t, at, up) {
  const b = await cellBox(t, at);
  await t.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (let i = 0; i < Math.abs(up); i++) {
    await t.page.mouse.wheel(0, up > 0 ? -100 : 100);
    // ปัดครั้งเดียวนับขั้นเดียว รอพ้นช่วงกันก่อนหมุนต่อ
    await t.page.waitForTimeout(150);
  }
  await t.drawn();
}

/** กดช่องแล้วรอจอเล่นพร้อมที่เวลานั้น */
export async function playAt(t, at) {
  await t.one(`[data-tg-cell="${at}"]`).click();
  await t.page.waitForSelector("[data-tg-dock] [data-sp-strip][data-from]", { state: "visible" });
  await t.until(([at]) => Math.abs(window.__tag.player.t - at) < 0.1, [at]);
  await t.drawn();
}

export const player = (t) => t.eva(() => window.__tag.player);
export const tagsOf = (t, id) => t.eva((id) => window.__tag.tags(id), id);

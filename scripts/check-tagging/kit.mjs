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
  skip: "[data-tg-cell], [data-sp-strip], [data-sp-over], button[data-tg-film], [data-tg-span], [data-tg-act], [data-tg-pinhow], [data-tg-hint], [data-tg-heard], .tg-jobopen",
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

// ---------- ติดท่าและการกระทำ (BUGS ข้อ 1230)
Object.assign(TG, {
  lanes: "[data-tg-lanes]",
  panel: "[data-tg-panel]",
  pose: (name) => `[data-tg-poses] [data-tg-pose="${name}"]`,
  act: (name) => `[data-tg-act="${name}"]`,
  form: (name) => `[data-tg-form="${name}"]`,
  kind: (name) => `[data-tg-kind="${name}"]`,
  star: (name) => `[data-tg-star="${name}"]`,
  do: (id) => `[data-tg-do="${id}"]`,
  mark: (edge) => `[data-tg-mark="${edge}"]`,
  span: (id) => `[data-tg-span="${id}"]`,
  grip: (kind) => `[data-tg-grip="${kind}"]`,
  acts: "[data-tg-acts-open]",
});

/** จุดบนเส้นเวลาของเฟรมนี้ · where strip แถบภาพ band แถบบนสุดที่ลากเส้นตำแหน่ง lane แถวท่า */
export async function spotAt(t, frame, where = "strip") {
  const at = await t.eva(
    ([frame, where]) => {
      const el = document.querySelector("[data-sp-strip][data-from]"),
        r = el.getBoundingClientRect(),
        lane = document.querySelector('[data-tg-lane="pose"]').getBoundingClientRect(),
        a = Number(el.dataset.from),
        b = Number(el.dataset.to);
      return {
        x: r.left + ((frame - a) / (b - a)) * r.width,
        y: where === "lane" ? lane.top + lane.height / 2 : where === "band" ? r.top + 5 : r.top + 36,
      };
    },
    [frame, where],
  );
  return at;
}
/** ลากบนเส้นเวลาจากเฟรมหนึ่งไปอีกเฟรม · alt ไม่ให้ดูด · hold คืนก่อนปล่อยเมาส์ */
export async function dragStrip(t, from, to, { alt = false, hold = false, where = "strip" } = {}) {
  const a = await spotAt(t, from, where),
    b = await spotAt(t, to, where);
  if (alt) await t.page.keyboard.down("Alt");
  await t.page.mouse.move(a.x, a.y);
  await t.page.mouse.down();
  await t.page.mouse.move((a.x + b.x) / 2, a.y, { steps: 4 });
  await t.page.mouse.move(b.x, a.y, { steps: 4 });
  if (!hold) await t.page.mouse.up();
  if (alt) await t.page.keyboard.up("Alt");
  await t.drawn();
}
/** ลากคลุมช่องบนแผนที่ */
export async function dragCells(t, from, to, { hold = false } = {}) {
  const a = await cellBox(t, from),
    b = await cellBox(t, to);
  await t.page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await t.page.mouse.down();
  await t.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
  if (!hold) await t.page.mouse.up();
  await t.drawn();
}
/** ช่วงที่เลือกอยู่ เฟรมแรกกับเฟรมสุดท้าย และเลขประจำช่วง (new คือยังไม่ได้ใส่ท่า) */
export const chosen = (t) =>
  t.eva(() => {
    const ends = document.querySelector("[data-tg-ends]")?.dataset.tgEnds;
    return {
      id: document.querySelector("[data-tg-cur]")?.dataset.tgCur ?? "",
      r: ends ? ends.split("-").map(Number) : null,
    };
  });
/** ช่วงในไฟล์ของเรื่องนี้ เขียนสั้น ๆ ท่า เฟรมแรก-เฟรมสุดท้าย เรียงตามเวลา · รอจนไม่มีงานบันทึกค้าง */
export async function spansIn(t, id) {
  await t.until(() => !document.querySelector('[data-tg-saved="busy"]'));
  const { spans } = await tagsOf(t, id);
  return spans.sort((x, y) => x.frames[0] - y.frames[0]).map((s) => `${s.name} ${s.frames.join("-")}`);
}

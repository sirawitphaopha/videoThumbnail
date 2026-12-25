// ฉากของ check-scene-mark.mjs จำฉากจากหน้าดูหนัง (BUGS ข้อ 1112 · ข้อตกลง 2.1 หัวข้อ 2)
import { FILM, kinds } from "./sim.mjs";

const WS = {
  in: "[data-ws-in]",
  out: "[data-ws-out]",
  keep: "[data-ws-keep]",
  flag: "[data-ws-flag]",
  bar: (id) => (id ? `[data-ws-bar="${id}"]` : "[data-ws-bar]"),
  toast: "[data-ws-toast]",
  undo: "[data-ws-undo]",
  line: "[data-wbar] [data-wtlbar]",
};
/** เวลาเฟรมของหนังจำลองปัดเป็นมิลลิวินาทีเหมือนตารางจริง */
const ms = (n) => Math.round((n * 1000) / FILM.fps);

async function calm(t) {
  if (await t.eva(() => window.__watch().playing)) await t.one("[data-wplay]").click();
  await t.until(() => !window.__watch().playing);
}
/** พักหนังแล้วเลื่อนไปที่เฟรม รอหน้าจอตาม · หนังที่เล่นอยู่เลื่อนต่อระหว่างวัด */
async function seek(t, frame) {
  await calm(t);
  await t.eva(([path, at]) => window.__watchOpen(path, null, at), [FILM.path, ms(frame)]);
  await t.until((at) => Math.abs(window.__watch().posMs - at) < 2, ms(frame));
  await t.drawn();
}
/** ตำแหน่งของเฟรมบนเส้นเวลา เป็นจุดบนจอ */
const xAt = (line, frame) => line.x + (line.width * ms(frame)) / (FILM.seconds * 1000);
const middle = (b) => b.x + b.width / 2;

async function marking(t) {
  const start = await t.able(WS.keep);
  t.check("ยังไม่ตั้งจุดไหน จำฉากกดไม่ได้และบอกเหตุ", !start.on && start.why.length > 5, start);
  await seek(t, 240);
  await t.one(WS.in).click();
  t.check("ตั้งจุดเริ่มแล้วมีธงบนเส้นเวลา", await t.until(() => !!document.querySelector("[data-ws-flag]")));
  const line = await t.box(WS.line),
    flag = await t.box(WS.flag);
  t.check("ธงอยู่ตรงเฟรมที่ตั้ง คลาดไม่เกิน 8 จุด", Math.abs(middle(flag) - xAt(line, 240)) <= 8, {
    ธง: middle(flag),
    ต้องอยู่: xAt(line, 240),
  });
  const half = await t.able(WS.keep);
  t.check("มีแค่จุดเริ่ม จำฉากยังกดไม่ได้และบอกเหตุ", !half.on && half.why.length > 5, half);
  await t.shot("ตั้งจุดเริ่ม");
  await seek(t, 480);
  await t.one(WS.out).click();
  t.check(
    "ครบสองจุดแล้วจำฉากกดได้",
    await t.until(() => {
      const e = document.querySelector("[data-ws-keep]");
      return e && e.getAttribute("aria-disabled") !== "true" && !e.disabled;
    }),
  );
  await t.shot("ครบสองจุด");
  await t.one(WS.keep).click();
  const { path, frames, from, to } = await t.sent("scene_add");
  t.same("ส่งเฟรมเริ่มกับเฟรมจบที่ตั้ง", { path, frames }, { path: FILM.path, frames: [240, 480] });
  t.same(
    "เวลาเริ่มตรงเฟรมแรก เวลาจบคือเฟรมถัดจากเฟรมสุดท้าย",
    [from, to].map((x) => Math.round(x * 1000)),
    [ms(240), ms(481)],
  );
  const said = await t.text(WS.toast);
  t.check("แถบบอกผลบอกเวลาเริ่มกับจบ", said.includes("0:10") && said.includes("0:20"), said);
  await t.shot("จำแล้ว");
  t.check(
    "จำแล้วล้างจุดพร้อมจำฉากถัดไป",
    (await t.until(() => !document.querySelector("[data-ws-flag]"))) && !(await t.able(WS.keep)).on,
  );
  t.check("ฉากใหม่ขึ้นบนเส้นเวลาทันที", await t.until(() => document.querySelectorAll("[data-ws-bar]").length === 1));
  await t.one(WS.undo).click();
  t.check(
    "เลิกทำแล้วฉากหายทั้งรายการและบนเส้น",
    await t.until(() => !window.__scene.list().length && !document.querySelector("[data-ws-bar]")),
  );
}

async function keys(t) {
  await seek(t, 960);
  await t.page.keyboard.press("o");
  await seek(t, 720);
  await t.page.keyboard.press("i");
  const range = await t.eva(() => window.__watch().range);
  t.same("ตั้งจบก่อนเริ่มด้วยคีย์ O แล้ว I สลับให้เอง", range && [range.a, range.b], [720, 960]);
  const key = /\(([^)]+)\)/.exec((await t.able(WS.keep)).why)?.[1];
  t.check("ปุ่มจำฉากบอกคีย์ลัด", !!key, await t.able(WS.keep));
  if (key) await t.page.keyboard.press(key.length === 1 ? key.toLowerCase() : key);
  t.same("คีย์ลัดจำฉากได้", (await t.sent("scene_add")).frames, [720, 960]);
}

async function longScene(t) {
  await seek(t, 100);
  await t.page.keyboard.press("i");
  await seek(t, 3000);
  await t.page.keyboard.press("o");
  const grab = await t.able("[data-wgrab]");
  t.check("ช่วงยาวเกิน 10 วินาที แตกเฟรมกดไม่ได้และบอกเพดาน", !grab.on && grab.why.includes("10"), grab);
  await t.one(WS.keep).click();
  t.same("จำฉากยาวสองนาทีได้เต็มช่วง", (await t.sent("scene_add")).frames, [100, 3000]);
}

async function bars(t) {
  await calm(t);
  const line = await t.box(WS.line),
    items = await t.list();
  t.check("แถบครบทุกฉาก", await t.until((n) => document.querySelectorAll("[data-ws-bar]").length === n, items.length));
  const seen = await t.eva(() =>
    [...document.querySelectorAll("[data-ws-bar]")].map((e) => {
      const r = e.getBoundingClientRect();
      return { id: e.dataset.wsBar, lane: Number(e.dataset.lane), x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
  const of = (id) => seen.find((b) => b.id === id),
    off = items.filter((s) => {
      const left = Math.min(xAt(line, s.frames[0]), line.x + line.width - of(s.id).w);
      return Math.abs(of(s.id).x - left) > 1.5;
    });
  t.check(
    "ต้นแถบตรงเวลาเริ่มของฉาก",
    !off.length,
    off.map((s) => s.id),
  );
  t.check("ฉากเฟรมเดียวยังกว้างพอกดได้ 6 จุด", of("tiny").w >= 6 - 0.01, of("tiny"));
  const [bare, over] = [of("bare"), of("over")];
  t.check(
    "ฉากที่ซ้อนเวลากันอยู่คนละแนว ไม่ทับกัน",
    over.lane !== bare.lane && Math.min(over.y + over.h, bare.y + bare.h) - Math.max(over.y, bare.y) < 0.5,
    [bare, over],
  );
  t.check(
    "ไม่มีแถบเลยขอบเส้นเวลา",
    seen.every((b) => b.x >= line.x - 0.5 && b.x + b.w <= line.x + line.width + 0.5),
  );
  const clash = await t.eva(() => {
    const rects = (css) =>
        [...document.querySelectorAll(css)].map((e) => e.getBoundingClientRect()).filter((r) => r.width),
      marks = rects("[data-wbar] :is([data-wtltick], [data-wtlchap], [data-wtllike])");
    return rects("[data-ws-bar]").filter((b) =>
      marks.some((m) => m.top < b.bottom - 0.5 && m.bottom > b.top + 0.5 && m.left < b.right && m.right > b.left),
    ).length;
  });
  t.same("แถบฉากไม่ทับขีดจุดเปลี่ยนฉาก บท และหัวใจ", clash, 0);
  await t.shot("แถบฉาก");
  await t.one(WS.bar("named")).hover();
  const tip = await t.until(() => /เปิดเรื่อง/.test(document.body.innerText) && /20/.test(document.body.innerText));
  t.check("ชี้แล้วเห็นชื่อกับความยาว", tip);
  await t.shot("ชี้แถบฉาก");
  await t.one(WS.bar("named")).click();
  t.check(
    "กดแล้วไปต้นฉาก ตรงเฟรม",
    await t.until((at) => Math.abs(window.__watch().posMs - at) < 2, ms(240)),
    await t.eva(() => window.__watch().posMs),
  );
}

async function hidden(t) {
  t.same("ปิดในตั้งค่าแล้วไม่มีแถบฉาก", await t.eva(() => document.querySelectorAll("[data-ws-bar]").length), 0);
  await seek(t, 240);
  await t.page.keyboard.press("i");
  await seek(t, 300);
  await t.page.keyboard.press("o");
  await t.one(WS.keep).click();
  t.same("ปิดแถบแล้วยังจำฉากได้", (await t.sent("scene_add")).frames, [240, 300]);
}

async function menu(t) {
  const open = async () => {
    const box = await t.box("[data-watch] [data-vframe]");
    await t.page.mouse.click(box.x + box.width / 2, box.y + box.height / 3, { button: "right" });
    await t.page.waitForSelector("[data-ctxmenu]");
  };
  await open();
  const words = await t.text("[data-ctxmenu]");
  for (const word of ["เริ่มฉากตรงนี้", "จบฉากตรงนี้", "จำฉาก"]) t.check(`เมนูคลิกขวามี ${word}`, words.includes(word), words);
  await t.shot("เมนูคลิกขวา");
}

/** รายชื่อฉากยาวกว่าจอ เลื่อนถึงข้อท้ายและกดได้ (BUGS ข้อ 1117) */
async function longMenu(t) {
  await calm(t);
  const box = await t.box("[data-watch] [data-vframe]");
  await t.page.mouse.click(box.x + box.width / 2, box.y + box.height / 3, { button: "right" });
  await t.page.waitForSelector("[data-ctxmenu]");
  await t.page.locator("[data-ctxmenu] [role=menuitem]", { hasText: "ฉากที่จำไว้" }).hover();
  await t.page.waitForSelector("[data-mmfly]", { state: "visible" });
  await t.drawn();
  const fly = await t.box("[data-mmfly]");
  t.check("กล่องรายชื่อฉากอยู่ในจอทั้งกล่อง", fly.y >= 34 && fly.y + fly.height <= t.height, fly);
  const last = t.page.locator("[data-mmfly] [role=menuitem]").last();
  await last.scrollIntoViewIfNeeded();
  const spot = await last.boundingBox();
  t.check("เลื่อนถึงข้อท้ายสุดแล้วเห็นทั้งข้อ", spot.y + spot.height <= fly.y + fly.height + 0.5, spot);
  await t.shot("เมนูรายชื่อฉากยาว");
  await last.click();
  t.check("กดข้อท้ายสุดแล้วไปฉากนั้น", await t.until(() => window.__watch().posMs > 100_000));
}

/** แถบล่างแถวเดียว ไม่ล้น ไม่มีปุ่มทับกัน */
async function layout(t) {
  const seen = await t.eva(() => {
    const bar = document.querySelector("[data-wbar]"),
      all = [...bar.querySelectorAll("button, input")]
        .filter((e) => e.offsetParent && !e.closest("[data-wtlbar]"))
        .map((e) => ({ e, r: e.getBoundingClientRect() })),
      frame = bar.getBoundingClientRect(),
      hits = [];
    for (const [i, a] of all.entries())
      for (const b of all.slice(i + 1))
        if (
          !a.e.contains(b.e) &&
          !b.e.contains(a.e) &&
          a.r.left < b.r.right - 0.5 &&
          b.r.left < a.r.right - 0.5 &&
          a.r.top < b.r.bottom - 0.5 &&
          b.r.top < a.r.bottom - 0.5
        )
          hits.push([a.e.title, b.e.title]);
    const mids = all.map((x) => x.r.top + x.r.height / 2);
    return {
      out: all.filter((x) => x.r.right > frame.right + 0.5 || x.r.left < frame.left - 0.5).map((x) => x.e.title),
      hits,
      spread: Math.max(...mids) - Math.min(...mids),
      noTitle: ["[data-ws-in]", "[data-ws-out]", "[data-ws-keep]"].filter((css) => !bar.querySelector(css)?.title),
    };
  });
  t.same("ปุ่มในแถบล่างไม่ล้นขอบ", seen.out, []);
  t.same("ปุ่มในแถบล่างไม่ทับกัน", seen.hits, []);
  t.check("ปุ่มทั้งแถวอยู่บรรทัดเดียว", seen.spread < 12, seen.spread);
  t.same("ปุ่มฉากทุกปุ่มมีคำบอกตอนชี้", seen.noTitle, []);
  await t.shot(`หน้าตา-${t.width}${t.tone ? "-มืด" : ""}`);
}

async function failing(t) {
  await seek(t, 240);
  await t.page.keyboard.press("i");
  await seek(t, 300);
  await t.page.keyboard.press("o");
  await t.one(WS.keep).click();
  await t.sent("scene_add");
  t.check("จำไม่สำเร็จแล้วบอกเหตุผล", await t.until(() => document.body.innerText.includes("เขียนไฟล์ไม่ได้")));
  t.check("จุดที่ตั้งไว้ยังอยู่ให้ลองใหม่", await t.eva(() => !!window.__watch().range));
}

async function waiting(t) {
  const now = await t.able(WS.in);
  t.check("ตารางเฟรมยังไม่มา ปุ่มกดไม่ได้และบอกเหตุ", !now.on && now.why.length > 5, now);
}

/** เวลาต่อเฟรมตอนลากเมาส์บนเส้นเวลา มิลลิวินาที ตัวที่เก้าในสิบ */
const gapOf = (t, line) =>
  t.eva(
    async ([x, y, w]) => {
      const target = document.elementFromPoint(x + 10, y),
        gaps = [];
      let last = performance.now();
      for (let i = 0; i < 90; i++) {
        target.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: x + (w * i) / 90, clientY: y }));
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        gaps.push(now - last);
        last = now;
      }
      return gaps.sort((a, b) => a - b)[Math.floor(gaps.length * 0.9)];
    },
    [line.x, line.y + line.height / 2, line.width],
  );

/** เทียบกับตอนไม่มีฉากในหน้าเดียวกัน เครื่องที่กำลังทำงานหนักช้าทั้งสองแบบ */
async function crowd(t) {
  await calm(t);
  t.check("สามร้อยฉากขึ้นครบ", await t.until(() => document.querySelectorAll("[data-ws-bar]").length === 300));
  const line = await t.box(WS.line);
  // รอบแรกช้าเพราะโค้ดเพิ่งถูกแปล ไม่นับ
  await gapOf(t, line);
  const first = await gapOf(t, line);
  await t.eva(() => window.__scene.load([]));
  await t.until(() => !document.querySelector("[data-ws-bar]"));
  const none = await gapOf(t, line);
  // หน้าที่เพิ่งเปิดยังโหลดของอื่นอยู่ วัดก่อนและหลังตอนไม่มีฉาก เอารอบที่เร็วกว่า
  await t.eva(() => window.__scene.many(300));
  await t.until(() => document.querySelectorAll("[data-ws-bar]").length === 300);
  await t.drawn();
  const many = Math.min(first, await gapOf(t, line));
  t.check("สามร้อยฉากแล้วลากเมาส์บนเส้นเวลาไม่ช้ากว่าไม่มีฉาก", many <= Math.max(34, none * 1.35), { many, none, first });
}

const FAIL = { scene_add: "เขียนไฟล์ไม่ได้ ไดรฟ์เต็ม" };
const slowTable = () => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver = { ...window.__fxOver, vid_table: new AF("await new Promise(() => {});") };
};
const noMarks = () => localStorage.setItem("movieShelf.watchPrefs", JSON.stringify({ sceneMarks: false }));

/** จำฉากแล้วบอกท่าได้ตรงนั้น ไม่ต้องไปหน้าฉาก (BUGS ข้อ 1230) */
async function posing(t) {
  const keep = async (a, b) => {
    await seek(t, a);
    await t.one(WS.in).click();
    await seek(t, b);
    await t.one(WS.out).click();
    await t.one(WS.keep).click();
  };
  await keep(240, 480);
  await t.one("[data-ws-pose]").click();
  const menu = await t.box("[data-sp-menu]"),
    bar = await t.box(WS.toast);
  t.check("เมนูท่าอยู่ในจอ ไม่ทับแถบบอกผล", menu.y >= 0 && menu.y + menu.height <= bar.y + 1, { menu, bar });
  t.check("มีครบทุกท่า", (await t.count("[data-sp-menu] .sp-pose")) === 17);
  await t.shot(`เลือกท่า-${t.width}-${t.tone ?? "สว่าง"}`);
  await t.one('[data-sp-option="Lotus"]').click();
  t.same("บันทึกท่าลงฉากที่เพิ่งจำ", (await t.sent("scene_set")).change, { poses: ["Lotus"] });
  t.check("แถบบอกท่าที่เลือก", await t.until(() => /ท่า Lotus/.test(document.querySelector("[data-ws-toast]")?.innerText)));
  await t.shot(`เลือกท่าแล้ว-${t.width}-${t.tone ?? "สว่าง"}`);
  await t.one(WS.undo).click();
  t.check("เลิกทำแล้วฉากหาย", await t.until(() => !window.__scene.list().length));
}
async function noPose(t) {
  await seek(t, 240);
  await t.one(WS.in).click();
  await seek(t, 480);
  await t.one(WS.out).click();
  await t.one(WS.keep).click();
  await t.one(WS.toast).waitFor();
  t.same("หนังทั่วไปไม่มีปุ่มเลือกท่า", await t.count("[data-ws-pose]"), 0);
}

export const markScenes = [
  { name: "ตั้งจุดแล้วจำ", run: marking },
  { name: "คีย์ลัด", run: keys },
  { name: "ฉากยาว", run: longScene },
  { name: "แถบบนเส้นเวลา", sim: { scenes: kinds() }, run: bars },
  { name: "ปิดแถบ", sim: { scenes: kinds() }, before: noMarks, run: hidden },
  { name: "เมนูคลิกขวา", sim: { scenes: kinds() }, run: menu },
  { name: "เมนูยาว", many: 60, run: longMenu },
  { name: "เลือกท่า", sim: { adult: true }, run: posing },
  { name: "เลือกท่า 2K มืด", sim: { adult: true }, size: [2560, 1440], tone: "night", run: posing },
  { name: "หนังทั่วไปไม่มีท่า", run: noPose },
  { name: "จำไม่สำเร็จ", sim: { fails: FAIL }, run: failing },
  { name: "รอตารางเฟรม", before: slowTable, run: waiting },
  { name: "หน้าตา 1280", sim: { scenes: kinds() }, run: layout },
  { name: "หน้าตา 1280 มืด", tone: "night", sim: { scenes: kinds() }, run: layout },
  { name: "หน้าตา 2560", size: [2560, 1440], sim: { scenes: kinds() }, run: layout },
  { name: "หน้าตา 2560 มืด", tone: "night", size: [2560, 1440], sim: { scenes: kinds() }, run: layout },
  { name: "สามร้อยฉาก", many: 300, alone: true, run: crowd },
].map((s) => ({ open: "watch", ...s }));

// ฉากของ check-scene-page.mjs หน้าฉากแบบโปรแกรมตัดต่อ (BUGS ข้อ 1112 · ข้อตกลง 2.2 หัวข้อ 1 ถึง 4) · ส่วนเส้นเวลาอยู่ scenes-page-drag.mjs
import { readFileSync } from "node:fs";
import { SP, changed, pick } from "./page-kit.mjs";
import { another, crowd, dragging, nudging, panning, snapping, zooming } from "./scenes-page-drag.mjs";
import { kinds } from "./sim.mjs";

/** ปุ่มที่เปิดใช้แล้ว อ่านจากไฟล์จริง เปิดชั้นถัดไปแล้วตัวตรวจนี้ไม่ต้องแก้ */
const READY = Object.fromEntries(
  [...readFileSync("src/lib/scene/ready.ts", "utf8").matchAll(/(\w+): (true|false)/g)].map((m) => [
    m[1],
    m[2] === "true",
  ]),
);

async function whole(t) {
  const items = await t.list();
  t.same(
    "รายชื่อครบทุกฉาก เรียงตามเวลา",
    await t.eva(() => [...document.querySelectorAll("[data-sp-row]")].map((e) => e.dataset.spRow)),
    items.map((s) => s.id),
  );
  t.same("บล็อกบนเส้นทั้งเรื่องครบ", await t.eva(() => document.querySelectorAll("[data-sp-block]").length), items.length);
  // ชื่อเรื่องกับปุ่มอยู่บนแถบชื่อโปรแกรม แบบเดียวกับหน้าดูหนัง
  for (const word of ["ดาวเหนือ (2023)", "ดูหนังต่อ", "เปิดเรื่องอื่น"])
    t.check(`แถบบนมี ${word}`, await t.until((w) => document.body.innerText.includes(w), word));
  await t.one(SP.block("named")).click();
  t.check("กดบล็อกแล้วเลือกฉากนั้น", await t.until((css) => document.querySelector(css)?.value === "เปิดเรื่อง", SP.name));
  t.check(
    "โน้ตกับแท็กขึ้นครบ",
    (await t.one(SP.note).inputValue()) === "ภาพดาวสะท้อนน้ำ" && (await t.count(SP.tag("ทะเล"))) === 1,
  );
  for (const [id, name] of [
    ["anim", "ทำ GIF"],
    ["cut", "ตัดเป็นไฟล์"],
  ]) {
    const { on, why } = await t.able(`[data-sp-${id}]`);
    if (READY[id]) t.check(`ปุ่ม ${name} กดได้`, on, why);
    else t.check(`ปุ่ม ${name} ยังกดไม่ได้และบอกเหตุ`, !on && why.length > 5, { on, why });
  }
  // รวมไฟล์ต้องเลือกฉากก่อน จึงกดไม่ได้ตอนนี้ทั้งก่อนและหลังเปิดใช้
  const join = await t.able("[data-sp-join]");
  t.check("ปุ่ม รวมไฟล์ ยังไม่ได้เลือกฉาก กดไม่ได้และบอกเหตุ", !join.on && join.why.length > 5, join);
}

async function details(t) {
  await pick(t, "bare");
  t.same(
    "แก้ชื่อแล้วบันทึก",
    (
      await changed(t, async () => {
        await t.one(SP.name).fill("ฉากใหม่");
        await t.one(SP.name).press("Enter");
      })
    ).change.name,
    "ฉากใหม่",
  );
  t.same(
    "แก้โน้ตแล้วบันทึกตอนออกจากช่อง",
    (
      await changed(t, async () => {
        await t.one(SP.note).fill("บรรทัดหนึ่ง\nบรรทัดสอง");
        await t.one(SP.note).blur();
      })
    ).change.note,
    "บรรทัดหนึ่ง\nบรรทัดสอง",
  );
  t.same("กดหัวใจ", (await changed(t, () => t.one("[data-sp-like]").click())).change.liked, true);
  t.same(
    "เติมแท็ก",
    (
      await changed(t, async () => {
        await t.one("[data-sp-tag-add]").click();
        await t.page.keyboard.type("ทะเล");
        await t.page.keyboard.press("Enter");
      })
    ).change.tags,
    ["ทะเล"],
  );
  await t.page.keyboard.press("Escape");
  const cover = await changed(t, () => t.one("[data-sp-cover]").click());
  t.check("ใช้เฟรมที่ดูอยู่เป็นหน้าปก", typeof cover.change.coverAt === "number", cover);
  t.same("ให้โปรแกรมเลือกหน้าปกใหม่", (await changed(t, () => t.one("[data-sp-cover-auto]").click())).change.coverAt, null);
  const kept = (await t.list()).find((s) => s.id === "bare");
  t.same("ทุกช่องลงครบ", [kept.name, kept.note, kept.liked, kept.tags], ["ฉากใหม่", "บรรทัดหนึ่ง\nบรรทัดสอง", true, ["ทะเล"]]);
}

/** ปุ่มท่า การกระทำ และเสร็จ มีทุกคลัง (BUGS ข้อ 1458.1) */
async function grown(t) {
  await pick(t, "bare");
  const said = await t.text(SP.page);
  t.check("คลังผู้ใหญ่มีช่องท่า", said.includes("ท่า"));
  await t.shot("คลังผู้ใหญ่");
}

async function plain(t) {
  await pick(t, "bare");
  t.same(
    "คลังทั่วไปมีปุ่มท่าเหมือนกัน ยังไม่ได้ติดอะไร",
    [await t.count("[data-sp-pose-add]"), await t.count("[data-sp-pose]")],
    [1, 0],
  );
}

async function removing(t) {
  const before = (await t.list()).length;
  await pick(t, "over");
  await t.one("[data-sp-remove]").click();
  // ลบแค่รายการ มีเลิกทำ จึงไม่ต้องถาม · หน้าจอที่ถามก่อนก็ยอมรับ
  const ask = t.page.locator("[data-sp-remove-go]:visible");
  if (await ask.count()) await ask.click();
  t.same("ลบเฉพาะฉากที่เลือก", (await t.sent("scene_remove")).ids, ["over"]);
  await t.until((n) => document.querySelectorAll("[data-sp-row]").length === n, before - 1);
  await t.one("[data-sp-undo]").click();
  t.check(
    "เลิกทำแล้วฉากกลับมาครบ",
    await t.until(
      (n) => document.querySelectorAll("[data-sp-row]").length === n && window.__scene.list().length === n,
      before,
    ),
  );
}

async function empty(t) {
  const said = await t.text(SP.page);
  t.check("ไม่มีฉากเลย บอกวิธีจำฉาก", /จำฉาก/.test(said) && said.length > 30, said.slice(0, 200));
  await t.shot("ว่าง");
}

async function lost(t) {
  await t.until(() => document.querySelectorAll("[data-sp-row]").length > 0);
  t.check("หนังหาไม่เจอ ฉากยังอยู่ครบและบอกว่าหาหนังไม่เจอ", /หา.*ไม่เจอ/.test(await t.text(SP.page)));
  await t.shot("หนังหาย");
}

async function broken(t) {
  t.check(
    "อ่าน scenes.json ไม่ได้ บอกเหตุ ไม่ใช่บอกว่าว่าง",
    await t.until(() => document.body.innerText.includes("ไฟล์เสีย บรรทัดที่ 3")),
  );
  await t.shot("อ่านไม่ได้");
}

async function refused(t) {
  await pick(t, "bare");
  await t.one(SP.name).fill("ชื่อที่บันทึกไม่ลง");
  await t.one(SP.name).press("Enter");
  t.check("บันทึกไม่ลงแล้วบอกเหตุ", await t.until(() => document.body.innerText.includes("ไดรฟ์เต็ม")));
}

async function quiet(t) {
  await t.until(() => window.__scene.calls.some((c) => c.cmd === "scene_wave"));
  t.check(
    "หนังไม่มีเสียง หน้ายังใช้ได้ บอกว่าไม่มีเสียง",
    await t.until((css) => document.querySelector(css).innerText.includes("ไม่มีเสียง"), SP.page),
  );
  await t.shot("ไม่มีเสียง");
}

/** ภาพของแถบยังไม่มา เครื่องแน่นแล้วรอได้เป็นสิบวินาที สีดำดูเหมือนหนังดำ (BUGS ข้อ 1151) */
async function noStrip(t) {
  await pick(t, "long");
  const [cell, page] = await t.eva(() => {
    const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true }),
      strip = document.querySelector("[data-sp-strip]"),
      ground = strip.appendChild(document.createElement("i"));
    ground.style.background = "var(--win)";
    const seen = [strip.querySelector(".sp-cell"), ground].map((e) => {
      pen.fillStyle = getComputedStyle(e).backgroundColor;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
      return Math.round((r + g + b) / 3);
    });
    ground.remove();
    return seen;
  });
  const gap = Math.abs(cell - page);
  t.check("ช่องที่ภาพยังไม่มาเป็นสีจางของหน้า ไม่ใช่สีดำ", gap >= 6 && gap <= 60, { cell, page });
  await t.shot(`แถบภาพยังไม่มา${t.tone ? "-มืด" : ""}`);
}

/** อ่านเสียงยังไม่ถึงท้ายช่วง ได้เหตุการณ์แล้วต้องถามใหม่เอง */
async function halfWave(t) {
  await t.sent("scene_wave");
  const before = (await t.calls("scene_wave")).length;
  t.check(
    "เสียงมาครึ่งช่วงแล้วครบทีหลัง คลื่นเสียงถามใหม่เอง",
    await t.until((n) => window.__scene.calls.filter((c) => c.cmd === "scene_wave").length > n, before),
  );
}

async function layout(t) {
  await pick(t, "long");
  await t.page.mouse.move(5, 5);
  await t.drawn();
  const bad = await t.eva(() => {
    const page = document.querySelector("[data-scenepage]"),
      box = page.getBoundingClientRect(),
      out = [];
    for (const e of page.querySelectorAll("button, input, textarea, [data-sp-row]")) {
      const r = e.getBoundingClientRect();
      if (!r.width || e.closest("[data-sp-strip], [data-sp-over]")) continue;
      if (r.right > box.right + 1 || r.left < box.left - 1)
        out.push(e.title || e.textContent.slice(0, 20) || e.outerHTML.slice(0, 60));
    }
    return { out, wide: page.scrollWidth - page.clientWidth };
  });
  t.same("ไม่มีปุ่มหรือช่องเลยขอบหน้า", bad.out, []);
  t.check("ไม่มีแถบเลื่อนแนวนอน", bad.wide <= 1, bad.wide);
  await t.shot(`หน้าตา-${t.width}${t.tone ? "-มืด" : ""}`);
}

/** ชื่อเรื่อง แท็ก และภาพของคลังผู้ใหญ่มีคำนี้ ค้นทั้งเมนูได้ว่ามีอะไรหลุดมา */
const SECRET = "ลับเฉพาะ",
  film = (key, title, adult) => ({
    key,
    a: 240,
    b: 480,
    title,
    adult,
    path: `D:\\${adult ? "ผู้ใหญ่" : "หนัง"}\\${title}.mkv`,
    name: adult ? `${SECRET} ฉาก` : "",
  }),
  /** ไม่อยู่บนชั้นทั้งหมด แยกคลังจากที่จดไว้กับฉาก */
  mixed = [
    film("g1", `${SECRET} หนึ่ง`, true),
    film("p1", "Harbor Lights (2021)", false),
    film("g2", `${SECRET} สอง`, true),
  ];
/** เมนูเปิดเรื่องอื่นมีเฉพาะเรื่องของคลังเดียวกับเรื่องที่เปิดอยู่ (BUGS ข้อ 1145) */
async function others(t) {
  const menu = async () => {
      await t.one("[data-sp-other]").click();
      await t.until(() => document.querySelector("[data-sp-movie]"));
      await t.drawn();
      return t.eva(() =>
        [...document.querySelectorAll("[data-sp-movie]")].map((e) => e.innerText.split("\n")[0].trim()).sort(),
      );
    },
    open = async (title) => {
      await t.eva((path) => window.__watchOpen(path, null, 5000), film("", title, title.includes(SECRET)).path);
      await t.until((title) => document.querySelector("[data-sp-top]")?.innerText.includes(title), title);
    };
  await open("Harbor Lights (2021)");
  t.same("หนังทั่วไป เมนูมีเฉพาะหนังทั่วไป", await menu(), ["Harbor Lights (2021)", "ดาวเหนือ (2023)"]);
  t.check("หนังทั่วไป ไม่มีชื่อของคลังผู้ใหญ่ทั้งหน้า รวมคำตอนชี้", await t.eva((w) => !document.body.innerHTML.includes(w), SECRET));
  await t.shot("เมนูเปิดเรื่องอื่น");
  await t.page.keyboard.press("Escape");
  await open(`${SECRET} หนึ่ง`);
  t.same("เรื่องคลังผู้ใหญ่ เมนูมีเฉพาะคลังผู้ใหญ่", await menu(), [`${SECRET} สอง`, `${SECRET} หนึ่ง`]);
}

const all = { scenes: kinds() };

/** สีของชิ้นกลางที่ทุกหน้าใช้ ปุ่มแดง ตัวหนังสือแดง กับโครงจางตอนรอ (BUGS ข้อ 1125 1125.1) */
async function darkTone(t) {
  await t.eva(() =>
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div id="probe" style="position:fixed;left:0;top:0;z-index:99999;padding:16px;background:var(--win)">
        <div class="skel" style="width:300px;height:40px"></div><button class="btn btn-bad">ลบฉากนี้</button>
        <button class="btn btn-bad" id="calm">ลบ</button><b style="color:var(--bad-ink)">ข้อผิดพลาด</b> <span class="hl">คำที่เจอ</span></div>`,
    ),
  );
  await t.one("#probe .btn-bad").hover();
  await t.page.waitForTimeout(400);
  const seen = await t.eva(() => {
    const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const light = (color) => {
      pen.fillStyle = color;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((v) =>
        v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const gap = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    const of = (css) => getComputedStyle(document.querySelector(css));
    const [wave] = of("#probe .skel").backgroundImage.match(/(rgb|color)\([^)]*\)/);
    return {
      button: gap(of("#probe .btn-bad").color, of("#probe .btn-bad").backgroundColor),
      calm: gap(of("#calm").color, of("#calm").backgroundColor),
      words: gap(of("#probe b").color, of("#probe").backgroundColor),
      wave: gap(wave, of("#probe").backgroundColor),
      found: gap(of("#probe .hl").color, of("#probe .hl").backgroundColor),
      foundGround: gap(of("#probe .hl").backgroundColor, of("#probe").backgroundColor),
    };
  });
  t.check("โทนมืด ปุ่มแดงตอนชี้อ่านออก", seen.button >= 4.5, seen);
  t.check("โทนมืด ปุ่มแดงตอนยังไม่ชี้อ่านออก", seen.calm >= 4.5, seen);
  t.check("โทนมืด คำที่ค้นเจออ่านออกและพื้นเห็นชัด", seen.found >= 6 && seen.foundGround >= 1.15, seen);
  t.check("โทนมืด ตัวหนังสือสีแดงของทุกหน้าอ่านออก", seen.words >= 4.5, seen);
  t.check("โทนมืด โครงจางตอนรอเห็นชัดจากพื้น", seen.wave >= 1.12, seen);
  // สีที่ผสมกับขาวตรง ๆ ตัวแปลงโทนไม่แปลง ช่องค้นหาเคยเป็นสีขาวกลางแถบมืด (BUGS ข้อ 1130)
  await t.eva(() => document.getElementById("probe").remove());
  await t.one('[data-nav="shelf"]').click();
  await t.until(() => document.querySelector(".titlebar .search"));
  const box = await t.eva(() => {
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    probe.fillStyle = getComputedStyle(document.querySelector(".titlebar .search")).backgroundColor;
    probe.fillRect(0, 0, 1, 1);
    return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
  });
  t.check("โทนมืด ช่องค้นหาบนแถบชื่อเป็นสีมืด", Math.max(...box) < 110, box);
}

/** ยังไม่ได้เปิดหนังเรื่องไหน ฉากล่าสุดเป็นของคลังผู้ใหญ่ ต้องไม่ขึ้นจอเอง (BUGS ข้อ 1148) */
const newest = { ...film("g1", `${SECRET} หนึ่ง`, true), made: Date.UTC(2026, 11, 25) };
async function firstOpen(t) {
  await t.until(() => document.querySelector("[data-sp-row]"));
  t.check("เปิดฉากล่าสุดของคลังทั่วไป", (await t.text("[data-sp-top]")).includes("ดาวเหนือ"), await t.text("[data-sp-top]"));
  t.check("ไม่มีชื่อของคลังผู้ใหญ่ทั้งหน้า", await t.eva((w) => !document.body.innerHTML.includes(w), SECRET));
}
async function onlyGrown(t) {
  await t.drawn();
  const said = await t.text(SP.page);
  t.check("มีแต่ฉากของคลังผู้ใหญ่ เป็นหน้าว่าง บอกวิธีจำฉาก", /จำฉาก/.test(said) && !said.includes(SECRET), said.slice(0, 200));
  t.check("ไม่ได้เปิดหนังให้เอง", await t.eva(() => !window.__watch().movie));
}

export const pageScenes = [
  { name: "เปิดหน้าโดยไม่มีหนัง", sim: { scenes: [...kinds(), newest] }, run: firstOpen },
  { name: "เปิดหน้าโดยไม่มีหนัง มีแต่คลังผู้ใหญ่", sim: { scenes: mixed.filter((s) => s.adult) }, run: onlyGrown },
  { name: "หน้าและรายชื่อ", sim: all, run: whole },
  { name: "รายละเอียด", sim: all, run: details },
  { name: "ลากปลายฉาก", sim: all, run: dragging },
  { name: "ลูกศรขยับปลาย", sim: all, run: nudging },
  { name: "ซูม", sim: all, run: zooming },
  { name: "ดูดและ Alt", sim: all, run: snapping },
  { name: "จำเป็นฉากใหม่", sim: all, run: another },
  { name: "เลื่อนช่วงที่เห็น", sim: all, run: panning },
  { name: "คลังผู้ใหญ่", sim: { ...all, adult: true }, run: grown },
  { name: "คลังทั่วไป", sim: all, run: plain },
  { name: "เมนูเปิดเรื่องอื่น", sim: { scenes: [...kinds(), ...mixed] }, run: others },
  { name: "ลบและเลิกทำ", sim: all, run: removing },
  { name: "ว่าง", run: empty },
  { name: "หนังหาย", sim: { ...all, gone: true }, run: lost },
  { name: "อ่านไม่ได้", sim: { broken: "อ่าน scenes.json ไม่ได้ ไฟล์เสีย บรรทัดที่ 3" }, run: broken },
  { name: "บันทึกไม่ลง", sim: { ...all, fails: { scene_set: "เขียนไฟล์ไม่ได้ ไดรฟ์เต็ม" } }, run: refused },
  { name: "ไม่มีเสียง", sim: { ...all, silent: true }, run: quiet },
  { name: "เสียงมาครึ่ง", sim: { ...all, half: true }, run: halfWave },
  { name: "แถบภาพยังไม่มา", sim: { ...all, noStrip: true }, run: noStrip },
  { name: "แถบภาพยังไม่มา มืด", tone: "night", sim: { ...all, noStrip: true }, run: noStrip },
  { name: "หน้าตา 1280", sim: all, run: layout },
  { name: "หน้าตา 1280 มืด", tone: "night", sim: all, run: layout },
  { name: "หน้าตา 2560", size: [2560, 1440], sim: all, run: layout },
  { name: "หน้าตา 2560 มืด", tone: "night", size: [2560, 1440], sim: all, run: layout },
  { name: "สีโทนมืด", tone: "night", run: darkTone },
  { name: "ห้าร้อยฉาก", many: 500, alone: true, run: crowd },
].map((s) => ({ open: "page", ...s }));

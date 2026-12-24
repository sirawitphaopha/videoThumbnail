// ทุกมุมของหน้าผังไฟล์ ทุกธีมในหน้าจริงทั้งโทนสว่างและมืด แบบตามโปรแกรมกับทุกโทน ทุกขนาดหน้าต่าง และสถานะที่เจอไม่บ่อย
// พี่กันสั่ง "เขียนตัวเทสสหน้าให้ได้ทุกมุม มันจะได้เห็นข้อผิด" · ส่วนหนึ่งของ check-file-tree.mjs · SHOTS ได้แผ่นรวมภาพทุกธีม
import { readFileSync } from "fs";
import { join } from "path";
import { linesOn } from "./data.mjs";

/** รันในหน้า ดูหนึ่งธีม คืนรายการที่ผิด ว่างคือผ่าน */
function look() {
  const bad = [],
    cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  cv.canvas.width = cv.canvas.height = 1;
  const rgb = (...cs) => {
    cv.clearRect(0, 0, 1, 1);
    for (const c of cs) {
      cv.fillStyle = c;
      cv.fillRect(0, 0, 1, 1);
    }
    return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const lum = (c) => {
    const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const css = (e, k) => getComputedStyle(e)[k];
  for (const pane of [...document.querySelectorAll("[data-tree-pane]")].filter((e) => e.offsetWidth)) {
    const f = pane.querySelector(".ftree"),
      l = pane.querySelector("[data-tree-list]"),
      fr = f.getBoundingClientRect(),
      lr = l.getBoundingClientRect(),
      foot = f.querySelector(".ft-foot")?.getBoundingClientRect();
    if (fr.bottom > innerHeight) bad.push(`กรอบเลยขอบล่าง ${Math.round(fr.bottom - innerHeight)}`);
    if (foot ? foot.bottom > fr.bottom + 1 || lr.bottom > foot.top + 1 : lr.bottom > fr.bottom + 1)
      bad.push("รายการทับแถบล่าง");
    if (l.scrollWidth > l.clientWidth + 1) bad.push("รายการล้นข้าง");
    for (const r of l.querySelectorAll(".ft-row")) {
      const b = r.getBoundingClientRect();
      if (b.bottom < lr.top || b.top > lr.bottom) continue;
      const base = rgb(css(f, "backgroundColor"), css(r, "backgroundColor")),
        name = r.querySelector(".ft-dir, .ft-file"),
        kids = [...r.children].filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect());
      if (kids.some((a, i) => i && kids[i - 1].right > a.left + 1)) bad.push(`ช่องทับกัน ${r.dataset.treeRow}`);
      if (name.scrollWidth > name.clientWidth + 1 && name.offsetWidth < 90) bad.push(`ชื่อหด ${r.dataset.treeRow}`);
      for (const [e, need] of [
        [name, 4.5],
        [r.querySelector(".ft-desc"), 3.5],
        [r.lastElementChild, 3.5],
      ]) {
        const x = ratio(rgb(css(e, "color")), base);
        if (x < need) bad.push(`จาง ${e.className} ${x.toFixed(1)}`);
      }
      const icon = r.querySelector(".ft-name > svg:not(.ft-chev)");
      if (icon && ratio(rgb(css(icon, "stroke")), base) < 1.7) bad.push(`ไอคอนจม ${r.dataset.treeRow}`);
    }
  }
  return [...new Set(bad)].slice(0, 4);
}

const OPEN = { a: ["src", "src/lib"], b: ["src-tauri", "src-tauri/src", "src-tauri/src/grab"] };
const pickTheme = async (p, name) => {
  await p.click("[data-tree-themepick] .dd");
  await p
    .locator("[role=option]", { hasText: new RegExp(`^${name.replace(/[.()]/g, "\\$&")}`) })
    .first()
    .click();
  await p.mouse.move(2, 2);
  await p.waitForTimeout(120);
};

/** ทุกธีมในหน้าจริง ที่โทนหนึ่ง ขนาดหนึ่ง */
async function everyTheme({ open, check, shots, browser, themes }, tone, w, h) {
  const p = await open(w, h, { saved: { open: OPEN, sort: "born" }, tone }),
    bad = [],
    shots64 = [];
  for (const t of themes) {
    await pickTheme(p, t.name);
    // เลือกแถวไฟล์ให้มีแถวที่เลือก แล้วเก็บผล
    const why = await p.evaluate(look);
    if (why.length) bad.push(`${t.name} ${why.join(", ")}`);
    if (shots) shots64.push([t.name, (await p.locator("[data-tree-pane=a]").screenshot()).toString("base64")]);
  }
  check(`ทุกธีมที่จอ ${w} โทน ${tone} อ่านออก ไม่ล้น ไม่ทับ ไม่เลยขอบ`, !bad.length, bad.join(" | "));
  if (shots) {
    const s = await browser.newPage({ viewport: { width: 1900, height: 1000 } });
    await s.setContent(
      `<body style="margin:8px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px;font:13px sans-serif">${shots64.map(([n, d]) => `<div>${n}<img src="data:image/png;base64,${d}" style="width:100%;display:block"></div>`).join("")}`,
    );
    await s.waitForTimeout(400);
    await s.screenshot({ path: join(shots, `file-tree-แผ่นธีม-${tone}-${w}.png`), fullPage: true });
    await s.close();
  }
  await p.context().close();
}

/** แบบตามโปรแกรมต้องเข้ากับทุกโทน ธีมอื่นต้องไม่เปลี่ยนตามโทน */
async function everyTone({ open, check, ROOT, shot, themes }) {
  const tones = [...readFileSync(join(ROOT, "src/lib/tones/list.ts"), "utf8").matchAll(/^ {2}id: "(\w+)"/gm)].map(
    (m) => m[1],
  );
  const p = await open(1280, 800, { saved: { open: OPEN } }),
    bad = [];
  const bg = () => p.evaluate(() => getComputedStyle(document.querySelector(".ftree")).backgroundColor);
  const seen = new Set();
  for (const t of tones) {
    await p.evaluate((x) => window.__applyTone(x), t);
    await p.waitForTimeout(150);
    seen.add(await bg());
    const why = await p.evaluate(look);
    if (why.length) bad.push(`${t} ${why.join(", ")}`);
  }
  check(
    `แบบตามโปรแกรมอ่านออกทั้ง ${tones.length} โทน และพื้นเปลี่ยนตามโทน`,
    !bad.length && seen.size > 1 && tones.length >= 7,
    bad.join(" | ") || [...seen],
  );
  await pickTheme(p, "Dracula");
  const fixed = new Set();
  for (const t of tones) {
    await p.evaluate((x) => window.__applyTone(x), t);
    await p.waitForTimeout(80);
    fixed.add(await bg());
  }
  check("ธีมของโปรแกรมอื่นสีคงที่ทุกโทน", fixed.size === 1 && [...fixed][0] === "rgb(40, 42, 54)", [...fixed]);
  // สีของทุกชิ้นในกรอบ เทียบโทนสว่างกับโทนมืด กล่องบวกลบกับแถบล่างเคยเปลี่ยนตามโทน
  const paint = {};
  for (const t of ["night", "quartz"]) {
    await p.evaluate((x) => window.__applyTone(x), t);
    for (const { id, name } of themes.filter((x) => x.id !== "app")) {
      await pickTheme(p, name);
      const c = await p.evaluate(() =>
        [...document.querySelectorAll("[data-tree-pane=a] .ftree, [data-tree-pane=a] .ftree *")].map((e) => {
          const s = getComputedStyle(e);
          return `${e.className.baseVal ?? e.className} ${s.color} ${s.backgroundColor} ${s.stroke} ${s.borderTopColor}`;
        }),
      );
      const was = paint[id];
      if (was) paint[id] = c.filter((x, i) => x !== was[i]).slice(0, 2);
      else paint[id] = c;
    }
  }
  const moved = Object.entries(paint).filter(([, d]) => d.length);
  check("21 ธีมสีเท่ากันทุกชิ้นในโทนสว่างกับโทนมืด", !moved.length, moved.slice(0, 4));
  await pickTheme(p, "Dracula");
  await shot(p, "light-dracula");
  await p.context().close();
}

/** ทุกขนาดหน้าต่าง ตั้งแต่เล็กสุดที่โปรแกรมยอม ปรับขนาดไปมาในหน้าเดียวกัน */
async function everySize({ open, check, shot }) {
  const p = await open(1024, 640, { saved: { open: OPEN } }),
    bad = [];
  for (const [w, h] of [
    [1024, 640],
    [1100, 700],
    [1280, 800],
    [1440, 900],
    [1720, 900],
    [1920, 1032],
    [2544, 1383],
    [1024, 640],
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(250);
    const r = await p.evaluate(() => {
      const box = (e) => e.getBoundingClientRect(),
        items = [...document.querySelectorAll(".tree-bar > *, .tree-time > *, .tree-tools > *")].filter(
          (e) => e.offsetWidth && !e.closest("[data-tree-pane=b]"),
        ),
        over = items.filter((e) => box(e).right > box(document.querySelector("[data-tree-view]")).right + 1).length,
        hit = items.some((a, i) =>
          items
            .slice(i + 1)
            .some(
              (c) =>
                box(a).left < box(c).right - 1 &&
                box(c).left < box(a).right - 1 &&
                box(a).top < box(c).bottom - 1 &&
                box(c).top < box(a).bottom - 1,
            ),
        ),
        list = document.querySelector("[data-tree-pane=a] [data-tree-list]"),
        rows = [...list.querySelectorAll(".ft-row")].map(box),
        slide = document.querySelector(".tree-time .range").offsetWidth;
      return {
        over,
        hit,
        แถบเวลา: slide,
        แถว: Math.floor(list.clientHeight / 25),
        เต็ม: rows.some((x) => x.bottom >= box(list).bottom - 1),
        ข้าง: document.documentElement.scrollWidth > innerWidth,
      };
    });
    const why = await p.evaluate(look);
    if (r.over || r.hit || r.ข้าง || r.แถว < 9 || r.แถบเวลา < 200 || !r.เต็ม || why.length)
      bad.push(`${w}×${h} ${JSON.stringify(r)} ${why.join(", ")}`);
    if (w === 1024) await shot(p, "1024");
    // คำอธิบายข้างหัวข้อ เห็นเต็มประโยคหรือไม่ขึ้นเลย ทั้งสามหน้า
    const d = await p.$eval("[data-lines-desc]", (e) => e.scrollWidth - e.clientWidth);
    if (d > 0) bad.push(`${w} คำอธิบายข้างหัวข้อขาด ${d} px`);
  }
  await p.setViewportSize({ width: 1271, height: 800 });
  for (const name of ["บรรทัด", "ไฟล์", "ผังไฟล์"]) {
    await p.locator("[data-lines-side] button", { hasText: new RegExp(`^${name}$`) }).click();
    await p.waitForTimeout(300);
    const d = await p.$eval("[data-lines-desc]", (e) => (e.offsetWidth ? e.scrollWidth - e.clientWidth : 1));
    if (d > 0) bad.push(`1271 หน้า${name} คำอธิบายข้างหัวข้อขาด ${d} px`);
  }
  check("ปรับหน้าต่างแปดขนาด ตั้งแต่ 1024 × 640 ไม่มีอะไรล้น ทับ หรือเหลือช่องว่าง", !bad.length, bad.join(" | "));
  await p.context().close();
}

/** สถานะที่เจอไม่บ่อย ไฟล์ที่ไม่มีแล้ว ไฟล์ยังไม่ commit รูป ชุดไอคอนเดิม กล่อง ⓘ และช่องเลือก */
async function everyState({ open, check, json, shot }) {
  const p = await open(1280, 800, { saved: { open: OPEN } });
  const find = async (q) => {
    await p.locator(".tree-bar .search input").fill(q);
    await p.waitForTimeout(250);
  };
  const info = async (path) => {
    await p.click(`[data-tree-pane=a] [data-tree-row='${path}']`);
    await p.waitForSelector("[data-tree-info]");
    const t = await p.locator("[data-tree-info]").innerText();
    await p.keyboard.press("Escape");
    await p.waitForTimeout(150);
    return t;
  };
  // ย้อนไปวันที่ไฟล์เก่ายังอยู่
  const old = json.files.find((f) => f.length === 3 && linesOn(f[2], 2) > 50 && f[0].endsWith(".tsx"));
  await p.locator(".tree-time .range").focus();
  await p.keyboard.press("Home");
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowRight");
  await find(old[0]);
  const desc = await p.locator(`[data-tree-pane=a] [data-tree-row='${old[0]}'] .ft-desc`).textContent();
  const gone = await info(old[0]);
  check(
    "ย้อนเวลาเจอไฟล์ที่ไม่มีแล้ว บอกว่าหายไปเมื่อไหร่ รายละเอียดไม่ขึ้นว่ายังไม่ commit",
    desc.includes("ไม่มีแล้ว") && gone.includes("ก่อนหายไป") && !gone.includes("ยังไม่ได้ commit"),
    { desc, gone },
  );
  await p.locator(".tree-time .range").focus();
  await p.keyboard.press("End");
  const pic = json.files.find((f) => f[0].endsWith("icon.png"));
  await find(pic[0]);
  const img = await info(pic[0]);
  check("ไฟล์รูปไม่มีจำนวนบรรทัด บอกแค่ขนาด", /ขนาด\s+[\d,]+ KB/.test(img) && !img.includes("0 บรรทัด"), img);
  const fresh = json.files.find((f) => f.length > 3 && f[6] === -1 && f[4]);
  if (fresh) {
    await find(fresh[0]);
    check("ไฟล์ที่ยังไม่ commit บอกว่ายังไม่ commit", (await info(fresh[0])).includes("ยังไม่ได้ commit"));
  }
  // ข้อความทุกตัวในรายละเอียดของไฟล์ที่หัวไฟล์ยาวที่สุดต้องอยู่ในหน้าต่าง
  const long = json.files.filter((f) => f.length > 3).sort((a, b) => b[4].length - a[4].length)[0];
  await find(long[0]);
  await p.click(`[data-tree-pane=a] [data-tree-row='${long[0]}']`);
  await p.waitForSelector("[data-tree-info]");
  const fit = await p.evaluate(() => {
    const d = document.querySelector("[data-tree-info]").closest("[role=dialog]"),
      r = d.getBoundingClientRect(),
      half = [...d.querySelectorAll(".tree-commit, .tree-lead, dd, p")].filter(
        (e) =>
          e.scrollWidth > e.clientWidth + 1 ||
          (getComputedStyle(e).overflow === "hidden" && e.scrollHeight > e.clientHeight + 1),
      );
    return { ในจอ: r.top >= 0 && r.bottom <= innerHeight, ล้น: half.map((e) => e.className || e.tagName) };
  });
  check("รายละเอียดของไฟล์ที่คำอธิบายยาวที่สุด อยู่ในจอ ไม่มีข้อความโดนตัด", fit.ในจอ && !fit.ล้น.length, fit);
  await p.keyboard.press("Escape");
  await find("");
  // กล่อง ⓘ ทุกปุ่มของหน้านี้ กับช่องเลือกธีม ต้องกางอยู่ในจอ
  const tips = p.locator("[data-tree-view] [data-info]"),
    out = [];
  const n = await tips.count();
  for (let i = 0; i < n; i++) {
    if (!(await tips.nth(i).isVisible())) continue;
    await tips.nth(i).click();
    await p.waitForTimeout(150);
    const b = await p.evaluate(() => {
      const t = [...document.querySelectorAll(".infotip")].find((e) => e.offsetWidth);
      const r = t?.getBoundingClientRect();
      return r
        ? [r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, t.textContent.slice(0, 30)]
        : null;
    });
    if (!b?.[0]) out.push(b?.[1] ?? `ปุ่มที่ ${i + 1} ไม่ขึ้นกล่อง`);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(80);
  }
  check(`กล่อง ⓘ ทุกปุ่มของหน้านี้กางอยู่ในจอ`, n >= 3 && !out.length, [n, out]);
  await p.click("[data-tree-themepick] .dd");
  await p.waitForTimeout(200);
  const menu = await p.evaluate(() => {
    const r = document.querySelector("[role=listbox]").getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
  });
  await shot(p, "menu");
  await p.keyboard.press("Escape");
  check("ช่องเลือกธีมกางอยู่ในจอที่ 1280", menu);
  // เล่นค้างไว้แล้วออกจากหน้า กลับมาต้องไม่พัง
  await p.click("[data-tree-play]");
  await p.waitForTimeout(500);
  await p.click("[data-setnav=thanks]");
  await p.waitForTimeout(500);
  await p.click("[data-setnav=lines]");
  await p.waitForTimeout(700);
  check("กดเล่นค้างไว้แล้วสลับหัวข้อ กลับมาผังยังอยู่", (await p.locator("[data-tree-pane=a] .ft-row").count()) > 3);
  await p.context().close();
  // ไอคอนชุดเดิมของโปรแกรม
  const c = await open(1280, 800, { saved: { open: OPEN }, icons: "classic" });
  const why = await c.evaluate(look),
    icons = await c.locator("[data-tree-pane=a] .ft-name > svg:not(.ft-chev)").count();
  check("เลือกไอคอนชุดเดิมไว้ ผังยังมีไอคอนครบ", icons > 10 && !why.length, [icons, why]);
  await shot(c, "classic");
  await c.context().close();
}

export async function angleChecks(ctx) {
  // รายชื่อธีมอ่านจากหน้าเลือกธีม
  const m = await ctx.browser.newPage();
  await m.goto(`${ctx.BASE}file-tree-themes.html`);
  await m.waitForSelector("[data-mock-theme=crt]", { timeout: 60000 });
  const themes = await m.$$eval("[data-mock-theme]", (l) =>
    l.map((e) => ({ id: e.dataset.mockTheme, name: e.querySelector("h2").textContent.replace(/^\d+\s*/, "") })),
  );
  await m.close();
  const c = { ...ctx, themes };
  await Promise.all([
    everyTheme(c, "quartz", 1280, 800).then(() => everyTheme(c, "night", 1280, 800)),
    everyTheme(c, "quartz", 1920, 1032).then(() => everyTheme(c, "night", 1024, 640)),
    everyTone(c).then(() => everySize(c)),
    everyState(c),
  ]);
}

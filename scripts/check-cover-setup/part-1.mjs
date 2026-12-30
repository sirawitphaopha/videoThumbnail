// part-1 · ส่วนหนึ่งของ check-cover-setup.mjs บรรทัด 1 ถึง 321 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ① จัดวางทั้งสองขนาดจอ · ② ลากขอบบนภาพ เก็บกรอบเอง ยืนยัน · ⑤ รูปที่หมุนไว้ ครอปต่อแล้วการหมุนไม่หาย · ⑥ หน้าครอปละเอียด รูปแนวตั้งใช้หน้าต่างขนาดเดียวกับรูปแนวนอน เห็นทั้งรูป (BUGS ข้อ 742.1)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = await import("playwright");
const { serveCovers } = await import("../lib/real-covers.mjs");
const URL = "http://localhost:1420/docs/mockups/theme-live-app.html",
  A = "/src/assets/thanks/";
let pass = 0,
  fail = 0;
const check = (name, ok, got) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const cand = (id, site, file, w, h) => ({
  id,
  sites: [site],
  urls: [`https://x/${file}`],
  path: A + file,
  bytes: 200000,
  w,
  h,
  ext: "jpg",
  watermark: "",
});
const REC = {
  code: "ABC-101",
  movieId: "j0",
  movieIds: ["j0"],
  digital: A + "cover-small.png",
  dvd: null,
  chosen: "cand:big",
  x: 0.525641,
  w: 0.474359,
  method: "spine",
  confident: false,
  squeezed: false,
  confirmed: false,
  linked: false,
  nowPrinting: false,
  retryAfter: 0,
  between: null,
  existing: null,
  existingPath: null,
  watermark: "",
  geo: null,
  note: "",
  at: 1,
  picked: false,
  cands: [
    cand("small", "FANZA", "cover-small.png", 800, 538),
    cand("big", "FANZA รูปใหญ่", "cover-big.png", 2184, 1468),
    ...["c", "d", "e", "f", "g"].map((k) => cand(k, "JavDB " + k, "cover-small.png", 800, 538)),
  ],
};

const b = await chromium.launch();
async function open(vw, vh, rec = REC) {
  const p = await b.newPage({ viewport: { width: vw, height: vh } });
  p.setDefaultTimeout(8000);
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await serveCovers(p, {
    "cover-small.png": { w: 800, h: 538 },
    "cover-big.png": { w: 2184, h: 1468 },
    "cover-tall.png": { w: 800, h: 1200, part: "front" },
  });
  await p.addInitScript((r0) => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver ??= {};
    window.__fxOverBase = new Proxy(
      {},
      {
        get: (_, c) => (x) => {
          const o = window.__fxOver;
          window.__fxOver = undefined;
          const r = window.__TAURI_INTERNALS__.invoke(c, x);
          window.__fxOver = o;
          return r;
        },
      },
    );
    window.__rec = r0;
    window.__upd = [];
    window.__link = 0;
    const o = window.__fxOver;
    o.jav_meta_list = new AF("a", "return [];");
    o.jav_local_covers = new AF("a", "return {};");
    o.jav_cover_list = new AF("a", "return [structuredClone(window.__rec)];");
    // ตัวช่วยหาสัน ปกติมีสัน · บอกว่าไม่มีสัน ได้หน้านักแสดงกับกรอบปกตั้ง (BUGS ข้อ 787.2)
    o.jav_jacket_help = new AF(
      "a",
      "window.__help = a; const none = a.hasSpine === false; return { kind: none ? 'noSpine' : 'spine', level: none ? 'medium' : 'high', sure: none ? 0 : 98.6, spineX: 0.475, frontX: 0.526, frontW: 0.474, score: 9.1, noSpine: -8, density: 0.12, faceX: none ? 0.2 : null, posterW: 0.474 };",
    );
    o.jav_parse_code = new AF("a", "return { code: 'ABC-101', confidence: 'exact', tags: [] };");
    o.jav_parse_codes = new AF(
      "a",
      "return a.filenames.map(() => ({ code: 'ABC-101', confidence: 'exact', tags: [] }));",
    );
    o.jav_cover_update = new AF(
      "a",
      "a = { code: a.code, ...a.patch }; window.__upd.push(structuredClone(a)); const r = window.__rec; if (a.chosen) r.chosen = a.chosen; if (a.geo) { r.geo = a.geo; r.x = a.geo.x; r.w = a.geo.w; } else if (a.x != null) { r.geo = null; r.x = a.x; r.w = a.w; } if (a.confirmed) r.confirmed = true; return structuredClone(r);",
    );
    o.jav_cover_link = new AF(
      "a",
      "window.__link++; window.__rec.linked = true; return structuredClone(window.__rec);",
    );
    o.get_library = new AF(
      "a",
      "const r = await window.__fxOverBase.get_library(a), m = { ...structuredClone(r.movies[0]), id: 'j0', name: 'ABC-101 ตัวอย่าง', ext: 'mp4', path: 'D:\\\\AV\\\\ABC-101.mp4', root: 'D:\\\\AV', missing: false }; return { ...r, movies: [...r.movies, m], folders: [...r.folders, { path: 'D:\\\\AV', ok: true, count: 1, error: null }] };",
    );
    o.get_settings = new AF(
      "a",
      "const r = await window.__fxOverBase.get_settings(a); Object.assign(r.settings, { adultFolders: ['D:\\\\AV'], viewMode: 'grid', javOnlineEnabled: true }); return r;",
    );
  }, structuredClone(rec));
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1000);
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((y) => y.querySelector(".navtxt")?.textContent.trim() === "คลังหนังผู้ใหญ่")
      .click(),
  );
  await p.waitForSelector("[data-jav-bar]");
  await p.waitForTimeout(500);
  await p.evaluate(() =>
    [...document.querySelectorAll("button")]
      .find((y) => y.offsetParent && y.textContent.trim().startsWith("ดึงข้อมูลจากรหัส"))
      .click(),
  );
  await p.waitForSelector('[data-jav-cover-set]:not([aria-disabled="true"])');
  await p.click("[data-jav-cover-set]");
  await p.waitForSelector("[data-cset] [data-pxc-canvas]");
  await p.waitForTimeout(500);
  return { p, errs };
}
const stat = (p) => p.evaluate(() => document.querySelector("[data-cset] [data-pxc-stat]").textContent);
const val = (p) => p.evaluate(() => Number(document.querySelector("[data-cset] [data-pxc-val]").textContent));
const upd = (p) => p.evaluate(() => ({ n: window.__upd.length, last: window.__upd.at(-1), link: window.__link }));
/** กลางขอบซ้ายของกรอบบนจอ คิดจากภาพที่พอดีพื้นที่ */
const edgeAt = (p, left) =>
  p.evaluate((l) => {
    const r = document.querySelector("[data-pxc-canvas]").getBoundingClientRect(),
      s = Math.min((r.width - 20) / 2184, (r.height - 52) / 1468);
    return { x: r.left + (r.width - 2184 * s) / 2 + l * s, y: r.top + r.height / 2, s };
  }, left);

// ---- ① จัดวางทั้งสองขนาดจอ
for (const [w, h] of [
  [1280, 800],
  [1920, 1160],
  [2544, 1383],
]) {
  const { p, errs } = await open(w, h);
  const m = await p.evaluate(() => {
    const r = (s) => {
      const q = document.querySelector(s).getBoundingClientRect();
      return { l: q.left, t: q.top, w: q.width, h: q.height, b: q.bottom, r: q.right };
    };
    const d = document.querySelector("[data-cset]").closest(".dlg"),
      list = document.querySelector("[data-cset] .jcov-cand-list");
    return {
      dlg: (() => {
        const q = d.getBoundingClientRect();
        return { b: q.bottom, r: q.right };
      })(),
      scroll: [...d.querySelectorAll("*")]
        .filter(
          (e) => e !== list && e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY),
        )
        .map((e) => e.className),
      view: r("[data-cset] .pxc-viewer"),
      side: r("[data-cset] .pxc-side"),
      prev: r("[data-cset] .pxc-prev"),
      cands: r("[data-cset] [data-jcov-cands]"),
      tops: new Set([...list.children].map((e) => Math.round(e.getBoundingClientRect().top))).size,
      title: d.querySelector("h4").textContent,
      codes: (d.textContent.match(/ABC-101/g) ?? []).length,
    };
  });
  check(
    `จอ ${w} ภาพใหญ่สูงพอใช้งาน ปกที่จะได้สูงไม่ต่ำกว่า 200 ทุกอย่างอยู่ในหน้าต่าง ไม่มีแถบเลื่อนตั้ง`,
    m.view.h >= 280 &&
      m.prev.h >= 200 &&
      m.prev.h <= 460 &&
      m.side.b <= m.dlg.b &&
      m.cands.b <= m.dlg.b &&
      m.scroll.length === 0,
    m,
  );
  check(`จอ ${w} ปกจากทุกเว็บอยู่ใต้ภาพใหญ่ แถวเดียว`, m.cands.t >= m.view.b && m.tops === 1, m);
  // จอสูง ขอบล่างตัวอย่างตรงกับขอบล่างภาพใหญ่ · จอเตี้ย แผงขวายาวลงไปข้างปกจากทุกเว็บ ตัวอย่างไม่เหลือแถบบาง (ข้อ 741.1)
  if (h >= 1150)
    check(
      `จอ ${w} ขอบล่างตัวอย่างตรงกับขอบล่างภาพใหญ่ ปกจากทุกเว็บกว้างเต็มหน้าต่าง`,
      Math.abs(m.prev.b - m.view.b) <= 1 && m.cands.r >= m.side.r - 1,
      { ล่างตัวอย่าง: m.prev.b, ล่างภาพใหญ่: m.view.b, cands: m.cands, side: m.side },
    );
  else check(`จอ ${w} แผงขวายาวเลยลงมาข้างปกจากทุกเว็บ`, m.side.b > m.cands.t + 100 && m.cands.r <= m.side.l, m);
  check(`จอ ${w} รหัสขึ้นที่หัวหน้าต่างที่เดียว พร้อมป้ายวิธีครอป`, m.codes === 1 && m.title.includes("ครอปตามสันกล่อง ไม่มั่นใจ"), {
    codes: m.codes,
    title: m.title,
  });
  check(`จอ ${w} ไม่มีข้อผิดพลาดในหน้า`, errs.length === 0, errs);
  await p.close();
}

// ---- ② ลากขอบบนภาพ เก็บกรอบเอง ยืนยัน
{
  const { p } = await open(1600, 1000);
  check(
    "เปิดมากรอบตรงกับที่เก็บไว้ ยังไม่ส่งอะไรไปเก็บ",
    (await stat(p)).startsWith("กว้าง 1036 × สูง 1468") && (await upd(p)).n === 0,
    [await stat(p), await upd(p)],
  );
  const e = await edgeAt(p, 1148);
  await p.mouse.move(e.x, e.y);
  await p.mouse.down();
  await p.mouse.move(e.x - 50 * e.s, e.y, { steps: 6 });
  await p.mouse.up();
  const v = await val(p);
  check("ลากขอบซ้ายบนภาพไปซ้าย 50 จุด กรอบตามทันที", Math.abs(v - 1098) <= 2, v);
  await p.waitForTimeout(900);
  const u = await upd(p);
  check(
    "หยุดขยับแล้วเก็บกรอบให้เองครั้งเดียว ยังไม่ยืนยันไม่จับคู่",
    u.n === 1 && Math.abs(u.last.x * 2184 - v) < 0.6 && !u.last.confirmed && u.link === 0,
    u,
  );
  check("เก็บแล้วกรอบบนจอไม่เด้งกลับ", (await val(p)) === v, await val(p));
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Shift+ArrowRight");
  check("ลูกศรขยับ 1 จุด Shift 5 จุด", (await val(p)) === v + 6, await val(p));
  await p.locator(".cset-acts button", { hasText: "ยืนยันและจับคู่" }).click();
  await p.waitForTimeout(900);
  const c = await upd(p);
  check(
    "ยืนยันทันทีหลังขยับ ใช้กรอบล่าสุดบนจอ แล้วจับคู่",
    c.link === 1 && c.last.confirmed === true && Math.abs(c.last.x * 2184 - (v + 6)) < 0.6,
    c,
  );
  check(
    "หัวหน้าต่างขึ้นป้ายจับคู่แล้ว",
    (await p.locator(".cset-head").textContent()).includes("จับคู่แล้ว"),
    await p.locator(".cset-head").textContent(),
  );
  // ---- ③ ปกใบอื่น
  await p.click('[data-jcov-cand="small"] [data-jcov-cand-use]');
  await p.waitForTimeout(900);
  const s = await stat(p);
  check("กดใช้ปกใบเล็ก ภาพใหญ่เปลี่ยนตาม ขนาดเป็นจุดของใบนั้น", s.includes("สูง 538"), s);
  // ---- ④ มีหน้าต่างทับ ลูกศรไม่ขยับกรอบข้างหลัง
  const before = await val(p);
  await p.click("[data-jcov-cands-compare]");
  await p.waitForTimeout(500);
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowRight");
  check("หน้าต่างเทียบรูปเปิดทับอยู่ ลูกศรไม่ขยับกรอบข้างหลัง", (await val(p)) === before, [before, await val(p)]);
  await p.close();
}

// ---- ⑤ รูปที่หมุนไว้ ครอปต่อแล้วการหมุนไม่หาย
{
  const { p } = await open(1600, 1000, {
    ...REC,
    geo: { rotate: 90, flip: false, mode: "free", x: 0.1, y: 0.2, w: 0.5, h: 0.6, pad: "#f6dbe5", tilt: 0, aspect: "" },
    x: 0.1,
    w: 0.5,
  });
  check("รูปที่หมุน 90 องศา กรอบนับบนรูปที่หมุนแล้ว", (await stat(p)).startsWith("กว้าง 734 × สูง 1310"), await stat(p));
  await p.click('[data-cset] [data-pxc-nudge="10"]');
  await p.waitForTimeout(900);
  const g = (await upd(p)).last?.geo;
  check("ขยับกรอบแล้วเก็บ การหมุนยังอยู่", g?.rotate === 90 && Math.abs(g.y - 0.2) < 0.001 && g.x > 0.1, g);
  await p.close();
}

// ---- ⑥ หน้าครอปละเอียด รูปแนวตั้งใช้หน้าต่างขนาดเดียวกับรูปแนวนอน เห็นทั้งรูป (BUGS ข้อ 742.1)
{
  const one = async (file, w, h) => {
    const { p } = await open(2544, 1383, { ...REC, cands: [cand("big", "FANZA", file, w, h)], x: 0, w: 1 });
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(300);
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
        .click(),
    );
    await p.click("[data-setnav=adultCovers]");
    await p.locator("[data-jcov] button", { hasText: "ครอปละเอียด" }).first().click();
    await p.waitForSelector("[data-pxc-canvas]");
    await p.waitForTimeout(700);
    const r = await p.evaluate(() => {
      const q = (e) => {
          const x = e.getBoundingClientRect();
          return [Math.round(x.width), Math.round(x.height)];
        },
        c = document.querySelector("[data-pxc-canvas]");
      return {
        win: q(c.closest(".dlg")),
        stage: q(c),
        zoom: Number(document.querySelector("[data-pxc-hud]").textContent.match(/[\d.]+/)[0]),
      };
    });
    await p.close();
    return r;
  };
  const wide = await one("cover-big.png", 2184, 1468),
    tall = await one("cover-tall.png", 800, 1200);
  check(
    "รูปแนวตั้งเปิดหน้าต่างขนาดเดียวกับรูปแนวนอน",
    Math.abs(tall.win[0] - wide.win[0]) <= 4 && Math.abs(tall.win[1] - wide.win[1]) <= 4 && wide.win[0] > 1900,
    { ตั้ง: tall, นอน: wide },
  );
  // เว้นบนล่างข้างละ 26 ให้เลขบอกจุด (BUGS ข้อ 814)
  check(
    "รูปแนวตั้งเห็นทั้งรูปในช่อง ไม่โดนตัด",
    tall.zoom * 1200 <= tall.stage[1] && tall.zoom * 1200 > tall.stage[1] - 60,
    tall,
  );
}

export { chromium, serveCovers, URL, A, pass, fail, check, cand, REC, b, open, stat, val, upd, edgeAt };

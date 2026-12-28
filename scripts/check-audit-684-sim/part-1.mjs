// part-1 · ส่วนหนึ่งของ check-audit-684-sim.mjs บรรทัด 1 ถึง 315 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อที่ต้องใช้ mpv กับไฟล์รูปจริงอยู่ check-audit-684-live.mjs
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { execFileSync, spawn } from "child_process";
import { readFileSync } from "fs";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const only = process.argv[2]?.split(",").map((x) => x.trim());
const want = (n) => !only || only.includes(String(n));
const results = [];
const check = (no, name, ok, got = "") => {
  results.push({ no, ok });
  console.log(
    `${ok ? "✅" : "❌"} ข้อ ${no} ${name}${got === "" ? "" : `  ${typeof got === "string" ? got : JSON.stringify(got)}`}`,
  );
};

/* ---------------------------------------------------------------- อ่านไฟล์ ไม่ใช้หน้าจอ */
if (want(1)) {
  const n = execFileSync("git", ["-c", "core.quotepath=false", "ls-files", "-ci", "--exclude-standard", "docs"])
    .toString()
    .split("\n")
    .filter(Boolean);
  check(1, "ไม่มีภาพ 18+ ติดตามอยู่ใน git", n.length === 0, n.length ? `${n.length} ไฟล์` : "");
}
if (want(21))
  check(
    21,
    "ตัวเติมช่องว่างแบบเก่า fill_empty ไม่ค้างในโค้ด",
    !readFileSync("src-tauri/src/app/javmeta/merge.rs", "utf8").includes("pub fn fill_empty("),
  );

/* ---------------------------------------------------------------- เปิดระบบจำลอง */
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let vite = null;
if (!(await up())) {
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(new globalThis.URL("../check-audit-684-sim.mjs", import.meta.url).href)(
  "playwright",
);
const b = await chromium.launch();

const act = (romaji, kanji = "") => ({ name: romaji, romaji, kanji, aliases: [] });
const META = {
  movieId: "r1",
  code: "ABC-001",
  titleOrig: "題名",
  titleEn: "Old Title",
  releaseDate: "2020-08-15",
  studio: "Studio",
  label: "",
  series: "",
  director: "",
  actresses: [act("Ohashi Miku", "大橋未久")],
  tags: ["tag1"],
  coverUrl: "",
  source: "r18.dev",
  updatedAt: "",
};

/** หน้าใหม่ของระบบจำลอง · over คือคำตอบของคำสั่งที่แทน เขียนเป็นข้อความโค้ด · metas ข้อมูลหนังผู้ใหญ่ที่มีอยู่ */
async function open({ over = {}, metas = [META] } = {}) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  p.setDefaultTimeout(8000);
  p.errs = [];
  p.on("console", (m) => {
    if (m.type() === "error") p.errs.push(m.text());
  });
  await p.addInitScript(
    ([over, metas]) => {
      const AF = Object.getPrototypeOf(async function () {}).constructor;
      window.__log = [];
      window.__metas = metas;
      window.__fxOver = {};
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
      const all = {
        jav_meta_list: "return window.__metas;",
        jav_meta_save:
          "window.__metas = [...window.__metas.filter((m) => m.movieId !== a.meta.movieId), a.meta]; return a.meta;",
        jav_meta_remove: "window.__metas = window.__metas.filter((m) => m.movieId !== a.movieId); return true;",
        get_library: `const r = await window.__fxOverBase.get_library(a); const m = { ...structuredClone(r.movies[0]), id: "r1", name: "ABC-001", path: "D:\\\\AV\\\\ABC-001.mkv", root: "D:\\\\AV" };
        return { ...r, movies: [...r.movies, m], folders: [...r.folders, { path: "D:\\\\AV", ok: true, count: 1, error: null }] };`,
        get_settings: `const r = await window.__fxOverBase.get_settings(a); Object.assign(r.settings, { adultFolders: ["D:\\\\AV"], javNameMode: "romaji", viewMode: "grid" }); return r;`,
        ...over,
      };
      for (const c of ["mpv_watch_open", "mpv_watch_seek", "mpv_state", "mpv_rect"])
        all[c] ??= `return window.__fxOverBase.${c}(a);`;
      for (const [c, code] of Object.entries(all))
        window.__fxOver[c] = new AF(
          "a",
          `window.__log.push([${JSON.stringify(c)}, structuredClone(a ?? null)]); ${code}`,
        );
    },
    [over, metas],
  );
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1200);
  p.count = (c) => p.evaluate((x) => window.__log.filter(([n]) => n === x).length, c);
  p.nav = async (t) => {
    await p.evaluate(
      (x) =>
        [...document.querySelectorAll("[data-navbar] button")]
          .find((y) => y.querySelector(".navtxt")?.textContent.trim() === x)
          ?.click(),
      t,
    );
    await p.waitForTimeout(600);
  };
  p.btn = (t) =>
    p.evaluate((x) => {
      const e = [...document.querySelectorAll("button")]
        .filter((y) => y.offsetParent && y.textContent.trim().startsWith(x))
        .pop();
      e?.click();
      return !!e;
    }, t);
  return p;
}
const adult = async (o) => {
  const p = await open(o);
  await p.nav("คลังหนังผู้ใหญ่");
  await p.click('[data-mid="r1"]:visible');
  await p.waitForTimeout(600);
  return p;
};
const item = async (no, fn) => {
  if (!want(no)) return;
  let p;
  try {
    p = await fn();
  } catch (e) {
    check(no, "ตัวตรวจทำได้จนจบ", false, String(e).split("\n")[0].slice(0, 200));
  } finally {
    await p?.close?.();
  }
};

/* ---------------------------------------------------------------- ข้อ 2 หน้าดูหนังระหว่างอ่านตารางเฟรม */
await item(2, async () => {
  // ตารางเฟรมค้างไว้จนกว่าจะปล่อย เหมือนไฟล์ใหญ่ที่อ่านนาน
  const p = await open({
    over: {
      vid_table: "await new Promise((r) => { window.__release = r; }); return window.__fxOverBase.vid_table(a);",
    },
  });
  await p.nav("ดูหนัง");
  const path = "D:\\หนัง\\ดาวเหนือ (2023).mkv",
    go = (ms) => p.evaluate(([m, t]) => window.__watchOpen(m, null, t, true), [path, ms]);
  await go(60000);
  await p.waitForTimeout(2000);
  const s = await p.evaluate(() => ({ p: window.__watch().playing, t: !!window.__watch().table }));
  check(2, "หนังเล่นแล้วโดยตารางเฟรมยังไม่มา (ตัวคุม)", s.p && !s.t, s);
  check(2, "แถบควบคุมขึ้นตั้งแต่เริ่มเล่น", await p.evaluate(() => !!document.querySelector("[data-wbar]")));
  check(
    2,
    "ถามเวลาจาก mpv ตั้งแต่เริ่มเล่น เวลาบนจอเดิน",
    (await p.count("mpv_state")) > 0 && (await p.evaluate(() => window.__watch().posMs)) > 60000,
  );
  const need = await p.evaluate(() =>
    [...document.querySelectorAll("[data-wscene],[data-wrangemode]")].map((x) => [
      x.getAttribute("aria-disabled"),
      x.title,
    ]),
  );
  check(
    2,
    "ปุ่มที่ต้องใช้เลขเฟรมจางไว้และบอกเหตุผล",
    need.length === 3 && need.every(([d, t]) => d === "true" && t.includes("ยังไม่พร้อม รอสักครู่")),
    need[0],
  );
  const s0 = await p.count("mpv_watch_seek");
  // ลูกศรเปล่าข้าม 5 วินาทีแบบ MPC-HC ส่วน Shift ไป keyframe ต้องรอตาราง (BUGS ข้อ 1258)
  await p.keyboard.press("ArrowRight");
  await p.waitForTimeout(300);
  check(2, "กดลูกศรข้ามเวลาได้ก่อนตารางมา", (await p.count("mpv_watch_seek")) > s0);
  const bar = await p.evaluate(() => {
    const r = document.querySelector("[data-wtlbar]").getBoundingClientRect();
    return { x: r.x + r.width * 0.5, y: r.y + r.height / 2 };
  });
  await p.mouse.click(bar.x, bar.y);
  await p.waitForTimeout(400);
  const mid = await p.evaluate(() => window.__log.filter(([n]) => n === "mpv_watch_seek").pop()?.[1].t);
  const dur = await p.evaluate(
    () => Number(document.querySelector("[data-wtlbar]").getAttribute("aria-valuemax")) / 1000,
  );
  check(2, "กดกลางเส้นเวลา หนังไปกลางเรื่อง", Math.abs(mid - dur / 2) < dur * 0.02, `${mid} จาก ${dur}`);
  await p.click("[data-vframe]", { button: "right" });
  await p.waitForTimeout(400);
  check(2, "คลิกขวาที่ภาพเมนูขึ้น", await p.evaluate(() => !!document.querySelector(".mm")));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  const r0 = await p.count("mpv_rect");
  await p.setViewportSize({ width: 1500, height: 900 });
  await p.waitForTimeout(900);
  check(2, "ขยายหน้าต่างแล้วกรอบภาพย้ายตาม", (await p.count("mpv_rect")) > r0);
  await go(120000);
  await p.waitForTimeout(600);
  await p.evaluate(() => window.__release());
  await p.waitForTimeout(1500);
  const last = await p.evaluate(() => {
    const x = window.__log.filter(([n]) => n === "mpv_watch_open" || n === "mpv_watch_seek").pop();
    return x[1].req?.t0 ?? x[1].t;
  });
  check(2, "สั่งไป 2:00 ระหว่างรอตาราง หนังไปตามที่สั่ง", Math.abs(last - 120) < 1, `คำสั่งสุดท้ายไปที่ ${last} วินาที`);
  const after = await p.evaluate(() => ({
    n: document.querySelector("[data-wframe]")?.textContent,
    // ปุ่มหนังเรื่องถัดไปไม่ได้ใช้ตารางเฟรม (BUGS ข้อ 1264)
    off: document.querySelectorAll(".wneed[aria-disabled]:not([data-wnextfile])").length,
  }));
  check(2, "ตารางมาแล้วเลขเฟรมขึ้น ปุ่มกลับมาใช้ได้", /เฟรม [\d,]+/.test(after.n ?? "") && after.off === 0, after);
  await p.close();
  const q = await open({ over: { vid_table: "await new Promise(() => {});" } });
  await q.nav("ดูหนัง");
  await q.evaluate((m) => window.__watchOpen(m, null, 60000, true), path);
  await q.waitForTimeout(1500);
  await q.evaluate(() => document.querySelector("[data-wclose]")?.click());
  await q.waitForTimeout(400);
  check(
    2,
    "ปิดก่อนตารางมา ยังจำตำแหน่งที่ดูค้าง",
    await q.evaluate(() =>
      Object.entries(localStorage).some(([, v]) => v.includes("ดาวเหนือ (2023).mkv") && v.includes('"ms"')),
    ),
  );
  return q;
});

/* ---------------------------------------------------------------- ข้อ 10 15 19 หน้าครอปของปกจับคู่ */
/** เปิดหน้าครอปของแถวแรกที่มีปกตั้ง ปกเก็บเป็น PNG คุณภาพ 55 */
const linkCrop = async () => {
  const geo = { rotate: 0, flip: false, mode: "crop", x: 0.1, y: 0, w: 0.6, h: 0.9, pad: "#ffffff", tilt: 0 };
  const p = await open({
    over: {
      link_state: `const r = await window.__fxOverBase.link_state(a); const x = r.rows.find((y) => y.tall && y.status !== "saved"); Object.assign(x.tall, { format: "png", quality: 55, geo: ${JSON.stringify(geo)} }); window.__row = x.id; return r;`,
    },
  });
  await p.nav("จับคู่ปก");
  if (!(await p.$("[data-link-row]"))) await p.click("[data-link-open]");
  await p.waitForSelector("[data-link-row]");
  await p.waitForTimeout(500);
  await p.evaluate(() =>
    document.querySelector(`[data-link-row="${CSS.escape(window.__row)}"] [data-link-crop]`).click(),
  );
  await p.waitForSelector("[data-crop] .cropbox");
  await p.waitForTimeout(600);
  return p;
};
await item(10, async () => {
  const p = await linkCrop();
  const on = await p.evaluate(() =>
    [...document.querySelectorAll(".dlg .seg button")]
      .filter(
        (x) =>
          /^(JPG|PNG)$/.test(x.textContent.trim()) &&
          (x.classList.contains("on") || x.getAttribute("aria-pressed") === "true"),
      )
      .map((x) => x.textContent.trim())
      .join(),
  );
  check(10, "ปกเก็บเป็น PNG เปิดครอปใหม่ยังเลือก PNG", on === "PNG", on || "ไม่มีปุ่มที่เลือก");
  return p;
});
await item(15, async () => {
  const p = await linkCrop();
  const t = await p.evaluate(() => {
    const d = document.querySelector("[data-crop]").closest(".dlg"),
      r = d.querySelector("[data-tilt]")?.getBoundingClientRect(),
      b = d.getBoundingClientRect();
    return {
      has: !!r,
      inside: !!r && r.height > 0 && r.right <= b.right && r.bottom <= b.bottom,
      over: d.scrollHeight - d.clientHeight,
    };
  });
  check(15, "หน้าครอปของปกจับคู่มีแถบปรับเอียง อยู่ในหน้าต่างครบ ไม่ดันให้เลื่อน", t.has && t.inside && t.over <= 1, t);
  if (t.has) {
    await p.click("[data-tilt-plus]");
    await p.waitForTimeout(150);
    const v = await p.evaluate(() => document.querySelector("[data-tilt-val]").textContent);
    check(15, "กดเพิ่มแล้วเอียงครึ่งองศา", v === "+0.5°", v);
  }
  return p;
});

export {
  execFileSync,
  spawn,
  readFileSync,
  createRequire,
  URL,
  only,
  want,
  results,
  check,
  up,
  vite,
  chromium,
  b,
  act,
  META,
  open,
  adult,
  item,
  linkCrop,
};

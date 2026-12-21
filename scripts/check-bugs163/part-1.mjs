// part-1 · ส่วนหนึ่งของ check-bugs163.mjs บรรทัด 1 ถึง 229 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ตัวช่วย · ข้อตรวจ แต่ละข้อเปิดหน้าใหม่ ข้อมูลตัวอย่างชุดเดิม
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { spawn } from "child_process";
import { createRequire } from "module";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import { linesOf } from "../lib/lines.mjs";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420",
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};

// ---------------------------------------------------------------- ตัวช่วย
const nav = (p, label) =>
  p.evaluate((l) => {
    const b = [...document.querySelectorAll("[data-navbar] button")].find(
      (x) => x.querySelector(".navtxt")?.textContent.trim() === l,
    );
    if (!b) throw new Error("ไม่เจอเมนู " + l);
    b.click();
  }, label);
const click = (p, sel) =>
  p.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e) throw new Error("ไม่เจอ " + s);
    e.click();
  }, sel);
const clickText = (p, text, sel = "button,[role=tab],a") =>
  p.evaluate(
    ([t, s]) => {
      const vis = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const all = [...document.querySelectorAll(s)].filter(vis);
      const hit = all.find((e) => e.innerText.trim() === t) ?? all.find((e) => e.innerText.trim().startsWith(t));
      if (!hit) throw new Error("ไม่เจอปุ่ม " + t);
      hit.click();
    },
    [text, sel],
  );
/** สลับคำตอบของคำสั่งในระบบจำลอง · body เป็นฟังก์ชัน async ได้ตัวแปร a · เรียกตัวเดิมด้วย await window.__fxOverBase.<คำสั่ง>(a) */
const over = (p, cmd, body) =>
  p.evaluate(
    ([c, b]) => {
      const AF = Object.getPrototypeOf(async function () {}).constructor;
      (window.__fxOver ??= {})[c] = new AF("a", b);
    },
    [cmd, body],
  );
const wait = (p, ms) => p.waitForTimeout(ms);

// ---------------------------------------------------------------- ข้อตรวจ แต่ละข้อเปิดหน้าใหม่ ข้อมูลตัวอย่างชุดเดิม
const T = {};
const ROOT = fileURLToPath(new globalThis.URL("..", new globalThis.URL("../check-bugs163.mjs", import.meta.url).href));
const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const f = join(d, n);
    if (statSync(f).isDirectory()) walk(f, out);
    else out.push(f);
  }
  return out;
};
/** บรรทัดที่เป็นคอมเมนต์ล้วน ไม่ใช่ข้อความบนจอ */
const isComment = (l) => /^\s*(\/\/|\/\*|\*|\{\/\*)/.test(l);

/** 163.2 (เลข 16) คำฝั่งวิดีโอ ครอบเป็น MKV เปลี่ยนเป็น ห่อเป็น MKV ทั้งโปรแกรม */
T[2] = async (p, check) => {
  // ① ซอร์สหน้าจอกับข้อความจากฝั่ง Rust ไม่มีคำว่าครอบในความหมายห่อไฟล์เหลือ (ครอบครัว ที่ครอบ ครอบภาพ เป็นคนละความหมาย)
  const files = [...walk(join(ROOT, "src")), ...walk(join(ROOT, "src-tauri", "src"))].filter((f) =>
    /\.(tsx?|rs)$/.test(f),
  );
  const left = [];
  for (const f of files)
    readFileSync(f, "utf8")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .forEach((l, i) => {
        if (!isComment(l) && /ครอบ(เป็น| ?MKV|เสร็จ|ใหม่|ไฟล์|\$\{J\})|ยังไม่ได้ครอบ|หลังครอบ|ก่อนครอบ|ระหว่างครอบ/.test(l))
          left.push(`${f.slice(ROOT.length)}:${i + 1}`);
      });
  check("163.2 ซอร์สไม่มีข้อความบนจอที่ใช้คำว่าครอบในความหมายห่อเป็น MKV", left.length === 0, left.join(" , "));
  // ② ป้ายอธิบายสีของชั้นวาง
  const legend = await p.evaluate(() => document.body.innerText.includes("ยังไม่ได้ห่อเป็น MKV"));
  check("163.2 ชั้นวางขึ้นป้ายอธิบายสี ยังไม่ได้ห่อเป็น MKV", legend, "");
  // ③ หน้าตั้งค่าหัวข้อใส่โปสเตอร์ ป้ายสามแถวใช้คำใหม่ และอยู่บรรทัดเดียวที่หน้าต่าง 1280 × 800
  await nav(p, "ตั้งค่า");
  await wait(p, 600);
  await p.evaluate(() =>
    [...document.querySelectorAll("button,a,[role=tab],li")]
      .filter((x) => !x.closest("[data-navbar]"))
      .find((x) => x.textContent.trim() === "ใส่โปสเตอร์")
      ?.click(),
  );
  await wait(p, 500);
  const rows = await p.evaluate(() =>
    [...document.querySelectorAll("[data-setcard=poster] .setrow > .lbl")]
      .map((l) => {
        const t = [...l.childNodes].find((n) => n.nodeType === 3);
        if (!t) return null;
        const r = document.createRange();
        r.selectNodeContents(t);
        return { t: t.textContent.trim(), lines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size };
      })
      .filter(Boolean),
  );
  const wantRows = ["ตรวจไฟล์ต้นทางก่อนห่อเป็น MKV", "ตรวจไฟล์ใหม่หลังห่อเป็น MKV", "ไฟล์เดิมหลังห่อเป็น MKV"];
  check(
    "163.2 หน้าตั้งค่า ป้ายสามแถวใช้คำว่าห่อเป็น MKV และอยู่บรรทัดเดียว",
    wantRows.every((w) => rows.some((r) => r.t === w && r.lines === 1)) && !rows.some((r) => r.t.includes("ครอบ")),
    JSON.stringify(rows),
  );
  // ④ หน้าใส่โปสเตอร์ ปุ่มเริ่มกับหัวข้อไฟล์เดิม
  await nav(p, "ใส่โปสเตอร์");
  await wait(p, 600);
  const pg = await p.evaluate(() => document.body.innerText);
  check(
    "163.2 หน้าใส่โปสเตอร์ ปุ่มเริ่มเป็น ห่อเป็น MKV พร้อมโปสเตอร์ และหัวข้อไฟล์เดิมหลังห่อเป็น MKV",
    pg.includes("ห่อเป็น MKV พร้อมโปสเตอร์") && pg.includes("ไฟล์เดิมหลังห่อเป็น MKV") && !/ครอบ/.test(pg),
    "",
  );
};

/** 163.8 กับ 164.1 โทนเทล (teal) และโทนฟ้าน้ำทะเล (ocean) เป็นคนละโทน */
T[8] = async (p, check) => {
  const hue = (rgb) => {
    const [r, g, b] = rgb
      .match(/\d+/g)
      .map(Number)
      .map((v) => v / 255);
    const a = Math.max(r, g, b),
      z = Math.min(r, g, b),
      d = a - z;
    if (!d) return -1;
    return (a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  };
  const T2 = await p.evaluate(async () => {
    const m = await import("/src/lib/tones.ts");
    return ["teal", "ocean"].map((id) => {
      const x = m.TONES.find((q) => q.id === id);
      return x ? { id, name: x.name, con: m.minContrast(x), dark: !!x.dark, accent: x.v.accent } : null;
    });
  });
  check(
    "164.1 มีโทนเทลกับโทนฟ้าน้ำทะเลแยกกัน ชื่อตรง ผ่านเกณฑ์ 4.5 ทั้งคู่",
    T2.every(Boolean) &&
      T2[0].name === "เทล" &&
      T2[1].name === "ฟ้าน้ำทะเล" &&
      T2.every((t) => t.con >= 4.5 && !t.dark) &&
      T2[0].accent !== T2[1].accent,
    JSON.stringify(T2),
  );
  for (const [id, lo, hi, acc] of [
    ["teal", 160, 192, "#1d7472"],
    ["ocean", 192, 215, "#1f6a96"],
  ]) {
    await p.evaluate((x) => window.__applyTone(x), id);
    await wait(p, 400);
    // ปุ่มหลักไล่สีสองสี (BUGS ข้อ 863) ดูสีแรกของที่ไล่ ไม่ไล่ใช้สีพื้น · ผ่านผืนผ้าใบให้ได้ตัวเลข rgb ทุกรูปแบบสี
    const c = await p.evaluate(() => {
      const g = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
      const rgb = (e) => {
        const s = getComputedStyle(e);
        g.fillStyle = s.backgroundImage.match(/(?:rgba?|oklch|oklab|color)\([^()]*\)/)?.[0] ?? s.backgroundColor;
        g.fillRect(0, 0, 1, 1);
        return `rgb(${[...g.getImageData(0, 0, 1, 1).data].slice(0, 3)})`;
      };
      const btn = [...document.querySelectorAll(".btn-main")].find((e) => e.getBoundingClientRect().width);
      const nav = document.querySelector(".side .nav.on");
      return {
        accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
        btn: btn ? rgb(btn) : "",
        nav: nav ? rgb(nav) : "",
      };
    });
    const hb = hue(c.btn),
      hn = hue(c.nav);
    check(
      `164.1 เลือกโทน ${id} แล้ว --accent เป็น ${acc} ปุ่มหลักกับเมนูที่เลือกหมุนเป็นสีของโทน (hue ${lo} ถึง ${hi})`,
      c.accent.toLowerCase() === acc && hb >= lo && hb <= hi && hn >= lo && hn <= hi,
      JSON.stringify({ ...c, hb, hn }),
    );
  }
  await nav(p, "ตั้งค่า");
  await wait(p, 500);
  await p.evaluate(() =>
    [...document.querySelectorAll("button,a,li")]
      .filter((x) => !x.closest("[data-navbar]"))
      .find((x) => x.textContent.trim() === "โทนสี")
      ?.click(),
  );
  await wait(p, 500);
  const n = await p.evaluate(() =>
    [...document.querySelectorAll(".tncard")].map((e) => e.innerText.split("\n")[0].trim()),
  );
  check(
    "164.1 หน้าตั้งค่าหัวข้อโทนสีมีการ์ดเทลกับฟ้าน้ำทะเลเป็นการ์ดที่หกและเจ็ด",
    n.length === 7 && n[5].startsWith("เทล") && n[6].startsWith("ฟ้าน้ำทะเล"),
    JSON.stringify(n),
  );
  await p.evaluate(() => window.__applyTone("quartz"));
};

const MOVIE = "D:\\หนัง\\ดาวเหนือ (2023).mkv";
const SONG = "D:\\เพลง\\เพลงตัวอย่าง.flac";
const avDrop = (p, path) =>
  p.evaluate((x) => window.__emit("tauri://drag-drop", { paths: [x], position: { x: 700, y: 400 } }), path);
const graphOpen = async (p, path) => {
  await nav(p, "กราฟเสียง");
  await wait(p, 300);
  await avDrop(p, path);
  await p.waitForSelector("[data-plot]", { timeout: 15000 });
  await wait(p, 800);
};
const gp = (p) => p.evaluate(() => window.__graphPlay());

/** 163.4 (เลข 35) เล่นเสียงจากกราฟ มีขีดเลื่อนตาม */

export {
  spawn,
  createRequire,
  readFileSync,
  readdirSync,
  statSync,
  join,
  fileURLToPath,
  linesOf,
  BASE,
  URL,
  up,
  nav,
  click,
  clickText,
  over,
  wait,
  T,
  ROOT,
  walk,
  isComment,
  MOVIE,
  SONG,
  avDrop,
  graphOpen,
  gp,
};

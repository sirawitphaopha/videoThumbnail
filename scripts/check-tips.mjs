// ตัวตรวจทะเบียนหมายเหตุกับหน้าตั้งค่าหมายเหตุ (BUGS ข้อ 490 แผน docs/PLAN-2026-12-13-จัดการหมายเหตุ.md)
// ① ข้อตรวจโค้ด ข้อความกล่อง ⓘ อยู่ทะเบียน src/lib/tips ที่เดียว รหัสที่เรียกมีจริง ป้ายตัวแปรตรงกับค่าที่เติม คำสั่งเขียนไฟล์มีเฉพาะโหมดพัฒนา
// ② หน้าจอผ่านระบบจำลอง กล่องตัวอย่างกับกล่องจริงเหมือนกัน 1:1 แก้แล้วบันทึกลงไฟล์ทะเบียน กล่องจริงเปลี่ยนตาม ตัวติดตั้งดูได้อย่างเดียว
// รัน node scripts/check-tips.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { createRequire } from "module";
import { readFileSync, readdirSync, statSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { openVite } from "./lib/open-vite.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (f) => readFileSync(join(ROOT, f), "utf8").replace(/\r\n/g, "\n"); // Windows core.autocrlf ได้ CRLF (BUGS ข้อ 500)
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = `http://127.0.0.1:${process.env.UI_PORT ?? 1420}`,
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let pass = 0,
  failN = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else failN++;
  console.log(`${ok ? "ผ่าน" : "ตก  "} ${name}${ok ? "" : "  " + info}`);
};

// ---------- ① ข้อตรวจโค้ด
const TIPDIR = "src/lib/tips";
const REG = {};
const FILE_OF = {};
for (const f of readdirSync(join(ROOT, TIPDIR)).filter((x) => x.endsWith(".json"))) {
  const d = JSON.parse(rd(`${TIPDIR}/${f}`));
  for (const [id, e] of Object.entries(d)) {
    REG[id] = e;
    FILE_OF[id] = f;
  }
}
const ids = Object.keys(REG);
const walk = (d) =>
  readdirSync(join(ROOT, d)).flatMap((x) => {
    const p = `${d}/${x}`;
    return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(x) ? [p] : [];
  });
const SRC = walk("src").filter((f) => !f.startsWith("src/mockups/") && !f.startsWith(TIPDIR));
const code = Object.fromEntries(SRC.map((f) => [f, rd(f)]));
const emptyBox = ids.filter(
  (id) =>
    !["page", "where"].every((k) => typeof REG[id][k] === "string" && REG[id][k].length) ||
    typeof REG[id].w !== "string" ||
    (!REG[id].w && !REG[id].o?.length),
);
check(
  "ทะเบียนมีกล่องครบตั้งแต่ 380 กล่อง ทุกกล่องมี page where และมีย่อหน้าหรือหัวข้อ",
  ids.length >= 380 && emptyBox.length === 0,
  `${ids.length} กล่อง ${emptyBox.join(" ")}`,
);
// ข้อความกล่องเขียนในโค้ดตรง ๆ ไม่ได้ ผลตรวจขอบบนของเสียงกับข้อความ commit ก็ลงทะเบียนเป็นแม่แบบแล้ว (BUGS ข้อ 491.1)
const inline = SRC.flatMap((f) => [...code[f].matchAll(/tip=\{\{/g)].map(() => f));
check("ไม่มีข้อความกล่อง ⓘ เขียนในบรรทัดนอกทะเบียนเลยสักจุด", inline.length === 0, inline.join(" "));
const spek = rd("src/pages/graph/spek/spekEdge.ts") + rd("src/pages/graph/spek/useSpekProbe.ts");
const verd = ["low", "cut", "hires", "lossy", "over24", "soft", "unsure", "clean"];
check(
  "ผลตรวจขอบบนของเสียง 8 แบบอยู่ทะเบียน ส่วนที่เปลี่ยนตามไฟล์เป็นป้ายตัวแปร กล่องใช้ fillTip",
  verd.every((k) => REG[`SpekView.verdict.${k}`]?.w.includes("{khz}") && spek.includes(`V("${k}")`)) &&
    /fillTip\(tip\(verdict\.id\), verdict\.vals\)/.test(spek),
  verd.filter((k) => !REG[`SpekView.verdict.${k}`]).join(" "),
);
check(
  "กล่องข้อความ commit อยู่ทะเบียน หัวกล่อง commit {hash} เนื้อ {message}",
  REG["SetLines.commit"]?.title === "commit {hash}" && REG["SetLines.commit"]?.w === "{message}",
);
const wLit = SRC.flatMap((f) => [...code[f].matchAll(/(?:^|[{,]\s*)w: ["`]/gm)].map(() => f));
check('ไม่มีย่อหน้ากล่อง (w: "…") เขียนในโค้ดนอกทะเบียน', wLit.length === 0, wLit.join(" "));
const called = new Set();
const dyn = [];
for (const f of SRC) {
  for (const m of code[f].matchAll(/\btip\("([^"]+)"\)/g)) called.add(m[1]);
  // ช่องที่โปรแกรมเติมเองในหน้าตั้งค่าละเอียด บอกรหัสไว้ในรายการช่อง (lib/encode/advFields.ts)
  for (const m of code[f].matchAll(/\btipId: "([^"]+)"/g)) called.add(m[1]);
  for (const m of code[f].matchAll(/\btip\(`([^`$]+)\$\{/g)) dyn.push(m[1]);
  // รหัสที่ประกอบจากตัวช่วย เช่น V("cut") ใน SpekView เป็น SpekView.verdict.cut
  for (const m of code[f].matchAll(/const V = \(k: string\) => `([^`$]+)\$\{k\}`/g))
    for (const x of code[f].matchAll(/\bV\("(\w+)"\)/g)) called.add(m[1] + x[1]);
}
const missing = [...called].filter((id) => !REG[id]);
check('ทุกรหัสที่โค้ดเรียก tip("…") มีในทะเบียน', missing.length === 0, missing.join(" "));
const unused = ids.filter((id) => !called.has(id) && !dyn.some((p) => id.startsWith(p)) && id !== "usePsdData.okMono");
check(
  "ทุกกล่องในทะเบียนมีโค้ดเรียกใช้ ไม่มีกล่องค้าง",
  unused.every((id) => called.has(id)),
  unused.slice(0, 8).join(" "),
);
// ป้ายตัวแปร ชื่อที่โค้ดเติมต้องตรงกับ vars ในทะเบียน
const bad = [];
for (const f of SRC)
  for (const m of code[f].matchAll(/fillTip\(tip\("([^"]+)"\), \{([^]*?)\}\)/g)) {
    const keys = [...m[2].matchAll(/(?:^|,)\s*([A-Za-z_]\w*)\s*(?=[:,]|$)/g)]
      .map((x) => x[1])
      .sort()
      .join(",");
    const vars = [...(REG[m[1]]?.vars ?? [])].sort().join(",");
    if (keys !== vars) bad.push(`${m[1]} โค้ด ${keys} ทะเบียน ${vars}`);
  }
check("ป้ายตัวแปรที่โค้ดเติม ตรงกับรายการ vars ในทะเบียนทุกกล่อง", bad.length === 0, bad.join(" | "));
// หัวกล่องในทะเบียนต้องตรงกับหัวที่หน้าส่งมา เมนูหน้าแก้ซับใช้ head เป็นหัวกล่อง ไม่ใช่ title ของปุ่ม (เจอตอนย้ายลงทะเบียน 13 ธ.ค. 2569)
const lm = rd("src/components/subedit/lineMenus.tsx"),
  headBad = [];
for (const m of lm.matchAll(/head="([^"]+)" tip=\{(\w+)\}/g)) {
  const id = `lineData.${m[2]}`;
  if (REG[id]?.title !== m[1]) headBad.push(`${id} ${REG[id]?.title}`);
}
check(
  "หัวกล่องเมนูหน้าแก้ซับในทะเบียนตรงกับหัวเมนูจริงทั้งสี่เมนู",
  headBad.length === 0 && (lm.match(/head="/g) ?? []).length === 4,
  headBad.join(" | "),
);
const libRs = rd("src-tauri/src/lib.rs"),
  modRs = rd("src-tauri/src/app/mod.rs"),
  tipsRs = rd("src-tauri/src/app/tips.rs");
const dbg = libRs.indexOf("#[cfg(debug_assertions)]"),
  rel = libRs.indexOf("#[cfg(not(debug_assertions))]");
const at = libRs.indexOf("app::tips::tips_save");
check(
  "คำสั่งเขียนทะเบียนมีเฉพาะรุ่นทดสอบ ตัวติดตั้งของจริงไม่มี",
  (libRs.match(/app::tips::tips_save/g) ?? []).length === 1 &&
    at > dbg &&
    at < rel &&
    /#\[cfg\(debug_assertions\)\]\npub mod tips;/.test(modRs),
);
check(
  "คำสั่งเขียนทะเบียนรับชื่อไฟล์ปลอดภัย ตรวจทะเบียนก่อนเขียน เขียนไฟล์ชั่วคราวแล้วสลับ",
  /fn valid_name/.test(tipsRs) && /check_json\(json\)\?/.test(tipsRs) && /std::fs::rename\(&tmp, &path\)/.test(tipsRs),
);
const ib = rd("src/components/InfoTip.tsx"),
  st = rd("src/pages/settings/tips/SetTips.tsx");
check(
  "กล่องจริงกับตัวอย่างใช้ TipBody ตัวเดียวกัน",
  /<TipBody title=\{title\} tip=\{tip\}/.test(ib) &&
    /<TipBody title=/.test(st) &&
    /className=\{"infotip tipprev"/.test(st),
);

// ---------- ② หน้าจอ
let vite = null;
if (!(await up())) {
  vite = openVite(process.env.UI_PORT);
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");
const b = await chromium.launch();
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  p.setDefaultTimeout(6000);
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(URL);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(2200);
  const openSet = async (sec) => {
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
        ?.click(),
    );
    await p.waitForSelector(`[data-setnav=${sec}]`);
    await p.click(`[data-setnav=${sec}]`);
    await p.waitForTimeout(450);
  };
  // กล่องจริง PNG 16 บิต หน้าตั้งค่า เฟรม เก็บรูปทรงทุกบรรทัด
  const ID = "SetFrames.PNG16_TIP";
  const shape = (sel) =>
    p.evaluate((sel) => {
      const box = document.querySelector(sel);
      if (!box) return null;
      const r0 = box.getBoundingClientRect();
      // ตำแหน่งตัดบรรทัดของทุกข้อความในกล่อง เทียบจากมุมกล่อง
      const lines = [];
      const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const rg = document.createRange();
        rg.selectNodeContents(n);
        for (const r of rg.getClientRects())
          lines.push([Math.round(r.left - r0.left), Math.round(r.top - r0.top), Math.round(r.width)]);
      }
      return { w: Math.round(r0.width), html: box.innerHTML.replace(/ style="[^"]*"/g, ""), lines };
    }, sel);
  await openSet("frames");
  await p.click("[data-frames-row=png16] .infob");
  await p.waitForTimeout(400);
  const real = await shape(".infotip:not(.tipprev)");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  await openSet("tips");
  const rows = await p.$$eval("[data-tips-row]", (a) => a.length);
  check("หน้าหมายเหตุขึ้นทุกกล่องในทะเบียน", rows === ids.length, `${rows} จาก ${ids.length}`);
  // กล่องกว้างเท่าบรรทัดที่ยาวสุด ไล่ครบทุกกล่อง หัวกล่องยาวสุดเผื่อที่ของปุ่มปิด (BUGS ข้อ 1318)
  const fit = await p.evaluate(async () => {
    const bad = [],
      g = document.createRange();
    for (const row of document.querySelectorAll("[data-tips-row]")) {
      row.click();
      let t;
      for (let i = 0; i < 40 && (t = document.querySelector(".tipprev"))?.dataset.tipprev !== row.dataset.tipsRow; i++)
        await new Promise((r) => setTimeout(r, 4));
      const box = t.getBoundingClientRect();
      let end = 0;
      for (const e of t.querySelectorAll(".tiph b, .tw, .to, .tp, .tc, .tr")) {
        g.selectNodeContents(e);
        for (const r of g.getClientRects()) end = Math.max(end, r.right);
      }
      const gap = Math.round(box.right - end);
      if (box.width > 381 || gap > (box.width >= 379 ? 70 : 52) || t.scrollWidth > t.clientWidth)
        bad.push([row.dataset.tipsRow, Math.round(box.width), gap]);
    }
    return bad;
  });
  check("ทุกกล่องกว้างพอดีข้อความ ไม่เหลือที่ว่างข้างขวา (BUGS 1318)", !fit.length, JSON.stringify(fit.slice(0, 5)));
  await p.fill("[data-setcard=tips] input", "PNG 16");
  await p.waitForTimeout(300);
  const found = await p.$$eval("[data-tips-row]", (a) => a.map((x) => x.getAttribute("data-tips-row")));
  check("ค้นคำว่า PNG 16 เจอกล่อง PNG 16 บิต", found.includes(ID), found.join(" "));
  await p.click(`[data-tips-row="${ID}"]`);
  await p.waitForTimeout(300);
  const prev = await shape(`[data-tipprev="${ID}"]`);
  check(
    "กล่องตัวอย่างกว้างเท่ากล่องจริง",
    real && prev && real.w === prev.w,
    JSON.stringify({ real: real?.w, prev: prev?.w }),
  );
  check("กล่องตัวอย่างกับกล่องจริงข้างในเหมือนกันทุกชิ้น", real && prev && real.html === prev.html, "html ต่าง");
  check(
    "กล่องตัวอย่างตัดบรรทัดตรงกับกล่องจริงทุกบรรทัด",
    real && prev && JSON.stringify(real.lines) === JSON.stringify(prev.lines),
    JSON.stringify({ real: real?.lines.length, prev: prev?.lines.length }),
  );
  const where = await p.textContent("[data-tips-where]");
  check("บอกว่ากล่องอยู่หน้าไหนจุดไหน", where.includes("ตั้งค่า") && where.includes(REG[ID].where), where);
  check(
    "โหมดพัฒนาขึ้นป้ายแก้ได้และมีช่องแก้",
    (await p.getAttribute("[data-tips-mode]", "data-tips-mode")) === "edit" &&
      !!(await p.$(`[data-tips-edit="${ID}"]`)),
  );
  // แก้ย่อหน้าหลัก ตัวอย่างเปลี่ยนทันที ปุ่มบันทึกกดได้ รายการขึ้นยังไม่บันทึก
  const NEW = REG[ID].w + " ลองแก้จากหน้าหมายเหตุ";
  await p.fill("[data-tips-w]", NEW);
  await p.waitForTimeout(200);
  const live = await p.textContent(`[data-tipprev="${ID}"] .tw`);
  check("แก้ย่อหน้าแล้วกล่องตัวอย่างเปลี่ยนทันที", live.replace(/\s+/g, "").includes("ลองแก้จากหน้าหมายเหตุ"), live.slice(-40));
  check("แก้แล้วรายการขึ้นว่ายังไม่บันทึก", !!(await p.$(`[data-tips-row="${ID}"] [data-tips-dirty]`)));
  // บันทึกไม่สำเร็จ ข้อความค้าง ที่แก้ยังอยู่
  await p.evaluate(() => {
    window.__tipsSaved = [];
    window.__tipsSaveFail = "ดิสก์เต็ม";
  });
  await p.click("[data-tips-save]");
  await p.waitForTimeout(300);
  check(
    "บันทึกไม่สำเร็จ ขึ้นข้อความค้างและที่แก้ยังอยู่",
    !!(await p.$("[data-tips-err]")) && !!(await p.$(`[data-tips-row="${ID}"] [data-tips-dirty]`)),
  );
  await p.evaluate(() => {
    window.__tipsSaveFail = null;
    window.__tipsSaved = [];
  });
  await p.click("[data-tips-save]");
  await p.waitForTimeout(400);
  const saved = await p.evaluate(() => window.__tipsSaved);
  let okFile = false;
  try {
    const j = JSON.parse(saved[0].json);
    okFile =
      saved[0].file === FILE_OF[ID].replace(/\.json$/, "") &&
      j[ID].w === NEW &&
      Object.keys(j).length === Object.keys(JSON.parse(rd(`${TIPDIR}/${FILE_OF[ID]}`))).length;
  } catch {
    /* อ่านไม่ได้ ตก */
  }
  check(
    "บันทึกแล้วส่งไฟล์ทะเบียนทั้งไฟล์ที่มีข้อความใหม่ไปเขียน รายการอื่นครบ",
    saved.length === 1 && okFile,
    JSON.stringify(saved.map((x) => x.file)),
  );
  check(
    "บันทึกแล้วปุ่มบอกบันทึกแล้ว ป้ายยังไม่บันทึกหาย",
    (await p.getAttribute("[data-tips-save]", "data-tips-save")) === "ok" &&
      !(await p.$(`[data-tips-row="${ID}"] [data-tips-dirty]`)),
  );
  // กล่องจริงบนหน้าเฟรมเปลี่ยนตาม
  await openSet("frames");
  await p.click("[data-frames-row=png16] .infob");
  await p.waitForTimeout(400);
  const realNew = await p.textContent(".infotip:not(.tipprev) .tw");
  check(
    "กล่องจริงบนหน้าตั้งค่าเฟรมเปลี่ยนเป็นข้อความที่แก้",
    realNew.replace(/\s+/g, "").includes("ลองแก้จากหน้าหมายเหตุ"),
    realNew.slice(-40),
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  // ตัวติดตั้งของจริงดูได้อย่างเดียว
  await p.evaluate(() => {
    window.__tipsReadOnly = true;
  });
  await openSet("frames");
  await openSet("tips");
  check(
    "ตัวติดตั้งดูได้อย่างเดียว ไม่มีช่องแก้ ป้ายบอกดูได้อย่างเดียว",
    (await p.getAttribute("[data-tips-mode]", "data-tips-mode")) === "view" &&
      !(await p.$("[data-tips-edit]")) &&
      !!(await p.$("[data-tipprev]")),
  );
  const dots = await p.evaluate(
    () => (document.querySelector("[data-setcard=tips]").innerText.match(/·/g) ?? []).length,
  );
  check("หน้าหมายเหตุไม่มีจุดกลางคั่น", dots === 0, String(dots));
  check("หน้าไม่มีข้อผิดพลาดใหม่", errs.filter((e) => !/favicon|ResizeObserver/.test(e)).length <= 2, errs.join(" | "));
} catch (e) {
  // ขั้นหน้าจอค้างกลางทาง นับเป็นตก ไม่ล้มทั้งตัวตรวจ
  check("ขั้นหน้าจอทำได้จนจบ", false, String(e.message).split("\n")[0]);
} finally {
  await b.close();
  if (vite) vite.kill();
}
console.log(`\nผ่าน ${pass} จาก ${pass + failN} ข้อ`);
process.exit(failN ? 1 : 0);

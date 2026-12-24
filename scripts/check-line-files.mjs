// ตัวตรวจหน้าไฟล์ของหัวข้อบรรทัดโค้ดในหน้าตั้งค่า (BUGS ข้อ 1178 1179 · docs/wiki/หน้านับจำนวนไฟล์.md)
// ใช้: node scripts/check-line-files.mjs · เปิดในหน้าจำลองของโปรแกรม ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิดเองแล้วปิดตอนจบ
// ตัวเลขที่คาดไว้คิดเองจากไฟล์นับ src/generated/lineStats.json ไม่ได้เรียกโค้ดของหน้า · SHOTS=<โฟลเดอร์> เก็บภาพทุกขนาดจอ
import { createRequire } from "module";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { startVite } from "./check-line-files/vite.mjs";
import { GROUPS } from "./lib/line-count.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// UI_PORT พอร์ตของเซิร์ฟเวอร์ในสำเนาอื่น ใช้ตอนหลายแชทแก้พร้อมกัน
const URL = `http://127.0.0.1:${process.env.UI_PORT ?? 1420}/docs/mockups/theme-live-app.html`;
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
let pass = 0;
const fails = [];
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fails.push(name);
  console.log(
    `${ok ? "ผ่าน" : "ตก  "} ${name}${ok ? "" : `  ${typeof info === "string" ? info : JSON.stringify(info)}`}`,
  );
};
const read = (f) => readFileSync(join(ROOT, f), "utf8").replace(/\r\n/g, "\n");

// ---------------------------------------------------------------- ยอดที่คาดไว้
/** หน้าที่ของไฟล์ทั้งหมด กลุ่มของหน้าบรรทัดกับอีกสี่แบบที่มีเฉพาะหน้าไฟล์ รูปในโปรแกรม ข้อมูลประกอบ ตั้งค่า ภาพรายงาน */
const ROLE_COUNT = GROUPS.length + 4;
const CODE = ["ui", "style", "rust", "test", "check", "tool", "care", "gen", "media", "trial"];
function expected() {
  const d = JSON.parse(read("src/generated/lineStats.json"));
  const cur = [];
  let atVer = [];
  for (const p of d.points) {
    for (const [i, ...v] of p.f) cur[i] = v;
    if (p.vm) atVer = [...cur];
  }
  for (const [i, ...v] of d.now.f) cur[i] = v;
  const cls = d.cls.map((k) => k.split("|"));
  const sum = (from, ok) =>
    cls.reduce((t, c, i) => (ok(c) && from[i] ? t.map((x, k) => x + from[i][k]) : t), [0, 0, 0]);
  const every = () => true,
    isCode = (c) => CODE.includes(c[0]);
  return {
    d,
    cls,
    all: sum(cur, every),
    code: sum(cur, isCode),
    live: sum(cur, (c) => c[2] === "1"),
    ver: sum(atVer, every),
    role: (id) => sum(cur, (c) => c[0] === id),
    exts: new Set(cls.map((c) => c[1])),
  };
}

// ---------------------------------------------------------------- ข้อตรวจที่ไม่ต้องเปิดหน้า
{
  const { exts, cls } = expected();
  const kinds = read("src/pages/settings/lines/files/fileKinds.ts"),
    tips = JSON.parse(read("src/lib/tips/files.json"));
  const listed = [...kinds.slice(kinds.indexOf("EXT_TIPS")).matchAll(/"([a-z0-9]+)"/g)].map((m) => m[1]);
  const lost = [...exts].filter((e) => !listed.includes(e) || !tips[`files.ext.${e}`]);
  check(`ทุกนามสกุลที่เคยมีในโปรเจกต์ ${exts.size} แบบ มีคำอธิบายของตัวเอง`, !lost.length, lost.join(" "));
  const thin = Object.entries(tips).filter(
    ([k, e]) => /^files\.ext\.(?!unknown)/.test(k) && (!e.w || e.o?.length !== 2 || e.o.some((r) => !r[1])),
  );
  check("คำอธิบายนามสกุลบอกครบ คืออะไร ใช้กับอะไร และในโปรแกรมนี้ทำอะไร", !thin.length, thin.map(([k]) => k).join(" "));
  const roles = [...new Set(cls.map((c) => c[0]))].filter((r) => !tips[`files.role.${r}`]);
  check("ทุกหน้าที่ของไฟล์มีคำอธิบาย", !roles.length, roles.join(" "));
}

// ---------------------------------------------------------------- หน้าจอ
const stop = await startVite(ROOT, URL);
const { chromium } = createRequire(import.meta.url)("playwright");
const b = await chromium.launch();

async function open(w, h, store = {}) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(URL);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.evaluate((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, store);
  await p.waitForTimeout(2200);
  await go(p);
  return p;
}
async function go(p) {
  await p.waitForFunction(() =>
    [...document.querySelectorAll("[data-navbar] .navtxt")].some((x) => x.textContent.trim() === "ตั้งค่า"),
  );
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
      .click(),
  );
  await p.waitForSelector("[data-setnav=lines]");
  await p.click("[data-setnav=lines]");
  await p.waitForSelector("[data-lines-chart] > svg");
  await p.waitForTimeout(900);
}
const FILES = { "lines-side": "files" };
const cell = (p, id) =>
  p.evaluate((k) => Number(document.querySelector(`[data-files-cell=${k}] [data-v]`).dataset.v), id);

/** เลย์เอาต์ กราฟเด่นที่สุด ไม่มีอะไรล้นหรือโดนตัด (พี่กันสั่ง "เราอยากให้กราฟเด่นที่สุด") */
async function layout(w, h) {
  const p = await open(w, h, FILES);
  const r = await p.evaluate(() => {
    const q = (s) => document.querySelector(s),
      box = (e) => e.getBoundingClientRect(),
      card = q("[data-setcard=lines]"),
      view = q("[data-files-view]"),
      svg = box(q("[data-lines-chart] > svg"));
    const cut = (sel) =>
      [...document.querySelectorAll(sel)].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
    const bar = [...q(".fst-bar").children].filter((e) => e.getClientRects().length).map(box);
    const legend = [...document.querySelectorAll("[data-files-legend] button")].map(box);
    return {
      ล้น: card.scrollWidth - card.clientWidth,
      กราฟกว้าง: svg.width / box(view).width,
      กราฟสูง: svg.height / innerHeight,
      กราฟพ้นจอ: svg.bottom <= innerHeight,
      แถวปุ่ม: new Set(bar.map((x) => Math.round(x.top + x.height / 2))).size,
      ตัวเลือกบนแถว: q(".fst-picks").getClientRects().length > 0,
      แถบซูม: Math.round(box(q(".fst-bar .hzoom")).width),
      ช่อง: document.querySelectorAll("[data-files-cell]").length,
      ตัด: cut(".fst-cell > span, .fst-cell > b, .fst-cell > em, .fst-kname"),
      ชื่อสี: legend.length,
      ชื่อสีในกราฟ: legend.every(
        (x) => x.left >= svg.left && x.right <= svg.right && x.top >= svg.top && x.bottom <= svg.bottom,
      ),
      ตารางล้น: [...view.querySelectorAll(".lst-tablewrap")].some(
        (t) => t.firstElementChild.offsetWidth > t.clientWidth,
      ),
      จุดกลาง: (view.innerText.match(/·/g) ?? []).length,
    };
  });
  const tag = `จอ ${w}×${h}`;
  check(`${tag} แบ่งตามกับดูอะไร จอกว้างอยู่แถวบน จอเล็กอยู่ในปุ่มกรอง`, r.ตัวเลือกบนแถว === w >= 1900, r);
  check(`${tag} แถบเลื่อนซูมอยู่ในแถวปุ่ม ยาวพอให้ลาก`, r.แถบซูม >= 90, r.แถบซูม);
  check(
    `${tag} กราฟเต็มความกว้างหน้า สูงเกินครึ่งจอ เห็นทั้งกราฟโดยไม่ต้องเลื่อน`,
    r.กราฟกว้าง > 0.99 && r.กราฟสูง > 0.55 && r.กราฟพ้นจอ,
    r,
  );
  check(
    `${tag} ปุ่มบนอยู่แถวเดียว ตัวเลขแปดช่อง ไม่มีข้อความโดนตัด ไม่ล้นแนวนอน`,
    r.แถวปุ่ม === 1 && r.ช่อง === 8 && !r.ตัด.length && r.ล้น <= 0 && !r.ตารางล้น,
    r,
  );
  check(
    `${tag} ชื่อสีครบทุกหน้าที่ อยู่ในกราฟทั้งหมด ไม่มีจุดกลางคั่นวลี ไม่มีข้อผิดพลาดในหน้า`,
    r.ชื่อสี === ROLE_COUNT && r.ชื่อสีในกราฟ && !r.จุดกลาง && !p.errs.length,
    { ...r, errs: p.errs },
  );
  if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `line-files-${w}.png`) });
  await p.close();
}

/** ตัวเลขตรงกับที่คิดเอง และทุกมุมรวมได้เท่ากัน */
async function numbers() {
  const p = await open(1920, 1032, FILES);
  const e = expected();
  const got = {};
  for (const k of ["all", "code", "live", "size", "ratio", "since"]) got[k] = await cell(p, k);
  const want = {
    all: e.all[0],
    code: e.code[0],
    live: e.live[0],
    size: Math.round(e.all[1] / 1048576),
    ratio: Math.round(e.code[2] / e.code[0]),
    since: e.all[0] - e.ver[0],
  };
  check("แถบตัวเลขตรงกับที่คิดเองจากไฟล์นับ หกช่อง", JSON.stringify(got) === JSON.stringify(want), { got, want });
  const sums = {};
  for (const name of ["หน้าที่", "ภาษา", "นามสกุล"]) {
    await p.click(`.fst-picks .seg button:has-text("${name}")`);
    await p.waitForTimeout(250);
    sums[name] = await p.evaluate(() =>
      [...document.querySelectorAll("[data-files-kind]")].reduce(
        (t, r) => t + Number(r.children[r.querySelector(".fst-fill") ? 2 : 1].textContent.replace(/,/g, "")),
        0,
      ),
    );
  }
  check(
    "แบ่งตามหน้าที่ ภาษา และนามสกุล รวมแล้วเท่ากันทุกมุม",
    Object.values(sums).every((x) => x === e.all[0]),
    sums,
  );
  const rows = await p.$$eval("[data-files-kind]", (l) => l.length);
  const nowExts = new Set(e.cls.map((c) => c[1])).size;
  check("มุมนามสกุลแยกครบทุกนามสกุล ไม่รวมเป็นอื่น ๆ", rows > 20 && rows <= nowExts, `${rows} แถว ${nowExts} นามสกุล`);
  await p.click("[data-files-kind=png] .infob");
  await p.waitForTimeout(300);
  const tip = await p.evaluate(() => document.querySelector(".infotip")?.innerText ?? "");
  check(
    "ปุ่ม ⓘ ของ .png บอกว่าคืออะไร ใช้กับอะไร และในโปรแกรมนี้ทำอะไร",
    /Portable Network Graphics/.test(tip) && /ใช้กับ/.test(tip) && /ในโปรแกรมนี้/.test(tip),
    tip,
  );
  await p.close();
}

/** กดชื่อสีเอาออก ใส่กลับ ชี้แล้วเน้น บรรทัดต่อไฟล์เป็นเส้น คัดลอก และจำหน้าที่เปิดไว้ */
async function actions() {
  const p = await open(1280, 800, FILES);
  const e = expected(),
    shot = e.role("shot")[0];
  const areas = () => p.$$eval("[data-lines-area]", (l) => l.length);
  const legend = (t) => p.locator("[data-files-legend] button", { hasText: t });
  const full = await areas();
  await legend("ภาพรายงาน").click();
  await p.mouse.move(5, 5);
  await p.waitForTimeout(900);
  const less = { ชั้น: await areas(), วันนี้: await cell(p, "size") };
  check(
    "กดชื่อภาพรายงานบนกราฟ ชั้นนั้นหายจากกราฟและขนาดรวมลดลง",
    less.ชั้น === full - 1 && less.วันนี้ < Math.round(e.all[1] / 1048576) && shot > 1000,
    less,
  );
  await legend("ภาพรายงาน").click();
  await p.waitForTimeout(300);
  check("กดซ้ำ ชั้นเดิมกลับมา", (await areas()) === full, await areas());
  await legend("Rust").hover();
  await p.waitForTimeout(200);
  const ink = await p.$$eval("[data-lines-area]", (l) =>
    l.map((x) => [x.dataset.linesArea, Number(x.getAttribute("opacity"))]),
  );
  check(
    "ชี้ชื่อ Rust กราฟเน้น Rust ชั้นอื่นจาง",
    ink.every(([k, o]) => (k === "rust" ? o === 1 : o < 0.5)),
    ink,
  );
  const size = () => p.$eval("[data-lines-chart] > svg", (e) => [e.clientWidth, e.clientHeight].join());
  const before = await size();
  await p.click(".fst-legend .lst-fbtn");
  await p.waitForTimeout(400);
  const float = await p.evaluate(() => {
    const q = document.querySelector(".fst-panel.float"),
      r = q?.parentElement.getBoundingClientRect(),
      row = q?.querySelector("[data-files-kind]");
    return (
      q && {
        แถว: q.querySelectorAll("[data-files-kind]").length,
        ในจอ: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
        แถบสีเต็มแถว: row.querySelector(".fst-fill").offsetHeight / row.offsetHeight,
      }
    );
  });
  check(
    "ปุ่มดูตัวเลขทุกชนิด เปิดรายการลอยทับกราฟ อยู่ในจอ กราฟขนาดเท่าเดิม",
    float?.แถว === ROLE_COUNT && float.ในจอ && float.แถบสีเต็มแถว > 0.7 && (await size()) === before,
    float,
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  await p.click(".fst-bar .lst-fbtn");
  await p.waitForTimeout(300);
  const pop = await p.evaluate(() => {
    const q = document.querySelector(".fst-bar .lst-fpanel"),
      r = q.getBoundingClientRect();
    const seen = [...q.querySelectorAll("button")]
      .filter((x) => x.getClientRects().length)
      .map((x) => x.innerText.trim());
    return {
      ครบ: ["นามสกุล", "บรรทัดต่อไฟล์", "7 วัน", "เฉพาะ Code", "ล้างตัวกรองทั้งหมด"].every((t) => seen.includes(t)),
      ชิป: q.querySelectorAll("[data-files-chip]").length,
      ในจอ: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    };
  });
  check("ปุ่มกรองปุ่มเดียวมีครบทุกตัวเลือก อยู่ในจอทั้งแผง", pop.ครบ && pop.ชิป === ROLE_COUNT && pop.ในจอ, pop);
  await p.click("[data-files-chip=shot]");
  await p.waitForTimeout(200);
  const chipOff = await areas();
  await p.click("[data-files-reset]");
  await p.waitForTimeout(200);
  check("เอาชนิดออกในแผงแล้วกดล้างตัวกรองทั้งหมด กราฟกลับมาครบ", chipOff === full - 1 && (await areas()) === full, chipOff);
  await p.keyboard.press("Escape");
  await p.click("[data-files-cell=code] .lst-pick");
  await p.waitForTimeout(300);
  check(`กดช่องเฉพาะ Code กราฟเหลือ ${CODE.length} กลุ่มที่เป็นโค้ด`, (await areas()) === CODE.length, await areas());
  await p.click("[data-files-cell=ratio] .lst-pick");
  await p.waitForTimeout(300);
  const line = await p.evaluate(() => ({
    เส้นรวม: !!document.querySelector("[data-lines-totalline]")?.getAttribute("d"),
    ดาว: document.querySelector("[data-lines-milestone=split] text")?.textContent,
    ยอดแกน: document.querySelector(".lst-axis")?.textContent,
  }));
  check("บรรทัดต่อไฟล์วาดเป็นเส้น มีเส้นค่าเฉลี่ย ปักดาววันแบ่งไฟล์รอบใหญ่", line.เส้นรวม && line.ดาว === "★ แบ่งไฟล์รอบใหญ่", line);
  await p.click("[data-files-cell=all] .lst-pick");
  await p.click("[data-files-cell=week] .lst-pick");
  await p.waitForTimeout(400);
  const zoomed = await p.evaluate(() =>
    [...document.querySelectorAll("[data-lines-zoomout]")].some((x) => !x.disabled),
  );
  check("กดช่อง 7 วันล่าสุด กราฟซูมไปช่วงนั้น", zoomed);
  await p.click("[data-files-cell=all] .lst-pick");
  await p.click("[data-lines-copy]");
  await p.waitForSelector("[data-lines-copytext]");
  const text = await p.textContent("[data-lines-copytext]");
  check(
    "ข้อความคัดลอกบอกยอดรวม แยกหน้าที่ นามสกุล และทุกรุ่น",
    text.includes(`รวม ${e.all[0].toLocaleString("en-US")} ไฟล์`) &&
      text.includes(".tsx") &&
      text.includes("0.13.26") &&
      !text.includes("·"),
    text.slice(0, 200),
  );
  await p.keyboard.press("Escape");
  await p.reload();
  await p.waitForTimeout(2600);
  await go(p);
  check("เปิดโปรแกรมใหม่ยังอยู่หน้าไฟล์", !!(await p.$("[data-files-view]")));
  await p.close();
}

/** หน้าบรรทัดเดิมที่เคยผิด (BUGS ข้อ 1179) */
async function linesPage() {
  const p = await open(1280, 800, { "lines-side": "lines" });
  const r = await p.evaluate(() => {
    const t = document.querySelector("[data-lines-table]");
    return {
      ล้น: t.offsetWidth - t.parentElement.clientWidth,
      นอกจอ: [...t.querySelectorAll("th")]
        .filter((x) => x.getBoundingClientRect().right > innerWidth)
        .map((x) => x.textContent),
      การ์ดตัด: [...document.querySelectorAll(".lst-tile > *")]
        .filter((x) => x.offsetWidth && x.scrollWidth > x.clientWidth)
        .map((x) => x.textContent),
      ดาว: [...document.querySelectorAll("[data-lines-milestone]")].map((x) => x.dataset.linesMilestone),
    };
  });
  check("จอ 1280 ตารางหน้าบรรทัดเห็นครบทุกคอลัมน์ ชื่อการ์ดไม่โดนตัด", r.ล้น <= 0 && !r.นอกจอ.length && !r.การ์ดตัด.length, r);
  const { d } = expected();
  const app = d.groups.filter((g) => g.live && g.code).map((g) => g.id);
  const top = Math.max(...d.points.map((q) => app.reduce((t, g) => t + (q.n[g]?.[0] ?? 0), 0)));
  check(
    "ดาวทุกหนึ่งแสนบรรทัด Code ของตัวโปรแกรม ครบตามที่ถึง",
    r.ดาว.join() === Array.from({ length: Math.floor(top / 1e5) }, (_, i) => (i + 1) * 1e5).join(),
    [r.ดาว, top],
  );
  await p.click("[data-lines-filterbtn]");
  await p.waitForTimeout(300);
  const chips = await p.$$eval("[data-lines-kind] em", (l) => l.map((x) => Number(x.textContent.replace(/,/g, ""))));
  check("ปุ่ม Code Comment บรรทัดว่าง มีตัวเลขทุกปุ่ม", chips.length === 3 && chips.every((x) => x > 0), chips);
  await p.click("[data-lines-month] button");
  await p.waitForTimeout(300);
  const opts = await p.evaluate(() =>
    [...document.querySelectorAll("[role=option]")].map((x) => Number(/(\d+) commit/.exec(x.innerText)?.[1] ?? 0)),
  );
  check("เมนูเดือนนับ commit รวมกันเท่าจำนวน commit จริง", opts.reduce((a, x) => a + x, 0) === d.points.length, [
    opts,
    d.points.length,
  ]);
  await p.close();
}

try {
  await Promise.all([layout(1280, 800), layout(1920, 1032), layout(2544, 1383)]);
  await Promise.all([numbers(), actions(), linesPage()]);
} finally {
  await b.close();
  stop();
}
console.log(`\nผ่าน ${pass} จาก ${pass + fails.length}`);
if (fails.length) {
  console.log("ข้อที่ตก");
  for (const f of fails) console.log("  " + f);
  process.exit(1);
}

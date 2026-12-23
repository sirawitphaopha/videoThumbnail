// ตัวตรวจชื่อข้อเมนูคลิกขวาที่รวมไว้ที่เดียว src/lib/ctxLabels.ts (BUGS ข้อ 491.2)
// ① อ่านซอร์ส ② หน้าจอผ่านระบบจำลอง แท็บชื่อข้อในหน้าตั้งค่าเมนูคลิกขวา แก้ชื่อแล้วเมนูจริงเปลี่ยน (BUGS ข้อ 491.4) · ใส่ --no-ui ข้ามข้อหน้าจอ
// รัน node scripts/check-ctx-labels.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";
import { readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (f) => readFileSync(join(ROOT, f), "utf8").replace(/\r\n/g, "\n"); // Windows core.autocrlf ได้ CRLF (BUGS ข้อ 500)
let pass = 0,
  failN = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else failN++;
  console.log(`${ok ? "ผ่าน" : "ตก  "} ${name}${ok ? "" : "  " + info}`);
};

// ชื่อเก็บใน ctxLabels.json แก้ได้จากหน้าตั้งค่าเมนูคลิกขวา แท็บชื่อข้อ (BUGS ข้อ 491.4)
const lab = rd("src/lib/ctxLabels.ts");
const KEYS = JSON.parse(rd("src/lib/ctxLabels.json"));
const MENUS = [
  "src/pages/shelf/MovieMenu.tsx",
  "src/pages/watch/WatchMenu.tsx",
  "src/pages/graph/graphMenus.tsx",
  "src/pages/link/linkMenu.tsx",
  "src/pages/check/checkMenu.tsx",
  "src/pages/gallery/galleryMenu.tsx",
  "src/pages/framegrab/GrabParts.tsx",
  "src/pages/framegrab/RestPeek.tsx",
  "src/pages/framegrab/RestViewer.tsx",
  "src/pages/shelf/DetailFrames.tsx",
  "src/components/saveMenu.tsx",
  "src/components/menuItems.tsx",
  "src/pages/shelf/FolderMenu.tsx",
  "src/pages/shelf/SortMenu.tsx",
  "src/pages/shelf/JavActressesView.tsx",
  "src/pages/shelf/watchItems.tsx",
  "src/lib/ctxMenuList.ts",
  "src/pages/shelf/JavTagChips.tsx",
  "src/pages/encode/shelf/shelfActs.tsx",
]; // เมนูชิปแท็ก BUGS ข้อ 584.145
const code = Object.fromEntries(MENUS.map((f) => [f, rd(f)]));
check("ไฟล์กลางมีชื่อข้อตั้งแต่ 115 ชื่อ", Object.keys(KEYS).length >= 115, String(Object.keys(KEYS).length));
// ชื่อข้อเขียนในเมนูตรง ๆ ไม่ได้ ทั้งก้อน { label: "…" } และตัวช่วย it("id", "ชื่อ", …)
// ชื่อที่มาจากข้อมูล (ชื่อแทร็ก ชื่อบท ขึ้นต้นด้วย ${) กับแท็บหรือดรอปดาวน์ที่ไม่ใช่เมนู ({ value, label }) ไม่นับ
const raw = MENUS.flatMap((f) =>
  [
    ...code[f].matchAll(/\blabel: (?:"[^"]*[ก-๙A-Za-z][^"]*"|`(?!\$\{)[^`]*`)/g),
    ...code[f].matchAll(/\b(?:it|item|mi)\("\w+", ["`]/g),
  ]
    .filter((m) => !/value: [^,{}]*, $/.test(code[f].slice(Math.max(0, m.index - 60), m.index)))
    .map((m) => `${f.split("/").pop()} ${m[0].slice(0, 40)}`),
);
check('เมนูทุกไฟล์ไม่มีชื่อข้อเขียนตรง ๆ ใช้ L("รหัส") ทั้งหมด', raw.length === 0, raw.slice(0, 6).join(" | "));
const used = new Set(MENUS.flatMap((f) => [...code[f].matchAll(/\bL\("(\w+)"/g)].map((m) => m[1])));
const missing = [...used].filter((k) => !(k in KEYS)),
  orphan = Object.keys(KEYS).filter((k) => !used.has(k));
check("ทุกรหัสที่เมนูเรียกมีในไฟล์กลาง", missing.length === 0, missing.join(" "));
check("ทุกชื่อในไฟล์กลางมีเมนูใช้ ไม่มีชื่อค้าง", orphan.length === 0, orphan.join(" "));
const byText = {};
for (const [k, v] of Object.entries(KEYS)) (byText[v] ??= []).push(k);
const dup = Object.entries(byText).filter(([, ks]) => ks.length > 1);
check(
  "ชื่อเดียวกันใช้รหัสเดียว ไม่มีข้อความซ้ำสองรหัส แก้ที่เดียวเปลี่ยนทุกเมนู",
  dup.length === 0,
  dup.map(([v, ks]) => `${v}=${ks.join(",")}`).join(" | "),
);
// ตัวอย่างที่พี่กันยก ข้อ MediaInfo ของชั้นวางกับทะเบียนหน้าตั้งค่าใช้รหัสเดียวกัน
const infoKey = byText["MediaInfo"]?.[0];
check(
  "ข้อ MediaInfo ในเมนูชั้นวางกับทะเบียนหน้าตั้งค่าใช้รหัสเดียวกัน",
  !!infoKey &&
    code["src/pages/shelf/MovieMenu.tsx"].includes(`L("${infoKey}")`) &&
    code["src/lib/ctxMenuList.ts"].includes(`L("${infoKey}")`),
  String(infoKey),
);
const ph = Object.entries(KEYS)
  .filter(([, v]) => /\{\w+\}/.test(v))
  .map(([k]) => k);
const phOk = ph.every((k) => MENUS.some((f) => new RegExp(`L\\("${k}", \\{`).test(code[f])));
check("ชื่อที่มีป้ายตัวแปรทุกตัวเรียกพร้อมค่า", phOk, ph.join(" "));
check(
  "ช่องกรอก ช่องเลือก กล่องพิมพ์หลายบรรทัดทั้งโปรแกรมรับฟอนต์จากหน้า (Sarabun)",
  /(^|\n)input,\s*textarea,\s*select\s*\{\s*font-family:\s*inherit;\s*\}/.test(rd("src/styles/app/base.css")),
);
check("ตัวช่วย L เติมค่าลงป้ายตัวแปร", /export function L\(k: CtxLabel, v\?: Record<string, string \| number>\)/.test(lab));
// เมนูที่ใช้แต่ละชื่อ แท็บชื่อข้อแสดงไว้ เป็นแผนที่ว่าชื่อนี้ขึ้นที่ไหน · node scripts/check-ctx-labels.mjs --update เขียนไฟล์ใหม่
const NAME = {
  MovieMenu: "ชั้นวาง",
  WatchMenu: "หน้าดูหนัง",
  graphMenus: "กราฟเสียง",
  linkMenu: "จับคู่ปก",
  checkMenu: "ตรวจไฟล์",
  galleryMenu: "คลังภาพ",
  GrabParts: "หน้าเฟรม",
  RestPeek: "ภาพขยายหน้าเฟรม",
  RestViewer: "ภาพขยายหน้าเฟรม",
  DetailFrames: "แผงขวาชั้นวาง",
  saveMenu: "เมนูบันทึกภาพ",
  menuItems: "เมนูภาพทุกหน้า",
  FolderMenu: "เมนูโฟลเดอร์",
  SortMenu: "เมนูเรียงและกรอง",
  JavActressesView: "นักแสดงที่ชอบ",
  watchItems: "ชั้นวาง",
  ctxMenuList: "ช่องติ๊กหน้าตั้งค่า",
  JavTagChips: "ชิปแท็กคลังหนังผู้ใหญ่",
  shelfActs: "ไฟล์ที่แปลงแล้ว",
};
const usesNow = {};
for (const k of Object.keys(KEYS))
  usesNow[k] = [
    ...new Set(
      MENUS.filter((f) => new RegExp(`\\bL\\("${k}"`).test(code[f])).map(
        (f) =>
          NAME[
            f
              .split("/")
              .pop()
              .replace(/\.tsx?$/, "")
          ],
      ),
    ),
  ];
const usesTxt = JSON.stringify(usesNow, null, 2) + "\n";
// ไฟล์เมนูใหม่ต้องมีชื่อเรียกใน NAME ไม่งั้นไฟล์จดการใช้ได้ค่าว่าง แท็บชื่อข้อล้ม (BUGS ข้อ 584.145 เจอตอนเพิ่ม JavTagChips)
check(
  "ทุกไฟล์เมนูมีชื่อเรียกในตาราง NAME",
  MENUS.every(
    (f) =>
      NAME[
        f
          .split("/")
          .pop()
          .replace(/\.tsx?$/, "")
      ],
  ),
  MENUS.filter(
    (f) =>
      !NAME[
        f
          .split("/")
          .pop()
          .replace(/\.tsx?$/, "")
      ],
  ).join(" "),
);
if (process.argv.includes("--update")) writeFileSync(join(ROOT, "src/lib/ctxLabelUses.json"), usesTxt);
let usesFile = "";
try {
  usesFile = rd("src/lib/ctxLabelUses.json");
} catch {
  /* ยังไม่มีไฟล์ ตก */
}
check(
  "ไฟล์เมนูที่ใช้แต่ละชื่อ (ctxLabelUses.json) ตรงกับโค้ดปัจจุบัน",
  usesFile === usesTxt,
  "รัน node scripts/check-ctx-labels.mjs --update",
);
const tabSrc = rd("src/pages/settings/CtxLabelsTab.tsx"),
  setSrc = rd("src/pages/settings/SetCtxMenus.tsx");
check(
  "แท็บชื่อข้อกับช่องแก้หน้าหมายเหตุใช้ช่องพิมพ์ไทย ThaiInput ไม่ใช้ input เปล่า",
  /<ThaiInput /.test(tabSrc) && !/<input /.test(tabSrc) && !/<input /.test(rd("src/pages/settings/tips/TipEditor.tsx")),
);
check(
  "หน้าตั้งค่าเมนูคลิกขวามีแท็บชื่อข้อ แก้ได้เฉพาะโหมดพัฒนา บันทึกเขียนไฟล์ทั้งไฟล์",
  /<CtxLabelsTab \/>/.test(setSrc) &&
    /import\.meta\.env\.DEV/.test(tabSrc) &&
    /ctxLabelsApi\.save\(ctxLabelsText\(next\)\)/.test(tabSrc),
);

// ---------- ② หน้าจอ
if (!process.argv.includes("--no-ui")) {
  if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
  const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
  const up = async () => {
    try {
      return (await fetch(URL)).ok;
    } catch {
      return false;
    }
  };
  let vite = null;
  if (!(await up())) {
    vite = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", "1420", "--strictPort"], {
      stdio: "ignore",
      shell: process.platform === "win32",
    });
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
    const nav = (t) =>
      p.evaluate(
        (t) =>
          [...document.querySelectorAll("[data-navbar] button")]
            .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
            ?.click(),
        t,
      );
    const openTab = async () => {
      await nav("ตั้งค่า");
      await p.waitForSelector("[data-setnav=ctxmenu]");
      await p.click("[data-setnav=ctxmenu]");
      await p.waitForTimeout(300);
      await p.evaluate(() =>
        [...document.querySelectorAll("[data-ctxtabs] button")].find((x) => x.textContent.trim() === "ชื่อข้อ")?.click(),
      );
      await p.waitForTimeout(300);
    };
    await openTab();
    const rows = await p.$$eval("[data-ctxlab-row]", (a) => a.length);
    check("แท็บชื่อข้อขึ้นทุกชื่อในไฟล์กลาง", rows === Object.keys(KEYS).length, `${rows} จาก ${Object.keys(KEYS).length}`);
    const many = await p.$$eval("[data-ctxlab-many]", (a) => a.length);
    // จำนวนกลุ่มที่มีหลายรหัสคิดจากไฟล์กลาง ไม่ล็อกเลขตายตัว รวมชื่อซ้ำแล้วกลุ่มลดลงได้ (BUGS ข้อ 583.5 เดิมล็อกตั้งแต่ 20 กลุ่ม)
    const groups = {};
    for (const k of Object.keys(KEYS)) {
      const g = k.replace(/\d+$/, "");
      groups[g] = (groups[g] ?? 0) + 1;
    }
    const wantGroups = Object.values(groups).filter((n) => n > 1).length;
    check(
      "ชื่อที่ความหมายเดียวกันอยู่กลุ่มเดียวกันพร้อมป้ายเขียนต่างกันกี่แบบ ครบทุกกลุ่มที่มีหลายรหัส",
      many === wantGroups,
      String(many) + " จาก " + wantGroups,
    );
    // ช่องกรอกทุกช่องในกรอบกลุ่มกับนอกกรอบ เริ่มตรงกัน กว้างเท่ากัน สูงเท่ากัน (BUGS ข้อ 491.5 พี่กันสั่ง "ช่องกรอกต้องขนาดเท่ากันนะ")
    const box = await p.evaluate(() => {
      const r = [...document.querySelectorAll("[data-ctxlab-row] input")].map((x) => x.getBoundingClientRect());
      const u = (f) => [...new Set(r.map((q) => Math.round(f(q))))];
      return { l: u((q) => q.left), w: u((q) => q.width), h: u((q) => q.height) };
    });
    check(
      "ช่องกรอกชื่อข้อทุกช่องเริ่มตรงกัน กว้างเท่ากัน สูงเท่ากัน ทั้งในกรอบกลุ่มและนอกกรอบ",
      box.l.length === 1 && box.w.length === 1 && box.h.length === 1,
      JSON.stringify(box),
    );
    // ฟอนต์ในช่องกรอกเป็น Sarabun ไม่ใช่ Arial ของเบราว์เซอร์ (BUGS ข้อ 494 พี่กันทัก "เราใช้สาราบัญ เอา aeial มาทำไม")
    const fonts = await p.evaluate(() => [
      ...new Set(
        [...document.querySelectorAll("[data-ctxlabels] input")].map((x) =>
          getComputedStyle(x).fontFamily.split(",")[0].trim(),
        ),
      ),
    ]);
    check("ช่องกรอกชื่อข้อกับช่องค้นหาใช้ฟอนต์ Sarabun", fonts.length === 1 && fonts[0] === "Sarabun", JSON.stringify(fonts));
    // สระบนสระล่างไม่โดนตัด ช่องพิมพ์ของเบราว์เซอร์ตัดสระล่างที่ตำแหน่งตายตัว ปรับความสูงบรรทัดไม่หาย (ทดลองวัดพิกเซล 13 ธ.ค. 2569)
    // จึงใช้ ThaiInput ที่วาดตัวหนังสือแยกชั้น ช่องพิมพ์จริงตัวหนังสือโปร่งใส ชั้นวาดล้นบนล่างได้ (BUGS ข้อ 495 พี่กันทัก "สระอูโดนตัด ฝากดูเรื่องสระด้วย")
    const vow = await p.evaluate(() =>
      [...document.querySelectorAll("[data-ctxlab-row]")].map((r) => {
        const inp = r.querySelector("input"),
          draw = r.querySelector(".sb-draw");
        return {
          draw: !!draw && draw.textContent === inp.value,
          clear: getComputedStyle(inp).color === "rgba(0, 0, 0, 0)",
        };
      }),
    );
    check(
      "ช่องกรอกชื่อข้อทุกช่องวาดตัวหนังสือแยกชั้น (ThaiInput) ช่องพิมพ์จริงโปร่งใส สระล่างไม่โดนตัด",
      vow.length > 100 && vow.every((x) => x.draw && x.clear),
      JSON.stringify(vow.filter((x) => !x.draw || !x.clear).length),
    );
    const use = await p.textContent(`[data-ctxlab-row="${infoKey}"] [data-ctxlab-uses]`);
    check(
      "แถว MediaInfo บอกว่าใช้ในเมนูชั้นวาง ตรวจไฟล์ และช่องติ๊กหน้าตั้งค่า",
      ["ชั้นวาง", "ตรวจไฟล์", "ช่องติ๊กหน้าตั้งค่า"].every((x) => use.includes(x)),
      use,
    );
    check(
      "โหมดพัฒนาขึ้นป้ายแก้ได้ ปุ่มบันทึกกดไม่ได้จนกว่าจะแก้",
      (await p.getAttribute("[data-ctxlab-mode]", "data-ctxlab-mode")) === "edit" &&
        (await p.getAttribute("[data-ctxlab-save]", "aria-disabled")) === "true",
    );
    // ThaiInput ย้ายขีดไปท้ายคำตอนโฟกัส ล้างช่องก่อนแล้วค่อยพิมพ์ใหม่
    await p.fill(`[data-ctxlab-row="${infoKey}"] input`, "");
    await p.fill(`[data-ctxlab-row="${infoKey}"] input`, "มิเดียอินโฟ");
    await p.waitForTimeout(150);
    await p.evaluate(() => {
      window.__ctxLabelsSaved = [];
      window.__ctxLabelsSaveFail = "ดิสก์เต็ม";
    });
    await p.click("[data-ctxlab-save]");
    await p.waitForTimeout(250);
    check(
      "บันทึกไม่สำเร็จ ข้อความค้าง ที่แก้ยังอยู่",
      !!(await p.$("[data-ctxlab-err]")) && (await p.inputValue(`[data-ctxlab-row="${infoKey}"] input`)) === "มิเดียอินโฟ",
    );
    await p.evaluate(() => {
      window.__ctxLabelsSaveFail = null;
      window.__ctxLabelsSaved = [];
    });
    await p.click("[data-ctxlab-save]");
    await p.waitForTimeout(300);
    const saved = await p.evaluate(() => window.__ctxLabelsSaved);
    let okFile = false;
    try {
      const j = JSON.parse(saved[0].json);
      okFile = j[infoKey] === "มิเดียอินโฟ" && Object.keys(j).length === Object.keys(KEYS).length;
    } catch {
      /* อ่านไม่ได้ ตก */
    }
    check("บันทึกแล้วส่งไฟล์ชื่อข้อทั้งไฟล์ที่มีชื่อใหม่ไปเขียน ชื่ออื่นครบ", saved.length === 1 && okFile, JSON.stringify(saved.length));
    // เมนูจริงสองเมนูเปลี่ยนตาม
    await nav("ชั้นวางหนัง");
    await p.waitForTimeout(500);
    const bk = await p.evaluate(() => {
      const r = document.querySelector(".book[data-mid]").getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await p.mouse.click(bk.x, bk.y, { button: "right" });
    await p.waitForTimeout(400);
    const shelfInfo = await p.evaluate(() =>
      document.querySelector("[data-ctxmenu] [data-mm=info]")?.textContent.trim(),
    );
    await p.keyboard.press("Escape");
    await p.waitForTimeout(150);
    await nav("ตรวจไฟล์");
    await p.waitForTimeout(500);
    const row = await p.evaluate(() => {
      const r = document.querySelector("[data-ckrow]")?.getBoundingClientRect();
      return r ? { x: r.left + 260, y: r.top + r.height / 2 } : null;
    });
    let checkInfo = null;
    if (row) {
      await p.mouse.click(row.x, row.y, { button: "right" });
      await p.waitForTimeout(400);
      checkInfo = await p.evaluate(() => document.querySelector("[data-ctxmenu] [data-mm=info]")?.textContent.trim());
      await p.keyboard.press("Escape");
    }
    check(
      "แก้ชื่อในแท็บแล้วเมนูชั้นวางกับเมนูหน้าตรวจไฟล์ขึ้นชื่อใหม่ทั้งคู่",
      shelfInfo === "มิเดียอินโฟ" && checkInfo === "มิเดียอินโฟ",
      JSON.stringify({ shelfInfo, checkInfo }),
    );
    await p.evaluate(() => {
      window.__ctxLabelsReadOnly = true;
    });
    await openTab();
    check(
      "ตัวติดตั้งดูได้อย่างเดียว ไม่มีช่องแก้ ไม่มีปุ่มบันทึก",
      (await p.getAttribute("[data-ctxlab-mode]", "data-ctxlab-mode")) === "view" &&
        !(await p.$("[data-ctxlab-row] input")) &&
        !(await p.$("[data-ctxlab-save]")),
    );
    const dots = await p.evaluate(
      () => (document.querySelector("[data-ctxlabels]").innerText.match(/·/g) ?? []).length,
    );
    check("แท็บชื่อข้อไม่มีจุดกลางคั่น", dots === 0, String(dots));
    check("หน้าไม่มีข้อผิดพลาดใหม่", errs.length <= 2, errs.join(" | "));
  } catch (e) {
    check("ขั้นหน้าจอทำได้จนจบ", false, String(e.message).split("\n")[0]);
  } finally {
    await b.close();
    if (vite) vite.kill();
  }
}
console.log(`\nผ่าน ${pass} จาก ${pass + failN} ข้อ`);
process.exit(failN ? 1 : 0);

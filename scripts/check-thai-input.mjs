// ตัวตรวจช่องกรอกตัวหนังสือทุกช่องใช้ ThaiInput สระล่างไม่โดนตัด (BUGS ข้อ 495 495.1)
// ① อ่านซอร์ส ช่องกรอกแบบของ Chrome ที่เหลือต้องเป็นช่องตัวเลขหรือเวลาเท่านั้น
// ② หน้าจอผ่านระบบจำลอง ถ่ายตัวหนังสือในช่องค้นภาษากับช่องค้นในดรอปดาวน์ วัดความสูงหมึกเทียบกล่องธรรมดาที่ไม่ตัด · ใส่ --no-ui ข้ามข้อหน้าจอ
// รัน node scripts/check-thai-input.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { createRequire } from "module";
import { readFileSync, readdirSync, statSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import { openVite } from "./lib/open-vite.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (f) => readFileSync(join(ROOT, f), "utf8").replace(/\r\n/g, "\n");
let pass = 0,
  failN = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else failN++;
  console.log(`${ok ? "ผ่าน" : "ตก  "} ${name}${ok ? "" : "  " + info}`);
};

// ---------- ① ซอร์ส
const walk = (d) =>
  readdirSync(d).flatMap((n) => {
    const f = join(d, n);
    return statSync(f).isDirectory() ? walk(f) : n.endsWith(".tsx") ? [f] : [];
  });
const files = walk(join(ROOT, "src"))
  .map((f) => relative(ROOT, f).replace(/\\/g, "/"))
  .filter((f) => !f.startsWith("src/mockups/"));
const SKIP = new Set(["src/components/ThaiInput.tsx", "src/components/SearchBox.tsx"]); // สองตัวนี้คือโครงสามชั้นเอง
// ช่องของ Chrome ที่ยังใช้ได้ ชนิดที่ไม่มีตัวหนังสือ หรือช่องตัวเลขเวลา (inputMode type=number หรือป้าย data-digits)
const NOTEXT = /type="(checkbox|radio|range|file|color|hidden)"/;
const DIGITS = /inputMode=|type="number"|\bdata-digits\b/;
const bad = [];
let nativeDigits = 0;
for (const f of files) {
  if (SKIP.has(f)) continue;
  const s = rd(f);
  for (const m of s.matchAll(/<input\b[^>]*?\/>|<input\b[\s\S]*?\/>/g)) {
    const tag = m[0];
    if (NOTEXT.test(tag)) continue;
    if (DIGITS.test(tag)) {
      nativeDigits++;
      continue;
    }
    bad.push(`${f}:${s.slice(0, m.index).split("\n").length}`);
  }
}
check("ช่องกรอกแบบของ Chrome ที่เหลือเป็นช่องตัวเลขหรือเวลาทั้งหมด ช่องตัวหนังสือใช้ ThaiInput", bad.length === 0, bad.join(" | "));
check("ยังนับช่องตัวเลขเจอ ตัวอ่านซอร์สไม่หลุด", nativeDigits >= 30, String(nativeDigits));
// ไฟล์ที่เปลี่ยนเป็น ThaiInput ใน 495.1 ต้องยังใช้อยู่
const MUST = [
  "src/components/subviewer/TextView.tsx",
  "src/components/subedit/PgsPreview.tsx",
  "src/components/subedit/SubEditFields.tsx",
  "src/components/subedit/FontDialog.tsx",
  "src/components/subedit/StyleEditor.tsx",
  "src/components/subedit/cmd/SelectDialog.tsx",
  "src/components/subedit/cmd/FindDialog.tsx",
  "src/components/subedit/PropsDialog.tsx",
  "src/components/dropdown/DdMenu.tsx",
  "src/pages/av/LangPicker.tsx",
  "src/pages/shelf/JavActressAliases.tsx",
  "src/pages/settings/UserDictDialog.tsx",
  "src/pages/settings/rows.tsx",
  "src/pages/ocr/dlg/DbChars.tsx",
  "src/pages/ocr/dlg/DbGlyph.tsx",
  "src/pages/ocr/dlg/HistGlyph.tsx",
  "src/pages/ocr/dlg/InspGrid.tsx",
  "src/pages/ocr/dlg/OptionsDialog.tsx",
  "src/pages/ocr/dlg/TeachDialog.tsx",
  "src/pages/ocr/dlg/TrainFonts.tsx",
  "src/pages/ocr/dlg/TrainForm.tsx",
  "src/pages/ocr/dlg/UnknownDialog.tsx",
  "src/browser/BrowserBar.tsx",
  "src/pages/settings/CtxLabelsTab.tsx",
  "src/pages/settings/tips/TipEditor.tsx",
];
const lost = MUST.filter((f) => !/<ThaiInput\b/.test(rd(f)));
check("ไฟล์ที่เปลี่ยนใน 495.1 ยังใช้ ThaiInput ครบ", lost.length === 0, lost.join(" "));
const dd = rd("src/components/dropdown/DdMenu.tsx");
check(
  "ช่องค้นในดรอปดาวน์ยังมีป้าย data-ddsearch บนช่องพิมพ์จริง ตัวตรวจอื่นหาเจอ",
  /ThaiInput[^>]*inputProps=\{\{ "data-ddsearch": "" \}\}/.test(dd),
);
const ti = rd("src/components/ThaiInput.tsx");
check(
  "ThaiInput รับ className style fontSize disabled selectOnFocus inputProps",
  ["className", "style", "fontSize", "disabled", "selectOnFocus", "inputProps"].every((k) =>
    new RegExp(`\\b${k}\\?:`).test(ti),
  ),
);
const base = rd("src/styles/app/base.css");
check(
  "ช่องกรอกทุกชนิดรับฟอนต์จากหน้า ไม่ตกไป Arial (ข้อ 494)",
  /input,\s*textarea,\s*select\s*\{\s*font-family: inherit;/.test(base),
);
check("ไม่มีกฎ line-height ของช่องกรอกที่ลองแล้วไม่ได้ผลค้างอยู่ (ข้อ 495)", !/\binput\s*\{[^}]*line-height/.test(base));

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
    vite = openVite();
    for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  }
  const { chromium } = createRequire(import.meta.url)("playwright");
  const b = await chromium.launch();
  const SAB = process.env.SABOTAGE === "1"; // พิสูจน์ว่าตัวตรวจแดง ซ่อนชั้นวาดแล้วโชว์ตัวหนังสือของช่อง Chrome แทน
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 3 });
    p.setDefaultTimeout(6000);
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(URL);
    await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
    await p.waitForTimeout(2200);
    if (SAB)
      await p.addStyleTag({ content: ".sb-draw{visibility:hidden!important} .sb-field input{color:#222!important}" });
    await p.addStyleTag({ content: "*{caret-color:transparent!important}" });
    const nav = (t) =>
      p.evaluate(
        (t) =>
          [...document.querySelectorAll("[data-navbar] button")]
            .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
            ?.click(),
        t,
      );
    const TEXT = "ปุ่ญูฎฏ";
    // ความสูงหมึกของตัวหนังสือ ถ่ายสองรูป มีตัวหนังสือกับตัวหนังสือโปร่งใส ต่างกันตรงไหนคือหมึก
    const ink = async (sel, hide) => {
      const r = await p.$eval(sel, (e) => {
        const x = e.getBoundingClientRect();
        return { x: x.left, y: x.top - 12, width: x.width, height: x.height + 24 };
      });
      const a = await p.screenshot({ clip: r });
      await p.evaluate((h) => {
        const st = document.createElement("style");
        st.id = "__inkhide";
        st.textContent = h;
        document.head.append(st);
      }, hide);
      const z = await p.screenshot({ clip: r });
      await p.evaluate(() => document.getElementById("__inkhide")?.remove());
      return p.evaluate(
        async ([a, z]) => {
          const load = (s) =>
            new Promise((ok) => {
              const i = new Image();
              i.onload = () => ok(i);
              i.src = "data:image/png;base64," + s;
            });
          const [ia, iz] = await Promise.all([load(a), load(z)]);
          const px = (i) => {
            const c = document.createElement("canvas");
            c.width = i.width;
            c.height = i.height;
            const g = c.getContext("2d");
            g.drawImage(i, 0, 0);
            return g.getImageData(0, 0, i.width, i.height).data;
          };
          const da = px(ia),
            dz = px(iz);
          let top = -1,
            bot = -1;
          for (let y = 0; y < ia.height; y++)
            for (let x = 0; x < ia.width; x++) {
              const k = (y * ia.width + x) * 4;
              if (Math.abs(da[k] - dz[k]) + Math.abs(da[k + 1] - dz[k + 1]) + Math.abs(da[k + 2] - dz[k + 2]) > 60) {
                if (top < 0) top = y;
                bot = y;
                break;
              }
            }
          return top < 0 ? 0 : bot - top + 1;
        },
        [a.toString("base64"), z.toString("base64")],
      );
    };
    // กล่องธรรมดาฟอนต์เดียวกัน ไม่มีอะไรตัด เป็นความสูงหมึกที่ถูก
    const refInk = async (sel) => {
      await p.$eval(
        sel,
        (e, t) => {
          const d = e.querySelector(".sb-draw") ?? e,
            cs = getComputedStyle(d);
          const r = document.createElement("div");
          r.id = "__inkref";
          r.style.cssText = `position:fixed;left:20px;top:300px;padding:20px;background:#fff;color:#222;z-index:99999;font-family:${cs.fontFamily};font-size:${cs.fontSize};font-weight:${cs.fontWeight};font-style:${cs.fontStyle};letter-spacing:${cs.letterSpacing};white-space:pre`;
          r.textContent = t;
          document.body.append(r);
        },
        TEXT,
      );
      const h = await ink("#__inkref", "#__inkref{color:transparent!important}");
      await p.evaluate(() => document.getElementById("__inkref")?.remove());
      return h;
    };
    const HIDE = ".sb-draw,.sb-field input{color:transparent!important;-webkit-text-fill-color:transparent!important}";

    // ช่องค้นภาษา หน้าเสียงและซับ
    await nav("เสียงและซับ");
    await p.waitForTimeout(600);
    await p.evaluate(
      (x) => window.__emit("tauri://drag-drop", { paths: [x], position: { x: 700, y: 400 } }),
      "D:\\หนัง\\ดาวเหนือ (2023).mkv",
    );
    await p.waitForTimeout(1800);
    await p.click('button[aria-label^="ภาษาของ"]');
    await p.waitForTimeout(400);
    await p.keyboard.type(TEXT);
    await p.waitForTimeout(300);
    const lq = await p.evaluate(() => {
      const w = document.querySelector(".lsearch .inp.lq"),
        i = w?.querySelector("input");
      return (
        w && {
          color: getComputedStyle(i).color,
          draw: w.querySelector(".sb-draw")?.textContent,
          focus: document.activeElement === i,
        }
      );
    });
    check(
      "ช่องค้นภาษาเป็น ThaiInput ตัวหนังสือของช่องจริงโปร่งใส ชั้นวาดแสดงคำที่พิมพ์ โฟกัสอยู่ในช่อง",
      !!lq && lq.color === "rgba(0, 0, 0, 0)" && lq.draw === TEXT && lq.focus,
      JSON.stringify(lq),
    );
    const [lqInk, lqRef] = [await ink(".lsearch .inp.lq", HIDE), await refInk(".lsearch .inp.lq")];
    check(
      "ช่องค้นภาษา สระล่างกับหางตัวอักษรไม่โดนตัด หมึกสูงเท่ากล่องธรรมดา",
      lqRef > 0 && Math.abs(lqInk - lqRef) <= 3,
      `ช่อง ${lqInk} กล่องธรรมดา ${lqRef} จุด (ภาพ 3 เท่า)`,
    );
    await p.keyboard.press("Escape");
    await p.waitForTimeout(300);

    // ช่องค้นในดรอปดาวน์ คิวแปลงเสียง หน้ากราฟเสียง
    await nav("กราฟเสียง");
    await p.waitForTimeout(500);
    await p.click("[data-gmode=convert]");
    await p.waitForTimeout(500);
    await p.evaluate(
      (ps) => window.__emit("tauri://drag-drop", { paths: ps, position: { x: 900, y: 400 } }),
      ["D:\\เพลง\\เพลงที่ 1.flac", "D:\\เพลง\\เพลงที่ 2.flac"],
    );
    await p.waitForTimeout(2500);
    await p.locator("button[aria-label^='ปลายทาง']").first().click();
    await p.waitForTimeout(400);
    await p.keyboard.type(TEXT);
    await p.waitForTimeout(300);
    const dq = await p.evaluate(() => {
      const w = document.querySelector(".menu .ddsearch .inp.ddq"),
        i = w?.querySelector("input");
      return (
        w && {
          color: getComputedStyle(i).color,
          draw: w.querySelector(".sb-draw")?.textContent,
          focus: document.activeElement === i,
          ds: i.hasAttribute("data-ddsearch"),
          h: Math.round(w.getBoundingClientRect().height),
        }
      );
    });
    check(
      "ช่องค้นในดรอปดาวน์เป็น ThaiInput มีป้าย data-ddsearch โฟกัสอยู่ในช่อง",
      !!dq && dq.color === "rgba(0, 0, 0, 0)" && dq.draw === TEXT && dq.focus && dq.ds,
      JSON.stringify(dq),
    );
    check("ช่องค้นในดรอปดาวน์สูง 30 เท่าเดิม", dq?.h === 30, String(dq?.h));
    const [ddInk, ddRef] = [await ink(".menu .ddsearch .inp.ddq", HIDE), await refInk(".menu .ddsearch .inp.ddq")];
    check(
      "ช่องค้นในดรอปดาวน์ สระล่างกับหางตัวอักษรไม่โดนตัด หมึกสูงเท่ากล่องธรรมดา",
      ddRef > 0 && Math.abs(ddInk - ddRef) <= 3,
      `ช่อง ${ddInk} กล่องธรรมดา ${ddRef} จุด (ภาพ 3 เท่า)`,
    );
    await p.keyboard.press("Escape");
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

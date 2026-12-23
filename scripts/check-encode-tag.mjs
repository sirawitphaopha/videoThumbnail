// ป้ายของไฟล์ที่แปลงเองบนชั้นวางเดิม ใต้ปก ในตาราง และแถวในแผงรายละเอียด (BUGS ข้อ 1105) · หน้าจำลอง ต้องมี vite พอร์ต 1420
// node scripts/check-encode-tag.mjs [--red]  ตัวหลังทำให้ป้ายไม่ขึ้น แดงแล้วแปลว่าจับได้
import { mkdirSync } from "node:fs";
import "./lib/browsers.mjs";
import { chromium } from "playwright";

const RED = process.argv.includes("--red"),
  OUT = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.5",
  LONG = "SVT-AV1 crf 30.25 preset 4 10 บิต ตัดขอบดำ คืนฟิล์ม ลดนอยส์ ย่อเหลือ 1080p";
mkdirSync(OUT, { recursive: true });
let bad = 0,
  count = 0;
const check = (name, ok, got) => {
  count++;
  if (!ok) bad++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : "  · " + JSON.stringify(got)}`);
};

const b = await chromium.launch();
/** เปิดชั้นวางที่มีไฟล์แปลงเองสองเรื่อง */
async function shelf({ width, height, dark, view }) {
  const p = await b.newPage({ viewport: { width, height } });
  if (RED)
    await p.route("**/shelf/EncodeMark.tsx*", async (r) => {
      const from = await r.fetch();
      await r.fulfill({ response: from, body: (await from.text()).replaceAll("m.encode", "m.nothing") });
    });
  await p.addInitScript(
    ({ LONG, dark }) => {
      if (dark) localStorage.setItem("theme-pink", "night");
      const AF = (async () => {}).constructor;
      window.__fxOver = {};
      window.__fxOverBase = {
        get_library: (x) => {
          const o = window.__fxOver;
          window.__fxOver = undefined;
          const r = window.__TAURI_INTERNALS__.invoke("get_library", x);
          window.__fxOver = o;
          return r;
        },
      };
      window.__fxOver.get_library = new AF(
        "a",
        `const r = structuredClone(await window.__fxOverBase.get_library(a));
         r.movies[0].encode = { id: "e1", again: 1, line: "x265 crf 20 preset slow 10 บิต", adult: false };
         r.movies[1].encode = { id: "e2", again: 3, line: ${JSON.stringify(LONG)}, adult: false };
         return r;`,
      );
    },
    { LONG, dark },
  );
  await p.goto("http://localhost:1420/docs/mockups/theme-live-app.html");
  await p.waitForSelector("[data-mid]");
  if (view === "table") {
    await p.locator('[role="group"][aria-label="มุมมอง"]:visible button').nth(1).click({ timeout: 5000 });
    await p.waitForSelector("tr[data-mid]");
  }
  await p.waitForTimeout(600);
  return p;
}
/** ป้ายของเรื่องนี้ ข้อความ อยู่ในการ์ดของตัวเอง และไม่มีอะไรทับ */
const tags = (p, id) =>
  p.evaluate((id) => {
    const box = document.querySelector(`[data-mid="${id}"]`);
    box.querySelector("[data-encode-tag]")?.scrollIntoView({ block: "center" });
    const card = box.getBoundingClientRect();
    return [...box.querySelectorAll("[data-encode-tag],[data-encode-format]")].map((e) => {
      const r = e.getBoundingClientRect(),
        top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        text: e.textContent.trim(),
        inside: r.width > 0 && r.left >= card.left - 1 && r.right <= card.right + 1,
        cut: e.scrollWidth > e.clientWidth + 1,
        top: e.contains(top),
      };
    });
  }, id);

async function run(name, opt) {
  const p = await shelf(opt);
  for (const [id, want] of [
    ["m0", "Encode H.264"],
    ["m1", "Encode H.265"],
  ]) {
    const got = await tags(p, id),
      one = opt.view === "table";
    check(`${name} ${id} ขึ้นป้าย ${want}`, got.map((t) => t.text).join(" ") === (one ? "Encode" : want), got);
    check(
      `${name} ${id} ป้ายอยู่ในการ์ด ไม่โดนตัดหรือทับ`,
      got.length === (one ? 1 : 2) && got.every((t) => t.inside && !t.cut && t.top),
      got,
    );
  }
  if (opt.view === "table") {
    const [made, plain] = await p.evaluate(() =>
      ["m1", "m2"].map((id) => document.querySelector(`tr[data-mid="${id}"] .lvstars`).getBoundingClientRect().height),
    );
    check(`${name} ป้ายอยู่บรรทัดเดียวกับดาว แถวไม่สูงขึ้น`, made - plain <= 4, { made, plain });
  }
  check(`${name} หนังปกติไม่มีป้าย`, !(await tags(p, "m2")).length);
  if (!RED) await p.screenshot({ path: `${OUT}/ป้ายชั้นวาง-${name}.png` });
  await p.click('[data-mid="m1"]');
  await p.waitForSelector("[data-detail]");
  await p.waitForTimeout(500);
  const line = await p.evaluate(() => {
    const e = document.querySelector("[data-encode-line]");
    if (!e) return null;
    const r = e.getBoundingClientRect(),
      box = e.closest("[data-detail]").getBoundingClientRect();
    return {
      text: e.innerText.replace(/\s+/g, " ").trim(),
      icons: e.querySelectorAll("svg").length,
      loose: getComputedStyle(e.querySelector(".small")).textAlign === "justify",
      fits: r.left >= box.left && r.right <= box.right && e.scrollWidth <= e.clientWidth + 1,
    };
  });
  check(`${name} แผงรายละเอียดบอกครั้งที่กับค่าที่ใช้`, line?.text === `แปลงซ้ำครั้งที่ 3 ${LONG}`, line);
  check(`${name} แถวในแผงมีไอคอน ค่ายาวไม่ล้นแผง`, line?.icons === 2 && line.fits, line);
  check(`${name} ค่าในแผงชิดซ้าย ตัวอักษรไม่ถ่าง`, line && !line.loose, line);
  if (!RED) await p.screenshot({ path: `${OUT}/แผงรายละเอียด-${name}.png` });
  if (line) {
    await p.click("[data-encode-line]");
    const there = await p
      .waitForSelector('[data-encshelf="normal"]', { state: "attached", timeout: 5000 })
      .catch(() => 0);
    check(`${name} กดแล้วไปชั้นไฟล์ที่แปลงของคลังนั้น`, !!there);
  }
  await p.close();
}
await Promise.all([
  run("การ์ด-1280", { width: 1280, height: 800 }),
  run("การ์ดมืด-1280", { width: 1280, height: 800, dark: true }),
  run("ตาราง-1280", { width: 1280, height: 800, view: "table" }),
  run("การ์ด-2560", { width: 2560, height: 1440 }),
]);
await b.close();
console.log(`\nผ่าน ${count - bad} ไม่ผ่าน ${bad}`);
if (RED) console.log(bad ? "ทำพังแล้วแดง ตัวตรวจจับได้" : "ทำพังแล้วไม่แดง ตัวตรวจโกหก");
process.exit(RED ? (bad ? 0 : 1) : bad ? 1 : 0);

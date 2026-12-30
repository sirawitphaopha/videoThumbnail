// บันทึกชั้นสันกล่องเป็นรูป ในโปรแกรมจริง ทุกทรง หลายขนาด แล้วเปิดไฟล์ที่ได้ดูขนาดกับรอยต่อ (BUGS ข้อ 1399)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-shelf-shot-live.mjs [--keep]
// รูปมีสันปกจริง เขียนลง D:\dev\tmp\ลองบันทึกชั้น แล้วลบทิ้งตอนจบ · ตกแล้วเก็บไว้ให้ดู · --keep เก็บทุกครั้ง · ห้ามเอาเข้า git หรือรายงาน
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = "D:/dev/tmp/ลองบันทึกชั้น",
  FFMPEG = resolve("src-tauri/tools/ffmpeg.exe"),
  /** การ์ดจอวาดทีละช่องกว้างเท่านี้ ต้องตรงกับ TILE ใน shelfShot.ts */
  TILE = 2048;
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const c = await connect();
let bad = 0,
  all = 0;
const check = (name, ok, got = "") => {
  all++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const until = async (js, ms = 15000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) {
    const r = await c.evaluate(js).catch(() => null);
    if (r) return r;
  }
  return null;
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const ff = (args) =>
  execFileSync(FFMPEG, ["-v", "error", "-nostdin", ...args], { windowsHide: true, maxBuffer: 2 ** 29 });
/** ความกว้างสูงจริงของไฟล์ */
const sizeOf = (f) => {
  try {
    execFileSync(FFMPEG, ["-hide_banner", "-i", f], { windowsHide: true, stdio: "pipe" });
  } catch (e) {
    return (
      String(e.stderr)
        .match(/Video:.*?(\d{3,5})x(\d{3,5})/)
        ?.slice(1)
        .map(Number) ?? []
    );
  }
};
/** ชนิดไฟล์จากหัวไฟล์จริง ไม่ดูนามสกุล */
const kind = (f) => {
  if (!existsSync(f)) return "ไม่มีไฟล์";
  const h = readFileSync(f).subarray(0, 12).toString("latin1");
  return h.startsWith("\x89PNG") ? "png" : h.startsWith("\xff\xd8") ? "jpg" : h.endsWith("WEBP") ? "webp" : "อื่น";
};
/** ความต่างเฉลี่ยของสองคอลัมน์หรือสองแถวที่ติดกันตรงตำแหน่ง at เทียบกับเพื่อนบ้าน · ต่อไม่สนิทได้เลขสูงกว่ามาก */
const seam = (f, [w, h], axis, at) => {
  const across = axis === "x",
    crop = across ? `crop=8:${h}:${at - 4}:0` : `crop=${w}:8:0:${at - 4}`,
    px = ff(["-i", f, "-vf", `${crop},format=gray`, "-f", "rawvideo", "-"]),
    line = across ? 8 : w,
    get = (i, k) => (across ? px[k * line + i] : px[i * line + k]),
    long = across ? h : w,
    diff = (i) => {
      let s = 0;
      for (let k = 0; k < long; k++) s += Math.abs(get(i, k) - get(i + 1, k));
      return s / long;
    },
    near = [0, 1, 2, 4, 5, 6].map(diff);
  return { here: +diff(3).toFixed(2), near: +Math.max(...near).toFixed(2) };
};
const NOTE = `document.querySelector("[data-shot-note]")?.innerText`;
const seg = (label) =>
  c.evaluate(
    `[...document.querySelectorAll("[data-shot] button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`,
  );
const pickSize = async (word) => {
  await c.evaluate(`document.querySelector('[data-shot] button[aria-haspopup="listbox"]').click()`);
  await until(`document.querySelectorAll('[role="option"]').length > 3`, 3000);
  await c.evaluate(
    `[...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.trim().startsWith(${JSON.stringify(word)})).click()`,
  );
  await sleep(300);
};
/** จอเล็กปุ่มอยู่ในแผงเพิ่มเติม จอใหญ่อยู่แถบบน (BUGS ข้อ 1404) */
const open = async () => {
  if (!(await c.evaluate(`!!document.querySelector("[data-shelf-shot]")`))) {
    await c.evaluate(`document.querySelector("[data-jav-more]").click()`);
    await until(`!!document.querySelector("[data-shelf-shot]")`, 3000);
  }
  await c.evaluate(`document.querySelector("[data-shelf-shot]").click()`);
  return until(`!!document.querySelector("[data-shot]")`, 5000);
};
const save = async (file) => {
  await c.evaluate(`window.__shelfShotTo = ${JSON.stringify(file.replaceAll("/", "\\"))}`);
  const t = Date.now();
  await c.evaluate(`document.querySelector("[data-shot-save]").click()`);
  await until(`!document.querySelector("[data-shot]")`, 60000);
  return Date.now() - t;
};

const view = (await inv("get_settings")).settings.javView,
  kept = await c.evaluate(`localStorage.getItem("shelfShot")`);
try {
  if (view !== "spine") {
    await inv("set_settings", { patch: { javView: "spine" } });
    await c.evaluate("location.reload()").catch(() => {});
    await sleep(2500);
  }
  await until(`!!document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]')`);
  await c.evaluate(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
  await until(
    `!!document.querySelector("[data-dvdshelf=ready]") && !!document.querySelector("[data-jav-more]") && !!document.querySelector('[data-pageslot="adult"] [data-shelf-tab=all] .cnt')`,
  );
  const movies = await c.evaluate(
    `+document.querySelector('[data-pageslot="adult"] [data-shelf-tab=all] .cnt').textContent`,
  );

  await sleep(4000); // ชั้นข้างหลังโหลดสันของตัวเองให้เสร็จก่อน ไม่งั้นวัดเวลาแย่งกัน
  const from = Date.now();
  await open();
  await seg("แนวนอน 16:9");
  const SEEN = `document.querySelector("[data-shot-see]")?.width > 300`;
  await until(SEEN, 15000);
  check("เปิดหน้าต่างแล้วเห็นตัวอย่างภายใน 3 วินาที ไม่ต้องรอสันครบทั้งคลัง", Date.now() - from < 3000, Date.now() - from);
  await until(`!document.querySelector("[data-shot-look]").ariaBusy`, 30000);
  await pickSize("4K");
  await seg("PNG"); // โปรแกรมจำชนิดไฟล์รอบก่อน ไม่เลือกเองแล้วได้ JPG ในชื่อ .png (BUGS ข้อ 1399.2)
  check(
    "บอกขนาดกับจำนวนเรื่องครบทั้งชั้น",
    (await c.evaluate(NOTE)).includes(`3,840 × 2,160 จุด มีครบ ${movies.toLocaleString("en-US")} เรื่อง`),
    await c.evaluate(NOTE),
  );
  const box =
    await c.evaluate(`(() => { const d = document.querySelector("[data-shot]").closest("[role=dialog]"), r = d.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom - innerHeight, over: [...d.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).length }; })()`);
  check("หน้าต่างอยู่ในจอ ไม่มีของล้น", box.top >= 0 && box.bottom <= 0 && !box.over, box);
  const tall = {};
  for (const s of ["แนวตั้ง 9:16", "จัตุรัส", "เหมือนบนจอ", "แนวนอน 16:9"]) {
    await seg(s);
    await sleep(900);
    tall[s] = await c.evaluate(
      `(() => { const v = document.querySelector("[data-shot-see]"); return [v.width / v.height, v.closest("[role=dialog]").offsetHeight]; })()`,
    );
  }
  const near = (a, b) => Math.abs(a - b) < 0.02;
  check(
    "ตัวอย่างเปลี่ยนทรงตาม",
    near(tall["แนวตั้ง 9:16"][0], 9 / 16) && near(tall["จัตุรัส"][0], 1) && near(tall["แนวนอน 16:9"][0], 16 / 9),
    tall,
  );
  check("สลับทรงแล้วหน้าต่างสูงเท่าเดิม", new Set(Object.values(tall).map((x) => x[1])).size === 1);

  const wide = `${DIR}/กว้าง.png`;
  const ms = await save(wide);
  const s1 = existsSync(wide) ? sizeOf(wide) : [];
  check("บันทึก 4K แนวนอน ได้ไฟล์ขนาดตรง", s1.join() === "3840,2160", {
    size: s1,
    MB: existsSync(wide) && +(statSync(wide).size / 2 ** 20).toFixed(1),
    ms,
  });
  // สันที่อ่านไม่ได้จะกลายเป็นสันปลอม ไฟล์ต่างกันราว 13 KB ต่อเรื่อง · การ์ดจอปัดสีต่างกันได้ไม่กี่ไบต์
  const again = [];
  for (let i = 1; i <= 2; i++) {
    await open();
    const f = `${DIR}/ซ้ำ-${i}.png`;
    await save(f);
    again.push(existsSync(f) ? statSync(f).size : 0);
  }
  check(
    "บันทึกซ้ำได้ภาพเดียวกัน ไม่มีสันหาย",
    again.every((x) => Math.abs(x - statSync(wide).size) < 2048),
    [statSync(wide).size, ...again],
  );
  const lost = await c.evaluate(`document.querySelector(".toasts")?.innerText.includes("อ่านรูปสันไม่ได้")`);
  check("ไม่มีคำเตือนว่าอ่านรูปสันไม่ได้", !lost);
  const sx = seam(wide, s1, "x", TILE),
    sy = seam(wide, s1, "y", TILE);
  check("รอยต่อของช่องที่วาดแยกกันไม่เห็น", sx.here <= sx.near * 1.5 + 1 && sy.here <= sy.near * 1.5 + 1, { sx, sy });

  await open();
  await seg("แนวตั้ง 9:16");
  await pickSize("8K");
  const bars = [await c.evaluate('!!document.querySelector("[data-shot-quality]")')];
  await seg("JPG");
  bars.push(await c.evaluate('!!document.querySelector("[data-shot-quality]")'));
  check("แถบคุณภาพขึ้นเฉพาะ JPG", bars.join() === "false,true", bars);
  const high = `${DIR}/สูง.jpg`,
    ms8 = await save(high);
  check("บันทึก 8K แนวตั้ง JPG ขนาดตรง", existsSync(high) && sizeOf(high).join() === "4320,7680", {
    size: existsSync(high) && sizeOf(high),
    ms: ms8,
  });

  await open();
  await seg("เหมือนบนจอ");
  await seg("WebP");
  await pickSize("กำหนดเอง");
  await until(`!!document.querySelector("[data-shot-side]")`, 3000);
  const type = (v) =>
    c.evaluate(`(() => { const e = document.querySelector("[data-shot-side]"); e.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, "${v}"); e.dispatchEvent(new Event("input", { bubbles: true })); e.blur(); })()`);
  // กวาดเมาส์บนหน้าต่างและบนชั้นข้างหลัง กล่องต้องไม่เด้ง (BUGS ข้อ 1407)
  let popped = false;
  const [scrW, scrH] = await c.evaluate("[innerWidth, innerHeight]");
  for (const [x, y] of [
    [0.5, 0.4],
    [0.5, 0.6],
    [0.93, 0.5],
    [0.24, 0.5],
  ]) {
    await c.move(scrW * x, scrH * y);
    await sleep(120);
    await c.move(scrW * x + 2, scrH * y);
    await sleep(600);
    popped ||= await c.evaluate(`!!document.querySelector("[data-dvdcover]")`);
  }
  check("เปิดหน้าต่างบันทึกอยู่ ชี้แล้วกล่องบนชั้นไม่เด้ง", !popped);
  const cols = await c.evaluate(
    `[...document.querySelectorAll(".shot .setrow > :last-child")].map((e) => { const g = document.createRange(); g.selectNodeContents(e); const b = [...g.getClientRects()].filter((r) => r.width); return [Math.round(Math.min(...b.map((r) => r.left))), Math.round(Math.max(...b.map((r) => r.right))), Math.max(0, e.scrollWidth - e.clientWidth)]; })`,
  );
  check(
    "ช่องทั้งสามแถวขอบซ้ายขวาตรงกัน ไม่มีของล้น",
    cols.length === 3 &&
      cols.every((x) => Math.abs(x[0] - cols[0][0]) <= 1 && Math.abs(x[1] - cols[0][1]) <= 1 && !x[2]),
    cols,
  );
  await c.evaluate(`document.querySelector("[data-shot-look]").click()`);
  const big = await until(
    `(() => { const m = [...document.querySelectorAll("img")].find((i) => i.src.startsWith("blob:") && i.naturalWidth); return m && Math.max(m.naturalWidth, m.naturalHeight); })()`,
    20000,
  );
  check("กดตัวอย่างแล้วเปิดเต็มจอ", big === 3200, big);
  await sleep(500);
  await c.key("Escape");
  await sleep(500);
  check("Esc ปิดเฉพาะตัวอย่าง หน้าต่างบันทึกยังอยู่", await c.evaluate(`!!document.querySelector("[data-shot]")`));
  await type(16000);
  await sleep(400);
  const huge = await c.evaluate(
    `({ note: ${NOTE}, off: document.querySelector("[data-shot-save]").getAttribute("aria-disabled") })`,
  );
  check("ใหญ่เกินบอกเหตุผลและปุ่มบันทึกกดไม่ได้", huge.off === "true" && huge.note.includes("เล็กลง"), huge);
  await type(1500);
  await sleep(400);
  const own = `${DIR}/เอง.webp`;
  await save(own);
  check(
    "กำหนดความกว้างเอง 1500 WebP ขนาดตรง",
    existsSync(own) && sizeOf(own)[0] === 1500,
    existsSync(own) && sizeOf(own),
  );
  const kinds = [wide, high, own].map(kind);
  check("ชนิดไฟล์ข้างในตรงกับที่เลือกทั้งสามแบบ", kinds.join() === "png,jpg,webp", kinds);

  await open();
  check(
    "เปิดใหม่จำทรง ขนาด และชนิดไฟล์รอบก่อน",
    (await c.evaluate(NOTE))?.includes("1,500 ×") &&
      (await c.evaluate(`document.querySelector("[data-shot]").dataset.shot`)) === "screen",
  );
  await c.key("Escape");
  await sleep(900);
  const alive = await c.evaluate(
    `(() => { const g = document.querySelector(".dvd-shelf-cv canvas"); return { n: document.querySelectorAll("canvas").length, lost: (g.getContext("webgl2") ?? g.getContext("webgl"))?.isContextLost() }; })()`,
  );
  check("ปิดแล้วชั้นบนจอยังวาดอยู่", alive.lost === false, alive);
} finally {
  await c
    .evaluate(
      `delete window.__shelfShotTo; ${kept === null ? `localStorage.removeItem("shelfShot")` : `localStorage.setItem("shelfShot", ${JSON.stringify(kept)})`}`,
    )
    .catch(() => {});
  if (view !== "spine") await inv("set_settings", { patch: { javView: view } });
  if (!process.argv.includes("--keep") && !bad) rmSync(DIR, { recursive: true, force: true });
}
console.log(`\n${bad ? "❌" : "✅"} ผ่าน ${all - bad} จาก ${all} ข้อ`);
process.exit(bad ? 1 : 0);

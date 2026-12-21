// ตัวตรวจ AUDIT ข้อ 146 147 158 ในโปรแกรมจริง แถบเลื่อนลอยกับปุ่มที่กดไม่ได้
// 146 เปิดหน้าต่างคัดลอกเป็นข้อความในหน้าตั้งค่า แล้วชี้ขอบขวาของหน้าข้างหลัง แถบเลื่อนไม่โผล่ ลากไม่ได้ และหมุนล้อแล้วหน้าข้างหลังไม่เลื่อน
// 147 หน้าเสียงและซับของหนังที่มีแทร็กเยอะ เลื่อนลงสุดแล้วชี้ขอบขวา แถบเลื่อนไม่ทับแถบวิธีกับแถบปุ่มที่ตรึงล่าง
// 158 กดรวมไฟล์แล้วชี้การ์ดวิธีระหว่างรอ การ์ดที่กดไม่ได้ทั้งตัวที่เลือกและไม่ได้เลือกคงหน้าตาเดิม
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit146-158-real.mjs
// ทำหนังแทร็กเยอะด้วย mkvmerge กับลอกหนัง 4K ทดสอบไป D:\dev\tmp\ชั้นเทสแทร็ก ตั้งไฟล์เดิมเป็นเก็บไว้ชั่วคราว คืนค่าตั้งแล้วลบโฟลเดอร์ตอนจบ
import { mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  AV = "D:\\movie-shelf\\test-media\\สร้าง\\เสียงซับ",
  D = "D:\\dev\\tmp\\ชั้นเทสแทร็ก";
const MANY = `${D}\\แทร็กเยอะ (2025).mkv`,
  BIG = `${D}\\รวมนาน (2025).mkv`,
  DUB = `${AV}\\ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3`;
rmSync(D, { recursive: true, force: true });
mkdirSync(D, { recursive: true });
const extra = [];
for (let i = 0; i < 8; i++) extra.push("--language", `0:${["tha", "jpn", "eng", "kor"][i % 4]}`, DUB);
for (let i = 0; i < 8; i++) extra.push("--language", `0:${["tha", "eng"][i % 2]}`, `${AV}\\ดาวตก (2024).th.srt`);
execFileSync(`${T}/mkvmerge.exe`, ["-q", "-o", MANY, `${AV}\\ดาวตก (2024).mkv`, ...extra]);
// ต่อหนัง 4K สี่รอบให้ไฟล์ใหญ่ราว 900 MB การรวมไฟล์ใช้เวลาพอให้ชี้การ์ดได้ระหว่างรวม
const K4 = "D:\\dev\\tmp\\ชั้นเทสเฟรมพิเศษ\\หนัง 4K (2025).mkv";
execFileSync(`${T}/mkvmerge.exe`, ["-q", "-o", BIG, K4, "+", K4, "+", K4, "+", K4]);
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (f, ms = 20000, ...a) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f, ...a).catch(() => false)) return true;
    await sleep(150);
  }
  return false;
};
const nav = (l) =>
  ev(
    (l) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === l)
        ?.click(),
    l,
  );
const thumb = () =>
  ev(() => {
    const t = [...document.querySelectorAll(".ovthumb")].find((q) => !q.classList.contains("ovthumb-h"));
    return t
      ? { top: parseFloat(t.style.top), h: parseFloat(t.style.height), op: t.style.opacity, pe: t.style.pointerEvents }
      : null;
  });
// กล่องเลื่อนที่ครอบชิ้นที่เลือก
const scrollBoxOf = (sel) =>
  ev((s) => {
    let e = document.querySelector(s);
    while (
      e &&
      e !== document.body &&
      !(e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY))
    )
      e = e.parentElement;
    if (!e || e === document.body) return null;
    e.dataset.t146 = "1";
    const r = e.getBoundingClientRect();
    return {
      x: Math.round(r.right - 6),
      y: Math.round(r.top + r.height * 0.6),
      top: r.top,
      bottom: r.bottom,
      st: e.scrollTop,
    };
  }, sel);
const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { originalAfter: "keep" } });
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  // ---------- 146 ----------
  // หน้าตั้งค่าแสดงทีละหัวข้อ กดเมนูหัวข้อบรรทัดโค้ดก่อน แล้วกดปุ่มคัดลอกด้วยเมาส์จริง
  await nav("ตั้งค่า");
  await sleep(1000);
  await ev(() => document.querySelector('[data-setnav="lines"]')?.click());
  await waitFor(() => !!document.querySelector("[data-lines-copy]")?.offsetParent, 10000);
  await sleep(600);
  await c.click("[data-lines-copy]");
  const dlg = await waitFor(() => {
    const d = document.querySelector("[data-lines-copytext]")?.closest(".dlg");
    return !!d && d.getBoundingClientRect().width > 100;
  }, 8000);
  await sleep(600);
  const box = await scrollBoxOf("[data-lines-copy]");
  await c.move(box.x - 40, box.y);
  await sleep(80);
  await c.move(box.x, box.y);
  await sleep(60);
  const t0 = await thumb();
  await sleep(400);
  const t1 = await thumb();
  await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: box.x, y: box.y, deltaX: 0, deltaY: 600 });
  await sleep(500);
  const st1 = await ev(() => document.querySelector("[data-t146]")?.scrollTop);
  console.log(
    "   146 กล่องเลื่อนของหน้าตั้งค่า",
    JSON.stringify(box),
    "· แถบหลังชี้",
    JSON.stringify(t0),
    JSON.stringify(t1),
    "· เลื่อนหลังหมุนล้อ",
    st1,
  );
  check(
    "AUDIT 146 หน้าต่างคัดลอกเปิดอยู่ ชี้ขอบขวาของหน้าตั้งค่าข้างหลัง แถบเลื่อนไม่โผล่และลากไม่ได้",
    dlg && !!box && [t0, t1].every((t) => !t || (t.op !== "1" && t.pe !== "auto")),
    JSON.stringify({ dlg, t0, t1 }),
  );
  check("AUDIT 146 หมุนล้อตรงขอบขวาแล้วหน้าตั้งค่าข้างหลังไม่เลื่อน", st1 === box.st, `${box.st} → ${st1}`);
  await c.key("Escape");
  await sleep(500);
  const closed = await ev(() => !document.querySelector("[data-lines-copytext]"));
  // เทียบ ตอนไม่มีหน้าต่าง แถบเลื่อนต้องโผล่ตามปกติ (ตัวตรวจจับแถบได้จริง)
  await c.move(box.x - 40, box.y);
  await sleep(80);
  await c.move(box.x, box.y);
  await sleep(250);
  const t2 = await thumb();
  check("AUDIT 146 ปิดหน้าต่างแล้ว ชี้ขอบขวาเดิม แถบเลื่อนโผล่ตามปกติ", closed && t2?.op === "1", JSON.stringify({ closed, t2 }));
  // ---------- 147 ----------
  await nav("เสียงและซับ");
  await sleep(1000);
  await ev((p) => window.__avDrop([p], 400, 300), MANY);
  await waitFor(
    () =>
      document.querySelectorAll("[data-track], .trow, tr[data-tid]").length > 10 &&
      !!document.querySelector("[data-start]"),
    30000,
  );
  await sleep(1000);
  const ab = await scrollBoxOf("[data-start]");
  await ev(() => {
    const e = document.querySelector("[data-t146]");
    e.scrollTop = e.scrollHeight;
  });
  await sleep(400);
  const ab2 = await scrollBoxOf("[data-start]");
  await c.move(ab2.x - 40, ab2.y);
  await sleep(80);
  await c.move(ab2.x, ab2.y);
  await sleep(250);
  const tb = await thumb();
  const dock = await ev(() => {
    const d = document.querySelector(".avdock");
    const r = d?.getBoundingClientRect();
    return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom) } : null;
  });
  console.log(
    "   147 กล่องเลื่อนหน้าเสียงและซับ",
    JSON.stringify(ab2),
    "· แถบ",
    JSON.stringify(tb),
    "· แถบวิธีตรึงล่าง",
    JSON.stringify(dock),
  );
  check(
    "AUDIT 147 หนังแทร็กเยอะ เลื่อนลงสุดแล้วแถบเลื่อนโผล่และไม่ลงไปทับแถบวิธีกับแถบปุ่มที่ตรึงล่าง",
    !!ab && ab2.st > 0 && tb?.op === "1" && !!dock && tb.top + tb.h <= dock.top + 0.5,
    JSON.stringify({ tb, dock, st: ab2.st }),
  );
  // ---------- 158 ----------
  await ev(() => document.querySelector("[data-clear-all]")?.click());
  await sleep(800);
  await ev((p) => window.__avDrop([p], 400, 300), BIG);
  await waitFor(() => !!document.querySelector("[data-start]") && !!document.querySelector(".avm-card"), 30000);
  await sleep(800);
  await ev((p) => window.__avDrop([p], 400, 300), DUB);
  await sleep(2500);
  await waitFor(() => {
    const b = document.querySelector("[data-start]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 20000);
  const style = (m) =>
    ev((m) => {
      const e = document.querySelector(`.avm-card[data-mode="${m}"]`);
      if (!e) return "ไม่เจอการ์ด " + [...document.querySelectorAll(".avm-card")].map((x) => x.dataset.mode).join(",");
      const s = getComputedStyle(e);
      return `${s.borderTopColor} ${s.backgroundColor} ${s.color} ${s.boxShadow}`;
    }, m);
  const idleHover = async (m) => {
    const b = await ev((m) => {
      const e = document.querySelector(`.avm-card[data-mode="${m}"]`);
      if (!e) return { x: 5, y: 5 };
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, m);
    const a = await style(m);
    await c.move(b.x, b.y);
    await sleep(350);
    const h = await style(m);
    await c.move(640, 60);
    await sleep(350);
    return [a, h];
  };
  const idlePair = await idleHover("pair");
  await ev(() => document.querySelector("[data-start]")?.click());
  const working = await waitFor(() => document.querySelector("[data-run]")?.dataset.run === "working", 15000);
  // นับเฉพาะรอบที่งานยังรวมอยู่ทั้งก่อนและหลังชี้
  const isWorking = () => ev(() => document.querySelector("[data-run]")?.dataset.run === "working");
  const r = {};
  for (const m of ["merge", "pair", "extract"]) {
    if (!(await isWorking())) break;
    const v = await idleHover(m);
    if (await isWorking()) r[m] = v;
  }
  const still =
    Object.keys(r).length === 3 ? "working" : await ev(() => document.querySelector("[data-run]")?.dataset.run);
  const dis = await ev(() =>
    [...document.querySelectorAll(".avm-card")].map((x) => x.dataset.mode + ":" + x.getAttribute("aria-disabled")),
  );
  const why =
    still === "failed"
      ? await ev(() => document.querySelector("[data-run]")?.innerText.replace(/\s+/g, " ").slice(0, 400))
      : "";
  console.log("   158 ระหว่างรวม", JSON.stringify({ working, still, dis, why }));
  check(
    "158 ตอนว่าง การ์ดวิธีที่กดได้ ชี้แล้วเปลี่ยนหน้าตา (ตัวตรวจจับการเปลี่ยนได้จริง)",
    idlePair[0] !== idlePair[1],
    JSON.stringify(idlePair),
  );
  check(
    "AUDIT 158 ระหว่างรวมไฟล์ ชี้การ์ดวิธีทั้งตัวที่เลือกและไม่ได้เลือกแล้วหน้าตาคงเดิม",
    working && still === "working" && Object.values(r).every(([a, h]) => a === h),
    JSON.stringify({ still, r }),
  );
  await waitFor(() => /done|failed/.test(document.querySelector("[data-run]")?.dataset.run ?? ""), 180000);
  console.log("   ผลรวม", await ev(() => document.querySelector("[data-run]")?.dataset.run));
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  await ev(() => document.querySelector("[data-clear-all]")?.click()).catch(() => {});
  await inv("set_settings", { patch: { originalAfter: before.originalAfter } });
  await c.evaluate("location.reload(); true");
  await sleep(2000);
  try {
    rmSync(D, { recursive: true, force: true });
  } catch (e) {
    console.log("   ลบโฟลเดอร์ทดสอบไม่ได้ " + String(e).slice(0, 80));
  }
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

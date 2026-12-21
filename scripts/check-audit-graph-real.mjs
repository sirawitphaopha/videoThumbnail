// ตัวตรวจ AUDIT กลุ่มหน้ากราฟเสียงในโปรแกรมจริงกับไฟล์จริง (ข้อ 20 · 99)
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit-graph-real.mjs · ไฟล์ทดสอบใน D:\dev\tmp\ชั้นเทสกราฟ (สเตอริโอ.flac โมโน.flac สร้างด้วย ffmpeg)
// เปิดไฟล์ผ่านรายการเปิดล่าสุดของหน้ากราฟ คืนรายการเดิมตอนจบ · อ่านอย่างเดียว
import { connect, sleep } from "./lib/cdp-client.mjs";

const D = "D:\\dev\\tmp\\ชั้นเทสกราฟ",
  ST = `${D}\\สเตอริโอ.flac`,
  MO = `${D}\\โมโน.flac`;
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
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
    await sleep(200);
  }
  return false;
};
const recent0 = await c.evaluate(`localStorage.getItem("graph-recent")`);
const rec = (p, n, ch) => ({ path: p, name: n, size: 1, duration: 60, audioOnly: true, layout: ch, at: Date.now() });
const onBtn = () =>
  ev(
    () =>
      [...document.querySelectorAll("button.on")]
        .map((b) => b.innerText.trim())
        .find((t) => ["รวมทุกช่อง", "L ซ้าย", "R ขวา", "เทียบซ้ายขวา"].includes(t)) ?? null,
  );
const openRecent = async (name) => {
  await ev(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "กราฟเสียง")
      ?.click(),
  );
  await sleep(500);
  // ไปหน้าแรกของกราฟถ้ามีไฟล์เปิดอยู่ (ปุ่มเปิดไฟล์อื่น)
  if (!(await ev(() => !!document.querySelector("[data-graphrecent]")))) await c.click("[data-graphhome]");
  await waitFor((n) => !!document.querySelector(`[data-graphrecentpick="${n}"]`), 10000, name);
  await c.click(`[data-graphrecentpick="${name}"]`);
  return waitFor(
    () =>
      !!document.querySelector("[data-plot]") &&
      !!document.querySelector("[data-graphsave]") &&
      document.querySelector("[data-graphsave]").getAttribute("aria-disabled") !== "true",
    120000,
  );
};
// จุดหมึกในพื้นที่กราฟ (แคนวาสใหญ่สุดในกรอบกราฟ)
const ink = () =>
  ev(() => {
    const cv = [...document.querySelectorAll("[data-plot] canvas")].sort(
      (a, b) => b.width * b.height - a.width * a.height,
    )[0];
    if (!cv) return -1;
    const g = cv.getContext("2d");
    if (!g) return -2;
    const d = g.getImageData(Math.round(cv.width * 0.2), 0, Math.round(cv.width * 0.6), cv.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 150 && (d[i] < 200 || d[i + 1] < 160)) n++;
    return n;
  });
try {
  await c.evaluate(
    `localStorage.setItem("graph-recent", ${JSON.stringify(JSON.stringify([rec(ST, "สเตอริโอ.flac", "stereo"), rec(MO, "โมโน.flac", "mono")]))}); localStorage.removeItem("graph-prefs"); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  check("เตรียม เปิดไฟล์สเตอริโอในหน้ากราฟ", await openRecent("สเตอริโอ.flac"));
  await c.click("[data-view=loud]");
  await sleep(800);
  await ev(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "L ซ้าย")?.click());
  await sleep(800);
  const b0 = await onBtn();
  check("เตรียม หน้าความดังเลือกช่อง L ซ้าย", b0 === "L ซ้าย", String(b0));
  check("AUDIT 20 เปิดไฟล์ช่องเดียวหลังเลือก L ไว้", await openRecent("โมโน.flac"));
  await sleep(1500);
  const b1 = await onBtn(),
    view = await ev(() => document.querySelector("[data-view].on, [data-view][aria-pressed=true]")?.dataset.view ?? "");
  const k = await ink();
  check(
    "AUDIT 20 เปิดไฟล์ช่องเดียวแล้วความดังกลับเป็นรวมทุกช่อง หรือไม่มีตัวเลือกช่อง และกราฟไม่แบน",
    (b1 === "รวมทุกช่อง" || b1 == null) && k > 200,
    JSON.stringify({ ก่อน: b0, หลัง: b1, view, หมึก: k }),
  );
} finally {
  await c.evaluate(
    `${recent0 == null ? `localStorage.removeItem("graph-recent")` : `localStorage.setItem("graph-recent", ${JSON.stringify(recent0)})`}; true`,
  );
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

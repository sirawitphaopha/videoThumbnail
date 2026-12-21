// ตัวตรวจ AUDIT ข้อ 73 74 76 ในโปรแกรมจริง หน้าจับคู่ปกกับกระดาน
// 74 จับคู่บนกระดานแล้วกดย้อน ตารางไม่มีแถวหาคู่ไม่เจอโผล่มาเพิ่ม (ทั้งหนังที่ยังไม่มีแถว และหนังที่มีแถวหาคู่ไม่เจออยู่ก่อน)
// 73 เอาโฟลเดอร์หนังออกจากกระดาน ยังขึ้นแถบเขียว เอาออกจากชั้นแล้ว
// 76 เหตุผลที่ยาวขึ้น ชื่อกับปีตรง แต่อีกแนวไม่มีปีในชื่อรูป ไม่ล้นช่องในตารางตรวจผลที่หน้าต่าง 1280 × 800
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit73-76-real.mjs
// ลอกหนังทดสอบไป D:\dev\tmp\ชั้นเทสกระดาน สองโฟลเดอร์ ทำรูปด้วย ffmpeg ล้างคู่รอในหน้าจับคู่ปกของโปรแกรมทดสอบก่อนเริ่ม (แบบ check-link)
// คืนค่าตั้งเดิม ล้างคู่รอ แล้วลบโฟลเดอร์ตอนจบ
import { mkdirSync, rmSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { linesOf } from "./lib/lines.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  ROOT = "D:\\dev\\tmp\\ชั้นเทสกระดาน",
  A = `${ROOT}\\หนัง`,
  B = `${ROOT}\\หนังอีกโฟลเดอร์`,
  IMG = `${ROOT}\\รูป`;
const SRC = "D:\\dev\\tmp\\ชั้นเทสเฟรมพิเศษ\\DVD จอกว้าง (2025).mkv";
rmSync(ROOT, { recursive: true, force: true });
for (const d of [A, B, IMG]) mkdirSync(d, { recursive: true });
for (const n of ["Dune (2021)", "เมฆ (2020)", "ทะเล (2018)"]) copyFileSync(SRC, `${A}\\${n}.mkv`);
copyFileSync(SRC, `${B}\\ฝน (2019).mkv`);
for (const [n, s, col] of [
  ["Dune (2021)", "1000x1500", "orange"],
  ["dune", "1920x1080", "purple"],
  ["รูปไม่มีชื่อเรื่อง", "800x1200", "teal"],
])
  execFileSync(`${T}/ffmpeg.exe`, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=${col}:s=${s}:d=1`,
    "-frames:v",
    "1",
    `${IMG}\\${n}.jpg`,
  ]);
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
const clearLink = async () => {
  const st = await inv("link_state");
  for (const r of st.rows ?? []) await inv("link_row_update", { id: r.id, patch: { skip: true } });
  for (const f of [...(st.imageFolders ?? []), ...(st.loose ?? [])]) await inv("link_remove_images", { path: f });
};
const rowsOf = async () => ((await inv("link_state")).rows ?? []).map((r) => `${r.title}:${r.status}`).sort();
// กระดานเข้าได้จากหน้าตารางตรวจผล ยังไม่มีแถวต้องกดดูตารางก่อน
const goBoard = async () => {
  if (!(await waitFor(() => !!document.querySelector("[data-link-goboard]"), 3000)))
    await ev(() => document.querySelector("[data-link-open]")?.click());
  await waitFor(() => !!document.querySelector("[data-link-goboard]"), 10000);
  await ev(() => document.querySelector("[data-link-goboard]")?.click());
  return waitFor(
    () => !!document.querySelector("[data-board-movies]") && !!document.querySelector("[data-board-img]"),
    20000,
  );
};
const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { folders: [A, B], linkStores: ["beside"] } });
  await inv("scan_library");
  for (let i = 0; i < 100; i++) {
    const r = await inv("get_library");
    if (!r.scanning && r.movies.filter((m) => m.path.startsWith(ROOT)).length === 4) break;
    await sleep(300);
  }
  const lib = (await inv("get_library")).movies;
  const idOf = (t) => lib.find((m) => m.path.includes(t))?.id;
  await clearLink();
  await inv("link_add_images", { paths: [IMG] });
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await nav("จับคู่ปก");
  await waitFor(() => !!document.querySelector("[data-link-page]"), 15000);
  check("กระดานขึ้นรูปกับหนัง", await goBoard());
  // ---------- 74 หนังที่ยังไม่มีแถว ----------
  const pairUndo = async (title) => {
    const id = idOf(title);
    await ev(() => document.querySelector('[data-board-img="รูปไม่มีชื่อเรื่อง.jpg"]')?.click());
    await sleep(300);
    await ev((i) => document.querySelector(`[data-board-movie="${i}"]`)?.click(), id);
    const sent = await waitFor(
      (i) => !!document.querySelector(`[data-board-movie="${i}"] [data-board-undo]`),
      10000,
      id,
    );
    const mid = await rowsOf();
    await ev((i) => document.querySelector(`[data-board-movie="${i}"] [data-board-undo]`)?.click(), id);
    await waitFor((i) => !document.querySelector(`[data-board-movie="${i}"] [data-board-undo]`), 10000, id);
    await sleep(600);
    return { sent, mid };
  };
  const r0 = await rowsOf();
  const p1 = await pairUndo("เมฆ (2020)");
  const r1 = await rowsOf();
  check(
    "AUDIT 74 จับคู่บนกระดานกับหนังที่ยังไม่มีแถวแล้วกดย้อน ตารางไม่มีแถวเพิ่ม",
    p1.sent && p1.mid.some((x) => x.startsWith("เมฆ")) && JSON.stringify(r1) === JSON.stringify(r0),
    JSON.stringify({ ก่อน: r0, ระหว่าง: p1.mid, หลัง: r1 }),
  );
  // ---------- 73 เอาโฟลเดอร์ออกแล้วขึ้นแถบเขียว ----------
  await ev(() => document.querySelectorAll(".toasts .x").forEach((b) => b.click()));
  await sleep(300);
  await ev(
    (f) =>
      [...document.querySelectorAll("[data-board-mv-folders] .pathline")]
        .find((x) => x.querySelector("b")?.textContent === f)
        ?.querySelector("button.x")
        ?.click(),
    B,
  );
  await waitFor(() => !!document.querySelector("[data-board-rm-yes]"), 5000);
  await ev(() => document.querySelector("[data-board-rm-yes]")?.click());
  await waitFor(() => !!document.querySelector(".toast"), 10000);
  const toast = await ev(() =>
    [...document.querySelectorAll(".toast")].map(
      (t) => t.className + "|" + t.innerText.replace(/\s+/g, " ").slice(0, 120),
    ),
  );
  const folders = (await inv("get_settings")).settings.folders;
  check(
    "AUDIT 73 เอาโฟลเดอร์หนังออกจากกระดาน ขึ้นแถบเขียว เอาออกจากชั้นแล้ว และค่าตั้งเหลือโฟลเดอร์เดียว",
    toast.some((t) => /toast ok/.test(t) && t.includes("เอาออกจากชั้นแล้ว")) && folders.length === 1 && folders[0] === A,
    JSON.stringify({ toast, folders }),
  );
  // ---------- 76 กับ 74 หนังที่มีแถวหาคู่ไม่เจออยู่ก่อน ----------
  const au = await inv("link_auto", { scope: "nocover" });
  const r2 = await rowsOf();
  console.log("   แถวหลังจับคู่อัตโนมัติ", JSON.stringify(r2), au.error ?? "");
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await nav("จับคู่ปก");
  await waitFor(() => !!document.querySelector("[data-link-page]"), 15000);
  await goBoard();
  const p2 = await pairUndo("ทะเล (2018)");
  const r3 = await rowsOf();
  check(
    "AUDIT 74 จับคู่บนกระดานกับหนังที่มีแถวหาคู่ไม่เจออยู่ก่อนแล้วกดย้อน แถวกลับเป็นหาคู่ไม่เจอแถวเดียวเหมือนเดิม",
    p2.sent && JSON.stringify(r3) === JSON.stringify(r2),
    JSON.stringify({ ก่อน: r2, หลัง: r3 }),
  );
  // ตารางตรวจผลที่หน้าต่าง 1280 × 800
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  await ev(() => document.querySelector("[data-board-back]")?.click());
  await sleep(600);
  if (!(await ev(() => !!document.querySelector("[data-link-table]"))))
    await ev(() => document.querySelector("[data-link-open]")?.click());
  await waitFor(() => !!document.querySelector("[data-link-table]"), 15000);
  await sleep(600);
  const pill = await ev(() => {
    const r = [...document.querySelectorAll("[data-link-row]")].find(
      (x) => x.querySelector(".lname b")?.textContent === "Dune (2021)",
    );
    if (!r) return null;
    r.scrollIntoView({ block: "center" });
    const p = r.querySelector("[data-link-reason]"),
      cell = p.closest("td") ?? p.parentElement;
    const pb = p.getBoundingClientRect(),
      cb = cell.getBoundingClientRect();
    return {
      text: p.textContent,
      sw: p.scrollWidth,
      cw: p.clientWidth,
      pr: Math.round(pb.right),
      cr: Math.round(cb.right),
      pl: Math.round(pb.left),
      cl: Math.round(cb.left),
      lines: Math.round(pb.height / parseFloat(getComputedStyle(p).lineHeight || "20")),
      rowOver: r.scrollWidth - r.clientWidth,
    };
  });
  console.log("   ป้ายเหตุผล", JSON.stringify(pill));
  check(
    "AUDIT 76 แถว Dune ได้เหตุผล ชื่อกับปีตรง แต่อีกแนวไม่มีปีในชื่อรูป",
    pill?.text?.replace(/\s+/g, " ") === "ชื่อกับปีตรง แต่อีกแนวไม่มีปีในชื่อรูป",
    pill?.text ?? "ไม่เจอแถว",
  );
  check(
    "AUDIT 76 เหตุผลที่ยาวขึ้นไม่ล้นช่องในตารางตรวจผลที่หน้าต่าง 1280 × 800",
    !!pill && pill.sw <= pill.cw + 1 && pill.pr <= pill.cr + 1 && pill.pl >= pill.cl - 1 && pill.rowOver <= 1,
    JSON.stringify(pill),
  );
  // BUGS ข้อ 174.15 ข้อความในช่องรูปที่เลือกให้ไม่ล้นเข้าป้ายเหตุผล และป้ายขึ้นบรรทัดใหม่ตรงคำว่า แต่
  const spill = await ev(() => {
    const r = [...document.querySelectorAll("[data-link-row]")].find(
      (x) => x.querySelector(".lname b")?.textContent === "Dune (2021)",
    );
    const reason = r.querySelector("[data-link-reason]");
    reason.id = "pill76";
    const left = reason.getBoundingClientRect().left;
    let max = 0,
      far = "";
    const w = document.createTreeWalker(r.querySelector("[data-link-chosen]"), NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const rg = document.createRange();
      rg.selectNodeContents(n);
      for (const b of rg.getClientRects())
        if (b.right > max) {
          max = b.right;
          far = n.textContent;
        }
    }
    return { left: Math.round(left), right: Math.round(max), far };
  });
  check("174.15 ข้อความในช่องรูปที่เลือกให้ไม่ล้นเข้าป้ายเหตุผล", spill.right <= spill.left - 2, JSON.stringify(spill));
  const pl = await linesOf((js) => c.evaluate(`(() => { ${js} })()`), "#pill76");
  check(
    "174.15 ป้ายเหตุผลขึ้นบรรทัดใหม่ตรงคำว่า แต่ ไม่ตัดกลางวลี",
    JSON.stringify(pl) === JSON.stringify(["ชื่อกับปีตรง ⏎ แต่อีกแนวไม่มีปีในชื่อรูป"]),
    JSON.stringify(pl),
  );
  await c.shot("docs/report-2026-11-30/AUDIT76-เหตุผลในตาราง.png", "[data-link-table]", 4).catch(() => {});
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  await clearLink().catch(() => {});
  await inv("set_settings", { patch: { folders: before.folders, linkStores: before.linkStores } });
  await inv("scan_library");
  for (let i = 0; i < 100; i++) {
    const r = await inv("get_library");
    if (!r.scanning && !r.movies.some((x) => x.path.startsWith(ROOT))) break;
    await sleep(300);
  }
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
  rmSync(ROOT, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

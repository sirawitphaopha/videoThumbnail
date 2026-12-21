// ตัวตรวจหน้าเฟรมในโปรแกรมจริง ชุดที่สี่ ซับในภาพขยายกับชื่อไฟล์ภาพพร้อมซับ (BUGS ข้อ 170.2 ⑧ · 170.8 ③)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-framegrab-real4.mjs
// หนังทดสอบใน D:\dev\tmp\ชั้นเทสซับเฟรม · ซับรูป (2024).mkv (PGS ไทย กับ VobSub อังกฤษ) · ซับญี่ปุ่น (2025).mkv (ภาพของฉากตัดกับซับ ASS ติดป้าย jpn) กับไฟล์ .th.ass ที่จับคู่ไว้
// ตั้งโฟลเดอร์หนังชั่วคราวแล้วคืนเดิมตอนจบ · ไม่แตะไฟล์หนังจริง · ความดังศูนย์ · ไม่แตะคลิปบอร์ด
import { mkdirSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools";
const DIR = "D:/dev/tmp/ชั้นเทสซับเฟรม";
const win = (p) => p.split("/").join("\\");
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
copyFileSync("D:/movie-shelf/test-media/สร้าง/เสียงซับ/ซับรูป (2024).mkv", `${DIR}/ซับรูป (2024).mkv`);
const JP = `${DIR}/ซับญี่ปุ่น (2025).mkv`,
  SRC = "D:/movie-shelf/test-media/สร้าง/แก้ซับ";
execFileSync(`${T}/mkvmerge.exe`, [
  "-q",
  "-o",
  JP,
  "--no-subtitles",
  `${SRC}/ฉากตัด (2025).mkv`,
  "--language",
  "0:jpn",
  "--track-name",
  "0:ญี่ปุ่น",
  `${SRC}/ฉากตัด (2025).th.ass`,
]);
copyFileSync(`${SRC}/ฉากตัด (2025).th.ass`, `${DIR}/ซับญี่ปุ่น (2025).th.ass`);

const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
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
const nav = (t) =>
  ev(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
const scan = async (ok) => {
  await inv("scan_library");
  for (let i = 0; i < 150; i++) {
    const r = await inv("get_library");
    if (!r.scanning && ok(r.movies)) return r.movies;
    await sleep(400);
  }
  return (await inv("get_library")).movies;
};
const setIn = (sel, v) =>
  ev(
    (sel, v) => {
      const el = document.querySelector(sel);
      const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      s.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return el.value;
    },
    sel,
    v,
  );
const saveNow = async () => {
  await ev(() => {
    window.__lastGrabSave = null;
  });
  await c.click("[data-gvsave]");
  await waitFor(() => !!window.__lastGrabSave, 30000);
  return ev(() => window.__lastGrabSave?.[0] ?? null);
};
const pickFmt = async (label) => {
  await c.click("[data-gview] [data-gfmt] .dd");
  await sleep(300);
  await ev(
    (l) =>
      [...document.querySelectorAll("[role=option], .ddopt")].find((x) => x.textContent.trim().startsWith(l))?.click(),
    label,
  );
  await sleep(400);
};
// จำนวนจุดที่ต่างกันระหว่างภาพสองไฟล์ (ย่อเหลือกว้าง 320 ก่อนเทียบ)
const raw = (p) =>
  execFileSync(`${T}/ffmpeg.exe`, [
    "-v",
    "error",
    "-i",
    p,
    "-vf",
    "scale=320:-2",
    "-frames:v",
    "1",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ]);
const diffPx = (a, b) => {
  const x = raw(a),
    y = raw(b);
  if (x.length !== y.length) return -1;
  let n = 0;
  for (let i = 0; i < x.length; i += 3)
    if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 60) n++;
  return n;
};

const openGrab = async (path, id, a, b) => {
  await nav("ดูหนัง");
  await sleep(400);
  await ev((m, id) => window.__watchOpen(m, id, 1000), path, id);
  await waitFor(
    (m) => {
      const w = window.__watch();
      const b = document.querySelector("[data-wplay]");
      return w.movie === m && !!b && b.getAttribute("aria-disabled") !== "true";
    },
    60000,
    path,
  );
  // ของที่อยู่ตรงกลางปุ่มแตกเฟรม ถ้าไม่ใช่ปุ่มเองแปลว่ามีของทับ
  const hit = await ev(() => {
    const b = document.querySelector("[data-wgrab]");
    if (!b) return "ไม่มีปุ่ม";
    const r = b.getBoundingClientRect();
    const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return e && (e === b || b.contains(e))
      ? "ปุ่มเอง"
      : (e?.className?.toString() ?? "") + " " + (e?.closest("[class]")?.textContent ?? "").slice(0, 80);
  });
  // กล่องแจ้งผลบันทึกวางกลางล่างจอ อยู่ 3 วินาที ทับปุ่มแตกเฟรมของหน้าดูหนัง (จดในรายงานเทสบนคอม) รอให้หายก่อนกด
  if (hit !== "ปุ่มเอง") {
    console.log("   ตรงกลางปุ่มแตกเฟรมมีของทับ:", hit);
    await waitFor(() => !document.querySelector(".toast"), 8000);
  }
  await c.click("[data-wgrab]");
  if (!(await waitFor(() => !!document.querySelector("[data-rangedlg] [data-range-a]"), 15000))) {
    const st = await ev(() => {
      const g = window.__grab(),
        w = window.__watch();
      return {
        gMovie: g.movie,
        ask: !!g.ask,
        range: g.range,
        view: g.view,
        tab: g.tab,
        load: g.load,
        err: g.err,
        space: g.space,
        wMovie: w.movie,
        wLoad: w.load,
        mpv: w.mpvErr,
        page: document.querySelector("[data-navbar] [aria-current]")?.textContent ?? "",
        dialogs: [...document.querySelectorAll("[role=dialog]")].map((d) => d.textContent.slice(0, 80)),
      };
    });
    throw new Error("หน้าต่างเลือกช่วงไม่ขึ้น " + JSON.stringify(st));
  }
  await setIn("[data-range-a]", a);
  await setIn("[data-range-b]", b);
  await sleep(300);
  await c.click("[data-rangego]");
  await sleep(400);
  await waitFor(() => !window.__grab().thumbBusy && Object.keys(window.__grab().thumbs).length > 0, 60000);
  return ev(() =>
    Object.keys(window.__grab().thumbs)
      .map(Number)
      .sort((a, b) => a - b),
  );
};
const view = async (n) => {
  await ev((n) => window.__setGrab({ view: n, subTrack: null }), n);
  return waitFor(() => {
    const i = document.querySelector("img[data-gvimg]");
    return i?.dataset.gvimg === "full" && i.complete && i.naturalWidth > 0;
  }, 60000);
};
// เปิดซับแทร็กตามรหัส รอภาพซับขึ้น คืนตำแหน่งภาพซับเทียบภาพหนังบนจอ
const subOn = async (id) => {
  await ev((id) => window.__setGrab({ subTrack: id }), id);
  const ok = await waitFor(() => {
    const s = document.querySelector("[data-gvsub]");
    return !!s && s.complete && s.naturalWidth > 0;
  }, 30000);
  const geo = await ev(() => {
    const s = document.querySelector("[data-gvsub]")?.getBoundingClientRect(),
      m = document.querySelector("img[data-gvimg]")?.getBoundingClientRect();
    const e = document.querySelector("[data-gvsuberr]")?.textContent ?? "";
    return s && m
      ? {
          inside: s.left >= m.left - 1 && s.right <= m.right + 1 && s.top >= m.top - 1 && s.bottom <= m.bottom + 1,
          s: [Math.round(s.width), Math.round(s.height)],
          err: e,
        }
      : { inside: false, err: e };
  });
  return { ok, ...geo };
};

const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { folders: [win(DIR)] } });
  let ms = await scan((ms) => ms.filter((m) => m.path.startsWith(win(DIR))).length >= 2);
  const pic = ms.find((m) => m.path.includes("ซับรูป")),
    jp = ms.find((m) => m.path.includes("ซับญี่ปุ่น"));
  check("เตรียม คลังเห็นหนังซับรูปกับหนังซับญี่ปุ่น", !!pic && !!jp, ms.map((m) => m.name).join(" | "));
  const pairTh = win(`${DIR}/ซับญี่ปุ่น (2025).th.ass`);
  const rec = await inv("pair_set", {
    movie: jp.path,
    pairs: [{ path: pairTh, kind: "subtitle", lang: "tha", name: "ซับญี่ปุ่น (2025).th.ass", delay: 0 }],
  });
  check(
    "เตรียม จับคู่ไฟล์ .th.ass ไว้กับหนังซับญี่ปุ่น",
    (rec?.pairs ?? []).some((p) => p.path === pairTh),
    JSON.stringify(rec?.pairs),
  );
  await c.evaluate(
    `localStorage.setItem("watch-vol","0"); localStorage.setItem("grab-div","1"); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"));

  // ---------- ซับภาพ PGS ไทย กับ VobSub อังกฤษ ----------
  let keys = await openGrab(pic.path, pic.id, "0:03", "0:04");
  await view(keys[10]);
  await pickFmt("PNG");
  const plain = await saveNow();
  check("170.2 ⑧ บันทึกเฟรมแบบไม่มีซับก่อน (ไว้เทียบ)", plain?.status === "saved" && !/ sub /.test(plain.path), plain?.path);
  const pgs = await subOn("f:2");
  check("170.2 ⑧ ซับภาพ PGS ขึ้นในภาพขยาย อยู่ในกรอบภาพหนัง", pgs.ok && pgs.inside && !pgs.err, JSON.stringify(pgs));
  const sP = await saveNow();
  const dP = sP?.path && plain?.path ? diffPx(plain.path, sP.path) : -1;
  check(
    "170.8 ③ บันทึกพร้อมซับ PGS ไทย ชื่อไฟล์ sub tha และภาพมีซับจริง",
    sP?.status === "saved" && sP.path.endsWith(" sub tha.png") && dP > 200,
    `${sP?.path} จุดที่ต่างจากภาพไม่มีซับ ${dP}`,
  );
  const vob = await subOn("f:3");
  check("170.2 ⑧ ซับภาพ VobSub ขึ้นในภาพขยาย อยู่ในกรอบภาพหนัง", vob.ok && vob.inside && !vob.err, JSON.stringify(vob));
  const sV = await saveNow();
  const dV = sV?.path && plain?.path ? diffPx(plain.path, sV.path) : -1;
  check(
    "170.8 ③ บันทึกพร้อมซับ VobSub อังกฤษ ชื่อไฟล์ sub eng และภาพมีซับจริง",
    sV?.status === "saved" && sV.path.endsWith(" sub eng.png") && dV > 200,
    `${sV?.path} จุดที่ต่างจากภาพไม่มีซับ ${dV}`,
  );

  // ---------- ซับตัวหนังสือในหนังติดป้าย jpn กับไฟล์ .th.ass ที่จับคู่ ----------
  keys = await openGrab(jp.path, jp.id, "0:01", "0:03");
  await view(keys[30]);
  await pickFmt("PNG");
  const plainJ = await saveNow();
  const ass = await subOn("f:2");
  check("170.2 ⑧ ซับตัวหนังสือ ASS ในหนังขึ้นในภาพขยาย", ass.ok && ass.inside && !ass.err, JSON.stringify(ass));
  const sJ = await saveNow();
  const dJ = sJ?.path && plainJ?.path ? diffPx(plainJ.path, sJ.path) : -1;
  check(
    "170.8 ③ บันทึกพร้อมซับญี่ปุ่น ชื่อไฟล์ sub jpn และภาพมีซับจริง",
    sJ?.status === "saved" && sJ.path.endsWith(" sub jpn.png") && dJ > 100,
    `${sJ?.path} จุดที่ต่าง ${dJ}`,
  );
  const pr = await subOn(`p:${pairTh}`);
  check("170.2 ⑧ ไฟล์ซับที่จับคู่ขึ้นในภาพขยาย", pr.ok && pr.inside && !pr.err, JSON.stringify(pr));
  const sT = await saveNow();
  check(
    "170.8 ③ บันทึกพร้อมซับที่จับคู่ .th.ass ชื่อไฟล์ sub tha (ภาษาจากชื่อไฟล์)",
    sT?.status === "saved" && sT.path.endsWith(" sub tha.png"),
    sT?.path,
  );
  const files = [plain, sP, sV, plainJ, sJ, sT].map((x) => x?.path).filter(Boolean);
  check(
    "170.8 ③ ทุกไฟล์ที่บันทึกมีอยู่จริงบนดิสก์ ชื่อไม่ซ้ำกัน",
    files.length === 6 && files.every((p) => existsSync(p)) && new Set(files).size === 6,
    files.map((p) => p.split(/[\\/]/).pop()).join(" | "),
  );
} finally {
  await inv("set_settings", { patch: { folders: before.folders } });
  await scan((ms) => !ms.some((m) => m.path.startsWith(win(DIR))));
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

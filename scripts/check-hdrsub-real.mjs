// ตัวตรวจซับบนภาพเฟรมของหนัง HDR ในโปรแกรมจริง (BUGS ข้อ 170.8 ⑤ ซับบนภาพ HDR สว่างพอดี)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-hdrsub-real.mjs
// หนังทดสอบ HDR10 (smpte2084) กับ HLG (arib-std-b67) จาก D:\dev\tmp\ชั้นเทสHDR ใส่ซับ ASS ตัวหนังสือขาวขอบดำด้วย mkvmerge
// ลงโฟลเดอร์ D:\dev\tmp\ชั้นเทสซับHDR · บันทึกเฟรมแบบไม่มีซับกับมีซับ สองแบบ ① ตอบเปลี่ยนเป็น HEIC (HDR 10 บิต) ② ตอบไม่เปลี่ยน (PNG แปลงแสงแล้ว)
// วัดตัวหนังสือของซับจากจุดที่ต่างระหว่างภาพมีซับกับไม่มีซับ · HEIC ซับขาวต้องเป็นขาวมาตรฐาน 203 nit ตาม BT.2408
// (PQ ราว 0.581 HLG ราว 0.75) ไม่จ้าเกินจนเป็นแสงสูงสุดของหนัง และไม่มืด · PNG ซับขาวต้องขาวเต็ม
// ตั้งโฟลเดอร์หนังกับค่าที่จำคำตอบ HDR ชั่วคราว แล้วคืนเดิมตอนจบ
import { mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools";
const SRC = "D:/dev/tmp/ชั้นเทสHDR";
const DIR = "D:/dev/tmp/ชั้นเทสซับHDR";
const win = (p) => p.split("/").join("\\");
if (!existsSync(`${SRC}/smpte2084.mkv`) || !existsSync(`${SRC}/arib-std-b67.mkv`)) {
  console.log("❌ ไม่มีหนังทดสอบ HDR ใน " + win(SRC));
  process.exit(1);
}
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const ASSF = `${DIR}/ซับ.ass`;
writeFileSync(
  ASSF,
  `\ufeff[Script Info]
ScriptType: v4.00+
PlayResX: 640
PlayResY: 360
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Tahoma,40,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,2,0,2,20,20,24,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:10.00,Default,,0,0,0,,ซับทดสอบบนภาพ HDR
`,
);
const MOV = { pq: `${DIR}/ซับ HDR10 (2025).mkv`, hlg: `${DIR}/ซับ HLG (2025).mkv` };
execFileSync(`${T}/mkvmerge.exe`, [
  "-q",
  "-o",
  MOV.pq,
  "--no-audio",
  `${SRC}/smpte2084.mkv`,
  "--language",
  "0:tha",
  ASSF,
]);
execFileSync(`${T}/mkvmerge.exe`, [
  "-q",
  "-o",
  MOV.hlg,
  "--no-audio",
  `${SRC}/arib-std-b67.mkv`,
  "--language",
  "0:tha",
  ASSF,
]);
rmSync(ASSF);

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
// กดบันทึก ถ้าขึ้นหน้าต่างถาม HDR ตอบตามที่ส่งมา
const saveAs = async (answer) => {
  await ev(() => {
    window.__lastGrabSave = null;
  });
  await c.click("[data-gvsave]");
  await waitFor(() => !!window.__lastGrabSave || !!document.querySelector("[data-hdr-ask]"), 30000);
  let asked = false;
  if (await ev(() => !!document.querySelector("[data-hdr-ask]"))) {
    asked = true;
    await c.click(answer === "heic" ? "[data-hdr-heic]" : "[data-hdr-keep]");
    await waitFor(() => !!window.__lastGrabSave, 60000);
  }
  return { asked, out: await ev(() => window.__lastGrabSave?.[0] ?? null) };
};
const openGrab = async (m) => {
  await nav("ดูหนัง");
  await sleep(400);
  await ev((p, id) => window.__watchOpen(p, id, 200), m.path, m.id);
  await waitFor(
    (p) => {
      const w = window.__watch();
      const b = document.querySelector("[data-wplay]");
      return w.movie === p && !!b && b.getAttribute("aria-disabled") !== "true";
    },
    60000,
    m.path,
  );
  await waitFor(() => !document.querySelector(".toast"), 8000);
  await c.click("[data-wgrab]");
  await waitFor(() => !!document.querySelector("[data-rangedlg] [data-range-a]"), 15000);
  await setIn("[data-range-a]", "0:00");
  await setIn("[data-range-b]", "0:01");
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
const subOn = async () => {
  await ev(() => window.__setGrab({ subTrack: "f:1" }));
  return waitFor(() => {
    const s = document.querySelector("[data-gvsub]");
    return !!s && s.complete && s.naturalWidth > 0;
  }, 30000);
};
// ภาพเป็นค่าสีต่อจุด 0 ถึง 1 (HEIC อ่านเป็น 16 บิต ค่ายังเป็นแสงแบบ PQ หรือ HLG ของหนัง)
const read = (p) => {
  const [w, h] = execFileSync(`${T}/ffprobe.exe`, [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height",
    "-of",
    "csv=p=0",
    p,
  ])
    .toString()
    .trim()
    .split(/[,\r\n]+/)
    .map(Number);
  const b = execFileSync(
    `${T}/ffmpeg.exe`,
    ["-v", "error", "-i", p, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-"],
    { maxBuffer: 64 << 20 },
  );
  const v = new Float64Array(w * h * 3);
  for (let i = 0; i < v.length; i++) v[i] = b.readUInt16LE(i * 2) / 65535;
  return { w, h, v };
};
// ค่าของตัวหนังสือซับ จุดที่ต่างจากภาพไม่มีซับ เลือกจุดที่สว่างสุด 30% (ไส้ตัวอักษร ไม่ใช่ขอบดำ) คืนค่ากลางของกลุ่มนั้น กับค่ากลางของภาพทั้งภาพ
const subLevel = (a, b) => {
  const lv = [],
    all = [];
  for (let i = 0; i < a.w * a.h; i++) {
    const m1 = Math.max(a.v[i * 3], a.v[i * 3 + 1], a.v[i * 3 + 2]),
      m2 = Math.max(b.v[i * 3], b.v[i * 3 + 1], b.v[i * 3 + 2]);
    all.push(m1);
    if (Math.abs(m1 - m2) > 0.04) lv.push(m2);
  }
  lv.sort((x, y) => x - y);
  all.sort((x, y) => x - y);
  const top = lv.slice(Math.floor(lv.length * 0.7));
  return {
    n: lv.length,
    fill: top[Math.floor(top.length / 2)] ?? 0,
    peak: lv[lv.length - 1] ?? 0,
    pic: all[Math.floor(all.length / 2)],
    picMax: all[all.length - 1],
  };
};
const pqNits = (e) => {
  const m1 = 0.1593017578125,
    m2 = 78.84375,
    c1 = 0.8359375,
    c2 = 18.8515625,
    c3 = 18.6875;
  const p = Math.pow(Math.max(e, 0), 1 / m2);
  return 10000 * Math.pow(Math.max(p - c1, 0) / (c2 - c3 * p), 1 / m1);
};

const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", {
    patch: { folders: [win(DIR)], frameImg: { ...before.frameImg, hdrPick: {}, png16: false } },
  });
  const ms = await scan((ms) => ms.filter((m) => m.path.startsWith(win(DIR))).length >= 2);
  const pq = ms.find((m) => m.path.includes("HDR10")),
    hl = ms.find((m) => m.path.includes("HLG"));
  check("เตรียม คลังเห็นหนัง HDR10 กับ HLG ที่ใส่ซับแล้ว", !!pq && !!hl, ms.map((m) => m.name).join(" | "));
  await c.evaluate(
    `localStorage.setItem("watch-vol","0"); localStorage.setItem("grab-div","1"); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"));

  // ---------- รอบที่หนึ่ง ตอบเปลี่ยนเป็น HEIC ----------
  const heic = {};
  for (const [k, m] of [
    ["pq", pq],
    ["hlg", hl],
  ]) {
    const keys = await openGrab(m);
    await view(keys[Math.min(6, keys.length - 1)]);
    await pickFmt("PNG");
    const a = await saveAs("heic");
    const ok = await subOn();
    const b = await saveAs("heic");
    heic[k] = { plain: a.out?.path, sub: b.out?.path, asked: a.asked, ok };
    check(
      `170.8 ⑤ ${k === "pq" ? "HDR10" : "HLG"} ตอบเปลี่ยนเป็น HEIC แล้วบันทึกภาพไม่มีซับกับมีซับได้ทั้งคู่`,
      a.asked && ok && /\.heic$/i.test(a.out?.path ?? "") && / sub tha\.heic$/i.test(b.out?.path ?? ""),
      `${a.out?.path} | ${b.out?.path}`,
    );
  }
  // ---------- รอบที่สอง ล้างคำตอบที่จำไว้ แล้วตอบไม่เปลี่ยน (PNG แปลงแสงแล้ว) ----------
  await inv("set_settings", { patch: { frameImg: { ...(await inv("get_settings")).settings.frameImg, hdrPick: {} } } });
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"));
  const png = {};
  for (const [k, m] of [
    ["pq", pq],
    ["hlg", hl],
  ]) {
    const keys = await openGrab(m);
    await view(keys[Math.min(14, keys.length - 1)]);
    await pickFmt("PNG");
    const a = await saveAs("sdr");
    const ok = await subOn();
    const b = await saveAs("sdr");
    png[k] = { plain: a.out?.path, sub: b.out?.path };
    check(
      `170.8 ⑤ ${k === "pq" ? "HDR10" : "HLG"} ตอบไม่เปลี่ยน บันทึกเป็น PNG ไม่มีซับกับมีซับได้ทั้งคู่`,
      a.asked && ok && /\.png$/i.test(a.out?.path ?? "") && / sub tha\.png$/i.test(b.out?.path ?? ""),
      `${a.out?.path} | ${b.out?.path}`,
    );
  }

  // ---------- วัดความสว่างของซับ ----------
  const want = { pq: 0.5807, hlg: 0.75 };
  for (const k of ["pq", "hlg"]) {
    const name = k === "pq" ? "HDR10" : "HLG";
    if (heic[k]?.plain && heic[k]?.sub) {
      const s = subLevel(read(heic[k].plain), read(heic[k].sub));
      const extra =
        k === "pq"
          ? ` ราว ${pqNits(s.fill).toFixed(0)} nit ภาพหนังค่ากลาง ${pqNits(s.pic).toFixed(0)} nit จุดสว่างสุดของภาพ ${pqNits(s.picMax).toFixed(0)} nit`
          : ` ภาพหนังค่ากลาง ${s.pic.toFixed(3)} จุดสว่างสุดของภาพ ${s.picMax.toFixed(3)}`;
      console.log(
        `   ${name} HEIC จุดของซับ ${s.n} จุด ไส้ตัวอักษร ${s.fill.toFixed(4)} สว่างสุด ${s.peak.toFixed(4)}${extra}`,
      );
      check(
        `170.8 ⑤ ${name} HEIC ซับขาวเป็นขาวมาตรฐาน 203 nit (ค่า ${want[k]} ห่างไม่เกิน 0.03) ไม่จ้าเท่าแสงสูงสุดของหนังและไม่มืด`,
        s.n > 200 && Math.abs(s.fill - want[k]) <= 0.03 && s.peak < 0.9,
        `ไส้ตัวอักษร ${s.fill.toFixed(4)}`,
      );
    }
    if (png[k]?.plain && png[k]?.sub) {
      const s = subLevel(read(png[k].plain), read(png[k].sub));
      console.log(
        `   ${name} PNG จุดของซับ ${s.n} จุด ไส้ตัวอักษร ${(s.fill * 255).toFixed(0)} จาก 255 ภาพหนังค่ากลาง ${(s.pic * 255).toFixed(0)}`,
      );
      check(
        `170.8 ⑤ ${name} PNG ที่แปลงแสงแล้ว ซับขาวยังขาวเต็ม (ไส้ตัวอักษรไม่ต่ำกว่า 245 จาก 255) ไม่โดนแปลงแสงจนหม่น`,
        s.n > 200 && s.fill * 255 >= 245,
        `${(s.fill * 255).toFixed(1)}`,
      );
    }
  }
} finally {
  const cur = (await inv("get_settings")).settings;
  await inv("set_settings", {
    patch: {
      folders: before.folders,
      frameImg: { ...cur.frameImg, hdrPick: before.frameImg?.hdrPick ?? {}, png16: before.frameImg?.png16 ?? true },
    },
  });
  await scan((ms) => !ms.some((m) => m.path.startsWith(win(DIR))));
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ · ภาพอยู่โฟลเดอร์ frames ใน ${win(DIR)}`);
c.close();
process.exit(fail ? 1 : 0);

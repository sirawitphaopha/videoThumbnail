// ตัวตรวจหน้าเฟรมในโปรแกรมจริง ชุดที่สาม หนังแบบพิเศษ แคช หัวใจบนชั้นวาง หาฉาก (BUGS ข้อ 170.2 ⑩ ⑪ ⑫ · 170.8 ④ ⑤)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-framegrab-real3.mjs [ส่วน…]  ส่วน = dims cache hlg likes scenes (ไม่ใส่ = ทุกส่วน)
// หนังทดสอบสังเคราะห์อยู่ D:\dev\tmp\ชั้นเทสเฟรมพิเศษ สร้างด้วย ffmpeg ที่แนบมา (60 เฟรม 1080p มีเกรน · 4K มีเกรน · DVD 32:27 กับ 8:9 · หนังยาว 20 นาทีเปลี่ยนสีทุก 20 วินาที · HLG)
// ตั้งโฟลเดอร์หนังกับโฟลเดอร์แคชชั่วคราว แล้วคืนค่าตั้ง folders กับ frameImg เดิมตอนจบ · ไม่แตะไฟล์หนังจริง · ความดังศูนย์ · ไม่แตะคลิปบอร์ด
import { existsSync, statSync, rmSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = "D:/dev/tmp/ชั้นเทสเฟรมพิเศษ";
const CACHE = "D:/dev/tmp/ชั้นเทสแคช";
const FF = "D:/movie-shelf/src-tauri/tools/ffmpeg.exe", FP = "D:/movie-shelf/src-tauri/tools/ffprobe.exe";
const win = (p) => p.split("/").join("\\");
const want = process.argv.slice(2);
const on = (k) => !want.length || want.includes(k);
if (!existsSync(`${DIR}/หนังยาว (2025).mkv`)) { console.log("ยังไม่มีหนังทดสอบใน " + DIR + " สร้างก่อนด้วยสคริปต์ make-special"); process.exit(2); }

const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) => c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) { pass++; console.log("✅ " + name + (info ? "  ·  " + info : "")); } else { fail++; console.log("❌ " + name + (info ? "  →  " + info : "")); } };
const waitFor = async (f, ms = 20000, ...a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, ...a).catch(() => false)) return true; await sleep(150); } return false; };
const nav = (t) => ev((t) => [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)?.click(), t);
const scan = async (ok) => { await inv("scan_library"); for (let i = 0; i < 150; i++) { const r = await inv("get_library"); if (!r.scanning && ok(r.movies)) return r.movies; await sleep(400); } return (await inv("get_library")).movies; };
const setIn = (sel, v) => ev((sel, v) => { const el = document.querySelector(sel); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; s.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); return el.value; }, sel, v);
const assetPath = (u) => decodeURIComponent(String(u).replace(/^https?:\/\/asset\.localhost\//, "").replace(/^asset:\/\/localhost\//, ""));
// กรองดาวอยู่ในเมนูเรียงกับกรองของแถบบน (data-shelfsort)
const starFilter = async (label) => {
  await ev(() => document.querySelector(".topbar [data-shelfsort]")?.click());
  await waitFor(() => !!document.querySelector("[data-shelfsortmenu] [data-mm=star]"), 5000);
  await sleep(200);
  await c.hover("[data-shelfsortmenu] [data-mm=star]");
  await waitFor(() => !!document.querySelector('[data-mm^="star:"]'), 5000);
  await ev((l) => [...document.querySelectorAll('[data-mm^="star:"]')].find((b) => b.innerText.trim().startsWith(l))?.click(), label);
};
const mb = (n) => (n / 1048576).toFixed(2) + " MB";
// ความสดของสีเฉลี่ยของไฟล์ภาพ ให้ ffmpeg ย่อเป็น RGB ดิบแล้วคิดเอง
const satOfFile = (p) => { const b = execFileSync(FF, ["-v", "error", "-i", p, "-vf", "scale=160:-2", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]); let s = 0, k = 0; for (let i = 0; i + 2 < b.length; i += 3) { const mx = Math.max(b[i], b[i + 1], b[i + 2]), mn = Math.min(b[i], b[i + 1], b[i + 2]); if (mx > 20) { s += (mx - mn) / mx; k++; } } return k ? s / k : 0; };
const satOfThumb = (n) => ev((n) => new Promise((ok) => { const u = window.__grab().thumbs[n]; if (!u) return ok(-1); const im = new Image(); im.onload = () => { const cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height; const x = cv.getContext("2d"); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height).data; let s = 0, k = 0; for (let i = 0; i < d.length; i += 16) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx > 20) { s += (mx - mn) / mx; k++; } } ok(k ? s / k : 0); }; im.onerror = () => ok(-2); im.src = u; }), n);

const openGrab = async (path, id = null, a = "0:01", b = "0:02") => {
  await nav("ดูหนัง"); await sleep(400);
  await ev((m, id) => window.__watchOpen(m, id, 1000), path, id);
  const ready = await waitFor((m) => { const w = window.__watch(); const b = document.querySelector("[data-wplay]"); return w.movie === m && !!b && b.getAttribute("aria-disabled") !== "true"; }, 120000, path);
  if (!ready) return { keys: [], err: JSON.stringify(await ev(() => { const w = window.__watch(); return { load: w.load, err: w.err, mpv: w.mpvErr }; })) };
  await c.click("[data-wgrab]");
  await waitFor(() => !!document.querySelector("[data-rangedlg] [data-range-a]"), 15000);
  await setIn("[data-range-a]", a); await setIn("[data-range-b]", b); await sleep(300);
  await c.click("[data-rangego]"); await sleep(400);
  await waitFor(() => !window.__grab().thumbBusy && Object.keys(window.__grab().thumbs).length > 0, 60000);
  return { keys: await ev(() => Object.keys(window.__grab().thumbs).map(Number).sort((a, b) => a - b)), err: await ev(() => window.__grab().thumbErr) };
};
const view = async (n) => { await ev((n) => window.__setGrab({ view: n }), n); return waitFor(() => { const i = document.querySelector("img[data-gvimg]"); return i?.dataset.gvimg === "full" && i.complete && i.naturalWidth > 0; }, 60000); };
const fullImg = () => ev(() => { const i = document.querySelector("img[data-gvimg]"); const box = i?.getBoundingClientRect(); return i ? { w: i.naturalWidth, h: i.naturalHeight, src: i.currentSrc || i.src, bw: box.width, bh: box.height } : null; });

const before = (await inv("get_settings")).settings;
const fiBefore = before.frameImg ?? null;
// ภาพที่รอบก่อนบันทึกไว้ทำให้รอบนี้ได้คำตอบว่ามีไฟล์แล้ว ไม่ได้บันทึกจริง
rmSync(`${DIR}/หนัง HLG (2025) frames`, { recursive: true, force: true });
try {
  // PNG 16 บิตเก็บสี HDR ครบในตัว โปรแกรมไม่ถาม (lib/hdrAsk.ts richDecide) ปิดไว้ระหว่างตรวจหน้าต่างถาม
  await inv("set_settings", { patch: { folders: [win(DIR)], frameImg: { ...before.frameImg, png16: false, hdrPick: {} } } });
  const ms = await scan((ms) => ms.filter((m) => m.path.startsWith(win(DIR))).length >= 6);
  const byName = (s) => ms.find((m) => m.path.includes(s));
  check("เตรียม คลังเห็นหนังทดสอบพิเศษครบหกเรื่อง", ms.filter((m) => m.path.startsWith(win(DIR))).length >= 6, ms.map((m) => m.name).join(" | "));
  await c.evaluate(`localStorage.setItem("watch-vol","0"); localStorage.setItem("grab-div","1"); location.reload(); true`);
  await sleep(2500); await waitFor(() => !!document.querySelector("[data-navbar]"));

  // ---------- 170.2 ⑫ หนัง 60 เฟรม 4K DVD ภาพเต็มสัดส่วนถูก · 170.8 ④ ขนาด PNG จริงเทียบสูตร est_png ----------
  if (on("dims")) {
    const cases = [
      { name: "หนัง 60 เฟรม", w: 1920, h: 1080, fps: 60, ar: 16 / 9 },
      { name: "หนัง 4K", w: 3840, h: 2160, fps: 24, ar: 16 / 9 },
      { name: "DVD จอกว้าง", w: 853, h: 480, fps: 29.97, ar: 16 / 9 },
      { name: "DVD สี่ต่อสาม", w: 720, h: 540, fps: 29.97, ar: 4 / 3 },
    ];
    for (const k of cases) {
      const m = byName(k.name);
      const t0 = Date.now();
      const { keys, err } = await openGrab(m.path, m.id);
      const tThumb = (Date.now() - t0) / 1000;
      const tab = await ev(() => { const t = window.__grab().table; return t ? { n: t.times.length, dur: t.times[t.times.length - 1] - t.times[0], w: t.w, h: t.h, dar: t.dar } : null; });
      const fps = tab ? 1000 * (tab.n - 1) / tab.dur : 0;
      check(`170.2 ⑫ ${k.name} ตารางเฟรมอัตราเฟรมตรง ${k.fps}`, Math.abs(fps - k.fps) < 0.1, `${fps.toFixed(3)} เฟรมต่อวินาที ${tab?.n} เฟรม`);
      const span = k.fps * 1;
      check(`170.2 ⑫ ${k.name} แตกภาพเล็กช่วง 1 วินาทีครบ`, keys.length >= Math.floor(span) && !err, `${keys.length} ภาพ ใน ${tThumb.toFixed(1)} วินาที (รวมเปิดหนัง) ${err}`);
      const t1 = Date.now();
      const ok = await view(keys[Math.floor(keys.length / 2)]);
      const tFull = (Date.now() - t1) / 1000;
      const fi = await fullImg();
      check(`170.2 ⑫ ${k.name} ภาพขยายขนาดเต็ม ${k.w} × ${k.h}`, ok && fi && fi.w === k.w && fi.h === k.h, JSON.stringify({ w: fi?.w, h: fi?.h, tFull }));
      check(`170.2 ⑫ ${k.name} ภาพบนจอสัดส่วน ${k.ar.toFixed(3)}`, fi && Math.abs(fi.bw / fi.bh - k.ar) < 0.02, `${(fi?.bw / fi?.bh).toFixed(3)} กล่อง ${Math.round(fi?.bw)} × ${Math.round(fi?.bh)}`);
      const p = fi ? assetPath(fi.src) : "";
      if (p && existsSync(p)) {
        const dir = p.replace(/[\\/][^\\/]+$/, "");
        const sizes = readdirSync(dir).filter((f) => /^\d+\.png$/.test(f)).map((f) => statSync(`${dir}/${f}`).size);
        const avg = sizes.reduce((a, b) => a + b, 0) / Math.max(1, sizes.length);
        const est = k.w * k.h * 2; // ตรงกับ est_png ใน grab/space.rs (BUGS ข้อ 174.3)
        console.log(`   ขนาด PNG ในแคช ${k.name} เฉลี่ย ${mb(avg)} จาก ${sizes.length} ภาพ · สูตร est_png ${mb(est)} · ภาพขยายขึ้นใน ${tFull.toFixed(1)} วินาที`);
        if (k.w >= 1920) check(`170.8 ④ ${k.name} สูตร est_png ไม่ต่ำกว่าขนาด PNG จริงของภาพมีเกรน`, est >= avg * 0.9, `จริง ${mb(avg)} สูตร ${mb(est)}`);
      } else check(`170.8 ④ ${k.name} หาไฟล์ภาพในแคชเจอ`, false, p);
    }
  }

  // ---------- 170.8 ④ ตั้งโฟลเดอร์แคชไปไดรฟ์ D ภาพขยายยังขึ้น ----------
  if (on("cache")) {
    rmSync(CACHE, { recursive: true, force: true });
    await inv("set_settings", { patch: { frameImg: { ...(fiBefore ?? { format: "png", quality: 92, dirMode: "beside", dir: "" }), cacheDir: win(CACHE) } } });
    await c.evaluate("location.reload(); true"); await sleep(2500); await waitFor(() => !!document.querySelector("[data-navbar]"));
    const m = byName("หนัง 60 เฟรม");
    const { keys } = await openGrab(m.path, m.id, "0:03", "0:04");
    const ok = await view(keys[10]);
    const fi = await fullImg();
    const p = fi ? assetPath(fi.src) : "";
    check("170.8 ④ ตั้งแคชไปไดรฟ์ D ภาพขยายเขียนลงโฟลเดอร์ที่ตั้งและขึ้นบนจอ", ok && p.replace(/\\/g, "/").startsWith(`${CACHE}/grab/`) && existsSync(p) && fi.w === 1920, JSON.stringify({ ok, p, w: fi?.w }));
    const sp = await ev(() => window.__grab().space);
    check("170.8 ④ ตัวเช็กที่ว่างอ่านไดรฟ์ของโฟลเดอร์แคชที่ตั้ง", sp && /^D/i.test(sp.drive ?? sp.dir ?? ""), JSON.stringify(sp));
    await inv("set_settings", { patch: { frameImg: { ...(fiBefore ?? { format: "png", quality: 92, dirMode: "beside", dir: "", cacheDir: "" }), png16: false, hdrPick: {} } } });
    await c.evaluate("location.reload(); true"); await sleep(2500); await waitFor(() => !!document.querySelector("[data-navbar]"));
  }

  // ---------- 170.8 ⑤ หนัง HLG ภาพไม่ซีด ตอบไม่เปลี่ยนได้ภาพธรรมดาที่สีไม่ซีด ----------
  if (on("hlg")) {
    const m = byName("หนัง HLG");
    const { keys } = await openGrab(m.path, m.id, "0:00", "0:01");
    const sat = await satOfThumb(keys[5]);
    check("170.8 ⑤ ภาพเล็กของหนัง HLG สีไม่ซีด (ความสดของสีเฉลี่ยมากกว่า 0.45)", sat > 0.45, sat.toFixed(3));
    await view(keys[5]);
    await c.click("[data-gview] [data-gfmt] .dd"); await sleep(300);
    await ev(() => [...document.querySelectorAll("[role=option], .ddopt")].find((x) => x.textContent.trim().startsWith("PNG"))?.click()); await sleep(400);
    await ev(() => { window.__lastGrabSave = null; }); await c.click("[data-gvsave]");
    const ask = await waitFor(() => !!document.querySelector("[data-hdr-ask]"), 15000);
    check("170.8 ⑤ บันทึกหนัง HLG ขึ้นหน้าต่างถามว่าเปลี่ยนเป็น HEIC ไหม", ask);
    await c.click("[data-hdr-keep]");
    await waitFor(() => !!window.__lastGrabSave, 30000);
    const s = await ev(() => window.__lastGrabSave?.[0] ?? null);
    let pix = "", fsat = 0;
    if (s?.path && existsSync(s.path)) { pix = execFileSync(FP, ["-v", "error", "-show_entries", "stream=pix_fmt", "-of", "csv=p=0", s.path]).toString().trim(); fsat = satOfFile(s.path); }
    check("170.8 ⑤ ตอบไม่เปลี่ยน ได้ PNG 8 บิตธรรมดาที่สีไม่ซีด", s?.status === "saved" && /\.png$/i.test(s.path) && /^rgb24|^rgba$/.test(pix) && fsat > 0.45, `${s?.status} ${s?.path} ${pix} ความสดของสี ${fsat.toFixed(3)}`);
  }

  // ---------- 170.2 ⑩ ตัวกรองหัวใจบนชั้นวาง การ์ดเฟรมที่ชอบในแผงขวา หัวใจเกิน 50 เป็นภาพเล็ก ----------
  if (on("likes")) {
    const m = byName("หนัง 60 เฟรม");
    // 3 หัวใจก่อน การ์ดต้องเป็นภาพเต็มจากแคช (≤ 50)
    for (let i = 0; i < 3; i++) await inv("set_frame_like", { id: m.id, n: 120 + i, ms: Math.round((120 + i) * 1000 / 60), on: true });
    await nav("ชั้นวางหนัง"); await sleep(1500);
    await starFilter("มีเฟรมที่ชอบ");
    await sleep(800);
    const shown = await ev(() => [...document.querySelectorAll("[data-mid]")].map((x) => x.dataset.movie));
    check("170.2 ⑩ กรองมีเฟรมที่ชอบ ชั้นวางเหลือเฉพาะเรื่องที่กดหัวใจ", shown.length === 1 && /60 เฟรม/.test(shown[0]), JSON.stringify(shown));
    await c.click(`[data-mid="${m.id}"]`); await sleep(500);
    const card3 = await waitFor(() => { const im = [...document.querySelectorAll("[data-detail-frames] [data-glike] img")]; return im.length >= 3 && im.every((x) => x.complete && x.naturalWidth > 0); }, 60000);
    const src3 = await ev(() => [...document.querySelectorAll("[data-detail-frames] [data-glike] img")].map((x) => (x.currentSrc || x.src).slice(0, 22)));
    check("170.2 ⑩ แผงขวาขึ้นการ์ดเฟรมที่ชอบ 3 ภาพเป็นภาพเต็มจากแคช", card3 && src3.length === 3 && src3.every((s) => /asset/.test(s)), JSON.stringify(src3));
    // เพิ่มจนเกิน 50 การ์ดต้องเปลี่ยนเป็นภาพเล็ก
    for (let i = 3; i < 52; i++) await inv("set_frame_like", { id: m.id, n: 120 + i * 2, ms: Math.round((120 + i * 2) * 1000 / 60), on: true });
    await nav("ดูหนัง"); await sleep(300); await nav("ชั้นวางหนัง"); await sleep(1200);
    // ชั้นวางจำเรื่องที่เลือกไว้ข้ามหน้า กดซ้ำคือเลิกเลือก กดเฉพาะตอนยังไม่ได้เลือก
    const selNow = await ev((id) => document.querySelector(`[data-mid="${id}"]`)?.getAttribute("aria-pressed"), m.id);
    console.log(`   การ์ดเรื่องนี้ตอนกลับมาชั้นวาง aria-pressed ${selNow} แผงขวามีการ์ดเฟรมที่ชอบ ${await ev(() => !!document.querySelector("[data-detail-frames]"))}`);
    // การ์ดเก็บภาพที่โหลดแล้วไว้ไม่ถอดซ้ำ (LikesTab ข้าม img ที่มีแล้ว) เลิกเลือกแล้วเลือกใหม่ให้การ์ดเริ่มใหม่ทั้งใบ
    if (selNow === "true") { await c.click(`[data-mid="${m.id}"]`); await waitFor(() => !document.querySelector("[data-detail-frames]"), 5000); }
    await c.click(`[data-mid="${m.id}"]`); await sleep(500);
    const card52 = await waitFor(() => { const im = [...document.querySelectorAll("[data-detail-frames] [data-glike] img")]; return im.length >= 52 && im.filter((x) => x.naturalWidth > 0).length >= 10; }, 90000);
    const kinds = await ev(() => { const im = [...document.querySelectorAll("[data-detail-frames] [data-glike] img")]; return { n: im.length, blob: im.filter((x) => (x.currentSrc || x.src).startsWith("blob:")).length, asset: im.filter((x) => /asset/.test(x.currentSrc || x.src)).length, sum: document.querySelector("[data-detail-frames] [data-glikes-sum]")?.textContent ?? "" }; });
    check("170.2 ⑩ หัวใจเกิน 50 ภาพ การ์ดเป็นภาพเล็ก ไม่ถอดภาพเต็มเพิ่ม (สามภาพแรกเป็นภาพเต็มจากแคชอยู่แล้ว)", card52 && kinds.blob >= 10 && kinds.asset <= 3, JSON.stringify(kinds));
    const shelfLike = await ev((id) => document.querySelector(`[data-mid="${id}"] [data-likeb]`)?.dataset.likeb ?? null, m.id);
    check("170.2 ⑩ ป้ายหัวใจบนการ์ดชั้นวางขึ้นจำนวน 52", shelfLike === "52", String(shelfLike));
    await starFilter("ทุกดาว");
    await sleep(500);
  }

  // ---------- 170.2 ⑪ หาจุดเปลี่ยนฉากแบบละเอียดกับหนังยาว ใช้เวลาเท่าไร หยุดได้ ----------
  if (on("scenes")) {
    const m = byName("หนังยาว");
    const tOpen = Date.now();
    const { keys, err } = await openGrab(m.path, m.id, "0:01", "0:02");
    console.log(`   เปิดหนังยาว 20 นาทีจนแตกภาพเล็กเสร็จ ${((Date.now() - tOpen) / 1000).toFixed(1)} วินาที ${keys.length} ภาพ ${err}`);
    await c.evaluate(`localStorage.removeItem("scenes-v1"); true`);
    await ev(() => window.__setGrab({ view: null, tab: "scenes" })); await sleep(800);
    // หยุดกลางทาง
    await c.click("[data-gscenes-find]");
    const busy = await waitFor(() => !!document.querySelector("[data-gscenes-busy]"), 10000);
    await sleep(4000);
    const pct = await ev(() => document.querySelector("[data-gscenes-busy]")?.textContent ?? "");
    await c.click("[data-gscenes-stop]");
    const stopped = await waitFor(() => !document.querySelector("[data-gscenes-busy]"), 15000);
    const after = await ev(() => ({ err: document.querySelector("[data-gscenes-err]")?.textContent ?? "", sum: document.querySelector("[data-gscenes-sum]")?.textContent ?? "", saved: localStorage.getItem("scenes-v1") }));
    check("170.2 ⑪ กดหาแบบละเอียดแล้วกดหยุดได้ ไม่ขึ้นข้อผิดพลาด ไม่จำผลครึ่งทาง", busy && stopped && !after.err && !/ละเอียด/.test(after.sum.split("จาก")[1] ?? ""), JSON.stringify({ pct, ...after, saved: after.saved?.slice(0, 40) }));
    // หาจนจบ จับเวลา
    const t0 = Date.now();
    await c.click("[data-gscenes-find]");
    await waitFor(() => !!document.querySelector("[data-gscenes-busy]"), 10000);
    const done = await waitFor(() => !document.querySelector("[data-gscenes-busy]"), 900000);
    const sec = (Date.now() - t0) / 1000;
    const res = await ev(() => ({ sum: document.querySelector("[data-gscenes-sum]")?.textContent ?? "", err: document.querySelector("[data-gscenes-err]")?.textContent ?? "", cells: document.querySelectorAll("[data-gscene]").length }));
    const n = Number((res.sum.match(/[\d,]+/) ?? ["0"])[0].replace(/,/g, ""));
    check("170.2 ⑪ หาจุดเปลี่ยนฉากหนังยาว 20 นาทีจนจบ เจอราว 60 ฉาก (เปลี่ยนสีทุก 20 วินาที)", done && !res.err && n >= 55 && n <= 70, `${res.sum} ใช้ ${sec.toFixed(0)} วินาที (${(1200 / sec).toFixed(1)} เท่าของเวลาจริง)`);
  }
} finally {
  await inv("set_settings", { patch: { folders: before.folders, frameImg: fiBefore ?? { format: "png", quality: 92, dirMode: "beside", dir: "", cacheDir: "" } } });
  await scan((ms) => !ms.some((m) => m.path.startsWith(win(DIR))));
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true"); await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

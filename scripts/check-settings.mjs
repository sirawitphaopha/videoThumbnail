// ชุด 11 ของ BUGS.md หน้าตั้งค่า ชั้นวาง กับหน้าเสียงและซับ · ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-settings.mjs
// ข้อ 7 ปุ่มกลับค่าตั้งต้น · 88 ความจุไดรฟ์ ไดรฟ์เต็ม เตือนชั้นวาง เตือนการ์ดเก็บรูป · 91 ปุ่มเสียงหลักวงกลมกับ ⓘ · 92 ที่เก็บไฟล์แยก · 93 การ์ดวิธีจาง
// AUDIT 33 จำนวนเรื่องใต้โฟลเดอร์ · 135 แถบแดงที่เดียว · 136 ค่ารูปกราฟไม่เด้งกลับ · 137 ไม่ชี้ไฟล์ docs · 155 ช่องที่ปิดอยู่บอกเหตุผล
// ไดรฟ์ใกล้เต็มกับไดรฟ์เต็มใช้ทางลัดรุ่นทดสอบ (__driveSample __settingsFail) เพราะทำของจริงไม่ได้ · คืนค่ารูปกราฟกับแบบส่วนตั้งค่าแทร็กเดิมตอนจบ
import { mkdirSync, readFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { linesOf } from "./lib/lines.mjs";

const OUT = "docs/report-2026-11-13/ชุด11";
mkdirSync(OUT, { recursive: true });
const MOVIE = "D:/movie-shelf/test-media/สร้าง/หนัง/ดาวเหนือ (2023).mkv";
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const inv = (cmd, args) => q(`return await window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args ?? {})});`);
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`); };
const waitFor = async (js, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await q(js)) return true; await sleep(120); } return false; };
const nav = (label) => q(`[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().split('\\n')[0] === ${JSON.stringify(label)})?.click();`);
const toasts = () => q("return [...document.querySelectorAll('.toast')].map((t) => t.innerText.replace(/\\s+/g, ' ').trim());");
const closeToasts = () => q("document.querySelectorAll('.toast button').forEach((b) => b.click());");
const reset = () => q("return document.querySelector('[data-img-reset]')?.getAttribute('data-img-reset');");

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const before = (await inv("get_settings")).settings;
const tpBefore = await q("return localStorage.getItem('ms.trackPanel');");
try {
  // ---------- AUDIT 33 · BUGS 88 หัวข้อโฟลเดอร์หนัง ----------
  await nav("ตั้งค่า"); await sleep(400);
  await c.setNav("folders");
  await waitFor("return !!document.querySelector('[data-drive]');");
  const counts = await q("return [...document.querySelectorAll('[data-folder-count]')].map((x) => x.innerText.trim());");
  const lib = await inv("get_library");
  check("ใต้ทุกโฟลเดอร์บอกจำนวนเรื่องตามชั้นวาง ไม่ขึ้น 0 เรื่องลอย ๆ (AUDIT 33)", counts.length > 0 && counts.every((t) => /^\d+ เรื่อง$/.test(t) || t.startsWith("หา")) && !(lib.movies.length > 0 && counts.every((t) => t === "0 เรื่อง")), JSON.stringify(counts));
  const drives = await q("return [...document.querySelectorAll('[data-drive]')].map((d) => ({ root: d.getAttribute('data-drive'), t: d.innerText.replace(/\\s+/g, ' '), bar: Math.round(d.querySelector('.drivebar > i').getBoundingClientRect().width), full: Math.round(d.querySelector('.drivebar').getBoundingClientRect().width) }));");
  check("ความจุไดรฟ์ขึ้นทุกไดรฟ์ที่โฟลเดอร์หนังอยู่ พร้อมไดรฟ์ของโปรแกรม (BUGS 88 ②)", drives.length >= 1 && drives.some((d) => d.t.includes("เก็บค่าตั้ง")) && drives.every((d) => /ว่าง .+ จาก .+/.test(d.t) && d.bar > 0 && d.bar <= d.full), JSON.stringify(drives));
  await c.shot(`${OUT}/01-ความจุไดรฟ์.png`, '[data-setcard="folders"]');
  // ไดรฟ์ใกล้เต็มจำลอง
  await q("window.__driveSample = [{ root: 'C:\\\\', total: 256e9, free: 9e9, folders: [], app: true }, { root: 'D:\\\\', total: 1e12, free: 400e9, folders: ['D:\\\\หนัง'], app: false }]; window.__driveReload();");
  check("ไดรฟ์เหลือไม่ถึง 10% ขึ้นป้ายเตือนบอกเปอร์เซ็นต์ที่เหลือ แถบเป็นสีเตือน", await waitFor("return document.querySelector('[data-drive=\"C:\\\\\\\\\"]')?.classList.contains('low') && document.querySelector('[data-drive-low]')?.innerText.trim() === 'เหลือ 3.5%';"));
  check("ไดรฟ์ที่ที่ว่างพอบอกเปอร์เซ็นต์ที่เหลือ", (await q("return document.querySelector('[data-drive-pct]')?.innerText;")) === "40%", await q("return document.querySelector('[data-drive-pct]')?.innerText;"));
  await c.shot(`${OUT}/02-ไดรฟ์ใกล้เต็ม-หน้าตั้งค่า.png`, '[data-drives]');

  // ---------- BUGS 88 ④ การ์ดเก็บรูปที่จับคู่ ----------
  await c.setNav("link");
  const app = await q("return document.querySelector('[data-link-mode=app]')?.getAttribute('aria-checked');");
  if (app !== "true") { await c.click("[data-link-mode=app]"); await sleep(500); }
  check("ติ๊กเก็บสำเนาไว้ในโปรแกรม ไดรฟ์ของโปรแกรมใกล้เต็ม เตือนในการ์ดนั้น (BUGS 88 ④)", await waitFor("return !!document.querySelector('[data-link-mode=app] [data-link-app-low]');"));
  await c.shot(`${OUT}/03-เตือนในการ์ดเก็บสำเนาในโปรแกรม.png`, "[data-link-mode=app]");
  if (app !== "true") { await c.click("[data-link-mode=app]"); await sleep(500); }

  // ---------- BUGS 88 ③ ชั้นวาง ----------
  await nav("ชั้นวางหนัง");
  check("ชั้นวางขึ้นคำเตือนไดรฟ์ใกล้เต็ม (BUGS 88 ③)", await waitFor("return !!document.querySelector('[data-drive-low-shelf]');"));
  await c.shot(`${OUT}/04-เตือนที่ชั้นวาง.png`, "[data-drive-low-shelf]");
  await c.click("[data-drive-low-go]");
  check("กดดูความจุไดรฟ์ ไปหน้าตั้งค่าหัวข้อโฟลเดอร์หนัง", await waitFor("return !document.querySelector('[data-setcard=folders]')?.hidden && !!document.querySelector('[data-setcard=folders]')?.offsetParent;"));
  await nav("ชั้นวางหนัง"); await sleep(300);
  // ปุ่มที่สาม เปิดไดรฟ์ (พี่กันสั่ง "เพิ่มปุ่มที่สาม") · ตั้ง __openDry ไม่ให้ Explorer เด้งขึ้นจอ
  const btns = await q("return [...document.querySelectorAll('[data-drive-low-shelf] .minirow button')].map((b) => b.innerText.trim());");
  check("คำเตือนที่ชั้นวางมีสามปุ่ม ดูความจุไดรฟ์ เปิดไดรฟ์ C ไว้ทีหลัง", JSON.stringify(btns) === JSON.stringify(["ดูความจุไดรฟ์", "เปิดไดรฟ์\u00a0C", "ไว้ทีหลัง"]), JSON.stringify(btns));
  await q("window.__openDry = true; window.__openDryLog = [];");
  await c.click('[data-drive-low-open]');
  check("กดเปิดไดรฟ์ C ส่งรากไดรฟ์ C ไปเปิด", JSON.stringify(await q("return window.__openDryLog;")) === JSON.stringify(["C:\\"]), JSON.stringify(await q("return window.__openDryLog;")));
  await q("delete window.__openDry;");
  const deny = await q("try { await window.__TAURI_INTERNALS__.invoke('drive_open', { root: 'Q:\\\\' }); return 'เปิดได้'; } catch (e) { return String(e); }");
  check("ฝั่ง Rust ไม่เปิดไดรฟ์ที่ไม่อยู่ในรายการความจุ", deny.includes("ไม่ได้อยู่ในรายการ"), deny);
  const sb0 = await q("return Math.round(document.querySelector('[data-statusbar]').getBoundingClientRect().height);");
  await c.click("[data-drive-low-later]");
  check("กดไว้ทีหลัง คำเตือนหาย", await waitFor("return !document.querySelector('[data-drive-low-shelf]');"));
  // ป้ายจางที่แถบล่าง (พี่กันเสนอ "เตือนจางๆข้างล่างดีมั้ย")
  const chip = await q("const b = document.querySelector('[data-drive-low-chip]'); const bar = document.querySelector('[data-statusbar]'); return b ? { t: b.innerText.trim(), h: Math.round(bar.getBoundingClientRect().height), inBar: bar.contains(b), title: b.title } : null;");
  check("กดไว้ทีหลังแล้ว แถบล่างขึ้นป้ายจาง ๆ ไดรฟ์ C เหลือ 3.5% แถบไม่สูงขึ้น", chip?.t === "ไดรฟ์\u00a0C เหลือ 3.5%" && chip.inBar && chip.h === sb0 && chip.title.includes("ว่าง"), JSON.stringify({ ...chip, sb0 }));
  await c.shot(`${OUT}/04b-ป้ายจางที่แถบล่าง.png`, "[data-statusbar]");
  await c.click("[data-drive-low-chip]");
  check("กดป้ายแล้วการ์ดเตือนกลับมา ป้ายหาย", await waitFor("return !!document.querySelector('[data-drive-low-shelf]') && !document.querySelector('[data-drive-low-chip]');"));
  await q("delete window.__driveSample; window.__driveReload();");
  // เลิกค่าจำลองแล้ว คำเตือนต้องเป็นค่าจริงของเครื่อง · เครื่องนี้ไดรฟ์ C เหลือราว 2 GB จึงยังเตือน แต่ตัวเลขต้องไม่ใช่ 8.38 GB ของค่าจำลอง
  await sleep(800);
  const real = await q("const s = document.querySelector('[data-drive-low-shelf]'); return s ? s.innerText.replace(/\\s+/g, ' ') : '';");
  const lib2 = await inv("drive_space", { folders: (await inv("get_settings")).settings.folders });
  const realLow = lib2.some((d) => d.total > 0 && d.free / d.total < 0.1);
  check("เลิกค่าจำลองแล้ว คำเตือนตามค่าจริงของเครื่อง", realLow ? real.includes("ไดรฟ์") && !real.includes("8.38 GB") : real === "", realLow ? real.slice(0, 80) : "ไม่มีไดรฟ์ใกล้เต็ม คำเตือนหาย");

  // ---------- BUGS 88 ① AUDIT 135 ไดรฟ์เต็ม แถบแดงที่เดียว ----------
  await nav("ตั้งค่า"); await sleep(300);
  await c.setNav("graph");
  await closeToasts(); await sleep(300);
  await q("window.__settingsFail = 'DISK_FULL:C';");
  await c.click('[data-img-row="gray"] .seg button:not(.on)');
  await sleep(600);
  const t1 = await toasts();
  check("บันทึกไม่สำเร็จเพราะไดรฟ์เต็ม บอกว่าไดรฟ์ C เต็ม แถบแดงแถบเดียว (BUGS 88 ① AUDIT 135)", t1.length === 1 && t1[0].includes("ไดรฟ์ C เต็ม"), JSON.stringify(t1));
  await c.shot(`${OUT}/05-ไดรฟ์เต็ม-แถบแจ้ง.png`, ".toast");
  await q("delete window.__settingsFail;");
  await closeToasts(); await sleep(300);

  // ---------- BUGS 7 ปุ่มกลับค่าตั้งต้น ----------
  await inv("set_settings", { patch: { graphImg: { ...before.graphImg, format: "jpg", quality: 80 } } });
  await q("location.reload();"); await sleep(2500);
  await waitFor("return !!document.querySelector('.side .nav');", 30000);
  await nav("ตั้งค่า"); await sleep(300); await c.setNav("graph");
  check("มีค่าที่ปรับไว้ ปุ่มกลับค่าตั้งต้นกดได้", await reset() === "ready");
  const w0 = await q("return Math.round(document.querySelector('[data-img-reset]').getBoundingClientRect().width);");
  await c.shot(`${OUT}/06-ปุ่มกลับค่า-กดได้.png`, "[data-img-reset]", 12);
  await c.click("[data-img-reset]");
  check("กดแล้วขึ้นกลับค่าแล้ว พร้อมติ๊กถูก", await waitFor("return document.querySelector('[data-img-reset]')?.getAttribute('data-img-reset') === 'done';", 3000));
  await sleep(250);
  await c.shot(`${OUT}/07-ปุ่มกลับค่า-กลับแล้ว.png`, "[data-img-reset]", 12);
  check("ค่ารูปกราฟกลับเป็นค่าตั้งต้นจริงในไฟล์ตั้งค่า", (await inv("get_settings")).settings.graphImg.format === "png");
  check("ผ่านไปครู่หนึ่ง ปุ่มจางกดไม่ได้ ข้อความบอกว่าเป็นค่าตั้งต้นแล้ว", await waitFor("const b = document.querySelector('[data-img-reset]'); return b?.getAttribute('data-img-reset') === 'idle' && b.getAttribute('aria-disabled') === 'true' && b.innerText.includes('เป็นค่าตั้งต้นแล้ว');", 4000));
  const w1 = await q("return Math.round(document.querySelector('[data-img-reset]').getBoundingClientRect().width);");
  check("ความกว้างปุ่มเท่ากันทุกสถานะ", w0 === w1, `${w0} ${w1}`);
  await c.shot(`${OUT}/08-ปุ่มกลับค่า-จาง.png`, "[data-img-reset]", 12);

  // ---------- AUDIT 155 ช่องที่ปิดอยู่ ----------
  const off = await q("const b = document.querySelector('[data-img-row=quality] .imgslidebox'); const n = document.querySelector('[data-img-row=quality] .imgnum'); return { cls: b.className, title: b.title, cur: getComputedStyle(b).cursor, pe: getComputedStyle(b).pointerEvents, ntitle: n.title };");
  check("PNG ช่องคุณภาพจาง ชี้แล้วมีเหตุผล เคอร์เซอร์บอกว่ากดไม่ได้ ไม่ตัดการรับเมาส์ (AUDIT 155)", off.cls.includes("off") && off.title.includes("JPG") && off.ntitle.includes("JPG") && off.cur === "not-allowed" && off.pe !== "none", JSON.stringify(off));
  const q0 = (await inv("get_settings")).settings.graphImg.quality;
  await c.click("[data-img-row=quality] .imgslidebox .range");
  await sleep(500);
  check("กดแถบคุณภาพที่ปิดอยู่ ค่าไม่เปลี่ยน", (await inv("get_settings")).settings.graphImg.quality === q0);

  // ---------- AUDIT 136 ค่าที่กดก่อนไม่เด้งกลับ ----------
  const wBefore = (await inv("get_settings")).settings.graphImg.width;
  await c.click("[data-img-slide-width] .range");
  await c.key("ArrowRight");
  await c.click('[data-img-row="format"] .seg button:nth-child(2)'); // JPG ภายใน 0.25 วินาทีหลังขยับแถบ
  await sleep(1200);
  const g = (await inv("get_settings")).settings.graphImg;
  check("ขยับแถบความกว้างแล้วรีบกด JPG ชนิดไฟล์เป็น JPG และความกว้างใหม่ไม่หาย (AUDIT 136)", g.format === "jpg" && g.width !== wBefore, `ชนิด ${g.format} กว้าง ${wBefore}→${g.width}`);
  check("ปุ่มกลับค่ากดได้อีกครั้งเมื่อมีค่าที่ปรับ", await reset() === "ready");

  // ---------- AUDIT 137 ----------
  await c.setNav("encoders").catch(() => null);
  const enc = await q("return document.body.innerText.includes('docs/research') ? 'ยังมี' : (document.querySelector('[data-enc-thanks]') ? 'ok' : 'ไม่เจอปุ่ม');");
  check("หัวข้อตัวแปลงเสียงไม่ชี้ไฟล์ docs แล้ว มีปุ่มไปหัวข้อขอบคุณ (AUDIT 137)", enc === "ok", enc);

  // ---------- BUGS 159 ประวัติรุ่นของตัวแปลงที่แนบมา ท้ายหัวข้อตัวแปลงเสียง (ข้อมูล src/pages/settings/encHistoryData.ts) ----------
  // ความกว้างวัดด้วยข้อความเดียวกันแบบไม่ตัดบรรทัดเทียบกล่อง (นับกรอบบรรทัดไม่ได้ ลูกศร → ใช้ฟอนต์สำรองกรอบสูงต่างจากตัวอื่น)
  const hist = await q(`const h = document.querySelector('[data-enc-history]'); if (!h) return null;
    const t = (x) => x.innerText.replace(/\\s+/g, ' ').trim();
    const rows = [...h.querySelectorAll('[data-enc-hist]')].map((r) => ({ iso: r.dataset.encHist, date: t(r.querySelector('.ftname')), ch: [...r.querySelectorAll('[data-enc-change]')].map(t) }));
    const one = [...h.querySelectorAll('[data-enc-change]')].every((x) => { const s = document.createElement('span'); s.style.cssText = 'white-space:nowrap;position:absolute;visibility:hidden;font:' + getComputedStyle(x).font; s.textContent = t(x); document.body.appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return w <= x.getBoundingClientRect().width + 0.5; });
    return { head: t(h.querySelector('h4')), rows, one, marks: /·/.test(h.innerText) };`);
  const top = hist?.rows[0];
  check("ประวัติรุ่นของตัวแปลง ครั้งล่าสุด 24 พ.ย. 2569 Monkey's Audio 13.46 → 13.50 และ FFmpeg 9.0.2 → 9.1 อยู่บนสุด (BUGS 159)", !!top && top.date === "24 พ.ย. 2569" && top.ch.includes("Monkey's Audio รุ่น 13.46 → 13.50") && top.ch.includes("FFmpeg รุ่น 9.0.2 → 9.1"), JSON.stringify(top));
  check("ประวัติรุ่นเรียงจากล่าสุดลงไปครบ 5 ครั้ง ถึงครั้งแรก 6 พ.ย. 2569 ที่แนบ FFmpeg 9.0.2", !!hist && hist.rows.length === 5 && hist.rows.every((r, i) => !i || r.iso < hist.rows[i - 1].iso) && hist.rows.at(-1).ch[0] === "FFmpeg รุ่น 9.0.2 แนบมาครั้งแรก", hist?.rows.map((r) => r.iso).join(" "));
  check("ประวัติรุ่น หัวข้อถูก ทุกบรรทัดอยู่บรรทัดเดียวที่หน้าต่าง 1280 และไม่มีจุดกลางคั่น", !!hist && hist.one && !hist.marks && hist.head === "ประวัติรุ่นของตัวแปลงที่แนบมา", JSON.stringify({ head: hist?.head, one: hist?.one, marks: hist?.marks }));

  // ---------- BUGS 122 หัวข้อขอบคุณ Aegisub ย้ายไปกลุ่มใช้สร้างโปรแกรม เพิ่ม mpv กับ Subtitle Edit ----------
  // ลิงก์ของทุกการ์ดอยู่ในรายการตายตัวฝั่ง Rust ตรวจใน cargo test (every_thanks_card_link_is_in_the_fixed_list) · ที่นี่ไม่กดลิงก์ เพราะเบราว์เซอร์จะเด้งขึ้นจอ
  await c.setNav("thanks"); await sleep(400);
  await q("const s = document.querySelector('[data-setcard=thanks]'); let p = s; while (p && getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; if (p) p.scrollTop = 0;");
  await q("await Promise.all([...document.querySelectorAll('[data-setcard=thanks] .thankicon img')].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })));");
  const thanks = await q("return [...document.querySelectorAll('[data-thanks-group]')].map((g) => ({ g: g.querySelector('h4').innerText.trim(), rows: [...g.querySelectorAll('[data-thanks-row]')].map((k) => ({ n: k.querySelector('.thankname b').innerText.trim(), v: k.querySelector('[data-thankver]')?.innerText.trim() ?? '', t: k.querySelector('[data-thanks-tag]').innerText.replace(/\\s+/g, ' ').trim(), img: [...k.querySelectorAll('.thankicon img')].map((i) => i.naturalWidth), link: [...k.querySelectorAll('[data-thanks-link]')].map((b) => b.getAttribute('data-thanks-link')) })) }));");
  const where = (n) => thanks.find((g) => g.rows.some((r) => r.n === n));
  const row = (n) => where(n)?.rows.find((r) => r.n === n);
  const aeg = row("Aegisub"), se = row("Subtitle Edit"), mpv = row("mpv (libmpv)");
  check("Aegisub อยู่กลุ่มใช้สร้างโปรแกรม ไม่อยู่กลุ่มไอเดียแล้ว ป้าย BSD กับ ISC (BUGS 122)", where("Aegisub")?.g === "ใช้สร้างโปรแกรม" && thanks.filter((g) => g.rows.some((r) => r.n === "Aegisub")).length === 1 && aeg.t === "BSD, ISC" && aeg.v === "v3.5.1", JSON.stringify({ g: where("Aegisub")?.g, ...aeg }));
  // BUGS 123 แนบตัวแปลง SeConv ของ Subtitle Edit มาเป็นตัวสร้าง PGS การ์ดจึงย้ายจากกลุ่มไอเดียมากลุ่มเครื่องมือที่แนบมา มีใบเดียว
  check("มีการ์ด Subtitle Edit ใบเดียวในกลุ่มเครื่องมือที่แนบมาทำงานจริง รุ่น 5.4.0 ป้าย MIT ไอคอนของจริงโหลดขึ้น (BUGS 122 กับ 123)", where("Subtitle Edit")?.g === "เครื่องมือที่แนบมาทำงานจริง" && thanks.filter((g) => g.rows.some((r) => r.n === "Subtitle Edit")).length === 1 && se.v === "v5.4.0" && se.t === "MIT" && se.img.length === 1 && se.img[0] > 0 && se.link[0] === "github.com/SubtitleEdit/subtitleedit", JSON.stringify({ g: where("Subtitle Edit")?.g, ...se }));
  check("มีการ์ด mpv ในกลุ่มเครื่องมือที่แนบมาทำงานจริง รุ่น 0.42.0 ป้าย GPLv2 ขึ้นไป ไอคอนของจริงโหลดขึ้น (BUGS 122)", where("mpv (libmpv)")?.g === "เครื่องมือที่แนบมาทำงานจริง" && mpv.v === "v0.42.0" && mpv.t === "GPLv2 ขึ้นไป" && mpv.img.length === 1 && mpv.img[0] > 0 && mpv.link[0] === "mpv.io", JSON.stringify({ g: where("mpv (libmpv)")?.g, ...mpv }));
  const sup = row("SUPer");
  check("มีการ์ด SUPer ตัวสร้าง PGS ในกลุ่มเครื่องมือที่แนบมาทำงานจริง รุ่น 0.3.0 ป้าย GPLv3 ไอคอนของจริงโหลดขึ้น (พี่กันสั่ง เอาระบบ PGS ตัวไหนมา ใส่หน้าขอบคุณด้วย)", where("SUPer")?.g === "เครื่องมือที่แนบมาทำงานจริง" && sup.v === "v0.3.0" && sup.t === "GPLv3" && sup.img.length === 1 && sup.img[0] > 0 && sup.link[0] === "github.com/cubicibo/SUPer", JSON.stringify({ g: where("SUPer")?.g, ...sup }));
  const bds = row("BDSup2Sub++");
  check("มีการ์ด BDSup2Sub++ ตัวแปลงซับภาพในกลุ่มเครื่องมือที่แนบมาทำงานจริง รุ่น 1.0.5 ป้าย Apache-2.0 ไอคอนของจริงโหลดขึ้น (BUGS 125)", where("BDSup2Sub++")?.g === "เครื่องมือที่แนบมาทำงานจริง" && bds?.v === "v1.0.5" && bds?.t === "Apache-2.0" && bds?.img.length === 1 && bds?.img[0] > 0 && bds?.link[0] === "github.com/TheGreatMcPain/BDSup2SubPlusPlus", JSON.stringify({ g: where("BDSup2Sub++")?.g, ...bds }));
  // การ์ดใหม่ ข้อความในการ์ดไม่ล้นกรอบ และไอคอนพอดีกรอบไอคอน
  const fit = await q("return ['Aegisub', 'Subtitle Edit', 'mpv (libmpv)', 'SUPer', 'BDSup2Sub++'].map((n) => { const k = [...document.querySelectorAll('[data-thanks-row]')].find((x) => x.querySelector('.thankname b').innerText.trim() === n); const kb = k.getBoundingClientRect(), w = k.querySelector('.thankwhat'), ic = k.querySelector('.thankicon').getBoundingClientRect(), im = k.querySelector('.thankicon img').getBoundingClientRect(); return { n, over: w.scrollWidth - w.clientWidth, inCard: w.getBoundingClientRect().right <= kb.right + 0.5 && w.getBoundingClientRect().bottom <= kb.bottom + 0.5, iconIn: im.left >= ic.left - 0.5 && im.right <= ic.right + 0.5 && im.top >= ic.top - 0.5 && im.bottom <= ic.bottom + 0.5, imW: Math.round(im.width) }; });");
  check("การ์ดใหม่ห้าใบ ข้อความอยู่ในการ์ด ไม่ล้นแนวนอน และไอคอนอยู่ในกรอบไอคอน", fit.every((f) => f.over <= 0 && f.inCard && f.iconIn && f.imW > 8), JSON.stringify(fit));
  // จุดตัดบรรทัดตรงรอยต่อความหมาย (CLAUDE.md ตัดบรรทัดตามบริบท) · เดิมตัด เล่นหนัง|ในหน้าแก้ซับ ใช้ชุดจาก|shinchiro เวลา|เฟรม
  // ช่องข้อความแคบสุด 229 จุดที่หน้าต่าง 2560 บรรทัดยาวสุด 226 จุด (วัด 14 พ.ย. 2569) ทุกขนาดหน้าต่างจึงตัดที่เดิม
  const WANT122 = {
    // คำการ์ดเปลี่ยนตอนแผน OCR (BUGS ข้อ 143) ตารางนี้เคยค้างคำเดิม ตกมาตั้งแต่นั้น (BUGS ข้อ 157 แก้ 24 พ.ย. 2569)
    "Subtitle Edit": "ระบบ OCR แปลวิธีจากซอร์สของ Subtitle Edit ⏎ พร้อมฐานตัวอักษรกับรายการแก้คำที่แนบมา ⏎ และ SeConv สร้าง PGS กับส่งออกซับชนิดอื่น",
    "SUPer": "ตัวสร้าง PGS แบบมาตรฐาน Blu-ray ⏎ ที่เลือกได้ในหน้าต่างส่งออก PGS ⏎ โดยมี libimagequant ช่วยลดสี",
    "BDSup2Sub++": "แปลงซับภาพในหน้าต่างแปลงซับภาพ ⏎ เป็น PGS VobSub หรือ BDN XML ⏎ พร้อมย่อขยายและเปลี่ยนอัตราเฟรม",
    "mpv (libmpv)": "เล่นหนังในหน้าแก้ซับ ถอดภาพด้วยการ์ดจอ ⏎ และวาดซับ ASS ครบทุกแท็ก ⏎ โดยใช้ชุดจาก shinchiro",
    "Aegisub": "หน้าแก้ซับแปลวิธีจากซอร์สของ Aegisub ⏎ อ่านเขียนซับ ตั้งเวลา และเครื่องมือบนภาพ", // เหลือสองบรรทัด BUGS ข้อ 236.13.2
  };
  for (const [n, want] of Object.entries(WANT122)) {
    await q(`document.querySelectorAll('[data-lines122]').forEach((x) => x.removeAttribute('data-lines122')); [...document.querySelectorAll('[data-thanks-row]')].find((x) => x.querySelector('.thankname b').innerText.trim() === ${JSON.stringify(n)}).setAttribute('data-lines122', '');`);
    const got = (await linesOf(q, "[data-lines122] .thankwhat"))?.[0];
    check(`การ์ด ${n} ตัดบรรทัดตรงรอยต่อความหมาย`, got === want, got);
  }
  await q("document.querySelectorAll('[data-lines122]').forEach((x) => x.removeAttribute('data-lines122'));");
  {
    const OUT122 = "docs/report-2026-11-14/ขอบคุณ";
    mkdirSync(OUT122, { recursive: true });
    for (const [n, f] of [["Subtitle Edit", "01-Subtitle-Edit-กลุ่มเครื่องมือที่แนบมา"], ["mpv (libmpv)", "02-mpv-กลุ่มเครื่องมือที่แนบมา"], ["Aegisub", "03-Aegisub-กลุ่มใช้สร้างโปรแกรม"], ["SUPer", "04-SUPer-ตัวสร้าง-PGS"], ["BDSup2Sub++", "05-BDSup2Sub-แปลงซับภาพ"]]) {
      await q(`const k = [...document.querySelectorAll('[data-thanks-row]')].find((x) => x.querySelector('.thankname b').innerText.trim() === ${JSON.stringify(n)}); document.querySelectorAll('[data-shot122]').forEach((x) => x.removeAttribute('data-shot122')); k.setAttribute('data-shot122', ''); k.scrollIntoView({ block: 'center' });`);
      await sleep(250);
      await c.shot(`${OUT122}/${f}.png`, "[data-shot122]", 24);
    }
    await q("document.querySelectorAll('[data-shot122]').forEach((x) => x.removeAttribute('data-shot122'));");
  }

  // ---------- BUGS 236.2 กับ 236.4 ปุ่มหมายเหตุสัญญา ปุ่มเปิดไฟล์สัญญา ----------
  {
    for (let i = 0; i < 3 && await q("return !!document.querySelector('.dlg, .infotip');"); i++) { await c.key("Escape"); await sleep(250); } // หน้าต่างที่ค้างจากข้อก่อนบังปุ่ม
    await q("document.querySelector('[data-license-note]').scrollIntoView({ block: 'center' });"); await sleep(200);
    await c.click("[data-license-note] button"); await sleep(300);
    const tip = await q("const b = document.querySelector('.infotip'); if (!b) return null; const r = b.getBoundingClientRect(); return { title: b.innerText.split('\\n')[0].trim(), names: [...b.querySelectorAll('b')].map((x) => x.innerText.trim()), top: r.top, bottom: r.bottom, right: r.right, w: innerWidth, h: innerHeight };");
    const NEED = ["MIT", "Apache-2.0", "BSD, BSD-2, BSD-3", "ISC", "MPL-2.0", "LGPL, LGPLv3", "GPLv2, GPLv3", "GPLv2 ขึ้นไป", "OFL", "Public Domain, CC0", "Unlicense", "ข้อตกลง MS", "ฟรีใช้ส่วนตัว", "ตามแต่ละชุด, ตามแต่ละรูป", "Anthropic", "ไอเดีย"];
    check("ปุ่มหมายเหตุกางกล่องสัญญาอนุญาตแต่ละแบบ ครบ 16 ชื่อ อยู่ในจอ กว้างถึงขอบขวาโปรแกรม (BUGS 236.4 กับ 236.4.1)", tip && tip.title === "สัญญาอนุญาตแต่ละแบบ" && NEED.every((n) => tip.names.includes(n)) && tip.top >= 0 && tip.bottom <= tip.h && Math.abs(tip.right - (tip.w - 8)) <= 1, JSON.stringify(tip));
    // ทุกป้ายบนการ์ดต้องมีคำอธิบายในกล่อง (ป้ายใหม่ที่ไม่มีคำอธิบาย ข้อนี้แดง)
    const tags = await q("return [...new Set([...document.querySelectorAll('[data-thanks-tag]')].flatMap((t) => t.innerText.replace(/\\s+/g, ' ').split(', ').map((x) => x.trim())))];");
    const covered = (t) => (tip?.names ?? []).some((n) => n.split(", ").includes(t)) || t.startsWith("ALAC") || t === "BSD-2" || t === "BSD-3";
    check("ทุกชื่อสัญญาบนป้ายการ์ดมีคำอธิบายในกล่องหมายเหตุ", tags.length > 10 && tags.every(covered), JSON.stringify(tags.filter((t) => !covered(t))));
    await c.key("Escape"); await sleep(200);
    const files = await q("return [...document.querySelectorAll('[data-license-open]')].map((b) => ({ f: b.getAttribute('data-license-open'), g: b.closest('[data-thanks-group]').querySelector('h4').innerText.trim(), h: Math.round(b.getBoundingClientRect().height) }));");
    check("ปุ่มเปิดโฟลเดอร์ licenses อยู่ทั้งสองกลุ่ม ปุ่มไฟล์รวมสัญญาสองไฟล์อยู่กลุ่มใช้สร้างโปรแกรม สูง 32 จุด (BUGS 236.2 กับ 236.2.1)", JSON.stringify(files.map((x) => [x.f, x.g])) === JSON.stringify([["", "เครื่องมือที่แนบมาทำงานจริง"], ["", "ใช้สร้างโปรแกรม"], ["THIRD-PARTY-Rust.txt", "ใช้สร้างโปรแกรม"], ["THIRD-PARTY-npm.txt", "ใช้สร้างโปรแกรม"]]) && files.every((x) => x.h === 32), JSON.stringify(files));
    // BUGS 236.2.1 กดไฟล์ txt แล้วเปิดอ่านในหน้าต่างของโปรแกรม ไม่เปิด Notepad
    await c.click('[data-license-open="THIRD-PARTY-Rust.txt"]');
    await waitFor("return !!document.querySelector('[data-lic-text]');", 8000);
    const lic = await q("const d = document.querySelector('.dlg'); const t = document.querySelector('[data-lic-text]'); if (!d || !t) return null; const r = d.getBoundingClientRect(); return { title: d.innerText.split('\\n')[0].trim(), len: t.innerText.length, serde: t.innerText.includes('serde'), over: d.scrollWidth - d.clientWidth, top: r.top, bottom: r.bottom, h: innerHeight, np: !!d.querySelector('[data-lic-notepad]') };");
    check("กด THIRD-PARTY-Rust.txt แล้วหน้าต่างในโปรแกรมแสดงข้อความสัญญาเต็มไฟล์ ไม่ล้นแนวนอน อยู่ในจอ มีปุ่มเปิดใน Notepad (BUGS 236.2.1)", lic && lic.title === "THIRD-PARTY-Rust.txt" && lic.len > 20000 && lic.serde && lic.over <= 0 && lic.top >= 0 && lic.bottom <= lic.h && lic.np, JSON.stringify(lic));
    // BUGS 236.6 236.8 236.9 รายชื่อเป็นบูลเล็ตมีดาวกับคำอธิบายครบทุกตัว · ข้อความสัญญาสองคอลัมน์ ทุกก้อนมีคำแปลตามชนิด
    const lv = await q("const items = document.querySelectorAll('[data-lic-item]').length, notes = [...document.querySelectorAll('[data-lic-note]')].map((n) => n.querySelector('.licstars').innerText.trim()); document.querySelector('[data-lic-tab=text]').click(); await new Promise((r) => setTimeout(r, 400)); const blocks = [...document.querySelectorAll('[data-lic-block]')]; const pair = blocks.slice(0, 3).map((b) => { const l = b.querySelector('.lictext').getBoundingClientRect(), r = b.querySelector('.licth').getBoundingClientRect(); return r.left >= l.right - 1 && Math.abs(r.top - l.top) < 2; }); return { items, notes: notes.length, starsOk: notes.every((x) => /^[★☆]{5}$/.test(x)), five: notes.filter((x) => x === '★★★★★').length, blocks: blocks.length, unknown: blocks.filter((b) => !b.dataset.licBlock).length, emptyTh: blocks.filter((b) => b.querySelector('.licthtext').innerText.trim().length < 40).length, pair: pair.every(Boolean) };");
    check("รายชื่อห้องสมุด Rust เป็นบูลเล็ต ทุกตัวมีบรรทัดดาวห้าดวงกับคำอธิบาย มีตัวห้าดาว (BUGS 236.6 กับ 236.8)", lv.items >= 250 && lv.notes === lv.items && lv.starsOk && lv.five >= 5, JSON.stringify(lv));
    check("ข้อความสัญญาทุกก้อนจับชนิดได้ มีคำแปลไทยฝั่งขวาเคียงต้นฉบับ (BUGS 236.9)", lv.blocks > 100 && lv.unknown === 0 && lv.emptyTh === 0 && lv.pair, JSON.stringify(lv));
    const cols = await q("const g = [...document.querySelectorAll('.licusedgrid')].find((x) => x.children.length >= 20); if (!g) return null; return { n: g.children.length, cols: new Set([...g.children].map((c) => Math.round(c.getBoundingClientRect().left))).size };");
    check("รายชื่อใช้กับของก้อนที่มีหลายชื่อเรียงเป็นคอลัมน์ อย่างน้อย 3 คอลัมน์ (BUGS 236.9.1)", cols && cols.cols >= 3, JSON.stringify(cols));
    const crOk = await q("return [...document.querySelectorAll('.liccr')].every((x) => x.innerText.split('\\n').every((l) => /^(copyright|\\(c\\)|©)/i.test(l) && /\\d{4}/.test(l)));");
    check("บรรทัดลิขสิทธิ์บนหัวคำแปลมีเฉพาะบรรทัด Copyright ที่มีปี ไม่หยิบประโยคในเนื้อสัญญา", crOk, String(crOk));
    // BUGS 236.10 แถบแท็บตรึงบนสุดตอนเลื่อนหน้าต่างลงไป แท็บที่เลือกเปลี่ยนสี
    const sticky = await q("const d = document.querySelector('.dlg'), t = document.querySelector('[data-lic-tabs]'); d.scrollTop = 3000; await new Promise((r) => setTimeout(r, 200)); const dt = d.getBoundingClientRect().top, tt = t.getBoundingClientRect().top; const on = document.querySelector('[data-lic-tab=text]'); return { scrolled: d.scrollTop, gap: Math.round(tt - dt), on: on.getAttribute('aria-selected'), bg: getComputedStyle(on).backgroundColor };");
    check("แถบแท็บ รายชื่อห้องสมุด กับ ข้อความสัญญา ตรึงบนสุดของหน้าต่างตอนเลื่อนลง แท็บที่เลือกเป็นสีหลัก (BUGS 236.10)", sticky.scrolled > 1000 && Math.abs(sticky.gap) <= 1 && sticky.on === "true" && sticky.bg !== "rgb(255, 255, 255)", JSON.stringify(sticky));
    await c.click('[data-lic-tab="list"]'); await sleep(300);
    // BUGS 236.16 วันที่เริ่มใช้ทุกห้องสมุด · BUGS 236.17 ลิงก์ตรงแนวเดียวกันทุกแถว
    const col = await q("const urls = [...document.querySelectorAll('[data-lic-url]')].filter((u) => u.textContent); return { libs: document.querySelectorAll('[data-lic-lib]').length, since: document.querySelectorAll('[data-lic-since]').length, xs: new Set(urls.map((u) => Math.round(u.getBoundingClientRect().left))).size, urls: urls.length };");
    check("ห้องสมุดทุกตัวมีวันที่เริ่มใช้ และลิงก์เริ่มที่แนวเดียวกันทุกแถว (BUGS 236.16 กับ 236.17)", col.libs > 250 && col.since === col.libs && col.urls > 200 && col.xs === 1, JSON.stringify(col));
    // BUGS 236.12 กรองดาวกับเรียงในแท็บรายชื่อห้องสมุด
    await c.click('[data-lic-filter] [aria-label="5 ดาว"]'); await sleep(250);
    const f5 = await q("return { n: document.querySelectorAll('[data-lic-lib]').length, all5: [...document.querySelectorAll('[data-lic-lib]')].every((x) => x.dataset.stars === '5'), label: document.querySelector('[data-lic-shown]').innerText.trim() };");
    check("กรอง 5 ดาวเหลือเฉพาะห้องสมุดห้าดาว ตัวนับบอกจำนวนที่แสดง (BUGS 236.12)", f5.n >= 5 && f5.n < 20 && f5.all5 && f5.label === `แสดง ${f5.n} จาก 264`, JSON.stringify(f5));
    await c.click('[data-lic-filter] .seg button'); await sleep(150);
    await c.click('[data-lic-filter] .seg + .small + .seg button:nth-child(2)'); await sleep(250);
    const hi = await q("const s = [...document.querySelectorAll('[data-lic-lib]')].map((x) => Number(x.dataset.stars)); return { n: s.length, sorted: s.every((v, i) => i === 0 || s[i - 1] >= v), first: s[0], last: s[s.length - 1] };");
    check("เรียงดาวมากก่อน ห้องสมุดครบ 264 ตัว ดาวเรียงจากมากไปน้อย (BUGS 236.12)", hi.n === 264 && hi.sorted && hi.first === 5 && hi.last === 1, JSON.stringify(hi));
    await c.click('[data-lic-filter] .seg + .small + .seg button:nth-child(1)'); await sleep(200);
    // BUGS 236.2.2 ลิงก์ในไฟล์สัญญากดได้ · ไม่กดจริง เบราว์เซอร์จะเด้ง · ตรวจว่าลิงก์เป็นปุ่ม ไม่มีจุดหรือวงเล็บติดท้าย และคำสั่งไม่ยอมเปิดลิงก์นอกไฟล์
    const links = await q("const l = [...document.querySelectorAll('[data-lic-link]')]; return { n: l.length, bad: l.map((b) => b.getAttribute('data-lic-link')).filter((u) => !/^https:\\/\\/\\S+[^.,;:)\\]}>]$/.test(u)).slice(0, 5), serde: l.some((b) => b.getAttribute('data-lic-link') === 'https://github.com/serde-rs/serde') };");
    check("ลิงก์ในไฟล์รวมสัญญา Rust เป็นปุ่มกดได้ เกิน 200 ลิงก์ ไม่มีเครื่องหมายติดท้าย (BUGS 236.2.2)", links.n > 200 && links.bad.length === 0 && links.serde, JSON.stringify(links));
    const denyLink = await q("try { await window.__TAURI_INTERNALS__.invoke('licenses_link', { url: 'https://evil.example.com' }); return 'เปิดได้'; } catch (e) { return String(e); }");
    check("คำสั่ง licenses_link ไม่ยอมเปิดลิงก์ที่ไม่อยู่ในไฟล์สัญญา", denyLink.includes("ไม่ได้อยู่ในไฟล์สัญญา"), denyLink);
    await c.key("Escape"); await sleep(250);
    // BUGS 236.8 ลิขสิทธิ์ฟอนต์ Sarabun ทีละไฟล์เป็นบูลเล็ต ไม่ติดกันเป็นก้อน
    await c.click('[data-license-open="THIRD-PARTY-npm.txt"]');
    await waitFor("return !!document.querySelector('[data-lic-tabs]');", 8000);
    await c.click('[data-lic-tab="text"]'); await sleep(300);
    const sar = await q("const b = [...document.querySelectorAll('[data-lic-block]')].find((x) => x.querySelector('.licused').innerText.includes('sarabun')); if (!b) return null; const lines = b.querySelector('.lictext').innerText.split('\\n'); return { bullets: lines.filter((l) => /^• Sarabun-.+\\.ttf: Copyright/.test(l)).length, kind: b.dataset.licBlock };");
    check("ไฟล์รวมสัญญา npm ลิขสิทธิ์ฟอนต์ Sarabun แยกบูลเล็ตบรรทัดละไฟล์ และจับเป็นสัญญา OFL (BUGS 236.8)", sar && sar.bullets >= 15 && sar.kind === "OFL", JSON.stringify(sar));
    await c.key("Escape"); await sleep(250);
    // BUGS 236.3.1 ปุ่มชุดเทคโนโลยีเปิดหน้าต่าง แถวละไอคอนกับคำอธิบาย
    await c.click("[data-tech-open]"); await sleep(350);
    const tech = await q("const rows = [...document.querySelectorAll('[data-tech-row]')]; return rows.map((r) => ({ k: r.querySelector('.techtext b').innerText.trim(), img: [...r.querySelectorAll('.techicons img')].map((i) => i.naturalWidth) }));");
    check("หน้าต่างชุดเทคโนโลยีมี 10 แถว ทุกแถวมีไอคอน รูปโหลดขึ้นครบ (BUGS 236.3.1)", tech.length === 10 && tech[0].k === "โครงโปรแกรม" && tech[9].k === "ตัวช่วยเขียนโปรแกรม" && tech.filter((t) => t.k !== "ฟอนต์").every((t) => t.img.length > 0 && t.img.every((w) => w > 0)), JSON.stringify(tech));
    await c.key("Escape"); await sleep(250);
    // BUGS 236.13 236.13.1 การ์ดห้องสมุด Rust อื่น ๆ มีปุ่มดูรายชื่อ เปิดหน้าต่างไฟล์รวมสัญญา · ป้ายสัญญาทุกใบไม่เกินสองบรรทัด
    const tagLines = await q("return [...document.querySelectorAll('[data-thanks-tag]')].map((t) => Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight))).filter((n) => n > 2).length;");
    check("ป้ายสัญญาบนการ์ดทุกใบไม่เกินสองบรรทัด (BUGS 236.13.1)", tagLines === 0, String(tagLines));
    await q("document.querySelector('[data-thanks-file]').scrollIntoView({ block: 'center' });"); await sleep(200);
    await c.click("[data-thanks-file]");
    await waitFor("return !!document.querySelector('[data-lic-tabs]');", 8000);
    // BUGS 236.10.1 ปุ่มขึ้นลง บนสุดมีแต่ปุ่มลง ล่างสุดมีแต่ปุ่มขึ้น กดลงแล้วไปถึงล่างสุด · BUGS 236.10.2 ปุ่มปิดมีไอคอน
    const j0 = await q("const d = document.querySelector('.dlg'); return { title: d.querySelector('h4').innerText.trim(), up: document.querySelector('[data-jump-up]').dataset.show, down: document.querySelector('[data-jump-down]').dataset.show, closeIcon: [...d.querySelectorAll('.acts button')].some((b) => b.innerText.trim() === 'ปิด' && b.querySelector('svg')) };");
    await c.click("[data-jump-down]"); await sleep(900);
    const j1 = await q("const d = document.querySelector('.dlg'); return { atEnd: d.scrollTop >= d.scrollHeight - d.clientHeight - 4, up: document.querySelector('[data-jump-up]').dataset.show, down: document.querySelector('[data-jump-down]').dataset.show, upClick: getComputedStyle(document.querySelector('[data-jump-up]')).pointerEvents, downClick: getComputedStyle(document.querySelector('[data-jump-down]')).pointerEvents };");
    check("ปุ่มดูรายชื่อบนการ์ดเปิดหน้าต่าง THIRD-PARTY-Rust.txt ปุ่มปิดมีไอคอน (BUGS 236.13 กับ 236.10.2)", j0.title === "THIRD-PARTY-Rust.txt" && j0.closeIcon, JSON.stringify(j0));
    check("ปุ่มขึ้นลง บนสุดซ่อนปุ่มขึ้น กดลงแล้วค่อย ๆ เลื่อนถึงล่างสุด ปุ่มลงซ่อนและกดไม่ได้ (BUGS 236.10.1)", j0.up === "false" && j0.down === "true" && j1.atEnd && j1.up === "true" && j1.down === "false" && j1.upClick === "auto" && j1.downClick === "none", JSON.stringify({ j0, j1 }));
    await c.key("Escape"); await sleep(250);
    // ไม่กดปุ่มจริง Notepad จะเด้งขึ้นจอ · ตรวจว่าคำสั่งไม่ยอมเปิดชื่อไฟล์อื่น
    const deny = await q("try { await window.__TAURI_INTERNALS__.invoke('licenses_open', { name: '..\\..\\Windows\\win.ini' }); return 'เปิดได้'; } catch (e) { return String(e); }");
    check("คำสั่ง licenses_open ไม่ยอมเปิดไฟล์ที่ไม่อยู่ในรายการ", deny.includes("ไม่รู้จักไฟล์นี้"), deny);
  }

  // ---------- BUGS 241.1 กับ 242.2 หัวข้อซับไตเติล ค่าตั้ง 10 ข้อ ----------
  {
    for (let i = 0; i < 3 && await q("return !!document.querySelector('.dlg, .infotip');"); i++) { await c.key("Escape"); await sleep(250); }
    await c.setNav("subtitle"); await sleep(400);
    const rows = await q("return [...document.querySelectorAll('[data-setcard=subtitle] [data-sub-row]')].map((r) => r.dataset.subRow);");
    check("หัวข้อซับไตเติลมีแถวค่าตั้งครบ 10 แถว (BUGS 242.2)", JSON.stringify(rows) === JSON.stringify(["thaiseg", "ocrlang", "dict", "maxline", "cps", "dur", "gap", "autosave", "enc", "player", "font"].filter((k) => k !== "player" || rows.includes("player"))) && rows.length >= 10, JSON.stringify(rows));
    check("แถวตัวเล่นหนังย้ายจากหัวข้อเสียงและซับมาหัวข้อซับไตเติล ไม่มีซ้ำสองที่", await q("return !document.querySelector('[data-setcard=av] [data-subplayer-set]') && !!document.querySelector('[data-setcard=subtitle] [data-sub-row=player]');"));
    // ช่องตัวเลขบีบค่าให้อยู่ในช่วง แล้วเก็บลงค่าตั้งของหน้าแก้ซับ
    const before = await q("return localStorage.getItem('movieShelf.subPrefs');");
    await q("const i = document.querySelector('[data-sub-num=cps]'); i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '99'); i.dispatchEvent(new Event('input', { bubbles: true })); return 1;");
    await sleep(100);
    await q("document.querySelector('[data-sub-num=cps]').blur(); return 1;"); await sleep(200);
    const cps = await q("return { box: document.querySelector('[data-sub-num=cps]').value, saved: JSON.parse(localStorage.getItem('movieShelf.subPrefs') || '{}').cpsMax };");
    check("ช่องตัวอักษรต่อวินาทีพิมพ์ 99 แล้วบีบเป็น 40 และเก็บลงค่าตั้ง", cps.box === "40" && cps.saved === 40, JSON.stringify(cps));
    await q(before == null ? "localStorage.removeItem('movieShelf.subPrefs'); return 1;" : `localStorage.setItem('movieShelf.subPrefs', ${JSON.stringify(before)}); return 1;`);
    await c.click("[data-sub-dict]"); await sleep(500);
    const ud = await q("return { open: !!document.querySelector('[data-udict]'), files: [...document.querySelectorAll('[data-udict-file]')].map((f) => f.dataset.udictFile) };");
    check("ปุ่มดูและแก้คำเปิดหน้าต่างคำที่ผู้ใช้เพิ่ม มีไฟล์คำไทยกับอังกฤษเสมอ", ud.open && ud.files.includes("th_TH_user.xml") && ud.files.includes("en_US_user.xml"), JSON.stringify(ud));
    await c.key("Escape"); await sleep(250);
    const deny = await q("try { await window.__TAURI_INTERNALS__.invoke('user_dict_set', { file: '..\\\\settings.json', from: '', to: 'x' }); return 'เขียนได้'; } catch (e) { return String(e); }");
    check("คำสั่งพจนานุกรมผู้ใช้ไม่ยอมเขียนไฟล์นอกรายการ", deny.includes("ไม่ถูกต้อง"), deny);
  }

  // ---------- BUGS 127 หัวข้อชนิดไฟล์ที่รองรับ (พี่กันสั่ง 15 พ.ย. 2569 "เขียนชนิดไฟล์ทั้งหมดที่โปรแกรมเรารองรับ เเล้วรายละเอียดคร่าวๆ เพราะเราจำไม่ได้") ----------
  // ป้ายนามสกุลต้องตรงกับรายการใน api.ts ที่ทุกหน้าใช้ (cargo test file_types_match_frontend ตรวจว่า api.ts ตรงกับฝั่ง Rust) · คำอธิบายบรรทัดเดียวทุกแถว ไม่ถ่าง
  {
    const api = readFileSync("src/lib/api/files.ts", "utf8"); // รายการนามสกุลอยู่ api/files.ts ตั้งแต่แบ่งไฟล์ขั้น 6.1
    const apiList = (name) => { const k = `export const ${name} = [`; const s = api.indexOf(k) + k.length; return api.slice(s, api.indexOf("]", s)).split(",").map((x) => x.trim().replace(/"/g, "")).filter(Boolean).map((x) => x.toUpperCase()); };
    await c.setNav("types"); await sleep(400);
    const ft = await q("return [...document.querySelectorAll('[data-ft-group]')].map((g) => ({ g: g.getAttribute('data-ft-group'), t: g.querySelector('h4').innerText.trim(), rows: [...g.querySelectorAll('[data-ft-row]')].map((r) => ({ k: r.getAttribute('data-ft-row'), chips: [...r.querySelectorAll('.ftchip')].map((x) => x.innerText.trim()), over: r.scrollWidth - r.clientWidth })) }));");
    const row = (k) => ft.flatMap((g) => g.rows).find((r) => r.k === k);
    check("เมนูตั้งค่ามีหัวข้อชนิดไฟล์ กลุ่มวิดีโอ เสียง รูป ซับ อื่น ๆ ครบ 19 แถว รวมไฟล์ที่แยกจาก MKV (BUGS 130)", JSON.stringify(ft.map((g) => g.t)) === JSON.stringify(["วิดีโอ", "เสียง", "รูป", "ซับ", "อื่น ๆ"]) && ft.flatMap((g) => g.rows).length === 19 && JSON.stringify(row("mkv-extra")?.chips) === JSON.stringify(["XML", "TXT", "CUE"]), JSON.stringify(ft.map((g) => [g.t, g.rows.length])));
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    for (const [k, name] of [["movie", "MOVIE_EXT"], ["audio", "AUDIO_EXT"], ["audio-out", "ENCODE_OUT_EXT"], ["image", "IMAGE_EXT"], ["font", "FONT_EXT"], ["keyframe", "KEYFRAME_EXT"]]) check(`ป้ายแถว ${k} ตรงกับ ${name} ใน api.ts`, same(row(k)?.chips, apiList(name)), JSON.stringify(row(k)?.chips));
    const subAll = [...row("sub-text").chips, ...row("sub-other").chips, ...row("sub-image").chips];
    check("ซับสามแถวรวมกันตรงกับ SUB_EXT ไม่ขาดไม่ซ้ำ", same([...subAll].sort(), [...apiList("SUB_EXT")].sort()), JSON.stringify(subAll));
    const add = apiList("ADD_EXT").filter((e) => !apiList("SUB_EXT").includes(e) && e !== "MKS");
    check("แถวเสียงที่ใส่เข้าหนังได้ตรงกับ ADD_EXT ที่ไม่ใช่ซับ", same(row("audio-add")?.chips, add), JSON.stringify(row("audio-add")?.chips));
    check("ไม่มีแถวไหนล้นขวา", ft.flatMap((g) => g.rows).every((r) => r.over <= 1));
    const cardText = await q("return document.querySelector('[data-setcard=types]').innerText;");
    check("ข้อความในหัวข้อชนิดไฟล์ไม่มีจุดกลางคั่น", !cardText.includes("·"));
    const multi = [];
    for (const r of ft.flatMap((g) => g.rows)) {
      await q(`document.querySelectorAll('[data-lt127]').forEach((x) => x.removeAttribute('data-lt127')); document.querySelector('[data-ft-row="${r.k}"]').setAttribute('data-lt127', '');`);
      const d = (await linesOf(q, "[data-lt127] .ftbody .small"))?.[0] ?? "";
      const n = (await linesOf(q, "[data-lt127] .ftname"))?.[0] ?? "";
      if (d.includes("⏎") || n.includes("⏎") || !d) multi.push({ k: r.k, n, d });
    }
    await q("document.querySelectorAll('[data-lt127]').forEach((x) => x.removeAttribute('data-lt127'));");
    check("ชื่อแถวกับคำอธิบายทุกแถวอยู่บรรทัดเดียวที่หน้าต่าง 1280 × 800 ไม่ตกบรรทัดจนบรรทัดบนถ่าง", multi.length === 0, JSON.stringify(multi));
    const chipRows = await q("return [...document.querySelectorAll('[data-ft-row]')].map((r) => ({ k: r.getAttribute('data-ft-row'), lines: new Set([...r.querySelectorAll('.ftchip')].map((x) => Math.round(x.getBoundingClientRect().top))).size, last: (() => { const cs = [...r.querySelectorAll('.ftchip')]; const t = Math.round(cs.at(-1).getBoundingClientRect().top); return cs.filter((x) => Math.round(x.getBoundingClientRect().top) === t).length; })() })).filter((x) => x.lines > 1 && x.last < 2)");
    check("ป้ายนามสกุลที่ตกบรรทัดไม่เหลือป้ายเดียวโดด ๆ ในแถวล่าง", chipRows.length === 0, JSON.stringify(chipRows));
    // กดป้ายนามสกุลแล้วกางกล่องบอกว่าคืออะไร (พี่กันสั่ง 15 พ.ย. 2569 "ตอนเอาเมาส์ไปกด มันจะขึ้น popup คล้ายๆดรอปดาวขึ้นมา ว่านามสกุลนี้ คืออะไรยังไง")
    mkdirSync("docs/report-2026-11-15/ชนิดไฟล์", { recursive: true });
    const chipInfo = await q("return [...document.querySelectorAll('[data-setcard=types] .ftchip')].map((x) => ({ t: x.innerText.trim(), btn: x.tagName === 'BUTTON', info: x.getAttribute('data-info') }))");
    check("ป้ายนามสกุลทุกป้ายเป็นปุ่มที่มีคำอธิบาย ไม่มีป้ายไหนกดแล้วไม่มีอะไรขึ้น", chipInfo.length > 70 && chipInfo.every((x) => x.btn && (x.info?.toUpperCase() === x.t || x.info?.startsWith(x.t + " ("))), JSON.stringify(chipInfo.filter((x) => !x.btn || !x.info)));
    const tipOf = (t) => q(`const b = document.querySelector('.infotip'); if (!b) return null; const r = b.getBoundingClientRect(), top = document.querySelector('[data-setcard=types] h3').closest('.setcard')?.parentElement?.getBoundingClientRect().top ?? 0; return { title: b.querySelector('.tiph b').innerText.trim(), w: b.querySelector('.tw').innerText.trim(), inScreen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, side: b.getAttribute('data-side'), chip: document.querySelector('[data-setcard=types] .ftchip[aria-expanded=true]')?.innerText.trim() ?? null };`);
    const clickChip = async (row, t) => { await q(`document.querySelectorAll('[data-clk127]').forEach((x) => x.removeAttribute('data-clk127')); const x = [...document.querySelectorAll('[data-ft-row="${row}"] .ftchip')].find((b) => b.innerText.trim() === '${t}'); x.setAttribute('data-clk127', ''); x.scrollIntoView({ block: 'nearest' });`); await sleep(150); await c.click('[data-clk127]'); await sleep(250); };
    await q("const s = document.querySelector('[data-setcard=types]'); let p = s; while (p && getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; if (p) p.scrollTop = 0;"); await sleep(200);
    await clickChip("movie", "MKV");
    const mkv = await tipOf("MKV");
    check("กดป้าย MKV กางกล่องใต้ป้าย หัวกล่องเป็นชื่อเต็ม ป้ายเข้มค้างตอนเปิด", mkv?.title === "MKV (Matroska)" && mkv.w.startsWith("คอนเทนเนอร์แบบเปิด") && mkv.inScreen && mkv.side === "ล่าง" && mkv.chip === "MKV", JSON.stringify(mkv));
    await c.shot(`docs/report-2026-11-15/ชนิดไฟล์/07-กดป้าย-MKV.png`, "[data-ft-group=video]", 140);
    await c.key("Escape"); await sleep(200);
    check("กด Esc ปิดกล่อง หน้าตั้งค่ายังอยู่", !(await tipOf()) && await q("return !!document.querySelector('[data-setcard=types]') && !document.querySelector('[data-setcard=types]').hidden"));
    // ป้ายล่างสุดของจอ กล่องต้องพลิกขึ้นหรือเลื่อนให้พอดี ไม่จมใต้ขอบล่าง (popup-fit)
    await q("const s = document.querySelector('[data-setcard=types]'); let p = s; while (p && getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; if (p) p.scrollTop = p.scrollHeight;"); await sleep(250);
    await clickChip("player", "EXE");
    const exe = await tipOf();
    check("ป้ายแถวล่างสุดของหน้า กล่องยังอยู่ในจอทั้งกล่อง", exe?.title === "EXE (โปรแกรมของ Windows)" && exe.inScreen, JSON.stringify(exe));
    await c.shot(`docs/report-2026-11-15/ชนิดไฟล์/08-กดป้ายล่างสุด-EXE.png`);
    await c.click("[data-setcard=types] h3"); await sleep(200);
    check("กดที่อื่นปิดกล่อง", !(await tipOf()));
    await clickChip("sub-image", "SUB"); const s1 = await tipOf();
    await clickChip("sub-image", "IDX"); const s2 = await tipOf();
    check("กดป้ายอื่นตอนกล่องเปิดอยู่ เปิดได้ทีละกล่อง", s1?.title.startsWith("SUB (") && s2?.title.startsWith("IDX (") && (await q("return document.querySelectorAll('.infotip').length")) === 1, JSON.stringify([s1?.title, s2?.title]));
    await c.key("Escape"); await sleep(150);
    // อ่านจุดตัดบรรทัดทุกกล่อง · บรรทัดสุดท้ายต้องไม่เหลือคำโดดสั้น ๆ (DUMP=1 พิมพ์ทุกกล่องไว้อ่าน)
    const orphans = [];
    for (const r of ft.flatMap((g) => g.rows)) {
      for (const t of r.chips) {
        await clickChip(r.k, t);
        const l = (await linesOf(q, ".infotip .tw"))?.[0] ?? "";
        const last = l.split(" ⏎ ").at(-1);
        if (process.env.DUMP) console.log(`   ${r.k} ${t} | ${l}`);
        if (!l || (l.includes("⏎") && last.length <= 8)) orphans.push(`${t} ${l}`);
        await c.key("Escape"); await sleep(80);
      }
    }
    check("คำอธิบายนามสกุลทุกกล่องไม่มีบรรทัดสุดท้ายที่เหลือคำโดดสั้น ๆ", orphans.length === 0, JSON.stringify(orphans));
    const OUT127 = "docs/report-2026-11-15/ชนิดไฟล์";
    mkdirSync(OUT127, { recursive: true });
    for (const [i, g] of ["video", "audio", "image", "subtitle", "other"].entries()) {
      await q(`document.querySelector('[data-ft-group=${g}]').scrollIntoView({ block: 'center' });`); await sleep(250);
      await c.shot(`${OUT127}/0${i + 2}-${g}.png`, `[data-ft-group=${g}]`, 16);
    }
    await q("const s = document.querySelector('[data-setcard=types]'); let p = s; while (p && getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; if (p) p.scrollTop = 0;");
    await sleep(250);
    await c.shot(`${OUT127}/01-หัวข้อชนิดไฟล์.png`);
  }

  // ---------- BUGS 123 กรอบในหัวข้อเดียวกันกว้างเท่ากันและขอบตรงแนว (พี่กันสั่ง 15 พ.ย. 2569 "บางกรอบควรเรียงแนวเดียวกัน ขนาดเท่ากัน ตามที่เคยทำกับทุกส่วนของโปรแกรม") ----------
  // เดิม ใส่โปสเตอร์ ปุ่มเลือกกว้าง 165 220 165 · ตรวจไฟล์ ปุ่มเลือก 242 ดรอปดาวน์ 117 · กราฟเสียง ละเอียด ภาพรวม 148 ขณะแถวอื่น 165 · ป้ายสถานะกว้างไม่เท่ากัน
  {
    const boxOf = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width)]; })()`;
    await c.setNav("poster"); await sleep(300);
    const pw = await q(`return [...document.querySelectorAll('[data-setcard=poster] [data-seg260] .seg')].map((s) => { const r = s.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width)]; })`);
    check("ใส่โปสเตอร์ ปุ่มเลือกสามแถวกว้าง 260 เท่ากัน ขอบซ้ายขวาตรงแนว", pw.length === 3 && pw.every((b) => b[2] === 260 && b[0] === pw[0][0] && b[1] === pw[0][1]), JSON.stringify(pw));
    // คำบนปุ่มเลือกห่างขอบปุ่มอย่างน้อย 6 จุดทั้งสองข้าง (คำ ลบเมื่อตรวจผ่าน ห่างขอบ 0 จุดที่กว้าง 225 และ 4 จุดที่กว้าง 240)
    const tight = await q("return [...document.querySelectorAll('[data-setcard=poster] [data-seg260] .seg button')].map((b) => { const r = b.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(b); const t = rg.getBoundingClientRect(); return { t: b.innerText.trim(), gap: Math.round(Math.min(t.left - r.left, r.right - t.right)) }; }).filter((x) => x.gap < 6)");
    check("ใส่โปสเตอร์ คำบนปุ่มเลือกห่างขอบปุ่มอย่างน้อย 6 จุด ไม่เบียด", tight.length === 0, JSON.stringify(tight));
    // ปุ่มเปลี่ยนโฟลเดอร์กว้างครึ่งแถบ ขอบซ้ายตรงช่องขวาของแถบ (พี่กันเคาะ 9 พ.ย. 2569 "แนวเดียวกัน")
    const oc = await q(`return ${boxOf("[data-setcard=poster] .btn[data-orig-change]")}`);
    check("ใส่โปสเตอร์ ปุ่มเปลี่ยนโฟลเดอร์กว้างครึ่งแถบ ขอบซ้ายตรงช่องขวาของแถบ ขอบขวาตรงแถบ", !!oc && oc[2] === 130 && oc[0] === pw[0][0] + 130 && oc[1] === pw[0][1], JSON.stringify(oc));
    await c.setNav("check"); await sleep(300);
    const cs = await q(`return [${boxOf("[data-setcard=check] [data-seg260] .seg")}, ${boxOf("[data-setcard=check] [data-recheck] .dd")}]`);
    check("ตรวจไฟล์ ปุ่มเลือกแบบตรวจกับดรอปดาวน์เตือนตรวจซ้ำกว้าง 260 เท่ากัน ขอบตรงแนว", cs[0] && cs[1] && cs[0][2] === 260 && cs[1][2] === 260 && cs[0][0] === cs[1][0] && cs[0][1] === cs[1][1], JSON.stringify(cs));
    await c.setNav("graph"); await sleep(300);
    const gs = await q(`return [${boxOf("[data-spekres-default] .seg")}, ${boxOf("[data-img-row=bits] .seg")}, ${boxOf("[data-img-row=gray] .seg")}]`);
    check("กราฟเสียง แถวกราฟความถี่เปิดมาแบบกว้าง 165 เท่าแถวความลึกสีกับชุดสี ขอบตรงแนว", gs.every((b) => b && b[2] === 165 && b[0] === gs[0][0]), JSON.stringify(gs));
    // ---------- BUGS ข้อ 137 ชื่อแถวตัวหลักสีและตัวหนาแบบหัวข้อย่อย แถวใต้หัวข้อย่อยคงสีเดิม ----------
    const st137 = await q(`const sty = (e) => { const cs = getComputedStyle(e); return [cs.fontWeight, cs.color]; }; const row = (t) => [...document.querySelectorAll('[data-setcard=graph] .setrow > .lbl')].find((l) => l.textContent.startsWith(t)); const head = document.querySelector('[data-setcard=graph] .imghead'); const sm = row('ซูมเหมือนกัน').querySelector('.small'); return { head: sty(head), main: sty(row('ซูมเหมือนกัน')), cache: sty(row('ผลอ่านคลื่น')), sub: sty(row('ความกว้างรูป')), small: sty(sm), txt: getComputedStyle(document.querySelector('[data-setcard=graph]')).color };`);
    check("ข้อ 137 ชื่อแถวตัวหลักสีและน้ำหนักเท่าหัวข้อย่อย รูปกราฟที่บันทึก รวมแถวหลักที่อยู่ต่อท้ายกลุ่ม", st137.main[0] === "700" && st137.main[1] === st137.head[1] && st137.cache[0] === "700" && st137.cache[1] === st137.head[1], JSON.stringify(st137));
    check("ข้อ 137 แถวใต้หัวข้อย่อยคงสีและน้ำหนักเดิม คำอธิบายตัวเล็กไม่หนา", st137.sub[0] === "400" && st137.sub[1] === st137.txt && st137.small[0] === "400", JSON.stringify(st137));
    // ---------- BUGS ข้อ 50 แถบภาพรวมทั้งไฟล์เปิดมาพับหรือกาง ----------
    const ovBox = await q(`return ${boxOf("[data-ovstart] .seg")}`);
    check("ข้อ 50 แถวแถบภาพรวมเปิดมาแบบ ปุ่มเลือกกว้าง 165 ขอบตรงแนวแถวกราฟความถี่", !!ovBox && ovBox[2] === 165 && ovBox[0] === gs[0][0], JSON.stringify(ovBox));
    const ovWas = await q("return localStorage.getItem('graph-ov-start');");
    const ovPick = async (label) => { await q(`[...document.querySelectorAll('[data-ovstart] .seg button')].find((b) => b.innerText.trim() === ${JSON.stringify(label)}).click(); return 1;`); await sleep(250); return q("return { now: window.__ovFold(), saved: localStorage.getItem('graph-ov-start'), on: document.querySelector('[data-ovstart] .seg [aria-pressed=true], [data-ovstart] .seg [aria-checked=true], [data-ovstart] .seg .on')?.innerText.trim() };"); };
    const f1 = await ovPick("พับไว้");
    check("ข้อ 50 เลือกพับไว้ แถบในหน้ากราฟพับทันที และเก็บค่าไว้", f1.now === true && f1.saved === "fold", JSON.stringify(f1));
    await q("location.reload();"); await sleep(2500);
    await waitFor("return !!document.querySelector('.side .nav');", 30000);
    const f2 = await q("return { now: window.__ovFold(), saved: localStorage.getItem('graph-ov-start') };");
    check("ข้อ 50 เปิดโปรแกรมใหม่หลังเลือกพับไว้ แถบเริ่มที่พับ", f2.now === true, JSON.stringify(f2));
    await nav("ตั้งค่า"); await sleep(300); await c.setNav("graph"); await sleep(300);
    const f3 = await ovPick("กางไว้");
    check("ข้อ 50 เลือกกางไว้ แถบกางทันที และเก็บค่าไว้", f3.now === false && f3.saved === "open", JSON.stringify(f3));
    const ovSmall = (await linesOf(q, "[data-ovstart] .lbl .small"))?.[0] ?? "";
    check("ข้อ 50 คำใต้ชื่อแถวอยู่บรรทัดเดียวที่ 1280 กว้าง", ovSmall !== "" && !ovSmall.includes("⏎"), ovSmall);
    const OV_TIP_WANT = [
      "แถบเตี้ยใต้หัวกราฟที่ย่อคลื่นเสียงของทั้งไฟล์ไว้ในแถบเดียว ⏎ และกดที่แถบเพื่อเลื่อนกราฟไปยังช่วงนั้นได้",
      "กางไว้ เห็นคลื่นของทั้งไฟล์ตั้งแต่เปิดหน้ากราฟ ⏎ พร้อมกรอบบอกช่วงที่ซูมดูอยู่ ⏎ ข้อดีรู้ตลอดว่ากำลังดูช่วงไหนของไฟล์ ⏎ ข้อเสียกราฟหลักเตี้ยลงราว 44 จุด",
      "พับไว้ แถบเหลือเส้นเดียวที่มีขีดบอกช่วงที่ดูอยู่ กดที่เส้นเพื่อกางได้ ⏎ ข้อดีกราฟหลักได้ที่สูงเพิ่ม ⏎ ข้อเสียไม่เห็นคลื่นของทั้งไฟล์",
      "แนะนำกางไว้เมื่อซูมดูทีละช่วงบ่อย และพับไว้เมื่อจอเตี้ย",
    ];
    // ชื่อแถวกับคำใต้ชื่อเป็นภาษาทางการ ไม่ใช้คำว่าเปิดมาแบบ (พี่กันทัก 15 พ.ย. 2569 "มาแบบ ไม่ทางการเลย ไปเกลามาหม่")
    const formal = await q("return [...document.querySelectorAll('[data-spekres-default] .lbl, [data-ovstart] .lbl')].map((e) => e.innerText);");
    check("ข้อ 50 ชื่อแถวกราฟความถี่กับแถบภาพรวมไม่ใช้ภาษาพูด (เปิดมาแบบ ค่านี้)", formal.length === 2 && formal.every((t) => !/เปิดมาแบบ|ค่านี้/.test(t)), JSON.stringify(formal));
    await q("document.querySelector('[data-spekres-default] .lbl button').click(); return 1;"); await sleep(400);
    const spTip = await linesOf(q, ".infotip");
    check("ข้อ 50 กล่อง ⓘ ความละเอียดกราฟความถี่ ย่อหน้าแรกตัดบรรทัดตรงคำว่า และ", spTip?.[0] === "ระดับความละเอียดที่กราฟความถี่ใช้อ่านเสียง ⏎ และตั้งค่าตั้งต้นได้ที่หน้าตั้งค่า", JSON.stringify(spTip?.[0]));
    await q("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 1;"); await sleep(300);
    await q("document.querySelector('[data-ovstart] .lbl button').click(); return 1;"); await sleep(400);
    const ovTip = await linesOf(q, ".infotip");
    check("ข้อ 50 กล่อง ⓘ แถบภาพรวม ตัดบรรทัดตรงรอยต่อของความหมายทุกย่อหน้า", JSON.stringify(ovTip) === JSON.stringify(OV_TIP_WANT), JSON.stringify(ovTip));
    await q("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 1;"); await sleep(300);
    if (ovWas !== "open") await q(`${ovWas == null ? "localStorage.removeItem('graph-ov-start')" : `localStorage.setItem('graph-ov-start', ${JSON.stringify(ovWas)})`}; return 1;`);
    for (const id of ["tools", "encoders"]) {
      await c.setNav(id); await sleep(600);
      const chips = await q(`return [...document.querySelectorAll('[data-setcard=${id}] .toolok, [data-setcard=${id}] .toolwarn, [data-setcard=${id}] .toolbad')].filter((e) => !e.nextElementSibling).map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText, l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) }; })`);
      const minW = Math.min(...chips.map((x) => x.w));
      const sameW = chips.filter((x) => x.w === minW);
      check(`${id === "tools" ? "เครื่องมือเบื้องหลัง" : "ตัวแปลงเสียง"} ป้ายสถานะกว้างอย่างน้อย 88 ป้ายที่คำสั้นกว้างเท่ากัน ขอบซ้ายตรงแนว`, chips.length >= 3 && minW >= 88 && new Set(sameW.map((x) => x.l)).size === 1, JSON.stringify(chips));
    }
  }

  // ---------- BUGS 91 92 93 หน้าเสียงและซับ ----------
  await nav("เสียงและซับ"); await sleep(500);
  await q(`window.__avDrop([${JSON.stringify(MOVIE)}], 400, 300)`);
  await waitFor("return document.querySelectorAll('[data-pageslot=av] [data-trk]').length > 2;", 20000);
  await sleep(500);
  // ไม่จางทั้งใบ (จางทั้งใบดูเหมือนกดไม่ได้ พี่กันเคาะ "เอาตามเธอละกัน") · ไอคอนหม่น ตัวหนังสือสีอ่อนลง ทั้งการ์ดยังทึบ
  const cards = await q("return [...document.querySelectorAll('[data-pageslot=av] .avm-card')].map((b) => ({ on: b.classList.contains('on'), op: getComputedStyle(b).opacity, ic: getComputedStyle(b.querySelector('.avm-ic')).filter, col: getComputedStyle(b).color }));");
  check("การ์ดวิธีที่ไม่ได้เลือกหม่นลงแต่ไม่จางทั้งใบ ที่เลือกชัด (BUGS 93)", cards.length === 3 && cards.every((x) => x.op === "1" && (x.on ? x.ic === "none" : x.ic.includes("saturate"))), JSON.stringify(cards));
  const p = await c.hover('[data-pageslot=av] .avm-card[data-mode="pair"]'); await sleep(300);
  const hv = await q("const b = document.querySelector('[data-pageslot=av] .avm-card[data-mode=pair]'); return { ic: getComputedStyle(b.querySelector('.avm-ic')).filter, cur: getComputedStyle(b).cursor };");
  check("ชี้การ์ดที่ไม่ได้เลือก กลับเป็นสีเต็ม เคอร์เซอร์รูปมือ", hv.ic === "none" && hv.cur === "pointer", JSON.stringify(hv));
  await c.shot(`${OUT}/09b-การ์ดวิธี-ชี้.png`, "[data-pageslot=av] .avm-row");
  await c.move(5, 5); await sleep(300); void p;
  await c.shot(`${OUT}/09-การ์ดวิธี.png`, "[data-pageslot=av] .avm-row");
  await q("window.__setTrackPanel('under', false);"); await sleep(200);
  await q("document.querySelectorAll('[data-pageslot=av] [data-trk][data-kind=audio]')[0].click();"); await sleep(800);
  const main = await q("const p = document.querySelector('[data-pageslot=av] [data-main-panel]'); return p ? { radio: !!p.querySelector('.radio'), box: !!p.querySelector('.cbx'), role: p.getAttribute('role'), tip: !!p.parentElement.querySelector('.avlbl button, .avlbl [aria-label]') } : null;");
  check("ส่วนตั้งค่าแทร็กใช้ปุ่มวงกลมแบบคอลัมน์หลัก มีปุ่ม ⓘ (BUGS 91)", main?.radio && !main.box && main.role === "radio" && main.tip, JSON.stringify(main));
  await c.shot(`${OUT}/10-เสียงหลักวงกลม.png`, "[data-pageslot=av] [data-main-panel]", 40);
  await q("document.querySelector('[data-pageslot=av] [data-trk].sel')?.click();"); await sleep(300);
  await c.click('[data-pageslot=av] .avm-card[data-mode="extract"]'); await sleep(600);
  const dest = await q("const d = document.querySelector('[data-pageslot=av] [data-extract-dest]'); const btn = document.querySelector('[data-pageslot=av] [data-extract-start]'); if (!d) return null; const r = d.getBoundingClientRect(), b = btn.getBoundingClientRect(); return { t: d.innerText.replace(/\\s+/g, ' '), title: d.title, h: Math.round(r.height), gap: Math.round(b.left - r.right), sameRow: Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2) < 3, fw: getComputedStyle(d.querySelector('b')).fontWeight };");
  check("ที่เก็บไฟล์แยกอยู่ข้างปุ่มแยก บรรทัดเดียว ตัวหนา ชี้แล้วเห็นที่อยู่เต็ม (BUGS 92)", dest && dest.t.startsWith("เก็บที่") && dest.title.length > 5 && dest.sameRow && dest.h <= 36 && Number(dest.fw) >= 700 && dest.gap < 160, JSON.stringify(dest));
  await c.shot(`${OUT}/11-ที่เก็บไฟล์แยก.png`, "[data-pageslot=av] .avxfoot");
  // แถบล่างสูงเท่ากันทุกวิธี สลับวิธีแล้วกล่องที่ตรึงล่างไม่ยืดหด (พี่กันทัก "ก็บอกว่าให้ fix ไง")
  const dockH = () => q("const d = document.querySelector('[data-pageslot=av] .avdock').getBoundingClientRect(); return [Math.round(d.top), Math.round(d.height)];");
  const docks = {};
  for (const m of ["merge", "pair", "extract"]) { await c.click(`[data-pageslot=av] .avm-card[data-mode="${m}"]`); await sleep(400); docks[m] = await dockH(); await c.shot(`${OUT}/12-แถบล่าง-${m}.png`, "[data-pageslot=av] .avdock", 0); }
  await q("document.querySelector('[data-pageslot=av] [data-trk] [role=checkbox], [data-pageslot=av] [data-trk] input[type=checkbox]')?.click();"); await sleep(400);
  docks.extractPicked = await dockH();
  const picked = await q("return document.querySelector('[data-pageslot=av] .xpicks')?.innerText.trim();");
  await q("document.querySelector('[data-pageslot=av] [data-trk] [role=checkbox][aria-checked=true], [data-pageslot=av] [data-trk] input[type=checkbox]:checked')?.click();"); await sleep(300);
  // BUGS 94 ที่ว่างไม่พอ เตือนข้างปุ่มก่อนกด · จำลองไดรฟ์เหลือ 1 MB ด้วย dev_fake_free (free_space ตัวเดียวกับที่งานเช็กตอนเริ่ม)
  await c.click('[data-pageslot=av] .avm-card[data-mode="extract"]'); await sleep(300);
  await q("document.querySelector('[data-pageslot=av] [data-trk] [role=checkbox], [data-pageslot=av] [data-trk] input[type=checkbox]')?.click();"); await sleep(300);
  await inv("dev_fake_free", { bytes: 1024 * 1024 });
  await q("window.dispatchEvent(new Event('focus'));");
  const sp = await waitFor("return /ต้องใช้ราว .+ แต่เหลือ 1.00.MB/.test(document.querySelector('[data-pageslot=av] .xpicks')?.innerText ?? '');", 6000);
  const spInfo = await q("const b = document.querySelector('[data-pageslot=av] [data-extract-start]'); return { hint: document.querySelector('[data-pageslot=av] .xpicks')?.innerText.replace(/\\s+/g, ' '), dis: b.getAttribute('aria-disabled'), dock: Math.round(document.querySelector('[data-pageslot=av] .avdock').getBoundingClientRect().height) };");
  check("ไดรฟ์เหลือไม่พอ การ์ดแยกไฟล์บอกต้องใช้เท่าไหร่ เหลือเท่าไหร่ ปุ่มแยกกดไม่ได้ แถบล่างไม่สูงขึ้น (BUGS 94)", sp && spInfo.dis === "true" && spInfo.dock === docks.merge[1], JSON.stringify(spInfo));
  await c.shot(`${OUT}/13-ที่ว่างไม่พอ-แยกไฟล์.png`, "[data-pageslot=av] .avdock", 0);
  await inv("dev_fake_free", { bytes: 0 });
  await q("window.dispatchEvent(new Event('focus'));"); await sleep(600);
  check("ไดรฟ์มีที่ว่างพอ คำเตือนหาย ปุ่มแยกกดได้", await q("return !/แต่เหลือ/.test(document.querySelector('[data-pageslot=av] .xpicks')?.innerText ?? '') && document.querySelector('[data-pageslot=av] [data-extract-start]').getAttribute('aria-disabled') !== 'true';"));
  await q("document.querySelector('[data-pageslot=av] [data-trk] [role=checkbox][aria-checked=true], [data-pageslot=av] [data-trk] input[type=checkbox]:checked')?.click();"); await sleep(300);
  const hs = Object.values(docks).map((x) => x.join(","));
  check("แถบล่างสูงเท่ากันทุกวิธี ทั้งตอนยังไม่ติ๊กและติ๊กแล้ว ไม่ยืดหดตอนสลับวิธี", new Set(hs).size === 1, JSON.stringify({ ...docks, picked }));
  await c.click('[data-pageslot=av] .avm-card[data-mode="merge"]'); await sleep(300);
} finally {
  await inv("dev_fake_free", { bytes: 0 }).catch(() => null);
  await q("delete window.__driveSample; delete window.__settingsFail; window.__driveReload?.();").catch(() => null);
  await inv("set_settings", { patch: { graphImg: before.graphImg, linkStores: before.linkStores, linkStore: before.linkStore } }).catch(() => null);
  if (tpBefore) await q(`window.__setTrackPanel(${JSON.stringify(tpBefore)}, false);`).catch(() => null);
  await nav("ชั้นวางหนัง").catch(() => null);
  await c.send("Emulation.clearDeviceMetricsOverride", {}).catch(() => null);
}
const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass} จาก ${results.length} ข้อ · ภาพอยู่ ${OUT}`);
process.exit(pass === results.length ? 0 : 1);

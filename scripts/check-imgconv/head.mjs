// head · ส่วนหนึ่งของ check-imgconv.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 10 ถึง 267 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, copyFileSync, rmSync, readdirSync, existsSync, statSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "../lib/cdp-client.mjs";
import { linesOf } from "../lib/lines.mjs";

const NOGATE = process.env.NOGATE === "1";
const DUMP = process.env.DUMP === "1";
const gate = () => {
  if (NOGATE) return;
  try {
    execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "scripts/fg-gate.ps1"], {
      stdio: "ignore",
    });
  } catch {
    console.log("หน้าต่าง Medikammer อยู่หน้าสุดของจอ หยุดตรวจ");
    process.exit(2);
  }
};
gate();

const SRC = "D:/movie-shelf/test-media/ซับตัวอย่าง-ffmpeg";
const TMP = "D:/dev/tmp/ชั้นตรวจแปลงซับภาพ";
const SUP = `${TMP}/ซับภาพ PGS.sup`;
const BADIDX = `${TMP}/ซับ VobSub รุ่นเก่า.idx`;
const MKV = `${TMP}/ซับรูป (2024).mkv`;
// ซับภาพของแผ่น HD DVD หัวไฟล์ SP ที่ ffmpeg กับ mkvmerge อ่านไม่ได้ (BUGS ข้อ 129) · ลอกมาไว้ในโฟลเดอร์ทดสอบ ไฟล์ใน test-media ไม่ถูกแตะ
const HDDVD = `${TMP}/ซับ HD DVD.sup`;
const SHOT = "docs/report-2026-11-15/แปลงซับภาพ";
const FP = "D:/movie-shelf/src-tauri/tools/ffprobe.exe";
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync(SHOT, { recursive: true });
copyFileSync(`${SRC}/pgs_sub.sup`, SUP);
copyFileSync(`${SRC}/vobsub.idx`, BADIDX);
copyFileSync(`${SRC}/vobsub.sub`, BADIDX.replace(/\.idx$/, ".sub"));
copyFileSync("D:/movie-shelf/test-media/สร้าง/เสียงซับ/ซับรูป (2024).mkv", MKV);
copyFileSync(`${SRC}/Subpictures_20.sup`, HDDVD);
// ซับ PGS หลายภาพที่ทั้งสองตัวถอดอ่านได้ · ให้ Subtitle Edit แปลงจาก VobSub ตัวอย่าง (43 ภาพ 720 × 480)
const MULTI = `${TMP}/ซับหลายภาพ.sup`;
execFileSync(
  "D:/movie-shelf/src-tauri/tools/seconv/seconv.exe",
  [
    `${SRC}/vobsub.idx`,
    "bluraysup",
    `--output-folder:${TMP}`,
    "--output-filename:ซับหลายภาพ.sup",
    "--overwrite",
    "--quiet",
  ],
  { stdio: "ignore" },
);

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 8000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(150);
  }
  return false;
};
const nav = (label) =>
  q(
    `[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().split('\\n')[0] === ${JSON.stringify(label)})?.click(); return 1;`,
  );
const click = async (sel) => {
  gate();
  await c.click(sel);
};
const esc = () => c.key("Escape");
const probe = (f) =>
  JSON.parse(
    execFileSync(FP, ["-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "json", f]).toString(),
  ).streams?.[0] ?? {};

const openSub = async (file) => {
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(file)}); return 1;`);
  return waitFor("return !!document.querySelector('[data-subviewer][data-mode=image] [data-imgconv-open]')", 30000);
};
const openDlg = async () => {
  await click("[data-imgconv-open]");
  return waitFor("return !!document.querySelector('[data-icv]')", 4000);
};
const closeDlg = async () => {
  await q(
    "const b = [...document.querySelectorAll('.dlg .acts .btn-ghost')].find((b) => /ยกเลิก|ปิด/.test(b.innerText)); (b ?? document.querySelector('[data-sv-close]'))?.click(); return 1;",
  );
  await sleep(300);
};
/** รอภาพตัวอย่างของผลเสร็จ (มีภาพ หรือขึ้นกล่องทำไม่ได้) */
const prevDone = (ms = 60000) =>
  waitFor(
    "return !document.querySelector('[data-icv-wait]') && (!!document.querySelector('[data-icv-frame=out] img') || !!document.querySelector('[data-icv-prev-err]'))",
    ms,
  );
const seg = (label, text) =>
  q(
    `const g = [...document.querySelectorAll('[data-icv] .seg')].find((s) => s.getAttribute('aria-label') === ${JSON.stringify(label)}); const b = g && [...g.querySelectorAll('button')].find((x) => x.innerText.trim() === ${JSON.stringify(text)}); if (b) { b.click(); return true; } return false;`,
  );
const sw = (label, on) =>
  q(
    `const b = document.querySelector('[data-icv] button.switch[aria-label=${JSON.stringify(label)}]'); if (!b) return false; if ((b.getAttribute('aria-checked') === 'true') !== ${on}) b.click(); return true;`,
  );
const dd = async (label, text) => {
  await q(
    `document.querySelector('[data-icv] button.dd[aria-label^=${JSON.stringify(label + ":")}]')?.click(); return 1;`,
  );
  await sleep(200);
  return q(
    `const o = [...document.querySelectorAll('.menu[aria-label=${JSON.stringify(label)}] [role=option]')].find((x) => x.innerText.trim() === ${JSON.stringify(text)}); if (o) { o.click(); return true; } return false;`,
  );
};
const num = (data, v) =>
  q(
    `const i = document.querySelector('[data-icv] [data-style-num=${JSON.stringify(data)}]'); if (!i) return false; i.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${JSON.stringify(String(v))}); i.dispatchEvent(new Event('input', { bubbles: true })); return true;`,
  );
const caps = () => q("return [...document.querySelectorAll('[data-icv-cap]')].map((f) => f.innerText.trim())");
const info = (k) => q(`return document.querySelector('[data-icv-info=${k}]')?.innerText.trim() ?? ''`);
const pathNow = () => q("return document.querySelector('[data-icv-path]')?.getAttribute('title') ?? ''");
/** ภาพ w × h ที่ x, y เวลา m:ss.ss (เกินชั่วโมง h:mm:ss.ss) · คืน { w, h, x, y, t } */
const parseInfo = (s) => {
  const m = /ภาพ (\d+) × (\d+) ที่ (\d+), (\d+) เวลา (?:(\d+):)?(\d+):(\d\d\.\d\d)/.exec(s);
  return m ? { w: +m[1], h: +m[2], x: +m[3], y: +m[4], t: +(m[5] ?? 0) * 3600 + +m[6] * 60 + parseFloat(m[7]) } : null;
};
/** จำนวนสีไม่ซ้ำ (รวมโปร่งใส) ในภาพตัวอย่างของผล */
const colors = () =>
  q(
    `const im = document.querySelector('[data-icv-frame=out] img'); if (!im) return -1; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, cv.width, cv.height).data; const s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(d[i + 3] === 0 ? 'x' : d[i] + ',' + d[i + 1] + ',' + d[i + 2] + ',' + d[i + 3]); return s.size;`,
  );
/** แถวตั้งค่าทุกแถว ของในแถวไม่ล้นแถวและไม่ซ้อนกัน · ป้ายหน้าแถวบรรทัดเดียว · ฝั่งซ้ายไม่ล้นแนวนอน */
const rowsOk = async (what) => {
  const rowBad =
    await q(`return [...document.querySelectorAll('[data-icv-left] .icv-row')].flatMap((row) => { const rb = row.getBoundingClientRect(); const kids = [...row.children].filter((k) => k.getBoundingClientRect().width > 0).map((k) => k.getBoundingClientRect());
    const out = kids.some((k) => k.right > rb.right + 1 || k.left < rb.left - 1); let ov = false; for (let i = 1; i < kids.length; i++) if (kids[i].left < kids[i - 1].right - 1 && kids[i].top < kids[i - 1].bottom - 1) ov = true; return out || ov ? [row.innerText.replace(/\\s+/g, ' ').slice(0, 30)] : []; });`);
  check(`${what} แถวตั้งค่าทุกแถว ของไม่ล้นแถวและไม่ซ้อนกัน`, rowBad.length === 0, rowBad.join(" | "));
  const lbl = await q(
    "return [...document.querySelectorAll('[data-icv-left] .icv-lbl')].filter((l) => l.getBoundingClientRect().height > 30).map((l) => l.innerText)",
  );
  check(`${what} ป้ายหน้าแถวทุกป้ายอยู่บรรทัดเดียว`, lbl.length === 0, lbl.join(" | "));
  const lx = await q(
    "const l = document.querySelector('[data-icv-left]'); const r = document.querySelector('[data-icv-right]'); return [l.scrollWidth - l.clientWidth, r.scrollWidth - r.clientWidth]",
  );
  check(`${what} ฝั่งตั้งค่าและฝั่งภาพไม่ล้นแนวนอน`, lx[0] <= 0 && lx[1] <= 0, lx.join(" "));
};
const tipLines = async (title) => {
  await q(
    `document.querySelector('[data-icv] .infob[data-info=${JSON.stringify(title)}]')?.scrollIntoView({ block: 'center' }); return 1;`,
  );
  await sleep(120);
  await click(`[data-icv] .infob[data-info="${title}"]`);
  await sleep(350);
  const got = await linesOf(q, `.infotip[data-tip="${title}"]`);
  await esc();
  await sleep(150);
  return got;
};
// จุดตัดบรรทัดที่คาดไว้ของทุกกล่อง ⓘ ในหน้าต่าง ที่หน้าต่าง 1280 × 800 (อ่านเองทุกบรรทัดแล้ว 15 พ.ย. 2569)
const TIPS = {
  แปลงซับภาพ: [
    "แปลงซับภาพ เช่น VobSub ของ DVD เป็น PGS ของ Blu-ray ⏎ และย่อขยายภาพ เปลี่ยนอัตราเฟรม หรือเลื่อนเวลาได้ในรอบเดียว",
    "ซับภาพ ซับที่เก็บเป็นภาพ ไม่ใช่ตัวหนังสือ จึงแก้คำไม่ได้ ⏎ แต่หน้าตาเหมือนกันทุกเครื่องเล่น",
    "ไฟล์เดิม ไม่ถูกแตะ โปรแกรมเขียนเป็นไฟล์ใหม่ ⏎ และไม่เขียนทับไฟล์ที่มีอยู่แล้ว",
  ],
  ตัวแปลงซับภาพ: [
    "ตัวแปลงมีให้เลือกสองตัว โดย BDSup2Sub++ ทำได้ครบกว่า",
    "BDSup2Sub++ BDSup2Sub รุ่น C++ ⏎ ซึ่งคนทำแผ่น Blu-ray ใช้กันมานาน ⏎ ข้อดีย่อขยาย เปลี่ยนอัตราเฟรม ย้ายตำแหน่ง และตั้งจานสีได้ ⏎ ข้อเสียอ่านไฟล์บางไฟล์ไม่ได้ ⏎ เช่น VobSub ที่ทำด้วยโปรแกรมรุ่นเก่า",
    "Subtitle Edit ตัวแปลง SeConv ของ Subtitle Edit ⏎ ข้อดีอ่านไฟล์ที่ BDSup2Sub++ อ่านไม่ได้ ⏎ ข้อเสียทำได้แค่เปลี่ยนชนิดไฟล์ เลื่อนเวลาให้ช้าลง ⏎ และเลือกเฉพาะซับบังคับ",
    "แนะนำBDSup2Sub++ ⏎ ถ้าไฟล์ไหนอ่านไม่ได้ จะใช้ Subtitle Edit แทนเอง",
  ],
  ชนิดไฟล์: [
    "ชนิดไฟล์ของซับภาพที่จะได้",
    "PGS .sup ซับภาพของ Blu-ray ภาพละไม่เกิน 255 สี ⏎ ข้อดีคมและใส่ใน MKV (Matroska Video) หรือแผ่น Blu-ray ได้",
    "VobSub .idx ซับภาพของ DVD ได้ไฟล์ .idx กับ .sub คู่กัน ⏎ ข้อดีเครื่องเล่นรุ่นเก่ารับได้ และไฟล์เล็ก ⏎ ข้อเสียภาพละ 4 สี ขอบจึงหยาบกว่า",
    "BDN XML ไฟล์ XML บอกเวลาและตำแหน่ง ⏎ กับภาพ PNG ทุกภาพในโฟลเดอร์เดียวกัน ⏎ ข้อดีเอาไปแก้ภาพต่อหรือใช้กับโปรแกรมทำแผ่นได้ ⏎ ข้อเสียเครื่องเล่นเปิดตรง ๆ ไม่ได้",
    "แนะนำPGS .sup",
  ],
  ขนาดจอ: [
    "ขนาดจอของซับต้องเท่าภาพของหนังที่จะใส่ ซับจึงอยู่ตรงตำแหน่ง ⏎ ปิดไว้คือใช้ขนาดเดิมของไฟล์ต้นทาง",
    "เปิด ย่อหรือขยายภาพซับทุกภาพให้พอดีจอใหม่ ⏎ และย้ายตำแหน่งตามสัดส่วน ⏎ ข้อดีใช้ซับ DVD กับหนัง HD ได้ ⏎ ข้อเสียภาพที่ขยายจะนุ่มลงเล็กน้อย",
    "แนะนำขนาดเดียวกับหนังที่จะใส่ซับ",
  ],
  ย่อขยายภาพซับ: ["ย่อหรือขยายภาพซับเทียบกับจอ โดย 1 คือเท่าเดิม ⏎ ใช้ตอนที่ตัวหนังสือใหญ่หรือเล็กเกินไปหลังเปลี่ยนขนาดจอ", "แนะนำ1 ทั้งสองค่า"],
  วิธีย่อขยาย: [
    "วิธีคำนวณจุดภาพใหม่ตอนย่อหรือขยายภาพซับ",
    "Bilinear เฉลี่ยจุดที่อยู่ติดกัน ⏎ ข้อดีเร็วและเรียบ ⏎ ข้อเสียนุ่มกว่าแบบอื่นเล็กน้อย",
    "Bicubic คิดจากจุดรอบ ๆ มากขึ้น ⏎ ข้อดีคมกว่า Bilinear",
    "Lanczos3 คิดจากจุดรอบ ๆ มากที่สุด ⏎ ข้อดีคมที่สุด ⏎ ข้อเสียขอบอาจมีเงาเส้นบาง ๆ",
    "แบบอื่น Triangle Bell B-spline Hermite และ Mitchell ⏎ ให้ผลอยู่ระหว่างแบบข้างบน",
    "แนะนำBilinear ตามค่าตั้งต้นของ BDSup2Sub",
  ],
  อัตราเฟรม: [
    "เปลี่ยนเวลาทุกภาพจากอัตราเฟรมต้นทางเป็นอัตราเฟรมปลายทาง ⏎ ใช้ตอนที่ซับมาจากหนังที่อัตราเฟรมต่างกัน เช่น 25 กับ 23.976",
    "ต้นทาง อัตโนมัติ อ่านอัตราเฟรมจากไฟล์ซับ",
    "ปลายทาง อัตราเฟรมของหนังที่จะใส่ซับ",
    "แนะนำปิดไว้ เว้นแต่ซับเร็วหรือช้าขึ้นเรื่อย ๆ จนจบเรื่อง",
  ],
  เลื่อนเวลา: ["เลื่อนเวลาทุกภาพ ค่าบวกให้ซับขึ้นช้าลง ส่วนค่าลบให้ขึ้นเร็วขึ้น ⏎ หน่วยเป็นมิลลิวินาที โดย 1,000 คือหนึ่งวินาที", "แนะนำ0"],
  ภาพที่ขึ้นสั้นไป: ["ภาพที่ขึ้นสั้นกว่าขั้นต่ำ โปรแกรมจะยืดเวลาจบให้อ่านทัน", "แนะนำปิดไว้ ถ้าเปิดใช้ 500 มิลลิวินาที"],
  ย้ายแนวตั้ง: [
    "ย้ายซับแนวตั้งทุกภาพ แบบหน้าต่างย้ายซับทั้งหมดของ BDSup2Sub",
    "ย้ายเข้าในภาพ ซับในแถบดำของหนังจอกว้าง ย้ายขึ้นมาอยู่ในภาพ ⏎ โดยคิดจากสัดส่วนภาพของหนัง เช่น 2.35 ⏎ ข้อดีเห็นซับเมื่อดูแบบตัดแถบดำ",
    "ย้ายออกนอกภาพ ซับที่ทับภาพ ย้ายลงไปอยู่ในแถบดำ ⏎ ข้อดีซับไม่บังภาพ",
    "เลื่อนขึ้นหรือลง เลื่อนทุกภาพจากตำแหน่งเดิมตามระยะที่ตั้ง",
  ],
  สัดส่วนภาพหนัง: ["สัดส่วนกว้างต่อสูงของภาพหนังไม่รวมแถบดำ ต้องเกิน 16:9 (1.78) ⏎ หนังจอกว้างส่วนมากเป็น 2.35 หรือ 2.40", "แนะนำ2.35"],
  ย้ายแนวนอน: [
    "ย้ายซับแนวนอนทุกภาพ",
    "ชิดซ้าย ชิดขวา กึ่งกลาง วางทุกภาพชิดขอบหรือกลางจอ ⏎ แล้วเลื่อนตามระยะที่ตั้ง",
    "ตำแหน่งเดิม ไม่ย้ายแนวนอน แต่เลื่อนตามระยะที่ตั้ง",
  ],
  เส้นฐาน: [
    "เส้นฐานคือเส้นที่ตัวหนังสือวางอยู่ ไม่นับหางและสระล่าง ⏎ บรรทัดที่มี ญ หรือสระอู มักลอยสูงกว่าบรรทัดอื่น",
    "เปิด เลื่อนซับด้านล่างทุกภาพให้เส้นฐานตรงกัน ⏎ ส่วนซับด้านบนและป้ายอยู่ที่เดิม ⏎ ข้อดีซับไม่ขยับขึ้นลงระหว่างประโยค ⏎ ข้อเสียภาพตัวอย่างขึ้นช้าลง เพราะต้องแปลงทั้งไฟล์",
    "แนะนำเปิดเมื่อเห็นซับขยับขึ้นลงระหว่างประโยค",
  ],
  จานสี: [
    "วิธีเลือกสีของภาพซับที่จะได้",
    "คงเดิม ใช้จานสีของต้นทาง ⏎ ข้อดีสีตรงต้นฉบับ ⏎ ข้อเสียขอบหยาบเมื่อย่อขยาย",
    "สร้างใหม่ คิดจานสีใหม่จากภาพหลังแปลง ⏎ ข้อดีขอบนุ่มหลังย่อขยาย",
    "กระจายจุดสี สร้างจานสีใหม่แล้วกระจายจุดสีสลับกัน ⏎ ข้อดีสีไล่โทนเป็นขั้นน้อยลง ⏎ ข้อเสียมีจุดเล็ก ๆ ที่ขอบ",
    "แนะนำสร้างใหม่ ตามค่าตั้งต้นของ BDSup2Sub",
  ],
  ภาพที่มองไม่เห็น: ["ภาพที่จานสีโปร่งใสทั้งหมดจนมองไม่เห็น จะแก้ให้ขึ้นได้ ⏎ ซับจากแผ่นบางแผ่นตั้งไว้แบบนี้", "แนะนำปิด เว้นแต่ซับบางภาพหายไป"],
  ซับบังคับ: [
    "ซับบังคับคือซับที่ขึ้นเสมอ เช่นป้ายหรือบทพูดภาษาอื่นในฉาก",
    "ทุกภาพ แปลงทุกภาพในไฟล์",
    "เฉพาะซับบังคับ แปลงเฉพาะภาพที่ติดป้ายซับบังคับ",
    "ยกเว้นซับบังคับ แปลงทุกภาพที่ไม่ได้ติดป้ายซับบังคับ",
    "แนะนำทุกภาพ",
  ],
  ป้ายซับบังคับ: [
    "เปลี่ยนป้ายซับบังคับของทุกภาพในไฟล์ที่จะได้",
    "คงเดิม ป้ายตามไฟล์ต้นทาง",
    "ติดทุกภาพ ทุกภาพเป็นซับบังคับ ตัวเล่นจึงขึ้นซับนี้เสมอ",
    "เอาออกทุกภาพ ไม่มีภาพไหนเป็นซับบังคับ",
    "แนะนำคงเดิม",
  ],
  "ภาษาของ VobSub": ["ภาษาที่เขียนในไฟล์ .idx ซึ่งตัวเล่นใช้บอกชื่อภาษาของซับ"],
  เกณฑ์ความทึบ: [
    "VobSub เก็บได้ 4 สี จุดที่ทึบน้อยกว่าเกณฑ์จะเป็นพื้นใส ⏎ ค่าน้อยเก็บขอบจางได้มากขึ้น ส่วนค่ามากขอบคมขึ้น",
    "แนะนำ80 ตามค่าตั้งต้นของ BDSup2Sub",
  ],
  เกณฑ์ความสว่าง: ["แบ่งความสว่างเป็นสีเข้ม กลาง และสว่าง เพื่อเลือก 4 สีของ VobSub ⏎ ใส่ 0 คือใช้ค่าของ BDSup2Sub", "แนะนำ0 ทั้งสองค่า"],
  มุมมองภาพตัวอย่าง: [
    "เลือกวิธีดูภาพตัวอย่างของต้นฉบับกับผลที่จะได้ ซึ่งวางคู่กัน",
    "ทั้งจอ วางซับบนจอเท่าขนาดจอของไฟล์ แล้วย่อให้พอดีกรอบ ⏎ ข้อดีเห็นตำแหน่งของซับบนจอ",
    "ขนาดจริง ตัดเฉพาะส่วนที่มีตัวหนังสือ ⏎ โดยหนึ่งจุดของภาพเท่าหนึ่งจุดบนหน้าต่าง ⏎ ข้อดีเห็นความละเอียดที่เปลี่ยนหลังย่อขยายหรือลดสี ⏎ ข้อเสียซับยาวต้องเลื่อนดู ⏎ โดยเลื่อนกรอบหนึ่งแล้วอีกกรอบเลื่อนตาม",
    "ขยาย 2 เท่า เหมือนขนาดจริงแต่ขยายสองเท่าแบบเห็นจุดภาพชัด ⏎ ข้อดีเห็นขอบตัวหนังสือกับสีที่ลดลงชัดขึ้น",
    "แนะนำทั้งจอตอนตั้งตำแหน่ง ⏎ ส่วนขนาดจริงตอนดูความละเอียด",
  ],
};

const optsBefore = await q("return localStorage.getItem('imgconv-opts')");
const viewBefore = await q("return localStorage.getItem('imgconv-view')");
await q(
  "localStorage.removeItem('imgconv-opts'); localStorage.removeItem('imgconv-view'); window.__openDry = true; window.__openDryLog = []; return 1;",
);

export {
  mkdirSync,
  copyFileSync,
  rmSync,
  readdirSync,
  existsSync,
  statSync,
  readFileSync,
  execFileSync,
  connect,
  sleep,
  linesOf,
  NOGATE,
  DUMP,
  gate,
  SRC,
  TMP,
  SUP,
  BADIDX,
  MKV,
  HDDVD,
  SHOT,
  FP,
  MULTI,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  click,
  esc,
  probe,
  openSub,
  openDlg,
  closeDlg,
  prevDone,
  seg,
  sw,
  dd,
  num,
  caps,
  info,
  pathNow,
  parseInfo,
  colors,
  rowsOk,
  tipLines,
  TIPS,
  optsBefore,
  viewBefore,
};

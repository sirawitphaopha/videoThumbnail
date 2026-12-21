// head · ส่วนหนึ่งของ check-pgs.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 7 ถึง 330 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, copyFileSync, rmSync, readdirSync, writeFileSync, statSync } from "node:fs";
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

const SRC = "D:/movie-shelf/test-media/สร้าง/แก้ซับ";
const TMP = "D:/dev/tmp/ชั้นตรวจPGS";
const MOVIE = `${TMP}/ฉากตัด (2025).mkv`;
const SRT = `${TMP}/ฉากตัด (2025).th.srt`;
const SAMI = `${TMP}/ซับแบบ SAMI.smi`;
const SBV = `${TMP}/ซับแบบ YouTube.sbv`;
const SHOT = "docs/report-2026-11-14/ส่งออกPGS";
const FP = "D:/movie-shelf/src-tauri/tools/ffprobe.exe";
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync(SHOT, { recursive: true });
copyFileSync(`${SRC}/ฉากตัด (2025).mkv`, MOVIE);
copyFileSync(`${SRC}/ฉากตัด (2025).th.srt`, SRT);
// ซับข้อความแบบอื่นสองชนิด · SAMI ffmpeg แปลงเป็น ASS · SBV โปรแกรมแปลงเป็น SRT เอง (subconv.rs)
writeFileSync(
  SAMI,
  [
    "<SAMI><HEAD><TITLE>ทดสอบ</TITLE></HEAD><BODY>",
    ...["บรรทัดแรกของซับ SAMI", "บรรทัดที่สอง", "บรรทัดที่สาม", "บรรทัดที่สี่"].flatMap((t, i) => [
      `<SYNC Start=${1000 + i * 3000}><P Class=THCC>${t}`,
      `<SYNC Start=${3000 + i * 3000}><P Class=THCC>&nbsp;`,
    ]),
    "</BODY></SAMI>",
    "",
  ].join("\r\n"),
  "utf8",
);
writeFileSync(
  SBV,
  ["บรรทัดแรกของซับ SBV", "บรรทัดที่สอง", "บรรทัดที่สาม", "บรรทัดที่สี่"]
    .map(
      (t, i) => `0:00:${String(1 + i * 3).padStart(2, "0")}.000,0:00:${String(3 + i * 3).padStart(2, "0")}.000\n${t}\n`,
    )
    .join("\n"),
  "utf8",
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
    `[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().split('\\n')[0] === ${JSON.stringify(label)})?.click();`,
  );
const click = async (sel) => {
  gate();
  await c.click(sel);
};
const esc = () => c.key("Escape");
const clickAt = async (x, y) => {
  gate();
  await c.move(x, y);
  await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
};
const prevDone = () =>
  waitFor(
    "return document.querySelector('[data-pgs-imgs]')?.dataset.state === 'done' || !!document.querySelector('[data-pgs-prev-err]')",
    60000,
  );
const estDone = () =>
  waitFor(
    "const s = document.querySelector('[data-pgs-est]')?.dataset.pgsEst; return s === 'done' || s === 'fail'",
    90000,
  );
const openDlg = async () => {
  await click('[data-cmdmenu="tool"]');
  await sleep(300);
  await click('[data-cmd="pgs"]');
  return waitFor("return !!document.querySelector('[data-pgs]')", 4000);
};
const closeDlg = async () => {
  await q(
    "const b = [...document.querySelectorAll('.dlg .acts .btn-ghost')].find((b) => /ยกเลิก|ปิด/.test(b.innerText)); (b ?? document.querySelector('[data-sv-close]'))?.click(); return 1;",
  );
  await sleep(300);
};
const openSub = async (file, rows = 2) => {
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(file)}); return 1;`);
  return waitFor(`return document.querySelectorAll('[data-subedit] .se-grid tbody tr').length > ${rows}`, 25000);
};
/** กดปุ่มในแถวตัวเลือก (Seg) ของหน้าต่าง ตามชื่อกลุ่มกับข้อความบนปุ่ม */
const seg = (label, text) =>
  q(
    `const g = [...document.querySelectorAll('[data-pgs] .seg')].find((s) => s.getAttribute('aria-label') === ${JSON.stringify(label)}); const b = g && [...g.querySelectorAll('button')].find((x) => x.innerText.trim() === ${JSON.stringify(text)}); if (b) { b.click(); return true; } return false;`,
  );
const setColor = (k, v) =>
  q(
    `const i = document.querySelector('[data-pgs-color=${k}] input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${JSON.stringify(v)}); i.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
  );
const setSample = (v) =>
  q(
    `const i = document.querySelector('[data-pgs-sample]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${JSON.stringify(v)}); i.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
  );
const left = () => q("return document.querySelector('[data-pgs-left]').innerText");
const caps = () => q("return [...document.querySelectorAll('[data-pgs-cap]')].map((f) => f.innerText.trim())");
/** นับจุดทึบในภาพตัวอย่าง PGS แบบพื้นโปร่งใส ที่ตรงเงื่อนไขสี */
const countPx = (sel, cond) =>
  q(
    `const im = document.querySelector(${JSON.stringify(sel)}); if (!im) return -1; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) { const r = d[i], gg = d[i + 1], b = d[i + 2], a = d[i + 3]; if (${cond}) n++; } return n;`,
  );
/** แถวตั้งค่าทุกแถว ของในแถวไม่ล้นแถวและไม่ซ้อนกัน · ป้ายหน้าแถวบรรทัดเดียว */
const rowsOk = async (what) => {
  const rowBad =
    await q(`return [...document.querySelectorAll('[data-pgs-left] .se-drow')].flatMap((row) => { const rb = row.getBoundingClientRect(); const kids = [...row.children].filter((k) => k.getBoundingClientRect().width > 0).map((k) => k.getBoundingClientRect());
    const out = kids.some((k) => k.right > rb.right + 1 || k.left < rb.left - 1); let ov = false; for (let i = 1; i < kids.length; i++) if (kids[i].left < kids[i - 1].right - 1 && kids[i].top < kids[i - 1].bottom - 1) ov = true; return out || ov ? [row.innerText.replace(/\\s+/g, ' ').slice(0, 30)] : []; });`);
  check(`${what} แถวตั้งค่าทุกแถว ของไม่ล้นแถวและไม่ซ้อนกัน`, rowBad.length === 0, rowBad.join(" | "));
  const lbl = await q(
    "return [...document.querySelectorAll('[data-pgs-left] .se-dlbl')].filter((l) => l.getBoundingClientRect().height > 30).map((l) => l.innerText)",
  );
  check(`${what} ป้ายหน้าแถวทุกป้ายอยู่บรรทัดเดียว`, lbl.length === 0, lbl.join(" | "));
  const lx = await q("const l = document.querySelector('[data-pgs-left]'); return l.scrollWidth - l.clientWidth");
  check(`${what} ฝั่งตั้งค่าไม่ล้นแนวนอน`, lx <= 0, String(lx));
};
const parseSize = (t) => {
  const m = /ราว ([\d.,]+) (KB|MB) จาก ([\d,]+) ภาพ/.exec(t ?? "");
  return m
    ? {
        bytes: Number(m[1].replace(/,/g, "")) * (m[2] === "MB" ? 1048576 : 1024),
        images: Number(m[3].replace(/,/g, "")),
      }
    : null;
};
const tipLines = async (title) => {
  await q(
    `document.querySelector('[data-pgs] .infob[data-info=${JSON.stringify(title)}]')?.scrollIntoView({ block: 'center' }); return 1;`,
  );
  await sleep(120);
  await click(`[data-pgs] .infob[data-info="${title}"]`);
  await sleep(350);
  const got = await linesOf(q, `.infotip[data-tip="${title}"]`);
  await esc();
  await sleep(150);
  return got;
};
// จุดตัดบรรทัดที่คาดไว้ของทุกกล่อง ⓘ ในหน้าต่าง ที่หน้าต่าง 1280 × 800 (อ่านเองทุกบรรทัดแล้ว 14 และ 15 พ.ย. 2569)
const TIPS = {
  PGS: [
    "PGS คือซับแบบภาพของแผ่น Blu-ray เก็บเป็นไฟล์ .sup ⏎ โปรแกรมวาดซับทุกบรรทัดเป็นภาพด้วยตัววาดเดียวกับตอนเล่น ⏎ หน้าตาจึงเหมือนในตัวเล่น แต่แก้ข้อความทีหลังไม่ได้",
    "ใช้ทำอะไร ใส่ในหนังสำหรับเครื่องเล่นหรือทีวีที่ไม่รองรับซับ ASS ⏎ หรือทำแผ่น Blu-ray ⏎ ข้อดีฟอนต์ สี ตำแหน่ง ขึ้นเหมือนกันทุกเครื่อง",
    "ข้อจำกัด ภาพละไม่เกิน 255 สี และขึ้นพร้อมกันได้ไม่เกินสองกรอบ ⏎ ส่วนเอฟเฟกต์เคลื่อนไหวต้องวาดใหม่ทุกเฟรม ⏎ ข้อเสียขอบเบลอหรือสีไล่โทนอาจเห็นเป็นขั้น ⏎ และไฟล์ใหญ่ขึ้นตามจำนวนภาพ",
    "แนะนำเก็บไฟล์ ASS ไว้ด้วยเสมอ ⏎ ถ้าต้องแก้ซับให้แก้ที่ไฟล์ ASS แล้วส่งออกใหม่",
  ],
  "ตัวสร้าง PGS": [
    "ตัวสร้าง PGS ทำภาพซับเป็นไฟล์ .sup และมีให้เลือกสามตัว ⏎ โดย Medikammer กับ SUPer วาดซับด้วย libass ตัวเดียวกับตอนเล่น",
    "Medikammer ffmpeg (Fast Forward MPEG) วาดซับด้วย libass ⏎ แล้วโปรแกรมนี้ลดสีและเขียนไฟล์ .sup เอง ⏎ ข้อดีเหมือนต้นฉบับที่สุดทั้งสีและขอบโปร่งใส ⏎ รวมถึงภาพเฟด ข้อความเลื่อน และย่อขยาย อีกทั้งทำเสร็จเร็ว ⏎ โดยภาพเฟดเปลี่ยนแค่จานสี ไฟล์จึงเล็กกว่า SUPer ⏎ และข้ามชุดที่ขึ้นจอสั้นจนเครื่องเล่น Blu-ray ถอดไม่ทัน ⏎ ข้อเสียข้อความเลื่อนเขียนเต็มทุกเฟรม ไฟล์จึงใหญ่กว่า SUPer",
    "SUPer โปรแกรมของ cubicibo ที่ทำไฟล์ตามมาตรฐาน Blu-ray ⏎ โดยรับภาพที่ Medikammer วาดไว้ ⏎ ข้อดีไฟล์เล็กและตรวจว่าเครื่องเล่น Blu-ray ถอดทัน ⏎ ส่วนการลดสีใช้ libimagequant ซึ่งเก่งกับขอบเรืองแสง ⏎ ข้อเสียช้ากว่าหลายเท่า ภาพเฟดกับข้อความเลื่อนเพี้ยนกว่า ⏎ และรับเฉพาะขนาดภาพของ Blu-ray",
    "Subtitle Edit ตัวแปลง SeConv วาดซับด้วยตัววาดของตัวเอง ⏎ ตามหน้าตาที่ตั้งในหน้าต่างนี้ ⏎ ข้อดีไฟล์เล็ก เพราะทำหนึ่งภาพต่อหนึ่งบรรทัด ⏎ และมีกล่องพื้นหลังกับระยะบรรทัดให้ตั้ง ⏎ ข้อเสียสไตล์ ตำแหน่ง และเอฟเฟกต์ของซับ ASS หายหมด ⏎ จึงเหมาะกับซับ SRT เท่านั้น",
    "ตัวที่ไม่ได้ใส่ ass2bdnxml วาดภาพได้แต่ทำไฟล์ .sup เองไม่ได้ ⏎ ส่วน BDSup2Sub แปลงได้เฉพาะซับที่เป็นภาพอยู่แล้ว ⏎ และ avs2bdnxml กับ Spp2Pgs ต้องลง AviSynth ก่อน",
    "แนะนำMedikammer เพราะเหมือนต้นฉบับที่สุด ⏎ ส่วน SUPer ใช้ตอนทำแผ่น Blu-ray ⏎ และ Subtitle Edit ใช้กับซับ SRT",
  ],
  "ขนาดภาพของ PGS": [
    "ขนาดภาพของ PGS ต้องเท่าภาพของหนังที่จะใส่ ⏎ ซับจึงอยู่ตรงตำแหน่ง",
    "ตามหนัง ขนาดภาพของหนังที่เปิดอยู่ ⏎ ข้อดีตรงกับหนังเสมอ ⏎ ข้อเสียถ้าหนังไม่ใช่ขนาดของ Blu-ray ⏎ เครื่องเล่น Blu-ray อาจไม่รับ",
    "ขนาดของ Blu-ray 1920 × 1080 1280 × 720 720 × 576 ⏎ หรือ 720 × 480 ⏎ ข้อดีเครื่องเล่น Blu-ray รับแน่นอน",
    "แนะนำตามหนัง",
  ],
  ขนาดไฟล์ที่คาด: [
    "โปรแกรมวาดภาพจริงไม่เกินแปดภาพกระจายทั้งเรื่อง ⏎ แล้วเอาขนาดเฉลี่ยคูณจำนวนภาพ ไฟล์จริงจึงอาจต่างจากที่คาดได้",
    "Medikammer ภาพเฟดเปลี่ยนแค่จานสี เอฟเฟกต์อื่นเขียนทุกเฟรม",
    "SUPer ตอนเอฟเฟกต์เปลี่ยนแค่สีของภาพเดิม ไฟล์จึงเล็กกว่า",
    "Subtitle Edit ทำหนึ่งภาพต่อหนึ่งบรรทัด เพราะไม่วาดเอฟเฟกต์",
  ],
  จำนวนสีต่อภาพ: [
    "PGS เก็บได้ไม่เกิน 255 สีต่อหนึ่งภาพ ภาพที่มีสีเกินจำนวนที่ตั้ง ⏎ โปรแกรมเลือกสีที่ใกล้ที่สุดในจานสีแทน",
    "ค่ามาก เก็บสีได้ละเอียด ⏎ ข้อดีขอบเบลอกับสีไล่โทนเรียบ ⏎ ข้อเสียไฟล์ใหญ่ขึ้นเล็กน้อย",
    "ค่าน้อย ใช้สีน้อยลง ⏎ ข้อดีไฟล์เล็กลง ⏎ ข้อเสียขอบเบลอเห็นเป็นขั้น",
    "แนะนำ255",
  ],
  ความสดของสี: [
    "ดันสีให้สดขึ้นโดยความสว่างเท่าเดิม ส่วนสีขาว ดำ และเทาไม่เปลี่ยน ⏎ สีหม่นที่เคยเจอแก้ที่ตัวสร้างแล้ว ค่านี้มีไว้ตอนอยากให้สดกว่าต้นฉบับ",
    "แนะนำ0% ได้สีตรงต้นฉบับ",
  ],
  "สีตามบรรทัด YCbCr Matrix": [
    "ซับ ASS มีบรรทัด YCbCr Matrix บอกตารางสีที่คนทำซับใช้ ⏎ แล้วตัวเล่นอย่าง mpv ใช้บรรทัดนี้ปรับสีให้เข้ากับภาพหนัง",
    "เปิด สีของ PGS ตรงกับที่เห็นตอนเล่นซับ ASS ใน mpv ⏎ ข้อดีป้ายที่คนทำซับจับสีให้เข้ากับภาพหนังยังเข้ากันเหมือนเดิม",
    "ปิด ใช้สีตามสไตล์ตรงตัว ⏎ ข้อดีสีตรงตัวเลขในสไตล์ ⏎ ข้อเสียซับ TV.601 บนหนัง HD สีจะต่างจากตอนเล่นเล็กน้อย",
    "แนะนำเปิด",
  ],
  ตารางสีของจานสี: [
    "จานสีของ PGS เก็บเป็น YCbCr และตัวเล่นเดาตารางสีเอง ⏎ โดยภาพสูงเกิน 576 จุดใช้ BT.709 นอกนั้นใช้ BT.601",
    "อัตโนมัติ เลือกแบบเดียวกับที่ตัวเล่นเดา ⏎ ข้อดีสีตรงทุกตัวเล่น",
    "BT.709 บังคับใช้ตารางของหนัง HD ⏎ ข้อเสียภาพสูงไม่เกิน 576 จุด ตัวเล่นจะถอดสีเพี้ยน",
    "BT.601 บังคับใช้ตารางของหนัง SD ⏎ ข้อเสียภาพ HD ตัวเล่นจะถอดสีเพี้ยน",
    "แนะนำอัตโนมัติ",
  ],
  กระจายจุดสี: [
    "ตอนภาพมีสีเกินจำนวนที่ตั้ง จะกระจายจุดสีสลับกัน ⏎ ให้ตาเห็นเป็นสีกลาง",
    "เปิด กระจายส่วนต่างของสีไปจุดข้าง ๆ ⏎ ข้อดีสีไล่โทนเป็นขั้นน้อยลง ⏎ ข้อเสียมีจุดเล็ก ๆ ที่ขอบ ไฟล์ใหญ่ขึ้น และทำช้าลง",
    "ปิด ทุกจุดใช้สีที่ใกล้ที่สุด ⏎ ข้อดีขอบเรียบ และไฟล์เล็กกว่า ⏎ ข้อเสียสีไล่โทนอาจเห็นเป็นขั้น",
    "แนะนำปิด เพราะลองกับซับทดสอบแล้วไม่ได้ช่วย",
  ],
  กรอบบนจอ: [
    "กรอบคือบริเวณบนจอที่ PGS วาดซับ โดยมาตรฐาน Blu-ray ⏎ ให้มีพร้อมกันไม่เกินสองกรอบ เช่นบทพูดล่างกับป้ายบน",
    "2 กรอบ แยกซับที่อยู่คนละที่เป็นสองกรอบ ⏎ ข้อดีภาพเล็กกว่า และไฟล์เล็กกว่า",
    "1 กรอบ รวมซับทั้งหมดเป็นกรอบเดียว ⏎ ข้อดีเครื่องเล่นรุ่นเก่าบางเครื่องแสดงได้แน่นอนกว่า ⏎ ข้อเสียภาพใหญ่ขึ้นเมื่อซับอยู่ห่างกัน",
    "แนะนำ2 กรอบ",
  ],
  "ความต่างของสี ΔE": [
    "ΔE คือความต่างของสีแบบที่ตาคนเห็น ⏎ คิดจากสีหลักของซับ ASS ตอนเล่นเทียบกับสีเดียวกันใน PGS",
    "ตรง ΔE ต่ำกว่า 2 ตาแทบมองไม่ออกว่าต่าง",
    "ใกล้เคียง ΔE 2 ถึง 5 มองใกล้ ๆ ถึงเห็นว่าต่าง",
    "ต่าง ΔE ตั้งแต่ 5 เห็นได้ว่าสีไม่เหมือน",
  ],
  หน้าตาซับ: [
    "ซับ SRT ไม่มีสไตล์ในไฟล์ โปรแกรมจึงวาดด้วยหน้าตาที่ตั้งตรงนี้ ⏎ ส่วนตัวหนา ตัวเอียง และสีที่ใส่ไว้ในบรรทัดยังใช้ได้ตามเดิม",
    "ขนาด ขอบ เงา ตัวเลขคิดที่ภาพสูง 1080 จุด ⏎ แล้วย่อขยายตามขนาดภาพที่ส่งออก ⏎ ข้อดีตั้งครั้งเดียวใช้ได้ทุกขนาดภาพ",
    "ห่างขอบ บนล่างวัดจากขอบภาพด้านที่ซับอยู่ถึงตัวซับ ⏎ ส่วนซ้ายขวากันไม่ให้ซับชิดขอบข้างของภาพ",
    "Subtitle Edit ใช้หน้าตานี้กับซับทุกชนิดรวมถึงซับ ASS ⏎ เพราะไม่อ่านสไตล์ที่อยู่ในไฟล์",
  ],
  ตำแหน่งของซับ: ["ตำแหน่งของซับบนภาพ เลือกได้เก้าจุดแบบเดียวกับซับ ASS ⏎ โดยซับของหนังทั่วไปอยู่กลางล่าง", "แนะนำกลางล่าง"],
  ระยะบรรทัด: [
    "ช่องว่างที่เพิ่มระหว่างบรรทัดของซับที่มีหลายบรรทัด ⏎ คิดเป็นเปอร์เซ็นต์ของความสูงบรรทัด",
    "แนะนำ0% ได้ระยะปกติของ Subtitle Edit",
  ],
  จัดบรรทัดในก้อนซับ: [
    "จัดบรรทัดภายในก้อนซับ เมื่อซับมีหลายบรรทัดที่ยาวไม่เท่ากัน",
    "กึ่งกลาง ทุกบรรทัดอยู่กึ่งกลางของก้อนซับ ⏎ ข้อดีแบบที่ซับหนังใช้กันทั่วไป",
    "ชิดซ้าย ทุกบรรทัดเริ่มตรงขอบซ้ายของก้อนซับ",
    "ชิดขวา ทุกบรรทัดจบตรงขอบขวาของก้อนซับ",
    "ตามตำแหน่ง ซับที่อยู่ซ้ายชิดซ้ายและซับที่อยู่ขวาชิดขวา ⏎ ส่วนซับที่อยู่กลางจัดกึ่งกลาง",
    "แนะนำกึ่งกลาง",
  ],
  กล่องพื้นหลัง: [
    "กล่องสีทึบหลังตัวอักษร ช่วยให้อ่านซับได้บนภาพที่สว่างหรือลายตา",
    "ไม่มี ซับมีแค่ขอบกับเงา ⏎ ข้อดีบังภาพน้อยที่สุด",
    "กล่องเดียว กล่องเดียวคลุมทุกบรรทัดของซับ ⏎ ข้อดีอ่านง่ายและดูเรียบร้อย ⏎ ข้อเสียบังภาพมากกว่า",
    "กล่องละบรรทัด แต่ละบรรทัดมีกล่องยาวเท่าตัวบรรทัด ⏎ ข้อดีบังภาพน้อยกว่ากล่องเดียว",
    "แนะนำไม่มี เว้นแต่หนังมีฉากสว่างจนอ่านซับยาก",
  ],
  "ระดับบีบอัดของ SUPer": [
    "ระยะห่างขั้นต่ำเป็นเปอร์เซ็นต์ ที่ SUPer ยอมวาดใหม่ทั้งภาพ ⏎ ถ้าห่างน้อยกว่านี้จะเปลี่ยนแค่สีของภาพเดิม",
    "ค่ามาก วาดภาพใหม่น้อยครั้ง ⏎ ข้อดีไฟล์เล็ก ⏎ ข้อเสียภาพที่เปลี่ยนเร็วอาจตกหล่น",
    "ค่าน้อย วาดภาพใหม่บ่อยขึ้น ⏎ ข้อดีภาพตรงกว่า ⏎ ข้อเสียไฟล์ใหญ่ขึ้น",
    "แนะนำ80 ตามค่าตั้งต้นของ SUPer",
  ],
  "ตัวลดสีของ SUPer": [
    "วิธีลดสีของภาพให้เหลือไม่เกิน 255 สี ตามที่ผู้ทำ SUPer จัดอันดับไว้",
    "libimagequant ตัวลดสีที่ละเอียดที่สุด ⏎ ข้อดีขอบเรืองแสงกับสีไล่โทนสวย ⏎ ข้อเสียไฟล์ใหญ่กว่า Pillow",
    "QtzrUTC ตัวลดสีของ SUPer เอง ⏎ ข้อดีละเอียดและค่อนข้างเร็ว ⏎ ข้อเสียไฟล์ใหญ่ที่สุด",
    "HexTree เร็วและละเอียดพอใช้ ⏎ ข้อดีเหมาะกับซับที่มีเอฟเฟกต์ไม่มาก ⏎ ข้อเสียขอบเรืองแสงใหญ่ ๆ ไม่สวย",
    "Pillow เร็วที่สุด ⏎ ข้อดีไฟล์เล็ก เหมาะกับบทพูดกับคาราโอเกะ ⏎ ข้อเสียขอบเรืองแสงกับสีไล่โทนเพี้ยนมาก",
    "แนะนำlibimagequant",
  ],
  "การจัดกรอบของ SUPer": [
    "วิธีที่ SUPer แบ่งช่วงซับกับกำหนดกรอบบนจอ",
    "เต็มที่ แบ่งกรอบให้ได้ภาพเล็กที่สุดโดยยังอยู่ในขีดจำกัดของเครื่องเล่น ⏎ ข้อดีดีที่สุดตามที่ผู้ทำแนะนำ ⏎ ข้อเสียโปรแกรมทำแผ่น Scenarist อาจไม่ชอบตอนสร้างใหม่",
    "ปกติ แบ่งกรอบแบบระวังกว่า ⏎ ข้อดีใช้แทนได้เมื่อโปรแกรมทำแผ่นมีปัญหา",
    "ปลอดภัย แบ่งกรอบแบบพื้นฐาน ⏎ ข้อเสียผู้ทำบอกว่าไม่ควรใช้",
    "แนะนำเต็มที่",
  ],
  กันภาพตกหล่น: [
    "สองตัวเลือกนี้ช่วยให้ภาพไม่ตกหล่นตอนเอฟเฟกต์ซับซ้อน",
    "วาดใหม่ทีละกรอบ ยอมวาดใหม่เฉพาะกรอบที่เปลี่ยนจากสองกรอบ ⏎ ข้อดีภาพที่ตกหล่นน้อยลง ⏎ ข้อเสียห้ามสร้าง PES ใหม่ในโปรแกรมทำแผ่น Scenarist",
    "เตรียมสีล่วงหน้า ถอดการเปลี่ยนสีไว้ก่อนวาดภาพใหม่ ⏎ ข้อดีภาพที่ตกหล่นน้อยลง ⏎ ข้อเสียห้ามสร้าง PES ใหม่ในโปรแกรมทำแผ่น Scenarist",
    "แนะนำเปิดทั้งสอง สำหรับดูในคอม",
  ],
  วาดซ้ำ: [
    "วาดภาพซ้ำทุกกี่วินาทีระหว่างซับที่ขึ้นนาน ⏎ ตอนกรอหนังไปกลางบรรทัดซับจะขึ้นทันที และใส่ 0 คือไม่วาดซ้ำ",
    "แนะนำ0 สำหรับดูในคอม ⏎ ส่วนทำแผ่น Blu-ray ใส่ราว 2 ถึง 5 วินาที",
  ],
  ตรวจบิตเรต: [
    "ให้ SUPer ตรวจว่าซับใช้บิตเรตไม่เกินค่านี้ แล้วเตือนถ้าเกิน ⏎ ใส่ 0 คือไม่ตรวจ",
    "แนะนำ0 สำหรับดูในคอม ⏎ ส่วนทำแผ่น Blu-ray ผู้ทำแนะนำช่วง 500 ถึง 16,000 kbps",
  ],
};
const tipCheck = async (title) => {
  const got = await tipLines(title);
  if (DUMP) {
    console.log(`TIP ${JSON.stringify(title)}: ${JSON.stringify(got)},`);
    return;
  }
  const want = TIPS[title];
  if (!want) {
    check(`กล่อง ⓘ ${title} มีค่าที่คาดไว้ในตัวตรวจ`, false, JSON.stringify(got));
    return;
  }
  const bad = (got ?? []).filter((l, i) => l !== want[i]);
  check(
    `กล่อง ⓘ ${title} ตัดบรรทัดตรงที่คาดทุกย่อหน้า`,
    !!got && got.length === want.length && !bad.length,
    bad.join(" | ") || `${got?.length} ย่อหน้า`,
  );
};

const optsBefore = await q(
  "return [localStorage.getItem('pgs-engine'), localStorage.getItem('pgs-opts'), localStorage.getItem('pgs-style')]",
);
await q(
  "localStorage.removeItem('pgs-engine'); localStorage.removeItem('pgs-opts'); localStorage.removeItem('pgs-style'); return 1;",
);
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

export {
  mkdirSync,
  copyFileSync,
  rmSync,
  readdirSync,
  writeFileSync,
  statSync,
  execFileSync,
  connect,
  sleep,
  linesOf,
  NOGATE,
  DUMP,
  gate,
  SRC,
  TMP,
  MOVIE,
  SRT,
  SAMI,
  SBV,
  SHOT,
  FP,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  click,
  esc,
  clickAt,
  prevDone,
  estDone,
  openDlg,
  closeDlg,
  openSub,
  seg,
  setColor,
  setSample,
  left,
  caps,
  countPx,
  rowsOk,
  parseSize,
  tipLines,
  TIPS,
  tipCheck,
  optsBefore,
};

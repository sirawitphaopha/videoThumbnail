// part-4 · ส่วนหนึ่งของ check-av.mjs บรรทัด 824 ถึง 1058 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี หน้าต่างบอกเรื่อง VTT ก่อนรวม แล้วรวมจริง · ปุ่มเสียงและซับในแผงขวาของชั้นวาง · การ์ดตัวแปลงเสียงในหน้าตั้งค่า (ขั้น 4) · ไม่กดปุ่มเปิดโฟลเดอร์ (จะเปิด Explorer ขึ้นจอ) · จับคู่ไว้ ไม่รวม (ขั้น 7) · สำเนาเสียงกับซับในโฟลเดอร์ทดสอบ · ไม่เปิดโปรแกรมเล่น (window.__pairDry)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  AV,
  DIR,
  MOVIE,
  c,
  check,
  copyFileSync,
  drop,
  existsSync,
  h0,
  ident,
  inv,
  join,
  mkdirSync,
  q,
  readdirSync,
  renameSync,
  row,
  sha,
  shot,
  sleep,
  waitFor,
} from "./part-1.mjs";
import { clickText, p16, p24 } from "./part-3.mjs";
import { clickTextAny, findRow } from "./part-2.mjs";

check(
  "ต้นทาง 16 บิต FLAC ตามต้นฉบับส่งเสียงดิบ 16 บิต ไม่ใส่ dither · ต้นทาง 24 บิตส่ง 24 บิต (เดิมส่ง 24 บิตเสมอ)",
  p16.text.includes("pcm_s16le") && !p16.text.includes("dither") && p24.text.includes("pcm_s24le"),
);
// กลับ Opus แบบง่าย ชุดเพลงคุณภาพดี ให้การรวมข้างล่างได้ Opus 160 เหมือนเดิม
await clickText("[data-codec-panel] .seg button", "Opus");
await clickText("[data-codec-panel] .seg button", "แบบง่าย");
await sleep(200);
await c.evaluate("document.querySelector('[data-preset=\"1\"]').click()");
await waitFor("return document.querySelector('[data-cmd]').innerText.includes('--bitrate 160')", 8000);
await c.evaluate("document.querySelector('[data-conv-use]').click()");
await sleep(300);
const convCell = await q(
  `return ${row(2)}.querySelector('[data-conv]').innerText + ' · ' + ${row(2)}.innerText.includes('แปลง')`,
);
check(
  "กดใช้ค่านี้ ช่องแปลงขึ้น Opus 160 · เพิ่มคู่ แถวมีป้ายแปลง",
  convCell.startsWith("Opus 160 เพิ่มคู่") && convCell.endsWith("true"),
  convCell,
);

// ---------- หน้าต่างบอกเรื่อง VTT ก่อนรวม แล้วรวมจริง ----------
await c.evaluate("document.querySelector('[data-start]').click()");
await waitFor("return !!document.querySelector('[data-vtt-dialog]')");
const vd = await q("return document.querySelector('[data-vtt-dialog]')?.closest('[role=dialog]')?.innerText ?? ''");
check(
  "กดรวม มีซับ VTT ขึ้นหน้าต่างบอกก่อนว่าจะแปลง VTT เป็น SRT (พี่กันสั่ง)",
  vd.includes("ก่อนรวม โปรแกรมจะแปลงซับ VTT เป็น SRT") &&
    vd.includes("ดาวตก (2024).en.vtt") &&
    vd.includes("แปลงแล้วรวมต่อ"),
  vd.replace(/\s+/g, " ").slice(0, 120),
);
await shot("06-หน้าต่างแปลงVTT.png", "[role=dialog]", 8);
await c.evaluate("document.querySelector('[data-vtt-ok]').click()");
const okRun = await waitFor(
  "const r = document.querySelector('[data-run]')?.dataset.run; return r === 'done' || r === 'failed'",
  120000,
);
await sleep(400);
const runText = await q("return document.querySelector('[data-run]')?.innerText ?? ''");
check(
  "รวมเสร็จ ไฟล์ใหม่ตรวจผ่าน ภาพ 1 เสียง 3 (Opus ที่แปลงเพิ่มคู่) ซับ 3 · ไฟล์เดิมย้ายไปไฟล์เดิม",
  okRun &&
    runText.includes("รวมเสร็จ ไฟล์ใหม่ตรวจผ่าน") &&
    runText.includes("ภาพ 1 เสียง 3 ซับ 3") &&
    runText.includes("ไฟล์เดิม"),
  runText.replace(/\s+/g, " ").slice(0, 220),
);
await shot("07-รวมเสร็จ.png", ".main");
const j = existsSync(MOVIE) ? ident(MOVIE) : { tracks: [], attachments: [] };
const got = (j.tracks ?? []).map((t) => `${t.codec}|${t.properties.language}|${t.properties.default_track ? 1 : 0}`);
check(
  "ไฟล์ใหม่ ภาพ พากย์ไทยหลัก AAC Opus ที่แปลงเพิ่มคู่ ซับไทยหลัก ซับไทยเก่า ซับอังกฤษ SRT · มีปก cover.jpg",
  got[1] === "AC-3|tha|1" &&
    got[2] === "AAC|eng|0" &&
    got[3] === "Opus|eng|0" &&
    got[4] === "SubRip/SRT|tha|1" &&
    got[6] === "SubRip/SRT|eng|0" &&
    (j.attachments ?? []).some((a) => a.file_name === "cover.jpg"),
  got.join(" · "),
);
check(
  "ไฟล์เดิม hash เท่าก่อนรวม",
  existsSync(join(DIR, "ไฟล์เดิม", "ดาวตก (2024).mkv")) && sha(join(DIR, "ไฟล์เดิม", "ดาวตก (2024).mkv")) === h0,
);
check(
  "ไม่มีไฟล์ชั่วคราว .partial ค้าง",
  readdirSync(DIR).every((f) => !f.endsWith(".partial")),
);

// ---------- ปุ่มเสียงและซับในแผงขวาของชั้นวาง ----------
await c.evaluate("[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('ชั้นวางหนัง')).click()");
await inv("scan_library");
await sleep(1500);
await waitFor("return !!document.querySelector('.book[data-movie=\"ดาวตก (2024)\"]')", 15000);
await c.book("ดาวตก (2024)");
await waitFor("return !!document.querySelector('[data-shelfav]')", 8000);
await shot("08-ปุ่มบนชั้นวาง.png", ".detail .actions", 6);
await c.evaluate("document.querySelector('[data-shelfav]')?.click()");
const opened = await waitFor("return document.querySelector('[data-movie-chip]')?.innerText.includes('ดาวตก')", 15000);
check(
  "ปุ่มเสียงและซับในแผงขวาของชั้นวาง คู่กับกราฟเสียง เปิดหน้าเสียงและซับพร้อมเรื่องนั้น",
  opened,
  opened ? "" : await q("return document.querySelector('.main').innerText.slice(0,120)"),
);

// ---------- การ์ดตัวแปลงเสียงในหน้าตั้งค่า (ขั้น 4) · ไม่กดปุ่มเปิดโฟลเดอร์ (จะเปิด Explorer ขึ้นจอ) ----------
await c.evaluate("[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('ตั้งค่า')).click()");
await c.setNav("encoders");
await waitFor("return document.querySelectorAll('[data-setcard=encoders] [data-enc]').length >= 7", 20000);
const encRows = await q(
  "return [...document.querySelectorAll('[data-setcard=encoders] [data-enc]')].map(r => r.innerText.replace(/\\s+/g, ' '))",
);
const encText = await q("return document.querySelector('[data-setcard=encoders]').innerText");
check(
  "หน้าตั้งค่ามีการ์ดตัวแปลงเสียง flac 1.5.0 · libopus 1.6.1 · LAME 4.1 · wavpack 5.9.0 แนบมากับโปรแกรม พร้อมใช้งาน · qaac refalac แนบมา · fdkaac ยังไม่ได้ใส่ · บอกโฟลเดอร์ตัวแปลง",
  encRows.some(
    (r) => r.includes("flac") && r.includes("1.5.0") && r.includes("แนบมากับโปรแกรม") && r.includes("พร้อมใช้งาน"),
  ) &&
    encRows.some((r) => r.includes("libopus 1.6.1")) &&
    encRows.some((r) => r.startsWith("lame") && r.includes("4.1")) &&
    encRows.some((r) => r.includes("wavpack") && r.includes("5.9.0")) &&
    encRows.some((r) => r.includes("refalac64") && r.includes("3.07")) &&
    encRows.some((r) => r.includes("fdkaac") && r.includes("ยังไม่ได้ใส่")) &&
    encText.includes(String.raw`Medikammer\ตัวแปลง`),
  encRows.join(" | "),
);
await c.evaluate("document.querySelector('[data-setcard=encoders]').scrollIntoView({ block: 'center' })");
await shot("09-การ์ดตัวแปลงเสียง.png", "[data-setcard=encoders]", 6);

// ---------- จับคู่ไว้ ไม่รวม (ขั้น 7) · สำเนาเสียงกับซับในโฟลเดอร์ทดสอบ · ไม่เปิดโปรแกรมเล่น (window.__pairDry) ----------
const PAIR_DIR = join(DIR, "คู่");
mkdirSync(PAIR_DIR, { recursive: true });
const pairSrt = join(PAIR_DIR, "ดาวตก (2024).th.srt"),
  pairAc3 = join(PAIR_DIR, "ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3");
copyFileSync(join(AV, "ดาวตก (2024).th.srt"), pairSrt);
copyFileSync(join(AV, "ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3"), pairAc3);
const hPair = sha(MOVIE);
await c.evaluate(`[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('เสียงและซับ')).click()`);
await sleep(500);
if (!(await q("return document.querySelector('[data-movie-chip]')?.innerText.includes('ดาวตก')"))) {
  await clickTextAny(".avfoot button", "ล้างทั้งหมด").catch(() => {});
  await drop([MOVIE]);
}
await waitFor("return document.querySelector('[data-movie-chip]')?.innerText.includes('ดาวตก')", 20000);
await drop([pairAc3, pairSrt]);
await waitFor(`return !!${findRow("คู่")} || document.querySelectorAll('.trk:not(.head)').length > 6`, 20000);
await sleep(500);
await c.evaluate("document.querySelector('[data-method] [data-mode=pair]').click()");
await sleep(300);
await waitFor("return document.querySelectorAll('.toast').length === 0", 8000);
// แถววิธีย้ายไปตรึงล่างสุด กล่องอธิบายของวิธีอยู่กล่อง data-method-notes ที่เดิมในหน้า (BUGS ข้อ 68)
const pm = await q(
  "return (document.querySelector('[data-method-notes]')?.innerText ?? '').replace(/\\s+/g, ' ') + ' ' + document.querySelector('[data-method]').innerText.replace(/\\s+/g, ' ') + ' · ' + !!document.querySelector('[data-start]') + ' · ' + (document.querySelector('[data-pair-save]')?.innerText ?? '')",
);
check(
  "เลือกวิธีจับคู่ไว้ ไม่รวม บอกว่าไฟล์หนังไม่ถูกแตะ จับคู่ได้เฉพาะเสียงกับซับที่เพิ่ม 2 ไฟล์ · ปุ่มรวมเปลี่ยนเป็นปุ่มจับคู่",
  pm.includes("ไฟล์หนังไม่ถูกแตะ") && pm.includes("2 ไฟล์") && pm.includes("false · จับคู่ไว้กับหนังเรื่องนี้"),
  pm.slice(0, 160),
);
await c.evaluate("document.querySelector('[data-pair-save]').click()");
await waitFor("return !!document.querySelector('[data-paired-ok]')", 10000);
check(
  "กดจับคู่ไว้กับหนังเรื่องนี้ บอกว่าจับคู่ไว้ 2 ไฟล์แล้ว · ไฟล์หนัง hash เท่าเดิม",
  (await q("return document.querySelector('[data-paired-ok]')?.innerText ?? ''")).includes("จับคู่ไว้ 2 ไฟล์แล้ว") &&
    sha(MOVIE) === hPair,
);
await shot("20-วิธีจับคู่.png", "[data-method]", 8);
// แผงขวาของชั้นวาง
await c.evaluate("[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('ชั้นวางหนัง')).click()");
await waitFor("return !!document.querySelector('.book[data-movie=\"ดาวตก (2024)\"]')", 15000);
await c.book("ดาวตก (2024)");
await waitFor("return document.querySelectorAll('[data-pairs] .tpill').length === 2", 10000);
const pc = await q(
  "return document.querySelector('[data-pairs]').innerText.replace(/\\s+/g, ' ') + ' · จุด ' + !!document.querySelector('.book[data-movie=\"ดาวตก (2024)\"] [data-pairdot]')",
);
check(
  "แผงขวาของชั้นวางมีการ์ดจับคู่ไว้ 2 ไฟล์ พากย์ไทยดีเลย์ −120 ms ซับไทยดีเลย์ +500 ms เจอไฟล์ทั้งคู่ · มุมปกบนชั้นมีจุดบอกว่าจับคู่ไว้",
  pc.includes("จับคู่ไว้ 2 ไฟล์") &&
    pc.includes("เสียง ไทย") &&
    pc.includes("ดีเลย์ −120 ms") &&
    (pc.match(/เจอไฟล์/g) || []).length === 2 &&
    pc.endsWith("จุด true"),
  pc.slice(0, 200),
);
await c.evaluate("window.__pairDry = true; document.querySelector('[data-pair-play]').click()");
await waitFor("return !!document.querySelector('[data-pair-res]')", 10000);
const pcmd = await q(
  "return document.querySelector('[data-pair-res]').dataset.cmd + ' ¦ ' + document.querySelector('[data-pair-res]').innerText",
);
check(
  "เปิดเล่นพร้อมเสียงและซับที่จับคู่ (รุ่นทดสอบไม่เปิด) คำสั่งส่งไฟล์เสียงกับซับที่จับคู่ไปให้โปรแกรมเล่น",
  pcmd.includes("DELAY -120ms.ac3") && pcmd.includes("คู่\\ดาวตก (2024).th.srt") && pcmd.includes("ส่งไฟล์ที่จับคู่ 2 ไฟล์"),
  pcmd.slice(0, 260),
);
// ซับที่จับคู่ถูกย้าย
renameSync(pairSrt, pairSrt + ".ย้าย");
await c.evaluate("[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('ตั้งค่า')).click()");
await sleep(400);
await c.evaluate("[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('ชั้นวางหนัง')).click()");
await waitFor("return !!document.querySelector('.book[data-movie=\"ดาวตก (2024)\"]')", 15000);
await c.book("ดาวตก (2024)");
await waitFor("return !!document.querySelector('[data-pair-missing]')", 10000);
await c.evaluate("document.querySelector('[data-pair-play]').click()");
await waitFor("return document.querySelector('[data-pair-res]')?.innerText.includes('ส่งไฟล์ที่จับคู่ 1 ไฟล์')", 10000);
const miss = await q("return document.querySelector('[data-pairs]').innerText.replace(/\\s+/g, ' ')");
const fits = await q(
  "const card = document.querySelector('[data-pairs]'); const edge = card.getBoundingClientRect().right - parseFloat(getComputedStyle(card).paddingRight); return { over: Math.round(document.querySelector('[data-pair-drop]').getBoundingClientRect().right - edge), align: [...card.querySelectorAll('.stat > div')].map((d) => getComputedStyle(d).textAlign).join() };",
);
check(
  "ปุ่มเอาออกจากคู่ไม่ล้นขอบการ์ด คำเตือนในกล่องแคบชิดซ้าย ตัวอักษรไม่ถ่าง (BUGS ข้อ 1072)",
  fits.over <= 0 && /^left(,left)*$/.test(fits.align),
  JSON.stringify(fits),
);
check(
  "ย้ายไฟล์ซับที่จับคู่ออก การ์ดขึ้นหาไม่เจอ มีปุ่มหาไฟล์ใหม่กับเอาออกจากคู่ · เปิดเล่นได้พร้อมไฟล์ที่เหลือ 1 ไฟล์ · ไม่บอกไฟล์หายซ้ำสองกล่อง",
  miss.includes("หาไม่เจอ") &&
    miss.includes("หาไฟล์ใหม่") &&
    miss.includes("เอาออกจากคู่") &&
    miss.includes("หาไฟล์ที่จับคู่ไม่เจอ 1 ไฟล์") &&
    !miss.includes("หาซับที่จับคู่ไม่เจอ") &&
    miss.includes("ส่งไฟล์ที่จับคู่ 1 ไฟล์"),
  miss.slice(0, 260),
);
await c.evaluate(
  "document.querySelector('[data-detail]').scrollTop = document.querySelector('[data-pairs]').offsetTop - 20",
);
await sleep(200);
await shot("21-จับคู่บนชั้นวาง.png", "[data-pairs]", 8);
await c.evaluate("document.querySelector('[data-pair-drop]').click()");
await waitFor("return document.querySelectorAll('[data-pairs] [data-pair]').length === 1", 10000);
check(
  "กดเอาออกจากคู่ เหลือจับคู่ไว้ 1 ไฟล์",
  (await q("return document.querySelector('[data-pairs] > b').innerText")) === "จับคู่ไว้ 1 ไฟล์",
);
// แก้การจับคู่ · เปิดหน้าเสียงและซับใหม่ ตารางยังไม่มีไฟล์ที่จับคู่ไว้ ขึ้นการ์ดเตือนว่าบันทึกใหม่แทนทั้งชุด กดใส่ไฟล์ที่จับคู่ไว้ลงตารางได้ (ผู้ช่วยตรวจขั้น 10 ข้อ 15)
await c.evaluate("[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('เสียงและซับ')).click()");
await sleep(500);
await clickTextAny(".avfoot button", "ล้างทั้งหมด").catch(() => {});
await sleep(400);
await drop([MOVIE]);
await waitFor("return document.querySelector('[data-movie-chip]')?.innerText.includes('ดาวตก')", 20000);
await c.evaluate("document.querySelector('[data-method] [data-mode=pair]').click()");
await waitFor("return !!document.querySelector('[data-pairs-saved]')", 10000);
const saved = await q("return document.querySelector('[data-pairs-saved]').innerText.replace(/\\s+/g, ' ')");
check(
  "เปิดเรื่องที่จับคู่ไว้แล้ว แบบจับคู่ บอกว่าจับคู่ไว้แล้ว 1 ไฟล์ ยังไม่อยู่ในตาราง บันทึกใหม่แทนทั้งชุด",
  saved.includes("จับคู่ไว้แล้ว 1 ไฟล์") && saved.includes("แทนทั้งชุด"),
  saved.slice(0, 160),
);
await shot("31-จับคู่ไว้แล้ว.png", "[data-method]", 8);
await c.evaluate("document.querySelector('[data-pairs-load]').click()");
await waitFor(`return !!${findRow("DELAY -120ms")}`, 20000);
await sleep(400);
const lr = await q(
  `return ${findRow("DELAY -120ms")}.querySelector('.avnum').value + ' · ' + !document.querySelector('[data-pairs-saved]')`,
);
check(
  "กดใส่ไฟล์ที่จับคู่ไว้ลงตาราง แถวพากย์ไทยขึ้นพร้อมดีเลย์เดิม −120 ms การ์ดเตือนหายไป",
  lr.replace("−", "-").startsWith("-120") && lr.endsWith("true"),
  lr,
);

export {
  convCell,
  vd,
  okRun,
  runText,
  j,
  got,
  opened,
  encRows,
  encText,
  PAIR_DIR,
  pairSrt,
  pairAc3,
  hPair,
  pm,
  pc,
  pcmd,
  miss,
  saved,
  lr,
};

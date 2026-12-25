// สลับแท็บ โหมด หรือไฟล์ไปกลับแล้วต้องไม่โหลดใหม่ (BUGS ข้อ 359 รายงาน docs/REPORT-2026-12-12-สลับแล้วโหลดใหม่.md · เขียน 12 ธ.ค. 2569)
// วิธี นับคำสั่งที่หน้าจอส่งไปฝั่ง Rust ด้วยตัวนับใน call (src/lib/api/core.ts รุ่นทดสอบ) ระหว่างสลับกลับ แล้ววัดหน้าจอในเฟรมที่สองหลังสลับ
//   359.5 MediaInfo  กลับมาไฟล์เดิม ไม่ส่ง media_info mkv_tree hash_file · ค่า hash กับโครงสร้าง MKV ยังอยู่ · ค่าที่วางเทียบยังอยู่
//   359.4 บิตเรต     อ่านแบบ Bitrate Viewer แล้วสลับไปแบบ Medikammer ไฟล์เดิม ไม่ส่ง bitrate_start
//   359.3 ดูซับ      สลับแทร็กไปกลับ ไม่ส่ง sub_text · ไม่ขึ้นโครงจาง · บรรทัดที่เลือกกับคำค้นยังอยู่
//   359.6 ดูซับ      สลับรูปคลื่นกับความถี่ ไม่ส่ง sub_frame sub_wave · กลับไปบรรทัดที่เคยดู ไม่ส่ง sub_frame sub_wave
//   359.8 ตั้งค่า    ออกจากหัวข้อบันทึกการใช้งานแล้วกลับมา ไม่ส่ง actlog_read (ส่ง actlog_days เช็กว่าไฟล์เปลี่ยนไหม) · วัน ชนิด คำค้น ยังอยู่
//   359.1 359.2 หน้าเฟรม ต้องมีหนังบนชั้นวางที่เปิดหน้าเฟรมได้ · ไม่มีข้าม (ดูข้อความท้าย)
//   359.7 ภาพความถี่หน้าแก้ซับ กับ 359.9 ชั้นวาง ตรวจด้วยมือ (ต้องเปิดหน้าแก้ซับพร้อมหนัง · ชั้นวางต้องมีหนังมากพอให้เลื่อน)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน · ต้องมีไฟล์ทดสอบ (node scripts/make-test-media.mjs) · ล้างหน้าที่เปิดกลับตอนจบ
import { existsSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const MKV = "D:/movie-shelf/test-media/สร้าง/เสียงซับ/ดาวตก (2024).mkv";
// ซับตัวหนังสือสองแทร็กในหนัง (SRT กับ ASS) · ดาวตกไม่มีซับ (รอบแรกใช้ดาวตก ข้อ 359.3 แดงเพราะไม่มีตาราง BUGS ข้อ 361)
const SUBMKV = "D:/movie-shelf/test-media/สร้าง/หนัง/ดาวเหนือ (2023).mkv";
if (!existsSync(MKV) || !existsSync(SUBMKV)) {
  console.log(`ไม่มีไฟล์ทดสอบ ${MKV} · รัน node scripts/make-test-media.mjs ก่อน`);
  process.exit(2);
}
let c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 30000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js).catch(() => false)) return true;
    await sleep(200);
  }
  return false;
};
const nav = (label) =>
  q(
    `[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === ${JSON.stringify(label)})?.click(); return 1;`,
  );
// ตัวนับอยู่ใน call ของ src/lib/api/core.ts (รุ่นทดสอบ) ตั้งค่าว่างแล้วอ่าน · เดิมครอบ __TAURI_INTERNALS__.invoke ซึ่ง Tauri ล็อกไว้ ครอบไม่ได้ นับได้ศูนย์ทุกครั้ง (BUGS ข้อ 361)
const COUNT = "window.__cmdCount = {}; return 1;";
const counts = () => q("return { ...window.__cmdCount };");
const frame2 =
  "await new Promise((r) => requestAnimationFrame(() => r(0))); await new Promise((r) => requestAnimationFrame(() => r(0)));";
const js = JSON.stringify;

try {
  // ---------- 359.5 MediaInfo ----------
  await nav("MediaInfo");
  await sleep(500);
  await q(`window.__miOpen(${js(MKV)}); return 1;`);
  check(
    "359.5 เปิดไฟล์ใน MediaInfo ขึ้นข้อความ",
    await waitFor("return !!document.querySelector('[data-info-page] .mi .mir');"),
  );
  await q("document.querySelector('[data-mkvtree-load]')?.click(); return 1;");
  check("359.5 อ่านโครงสร้าง MKV ได้", await waitFor("return !!document.querySelector('[data-mkvtree-root]');"));
  await q("document.querySelector('[data-hash-start]')?.click(); return 1;");
  check("359.5 คำนวณค่า hash เสร็จ", await waitFor("return !!document.querySelector('[data-hash] .hval');", 60000));
  const hash0 = await q("return document.querySelector('[data-hash] .hval')?.textContent ?? '';");
  // ค่าที่วางเทียบ
  await q(
    `const el = document.querySelector('[data-hash] input'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, ${js("0".repeat(32))}); el.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
  );
  await sleep(300);
  // ออกไปเลือกไฟล์อื่น แล้วกลับมาไฟล์เดิม
  await q(
    "[...document.querySelectorAll('[data-info-page] button')].find((b) => b.textContent.includes('เลือกไฟล์อื่น'))?.click(); return 1;",
  );
  await sleep(400);
  await q(COUNT);
  const mi = await q(`window.__miOpen(${js(MKV)}); ${frame2}
    return { text: !!document.querySelector('[data-info-page] .mi .mir'), skel: document.querySelectorAll('[data-info-page] .mi .skel').length, tree: !!document.querySelector('[data-mkvtree-root]'),
      hash: document.querySelector('[data-hash] .hval')?.textContent ?? '', paste: document.querySelector('[data-hash] input')?.value ?? '' };`);
  await sleep(1500);
  const c1 = await counts();
  check("359.5 กลับมาไฟล์เดิม ข้อความ MediaInfo ขึ้นตั้งแต่เฟรมที่สอง ไม่มีโครงจาง", mi.text && mi.skel === 0, js(mi));
  check(
    "359.5 กลับมาไฟล์เดิม ไม่ส่ง media_info mkv_tree hash_file",
    !c1.media_info && !c1.mkv_tree && !c1.hash_file,
    js(c1),
  );
  check(
    "359.5 ค่า hash กับโครงสร้าง MKV ยังอยู่",
    mi.tree && mi.hash === hash0 && hash0 !== "",
    `${mi.hash.slice(0, 12)} ${hash0.slice(0, 12)}`,
  );
  check("359.5 ค่าที่วางเทียบยังอยู่", mi.paste === "0".repeat(32), mi.paste);
  check("359.5 เช็กเวลาแก้ไฟล์ด้วย subdoc_stamp", (c1.subdoc_stamp ?? 0) >= 1, js(c1));

  // ---------- 359.4 บิตเรต ----------
  await nav("บิตเรต");
  await sleep(500);
  await q("window.__bitrateView('classic'); return 1;");
  await sleep(600);
  await q("window.__bitrateMode?.('sec'); return 1;");
  await sleep(200);
  await q(`window.__bitrateOpen(${js(MKV)}); return 1;`);
  // มีหลายแทร็ก เลือกแทร็กแรกที่ขึ้นกลางกราฟ
  await sleep(1500);
  await q("document.querySelector('[data-bvchoose] button, [data-brchoose] button')?.click(); return 1;");
  // อ่านเสร็จเมื่อแถบหัวไม่มีคำว่ากำลังอ่าน และมีกราฟแล้ว
  const read = await waitFor(
    "const g = document.querySelector('[data-bvwrap]'); return !!g && !!g.querySelector('canvas') && !/กำลังอ่าน/.test(g.textContent);",
    60000,
  );
  await sleep(2000);
  check("359.4 แบบ Bitrate Viewer อ่านไฟล์เสร็จ", read);
  await q(COUNT);
  await q("document.querySelector('[data-bvmodern]')?.click(); return 1;");
  await sleep(2500);
  const c2 = await counts();
  check("359.4 สลับไปแบบ Medikammer ไฟล์เดิม ไม่ส่ง bitrate_start อ่านทั้งไฟล์ใหม่", !c2.bitrate_start, js(c2));

  // ---------- 359.3 361.3 หน้าซับไตเติล สลับแทร็กซับตัวหนังสือไปกลับ ----------
  // หน้าซับไตเติลเปิดซับตัวหนังสือในตัวแก้ซับ (ไม่ใช่ตัวดูซับ) สลับแทร็กแล้วต้องไม่ส่ง subdoc_open ดึงซับจากหนังใหม่ (เจอด้วยตัวนับจริง BUGS ข้อ 361.3)
  // ตัวดูซับตัวหนังสือในหน้าเสียงและซับ (359.3 ที่จำ sub_text · 359.6 ภาพหนัง คลื่น ความถี่) เปิดจากหน้าต่างของหน้าเสียงและซับ ยังไม่มีทางลัดให้ตัวตรวจ ลองด้วยมือ
  const seReady =
    "const s = document.querySelector('[data-subedit]'); return !!s && s.hasAttribute('data-se-kind') && s.getAttribute('aria-busy') !== 'true';";
  await nav("ซับไตเติล");
  await c.ready("__subClear");
  await sleep(600);
  await q(`window.__subClear(); window.__subOpen(${js(SUBMKV)}); return 1;`);
  await waitFor("return (window.__subTracks?.()?.list ?? []).length > 1;", 30000);
  check(
    "361.3 ดาวเหนือมีซับตัวหนังสือสองแทร็ก แทร็กแรกเปิดในตัวแก้ซับ",
    await waitFor(seReady, 30000),
    js(await q("return window.__subTracks?.();")),
  );
  await q("window.__subPick?.(1); return 1;");
  check(
    "361.3 สลับไปแทร็กที่สองเปิดได้",
    await waitFor(`${seReady.replace("return ", "const ok = ")} return ok && window.__subTracks().cur === 1;`, 30000),
  );
  await sleep(500);
  await q(COUNT);
  const se = await q(
    `window.__subPick?.(0); ${frame2} const s = document.querySelector('[data-subedit]'); return { busy: s?.getAttribute('aria-busy') === 'true', kind: s?.getAttribute('data-se-kind') ?? null, cur: window.__subTracks().cur };`,
  );
  await waitFor(seReady, 30000);
  await sleep(800);
  const c3 = await counts();
  check("361.3 สลับกลับแทร็กแรก ไม่ส่ง subdoc_open ดึงซับจากหนังใหม่", !c3.subdoc_open, js(c3));
  check("361.3 สลับกลับแทร็กแรก ตัวแก้ซับเปิดได้ ไม่ค้างโครงจาง", !!(await q(seReady)) && se.cur === 0, js(se));

  // ---------- 359.8 บันทึกการใช้งาน ----------
  await nav("ตั้งค่า");
  await sleep(500);
  await q("window.dispatchEvent(new CustomEvent('ms-settings-sec', { detail: 'log' })); return 1;");
  check(
    "359.8 หัวข้อบันทึกการใช้งานขึ้นตาราง",
    await waitFor("return document.querySelectorAll('[data-log-row]').length > 0;", 20000),
  );
  // บันทึกของวันนี้มีบรรทัดเพิ่มทุกครั้งที่หน้าจอส่งคำสั่ง (ตัวตรวจเองก็ทำให้เพิ่ม) กลับมาจึงอ่านใหม่ตามที่ออกแบบ · เลือกวันเก่าที่ไม่เปลี่ยนแล้วมาตรวจ
  // (รอบแรกตรวจกับวันนี้ แดง actlog_read 1 ครั้ง BUGS ข้อ 361.3)
  await q("document.querySelector('[data-logview] .dd, [data-logview] [aria-haspopup]')?.click(); return 1;");
  await sleep(400);
  const oldDay = await q(
    "const o = [...document.querySelectorAll('[role=option]')]; const pick = o[1]; pick?.click(); return pick?.textContent.trim() ?? null;",
  );
  await waitFor(
    "return document.querySelectorAll('[data-log-row]').length > 0 || !!document.querySelector('[data-logview] .small');",
    20000,
  );
  await sleep(500);
  check("359.8 เลือกวันเก่าได้", !!oldDay, String(oldDay));
  await q(
    "[...document.querySelectorAll('[data-logview] .seg button')].find((b) => b.textContent.trim().startsWith('กด'))?.click(); return 1;",
  );
  await q(
    `const el = document.querySelector('[data-logview] input'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, 'a'); el.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
  );
  await sleep(300);
  await q("window.dispatchEvent(new CustomEvent('ms-settings-sec', { detail: 'folders' })); return 1;");
  await sleep(500);
  await q(COUNT);
  // รอทีละเฟรมจนตารางโผล่ แล้วอ่านในเฟรมนั้น เดิมรอสองเฟรมตายตัว วันที่มีหมื่นกว่ารายการวาดไม่ทัน อ่านได้ค่าว่าง (BUGS ข้อ 1194)
  const lg = await q(`window.dispatchEvent(new CustomEvent('ms-settings-sec', { detail: 'log' }));
    for (let i = 0; i < 120 && !document.querySelector('[data-logview]'); i++) await new Promise((r) => requestAnimationFrame(r));
    return { skel: document.querySelectorAll('[data-logview] .skel').length, kind: document.querySelector('[data-logview] .seg button.on, [data-logview] .seg [aria-pressed=true]')?.textContent.trim() ?? '', q: document.querySelector('[data-logview] input')?.value ?? '' };`);
  await sleep(1500);
  const c5 = await counts();
  check("359.8 กลับมาหัวข้อเดิม ไม่ส่ง actlog_read อ่านไฟล์ของวันใหม่", !c5.actlog_read && (c5.actlog_days ?? 0) >= 1, js(c5));
  check("359.8 ชนิดที่กรองกับคำค้นยังอยู่ ไม่มีโครงจาง", lg.kind.startsWith("กด") && lg.q === "a" && lg.skel === 0, js(lg));
  // คืนค่าที่ตั้ง
  await q(
    `const el = document.querySelector('[data-logview] input'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); [...document.querySelectorAll('[data-logview] .seg button')].find((b) => b.textContent.trim() === 'ทั้งหมด')?.click(); return 1;`,
  );

  // ---------- 359.9 ชั้นวาง สลับภาพปกกับตาราง ----------
  // ตั้งโฟลเดอร์ไฟล์ทดสอบชั่วคราว (36 เรื่อง) แล้วรีโหลดหน้าให้หน้าจออ่านค่าตั้งใหม่ · คืนค่าเดิมทุกกรณี ค่าเดิมอยู่ใต้ settings ของ get_settings
  // (ตอนลองครั้งแรกอ่านผิดชั้น ได้ค่าว่าง คืนไม่ได้ ต้องคืนจากบันทึกการใช้งาน BUGS ข้อ 360.1)
  const inv = (cmd, args = {}) => c.evaluate(`window.__TAURI_INTERNALS__.invoke(${js(cmd)}, ${js(args)})`);
  const orig = (await inv("get_settings")).settings;
  const back = { folders: orig.folders, viewMode: orig.viewMode, coverSize: orig.coverSize };
  if (!Array.isArray(back.folders)) throw new Error("อ่านโฟลเดอร์เดิมไม่ได้ ไม่ลองต่อ กันคืนค่าไม่ได้");
  const T = "D:\\movie-shelf\\test-media\\สร้าง\\";
  try {
    await inv("set_settings", {
      patch: { folders: [T + "หนัง", T + "จับคู่\\หนัง", T + "เสียงซับ", T + "แก้ซับ"], viewMode: "grid", coverSize: "l" },
    });
    await q("location.reload(); return 1;").catch(() => null);
    await sleep(4000);
    c = await connect();
    await sleep(1500);
    await waitFor("return !!document.querySelector('[data-navbar]');", 30000);
    await nav("ชั้นวางหนัง");
    // ชั้นวางวาดเฉพาะแถวใกล้จอตั้งแต่ข้อ 715 จำนวนปกบนจอขึ้นกับขนาดหน้าต่าง ไม่ใช่จำนวนเรื่อง (แก้ข้อ 729.2)
    // รอปกขึ้นก่อน (รอบแรกกดเร็วไปหลังรีโหลด ชั้นวางยังไม่ขึ้น ตัวตรวจล้ม BUGS ข้อ 361.3)
    check(
      "359.9 ชั้นวางขึ้นหนังจากโฟลเดอร์ทดสอบ",
      await waitFor("return document.querySelectorAll('.shelfwrap .book').length >= 4;", 40000),
    );
    await sleep(800);
    const box = "document.querySelector('.shelfwrap')";
    const seen = `const w = ${box}, el = document.querySelector('[data-mid].sel, [data-mid][aria-selected=true]'); if (!w || !el) return { top: w?.scrollTop ?? null, sel: false }; const a = w.getBoundingClientRect(), r = el.getBoundingClientRect(); return { top: Math.round(w.scrollTop), sel: true, inView: r.bottom > a.top && r.top < a.bottom };`;
    await q(`const w = ${box}; w.scrollTop = (w.scrollHeight - w.clientHeight) * 0.7; return 1;`);
    await sleep(500);
    // กดด้วยเมาส์จริง ชั้นวางจำระดับของการ์ดตั้งแต่จังหวะกดลง (useKeepSel.ts) สั่ง .click() จากโค้ดไม่มีจังหวะนั้น (BUGS ข้อ 1194)
    await q(
      `const w = ${box}, a = w.getBoundingClientRect(); const bs = [...document.querySelectorAll('.book')].filter((e) => { const r = e.getBoundingClientRect(); return r.top > a.top + 20 && r.bottom < a.bottom - 20; }); bs[bs.length - 1]?.setAttribute('data-t-pick', ''); return 1;`,
    );
    await c.click("[data-t-pick]");
    await sleep(900);
    const g0 = await q(seen);
    await q(
      "[...document.querySelectorAll('.seg button')].find((b) => b.textContent.trim() === 'ตาราง')?.click(); return 1;",
    );
    await sleep(1500);
    const t0 = await q(seen);
    await q(
      "[...document.querySelectorAll('.seg button')].find((b) => b.textContent.trim() === 'ภาพปก')?.click(); return 1;",
    );
    await sleep(1500);
    const g1 = await q(seen);
    check("359.9 เลือกเรื่องที่เลื่อนลงไปแล้ว สลับเป็นตาราง เรื่องนั้นอยู่บนจอ", g0.inView && t0.inView && t0.top > 0, js({ g0, t0 }));
    check("359.9 สลับกลับภาพปก เรื่องที่เลือกอยู่บนจอ", g1.inView && g1.top > 0, js(g1));
  } finally {
    await inv("set_settings", { patch: back });
    await inv("scan_library").catch(() => null);
    await q("location.reload(); return 1;").catch(() => null);
    await sleep(4000);
    c = await connect();
    await sleep(1500);
  }

  // ---------- 359.1 359.2 หน้าเฟรม ----------
  const keep = await q("return { likes: window.__likeKeep?.size ?? null, scenes: window.__sceneKeep?.size ?? null };");
  console.log(`ℹ️ 359.1 359.2 หน้าเฟรมต้องมีหนังบนชั้นวาง ตัวตรวจนี้ยังไม่ตั้งชั้นวางชั่วคราว ลองด้วยมือ (ที่จำตอนนี้ ${js(keep)})`);
  console.log("ℹ️ 359.7 ภาพความถี่หน้าแก้ซับ กับ 359.9 ชั้นวางสลับภาพปกกับตาราง ลองด้วยมือ");
} finally {
  await q("delete window.__cmdCount; window.__subClear?.(); return 1;").catch(() => null);
}
const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass} จาก ${results.length} ข้อ`);
process.exit(pass === results.length ? 0 : 1);

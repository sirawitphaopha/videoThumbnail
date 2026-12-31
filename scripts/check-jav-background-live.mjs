// ลองหน้าต่างดึงข้อมูลแบบพับไว้เบื้องหลังในโปรแกรมจริง (BUGS ข้อ 1441.1) ไม่ถามเว็บ ไม่บันทึกอะไร
// ตัวดึงถูกแทนด้วยตัวปลอมในหน้าจอ คืนข้อมูลที่มีอยู่แล้วของเรื่องนั้นหลังหน่วงเวลา จบแล้วคืนตัวจริง
// ใช้ node scripts/check-jav-background-live.mjs · ตั้ง SHOT=โฟลเดอร์ เก็บภาพแถบกับกล่องถาม
import { writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect();
let bad = 0;
const check = (name, ok, got = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${typeof got === "string" ? got : JSON.stringify(got)}`);
};
const ev = (js) => c.evaluate(js);
const click = (sel) =>
  ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e?.click(); return !!e; })()`);
const until = async (js, ms = 8000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) if (await ev(js).catch(() => false)) return true;
  return false;
};
const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, " ") ?? ""`);
const esc = async () => {
  for (const type of ["keyDown", "keyUp"])
    await c.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(250);
};
const shot = async (name, sel, pad = 14) => {
  if (!process.env.SHOT) return;
  const b = await ev(
    `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`,
  );
  const { data } = await c.send("Page.captureScreenshot", {
    format: "png",
    clip: {
      x: Math.max(0, b[0] - pad),
      y: Math.max(0, b[1] - pad),
      width: b[2] + 2 * pad,
      height: b[3] + 2 * pad,
      scale: 1,
    },
  });
  writeFileSync(`${process.env.SHOT}/${name}.png`, Buffer.from(data, "base64"));
};
const FETCH = "[data-jav-open-batch]",
  DLG = ".jbatch-top",
  BAR = "[data-javjob]";
/** เปิดหน้าต่าง เลือก n เรื่องที่มีข้อมูลแล้ว แล้วกดดึง */
const begin = async (n) => {
  await click(FETCH);
  await until(`document.querySelectorAll("[data-jav-pick]").length > 5`);
  // หน้าต่างเตือนชื่อไฟล์ซ้อนขึ้นมาตอนเปิด ปิดก่อน ไม่งั้น Esc ไปปิดอันนั้น
  await sleep(500);
  if (await ev(`document.querySelectorAll(".dlg-back").length > 1`)) await esc();
  // ล้างที่เลือกไว้ แล้วติ๊กเฉพาะแถวบน ๆ
  if (await ev(`document.querySelector("[data-jav-allpick]").ariaChecked !== "false"`))
    await click("[data-jav-allpick]");
  await sleep(200);
  for (let i = 0; i < n; i++) await ev(`document.querySelectorAll("[data-jav-pick]")[${i}].click()`);
  await sleep(200);
  // หน้าต่างเรียกรายการปกตอนเปิด นับได้แปลว่าใช้ตัวปลอมจริง นับไม่ได้ห้ามกดดึง ไม่งั้นยิงเว็บจริง
  if (!(await ev("window.__fake.proof"))) throw new Error("หน้าต่างไม่ได้ใช้ตัวปลอม หยุดก่อนกดดึง");
  await ev(
    `[...document.querySelectorAll(".dlg .acts button")].find((b) => b.innerText.includes("ดึงข้อมูลเรื่องที่เลือก")).click()`,
  );
  return until(`!!document.querySelector("[data-jav-pause]")`);
};

await ev(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
await sleep(900);
// หน้าจออาจใช้ไฟล์เดียวกันคนละสำเนา (ไฟล์ที่เพิ่งแก้มีเลขต่อท้าย) ต้องทับทุกสำเนาที่หน้าโหลดไว้ (BUGS ข้อ 1441.9)
const urls = [];
c.on("Debugger.scriptParsed", (e) => /\/src\/lib\/api\/jav\.ts/.test(e.url) && urls.push(e.url));
await c.send("Debugger.enable");
await sleep(600);
await c.send("Debugger.disable");
await ev(`(async () => {
  const urls = ${JSON.stringify(urls)};
  const all = [...new Set((await Promise.all([...urls, "/src/lib/api/jav.ts"].map((u) => import(u)))).map((m) => m.javApi))];
  const f = (window.__fake = { undo: all.map((a) => [a, { ...a }]), asked: [], drops: [], now: 0, most: 0, proof: 0 });
  const metas = new Map((await all[0].list()).map((m) => [m.movieId, m]));
  for (const a of all) {
    const { coverList } = a;
    a.coverList = () => (f.proof++, coverList());
    a.fetchDrop = async (codes, covers, since) => (f.drops.push([codes, covers, since]), codes.length);
    a.coverPrepare = () => Promise.reject(new Error("ตัวปลอมไม่โหลดปก"));
    a.fetchOne = async (id, code) => {
      f.asked.push(code);
      f.most = Math.max(f.most, ++f.now);
      await new Promise((ok) => setTimeout(ok, 1200));
      f.now--;
      const m = metas.get(id);
      if (!m) throw new Error("ตัวปลอมไม่มีข้อมูลเรื่องนี้");
      return { ...m, coverUrl: "", actresses: [] };
    };
  }
})()`);
try {
  check("เริ่มดึง 6 เรื่อง", await begin(6));
  const ticks = () => ev(`document.querySelector("[data-jav-picked]").innerText`);
  const had = await ticks();
  await click("[data-jav-allpick]");
  await sleep(200);
  check(
    "ระหว่างดึง ช่องบนหัวตารางกดไม่ได้ ที่เลือกไว้ไม่หาย",
    (await ticks()) === had && (await ev(`document.querySelector("[data-jav-allpick]").ariaDisabled`)) === "true",
    had,
  );
  await esc();
  check(
    "กด Esc ตอนดึงอยู่ ถามก่อน",
    await until(`!!document.querySelector("[data-javask-away]")`),
    await text(".dlg-back.confirm h4"),
  );
  await shot("กล่องถาม", ".dlg-back.confirm .dlg");
  await esc();
  check(
    "Esc ในกล่องถาม กลับไปดู หน้าต่างยังอยู่",
    await ev(`!document.querySelector("[data-javask-away]") && !!document.querySelector("${DLG}")`),
  );
  await esc();
  await click("[data-javask-away]");
  check(
    "ทำต่อเบื้องหลัง หน้าต่างปิด แถบขึ้นบนหัวชั้น",
    await until(`!document.querySelector("${DLG}") && !!document.querySelector('[data-javjob="run"]')`),
    await text(BAR),
  );
  await shot("แถบกำลังดึง", BAR, 0);
  const place = await ev(
    `(() => { const b = document.querySelector("${BAR}").getBoundingClientRect(), s = document.querySelector('[data-pageslot="adult"] .shelfwrap').getBoundingClientRect(); return [Math.round(b.bottom), Math.round(s.top)]; })()`,
  );
  check("แถบกินที่ของตัวเอง ไม่ทับชั้น", place[0] <= place[1] + 1, place);
  await click(FETCH);
  check("กดดึงข้อมูลซ้ำ กลับไปหน้าต่างเดิม ไม่เริ่มงานซ้อน", await until(`!!document.querySelector("[data-jav-pause]")`));
  await esc();
  await click("[data-javask-away]");
  await until(
    `!!document.querySelector("[data-javjob-pause]") && window.__fake.asked.length >= 2 && window.__fake.now === 1`,
  );
  await click("[data-javjob-pause]");
  check(
    "หยุดชั่วคราวจากแถบ หยุดทันที ไม่รอเรื่องที่ดึงอยู่",
    await until(`!!document.querySelector('[data-javjob="pause"]')`, 300),
    await text(BAR),
  );
  await shot("แถบหยุดชั่วคราว", BAR, 0);
  const at = await ev("window.__fake.asked.length");
  await sleep(2600);
  check("หยุดแล้วไม่ถามเรื่องต่อไปเอง", (await ev("window.__fake.asked.length")) === at, at);
  await click("[data-javjob-resume]");
  await until(`window.__fake.asked.length >= ${at} + 2`);
  const seq = await ev("window.__fake.asked");
  check(
    "ดึงต่อ เริ่มที่เรื่องที่ค้างใหม่แล้วไปเรื่องถัดไป ไม่ไล่จากเรื่องแรก",
    seq[at] === seq[at - 1] && seq[at + 1] !== seq[at] && !seq.slice(at).includes(seq[0]),
    seq.length,
  );
  await click("[data-javjob-pause]");
  await until(`!!document.querySelector('[data-javjob="pause"]')`);
  const f = await ev(`({ asked: window.__fake.asked.length, most: window.__fake.most })`);
  check("ดึงทีละเรื่องเสมอ", f.most === 1, f);
  await click("[data-javjob-show]");
  check(
    "เปิดดู ปุ่มยืนยันนับเรื่องที่ได้",
    await until(`!!document.querySelector("[data-jav-confirm]")`),
    await text("[data-jav-confirm]"),
  );
  check(
    "ปุ่มในหน้าต่างบอกว่าดึงต่อที่เรื่องไหน",
    (await text("[data-jav-fetch]")).startsWith("ดึงต่อ เรื่องที่"),
    await text("[data-jav-fetch]"),
  );
  await shot("ปุ่มท้ายตอนหยุด", ".dlg .acts", 4);
  await esc();
  check("ปิดหน้าต่างตอนหยุดชั่วคราว พับไว้ ไม่ทิ้งเงียบ", await until(`!!document.querySelector('[data-javjob="pause"]')`));
  await click("[data-javjob-drop]");
  check(
    "ยกเลิกการดึง ถามก่อน",
    await until(`!!document.querySelector("[data-javdrop-go]")`),
    await text(".dlg-back.confirm h4"),
  );
  await shot("กล่องยกเลิก", ".dlg-back.confirm .dlg");
  await esc();
  check(
    "Esc ในกล่องยกเลิก ไม่ทิ้งอะไร",
    await ev(
      `!document.querySelector("[data-javdrop-go]") && !!document.querySelector('[data-javjob="pause"]') && !window.__fake.drops.length`,
    ),
  );
  await click("[data-javjob-drop]");
  await until(`!!document.querySelector("[data-javdrop-go]")`);
  await click("[data-javdrop-go]");
  check("ยกเลิกแล้วแถบหาย", await until(`!document.querySelector("${BAR}")`));
  await until("window.__fake.drops.length > 0");
  const [codes, covers, since] = await ev("window.__fake.drops[0] ?? [[], [], 0]");
  check(
    "สั่งลบเฉพาะเรื่องที่ดึงในรอบนี้ เรื่องที่มีปกอยู่แล้วไม่ลบปก",
    codes.length === new Set(seq.concat(await ev("window.__fake.asked"))).size &&
      covers.length < codes.length &&
      since > Date.now() - 120000,
    { เรื่อง: codes.length, ปก: covers.length },
  );
  check(
    "เปิดใหม่ได้หน้าต่างใหม่",
    (await click(FETCH)) && (await until(`document.querySelectorAll("[data-jav-pick]").length > 5`)),
  );
  await sleep(500);
  if (await ev(`document.querySelectorAll(".dlg-back").length > 1`)) await esc();
  await esc();
  check(
    "ไม่มีงานค้าง Esc ปิดเลย ไม่มีแถบ",
    await until(`!document.querySelector("${DLG}") && !document.querySelector("${BAR}")`),
  );
} finally {
  await ev(
    `(() => { const f = window.__fake; for (const [a, real] of f?.undo ?? []) Object.assign(a, real); delete window.__fake; })()`,
  );
}
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);

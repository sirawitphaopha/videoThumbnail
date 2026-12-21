// ตัวตรวจ 663.1: เลือกรูปใหม่แล้วยกเลิกหน้าครอป ต้องไม่เปลี่ยนรูปปกปัจจุบัน
// ใช้กับโปรแกรมโหมดพัฒนาที่เปิดอยู่ผ่าน CDP · node scripts/check-new-image-cancel.mjs
// ไม่เปิดหน้าต่างเลือกไฟล์จริง: แทนคำสั่ง plugin:dialog|open ด้วยที่อยู่รูปอีกรูปของหนังตัวอย่าง
import { connect, sleep } from "./lib/cdp-client.mjs";
import { sampleAdult } from "./lib/sample-adult.mjs";

const c = await connect();
let pass = 0,
  fail = 0;
const ok = (cond, name, detail = "") => {
  console.log(cond ? "✅" : "❌", name, detail);
  if (cond) pass++;
  else fail++;
};
const ev = (fn) => c.evaluate(`(${fn})()`);
const inv = async (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const closeAll = async () => {
  for (let i = 0; i < 4; i++) {
    await c.key("Escape");
    await sleep(120);
  }
};
const title = () => ev(() => document.querySelector(".dlg h4")?.innerText ?? "");
const sample = await sampleAdult(c);
try {
  await closeAll();
  await ev(() => {
    const b = [...document.querySelectorAll(".nav")].find((x) => x.innerText.includes("คลังหนังผู้ใหญ่"));
    if (b) b.click();
  });
  await sleep(500);
  await sample.show("DEMO");
  const mid = await ev(() => {
    const s = document.querySelector("[data-pageslot=adult]");
    const b = [...s.querySelectorAll(".book")].find((x) => x.dataset.movie === "DEMO 005");
    if (!b) return null;
    if (b.getAttribute("aria-pressed") !== "true") b.click();
    return b.getAttribute("data-mid");
  });
  if (!mid) throw new Error("ไม่พบหนังตัวอย่างบนชั้น");
  await sleep(700);
  // ตารางจับคู่อาจว่าง เปิดแถวของเรื่องนี้แบบเดียวกับที่ปุ่มครอปใหม่ทำ แล้วใช้รูปของอีกเรื่อง
  const before = (await inv("link_open_row", { id: mid })).rows.find((r) => r.id === mid);
  const current = before?.tall?.name || before?.wide?.name || "";
  const pick = sample.other;
  if (!current || !pick) throw new Error("ไม่พบรูปปัจจุบันหรือรูปสำหรับทดสอบ");
  await c.evaluate(`window.__pickImage = ${JSON.stringify(pick)}`);
  await ev(() => document.querySelector("[data-link-rechange]")?.click());
  await sleep(1300);
  const pickedTitle = await title();
  ok(
    !!pickedTitle &&
      (await ev(() => !!document.querySelector("[data-crop]"))) &&
      pickedTitle.includes(pick.split(/[\\/]/).pop()),
    "663 เปลี่ยนรูปแล้วเปิดหน้าครอปรูปที่เลือก",
    pickedTitle.slice(0, 100),
  );
  await ev(() => {
    const d = document.querySelector("[data-crop]")?.closest(".dlg");
    const b = [...d.querySelectorAll(".acts button")].find((x) => x.innerText.trim() === "ยกเลิก");
    if (b) b.click();
  });
  await sleep(700);
  const after = (await inv("link_state")).rows.find((r) => r.id === mid);
  const now = after?.tall?.name || after?.wide?.name || "";
  ok(now === current, "663.1 ยกเลิกหน้าครอปแล้วรูปปัจจุบันไม่เปลี่ยน", `${current} → ${now}`);
  await ev(() => document.querySelector("[data-link-recrop]")?.click());
  await sleep(1000);
  const recropTitle = await title();
  ok(
    recropTitle.includes(current) && !recropTitle.includes(pick.split(/[\\/]/).pop()),
    "663.1 ครอปใหม่ใช้รูปปัจจุบัน ไม่ใช่รูปที่ยกเลิก",
    recropTitle.slice(0, 100),
  );
  await closeAll();
} catch (e) {
  console.log("FAILED", String(e));
  fail++;
} finally {
  try {
    await closeAll();
  } catch {
    /* */
  }
  await c.evaluate("delete window.__pickImage").catch(() => {});
  await sample.restore();
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
  c.close();
  if (fail) process.exitCode = 1;
}

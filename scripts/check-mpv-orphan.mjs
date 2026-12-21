// ตัวตรวจในโปรแกรมจริงโหมดพัฒนา ภาพของ mpv ต้องไม่ค้างทับหน้าอื่น (BUGS ข้อ 175.81 "อีกละะะะะะ รอบสามมม ไหนบอกแก้เเล้ว")
// ① เปิดหนังเล่นแล้วแก้ไฟล์หน้าดูหนัง (โหมดพัฒนาสร้างหน้าใหม่) ② สลับไปหน้าชั้นวาง ③ แก้ไฟล์อีกรอบตอนอยู่หน้าชั้นวาง
// แก้ไฟล์ด้วยการเติมแล้วเอาคอมเมนต์ท้ายไฟล์ออก ไฟล์กลับเหมือนเดิมทุกไบต์ · ปิดเสียงระหว่างตรวจแล้วคืนความดัง
import { connect, sleep } from "./lib/cdp-client.mjs";
import { openClip } from "./lib/watch-clip.mjs";
import { readFileSync, writeFileSync } from "node:fs";
const F = "src/pages/watch/WatchPage.tsx";
let pass = 0,
  fail = 0;
const check = (n, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${n}${info ? `  · ${info}` : ""}`);
};
const c = await connect();
const inv = (cmd, a = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
const nav = (n) =>
  c.evaluate(
    `[...document.querySelectorAll('[data-navbar] button')].find(x=>x.querySelector('.navtxt')?.textContent.trim()===${JSON.stringify(n)})?.click()`,
  );
const touch = async () => {
  const s = readFileSync(F);
  writeFileSync(F, Buffer.concat([s, Buffer.from("\n// แตะ\n")]));
  await sleep(2500);
  writeFileSync(F, s);
  await sleep(2500);
};
const closeClip = await openClip(c);
const vol0 = (await inv("mpv_dev_props", { names: ["volume"] }))[0];
await inv("mpv_volume", { volume: 0 });
if ((await inv("mpv_state")).paused) await c.evaluate("document.querySelector('[data-watch] .wplay')?.click()");
await sleep(1200);
check("เปิดหนังทดสอบแล้วเห็นภาพ", (await inv("mpv_dev_props", { names: ["@visible"] }))[0] === "true");
await touch();
const a = await inv("mpv_dev_props", { names: ["@visible"] });
const onWatch = await c.evaluate("!!document.querySelector('[data-watch] .wframe')");
check(
  "แก้ไฟล์ตอนอยู่หน้าดูหนัง ภาพของ mpv ขึ้นเฉพาะตอนหน้าดูหนังยังเปิดหนังอยู่",
  a[0] !== "true" || onWatch,
  JSON.stringify({ a, onWatch }),
);
await nav("ชั้นวางหนัง");
await sleep(800);
const b = await inv("mpv_dev_props", { names: ["@visible"] });
check("สลับไปหน้าชั้นวาง ภาพของ mpv หาย", b[0] !== "true", JSON.stringify(b));
await touch();
const d = await inv("mpv_dev_props", { names: ["@visible"] });
check("แก้ไฟล์ตอนอยู่หน้าชั้นวาง ภาพของ mpv ไม่กลับมา", d[0] !== "true", JSON.stringify(d));
await inv("mpv_volume", { volume: Number(vol0) || 100 });
await nav("ดูหนัง");
await sleep(500);
await closeClip();
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);

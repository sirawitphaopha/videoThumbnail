// เมนูซ้ายกับค่าตั้งของระบบ encode ในโปรแกรมจริง (BUGS ข้อ 1065) · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) อ่านอย่างเดียว ไม่บันทึกค่า
import { readFileSync } from "node:fs";
import { connect } from "./lib/cdp-client.mjs";
const c = await connect();
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : "  · " + JSON.stringify(info)}`);
};
const off = [...readFileSync("src/lib/pageReady.ts", "utf8").matchAll(/^ {2}(\w+): false,/gm)].map((m) => m[1]);
const nav = await c.evaluate(`[...document.querySelectorAll("[data-navlist] .nav")].map((e) => e.dataset.nav)`);
check("เมนูไม่มีปุ่มของหน้าที่ยังไม่พร้อม", nav.length >= 18 && !nav.some((x) => off.includes(x)), nav);
const s = await c.evaluate(
  `window.__TAURI_INTERNALS__.invoke("get_settings").then((r) => ({ e: r.settings.encode, a: r.settings.anim, f: r.settings.folders.length, from: r.loadedFrom }))`,
);
check(
  "ค่าตั้งจริงมีช่องของระบบ encode ค่าอยู่ในช่วง ค่าเดิมเปิดได้จากไฟล์",
  s.from === "file" &&
    s.e.jobs >= 1 &&
    s.e.jobs <= 8 &&
    ["idle", "low", "normal"].includes(s.e.priority) &&
    typeof s.a.dir === "string",
  s,
);
await c.close?.();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);

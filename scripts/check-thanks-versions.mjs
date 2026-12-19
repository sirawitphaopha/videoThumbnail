#!/usr/bin/env node
// เลขรุ่นในหน้าขอบคุณ ชุดเทคโนโลยี และ README ตรงกับของที่ใช้จริงไหม (BUGS ข้อ 725.1)
// เคยอัปเดต Vite แล้วหน้าขอบคุณยังเขียนรุ่นเก่า · อ่านจาก package-lock.json Cargo.lock และ rustc ไม่เปิดโปรแกรม ไม่ออกเน็ต
// ใช้: node scripts/check-thanks-versions.mjs · อยู่ใน just deps แล้ว
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), read = (f) => readFileSync(join(root, f), "utf8");
const npm = JSON.parse(read("package-lock.json")).packages, cargo = read("src-tauri/Cargo.lock").replace(/\r/g, "");
const ofNpm = (n) => npm[`node_modules/${n}`]?.version, ofCrate = (n) => cargo.match(new RegExp(`name = "${n}"\nversion = "([^"]+)"`))?.[1];
/** Rust อยู่ไดรฟ์ D ยังไม่อยู่ในที่อยู่ค้นหาของทุกเชลล์ (dev.ps1) · เครื่องที่ไม่มี Rust ข้าม */
function ofRust() {
  for (const exe of ["D:/dev/cargo/bin/rustc.exe", "rustc"]) {
    if (exe.includes("/") && !existsSync(exe)) continue;
    try { return execFileSync(exe, ["--version"], { encoding: "utf8", env: { RUSTUP_HOME: "D:/dev/rustup", CARGO_HOME: "D:/dev/cargo", ...process.env } }).split(" ")[1]; } catch { /* ลองตัวถัดไป */ }
  }
  return undefined;
}

/** ชื่อบนการ์ด กับรุ่นที่ใช้จริง */
const real = {
  Vite: ofNpm("vite"), React: ofNpm("react"), TypeScript: ofNpm("typescript"), Lucide: ofNpm("lucide-react"),
  Tauri: ofCrate("tauri"), "image (Rust)": ofCrate("image"), kham: ofCrate("kham-core"), nlpo3: ofCrate("nlpo3"), Rust: ofRust(),
};
const cards = read("src/pages/settings/thanks/build.tsx"), stack = cards.slice(cards.indexOf("TECH_STACK")), readme = read("README.md");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let pass = 0;
const bad = [];
const check = (where, name, shown) => {
  if (shown === undefined) return;
  if (shown === real[name]) pass++; else bad.push(`${where} เขียน ${name} ${shown} ใช้จริง ${real[name]}`);
};
for (const name of Object.keys(real)) {
  if (!real[name]) { console.log(`⏭️ ${name} อ่านรุ่นที่ใช้จริงไม่ได้ ข้าม`); continue; }
  const card = cards.match(new RegExp(`name: "${esc(name)}",\\s*ver: "([^"]+)"`))?.[1];
  if (card) check("หน้าขอบคุณ", name, card); else bad.push(`หน้าขอบคุณไม่มีการ์ด ${name}`);
  check("ชุดเทคโนโลยี", name, stack.match(new RegExp(`\\b${esc(name)} (\\d+\\.\\d+\\.\\d+)`))?.[1]);
  check("README", name, readme.match(new RegExp(`^\\| ${esc(name)} \\| (\\d[^ |]*)`, "m"))?.[1]);
}
for (const b of bad) console.log(`❌ ${b}`);
console.log(`ผ่าน ${pass} ตก ${bad.length}`);
process.exit(bad.length ? 1 : 0);

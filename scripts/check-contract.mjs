#!/usr/bin/env node
// ตัวตรวจว่า Rust กับหน้าจอคุยตรงกัน (BUGS ข้อ 729.2 · รายงานประเมินตัวเทสข้อ 1) อ่านโค้ดอย่างเดียว ไม่ถึงสองวินาที อยู่ใน just check กับ just ui
//   ① คำสั่งที่หน้าจอเรียก ลงทะเบียนใน lib.rs แล้ว ② ช่องที่หน้าจอส่ง ตรงกับที่ Rust รับ
//   ③ ช่องที่หน้าจอรอ Rust ส่งมาจริง ไล่ลงไปถึงข้อมูลที่ซ้อนอยู่ข้างใน
// tsc เห็นแค่ฝั่งหน้าจอ clippy เห็นแค่ฝั่ง Rust เปลี่ยนชื่อช่องฝั่งเดียวแล้วทั้งคู่ยังผ่าน ไปพังตอนกดใช้
// node scripts/check-contract.mjs · ใส่ --all บอกช่องที่ Rust ส่งมาแต่หน้าจอไม่ได้ใช้ด้วย (ไม่ใช่บั๊ก)
import { readRust, unwrapRust } from "./lib/contract-rust.mjs";
import { readTs, sentKeys, tsFields } from "./lib/contract-ts.mjs";

const { commands, structs, dev, real } = readRust(),
  { calls, types } = readTs();
const bad = [],
  extra = new Set(),
  seen = new Set();
const n = { args: 0, blind: 0, fields: 0, back: 0 };

/** ชื่อซ้ำหลายไฟล์ ใช้ตัวในไฟล์เดียวกับคำสั่งก่อน ไม่มีและยังซ้ำอยู่ตัดสินไม่ได้ */
const pick = (name, file) => {
  const all = structs.get(name) ?? [];
  return all.find((x) => x.file === file) ?? (all.length === 1 ? all[0] : null);
};
function rustFields(st) {
  const out = [];
  for (const f of st.fields) {
    if (!f.flat) {
      out.push(f);
      continue;
    }
    // ก้อนที่เก็บช่องของรุ่นที่ใหม่กว่า ไม่มีชื่อช่องให้เทียบ (BUGS ข้อ 1112)
    if (/\bMap\s*</.test(f.type)) continue;
    const inner = pick(unwrapRust(f.type).name, st.file);
    if (!inner) return null;
    out.push(...(rustFields(inner) ?? []));
  }
  return out;
}
function compare(where, rustType, file, tsType) {
  const { name } = unwrapRust(rustType),
    st = name && pick(name, file),
    want = tsFields(tsType, types);
  const have = st && rustFields(st);
  if (!have || !want) return false;
  const key = `${name}|${tsType}`;
  if (seen.has(key)) return true;
  seen.add(key);
  const by = new Map(have.map((f) => [f.name, f]));
  for (const w of want) {
    n.fields++;
    const f = by.get(w.name);
    if (!f) {
      if (!w.optional) bad.push(`${where} หน้าจอรอช่อง ${w.name} แต่ Rust ${name} ไม่ได้ส่ง`);
      continue;
    }
    if (f.sometimes && !w.optional) bad.push(`${where} ช่อง ${w.name} Rust ${name} ไม่ส่งมาบางครั้ง หน้าจอต้องเขียนว่าอาจไม่มี`);
    compare(`${where} › ${w.name}`, f.type, st.file, w.type);
  }
  const names = new Set(want.map((w) => w.name));
  for (const f of have) if (!names.has(f.name)) extra.add(`${name}.${f.name}`);
  return true;
}

for (const c of calls) {
  const where = `${c.file} ${c.name}`,
    r = commands.get(c.name);
  if (!dev.has(c.name) || !r) {
    bad.push(`${where} ไม่มีคำสั่งนี้ในรายการของ commands.rs`);
    continue;
  }
  const sent = sentKeys(c.args);
  if (!sent) n.blind++;
  else {
    n.args++;
    const miss = r.params.filter((p) => !p.optional && !sent.includes(p.name)).map((p) => p.name),
      odd = sent.filter((k) => !r.params.some((p) => p.name === k));
    if (miss.length) bad.push(`${where} ไม่ได้ส่ง ${miss.join(" ")} ที่ Rust ต้องใช้`);
    if (odd.length) bad.push(`${where} ส่ง ${odd.join(" ")} แต่ Rust ไม่รับ`);
  }
  if (c.type && r.returns && compare(where, r.returns, r.file, c.type)) n.back++;
}
for (const c of real) if (!dev.has(c)) bad.push(`${c} มีในรายการของตัวติดตั้ง แต่ไม่มีในโหมดพัฒนา`);
for (const c of commands.keys()) if (!dev.has(c)) bad.push(`${c} เขียนเป็นคำสั่งแล้ว แต่ไม่ได้ลงทะเบียน`);

for (const b of bad) console.log(`❌ ${b}`);
if (process.argv.includes("--all")) for (const x of [...extra].sort()) console.log(`   Rust ส่งมา หน้าจอไม่ได้ใช้ ${x}`);
console.log(
  `${bad.length ? "❌" : "✅"} สัญญา Rust กับหน้าจอ เรียก ${new Set(calls.map((c) => c.name)).size} คำสั่งจากทะเบียน ${dev.size} · เทียบช่องที่ส่ง ${n.args} จุด ช่องที่รอ ${n.fields} ช่องจาก ${n.back} คำสั่ง · ไม่ตรง ${bad.length} · ส่งเป็นตัวแปรอ่านไม่ได้ ${n.blind} จุด`,
);
process.exit(bad.length ? 1 : 0);

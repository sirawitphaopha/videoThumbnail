// ตัดลำตัวหุ่นลองเสื้อจากรูปร่างที่ส่งออกจาก MakeHuman (BUGS ข้อ 944.10)
// ใช้: node scripts/make-dress-form.mjs <ไฟล์ obj จาก MakeHuman> <result.json> <โฟลเดอร์ปลายทาง> [full]
// แบบลำตัว เก็บผิวจากสะโพกถึงคอ ตัดแขนที่หัวไหล่ด้วยระนาบตั้ง · แบบ full หุ่นโชว์เต็มตัว ตัดเฉพาะหัวที่กลางคอ (พี่กัน "ขอขากับมือด้วยสิ แต่ไม่ต้องมีหัว")
// แล้วเลือกชิ้นที่อยู่กลางแกนตัว
// ได้ dress-form.obj มีแต่จุดกับหน้า ไม่มีภาพผิว ไม่มีวัสดุ กับ dress-form.json บอกระดับที่ตัดและสัดส่วนที่วัดได้
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [src, resFile, outDir, mode = "torso"] = process.argv.slice(2);
const full = mode === "full";
if (!src || !resFile || !outDir) {
  console.error("ใช้: node scripts/make-dress-form.mjs <obj> <result.json> <โฟลเดอร์ปลายทาง>");
  process.exit(1);
}
const got = JSON.parse(readFileSync(resFile, "utf8"))[0]?.got;
const H = got?.height ?? 158;
/** ระดับตัด เป็นสัดส่วนของส่วนสูง · ล่างใต้สะโพกเล็กน้อย บนกลางคอ · ไหล่ตัดที่ระยะจากแกนกลาง */
const CUT = { bottom: 0.475 * H, top: 0.862 * H, shoulderFrom: 0.7 * H, shoulderX: 0.106 * H };

const verts = [];
const faces = [];
let group = "";
for (const line of readFileSync(src, "utf8").split(/\r?\n/)) {
  if (line.startsWith("v ")) {
    const [, x, y, z] = line.split(/\s+/).map(Number);
    verts.push([x, y, z]);
  } else if (line.startsWith("g ")) group = line.slice(2).trim();
  else if (line.startsWith("f ") && group === "base.obj") {
    faces.push(
      line
        .slice(2)
        .trim()
        .split(/\s+/)
        .map((t) => Number(t.split("/")[0]) - 1),
    );
  }
}

const inside = (i) => {
  const v = verts[i];
  if (!v) return false;
  const [x, y] = v;
  if (y > CUT.top) return false;
  if (full) return true;
  if (y < CUT.bottom) return false;
  return !(y > CUT.shoulderFrom && Math.abs(x) > CUT.shoulderX);
};
const kept = faces.filter((f) => f.every(inside));

// ลำตัวคือชิ้นที่อยู่กลางแกนตัว มือที่ห้อยอยู่ช่วงสูงเดียวกันมีหน้ามากกว่าลำตัว เลือกตามขนาดแล้วได้มือ ทิ้งไป
const parent = new Map();
const find = (a) => {
  let r = a;
  while (parent.get(r) !== r) r = parent.get(r);
  parent.set(a, r);
  return r;
};
for (const f of kept) for (const i of f) if (!parent.has(i)) parent.set(i, i);
for (const f of kept) for (let k = 1; k < f.length; k++) parent.set(find(f[k]), find(f[0]));
const size = new Map();
const sumX = new Map();
for (const f of kept) {
  const r0 = find(f[0]);
  size.set(r0, (size.get(r0) ?? 0) + 1);
  sumX.set(r0, (sumX.get(r0) ?? 0) + (verts[f[0]]?.[0] ?? 0));
}
const offAxis = (r0) => Math.abs((sumX.get(r0) ?? 0) / (size.get(r0) ?? 1));
const main = [...size.keys()].sort((a, b) => offAxis(a) - offAxis(b))[0];
const torso = kept.filter((f) => find(f[0]) === main);

const index = new Map();
const outV = [];
const outF = torso.map((f) =>
  f.map((i) => {
    if (!index.has(i)) {
      index.set(i, outV.length + 1);
      outV.push(verts[i]);
    }
    return index.get(i);
  }),
);
const r = (n) => Math.round(n * 1000) / 1000;
mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, "dress-form.obj"),
  [
    "# หุ่นลองเสื้อของหน้าแดชบอร์ดนักแสดง ตัดจากรูปร่าง MakeHuman 1.3.0 (CC0) ด้วย scripts/make-dress-form.mjs",
    ...outV.map(([x, y, z]) => `v ${r(x)} ${r(y)} ${r(z)}`),
    ...outF.map((f) => `f ${f.join(" ")}`),
    "",
  ].join("\n"),
);
writeFileSync(join(outDir, "dress-form.json"), JSON.stringify({ got, cut: CUT, mode }, null, 1));
console.log(`ลำตัว ${outV.length} จุด ${outF.length} หน้า จากหน้าทั้งหมด ${faces.length} ชิ้นที่ตัดทิ้ง ${size.size - 1}`);

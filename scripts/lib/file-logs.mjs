// เส้นทางของทุกไฟล์ แต่ละ commit ทำอะไรกับไฟล์ไหน เพิ่มลบกี่บรรทัด ตามรอยไฟล์ที่ย้ายหรือเปลี่ยนชื่อ (BUGS ข้อ 1225.7 · docs/wiki/กล่องรายละเอียดไฟล์.md)
// tree-stats.mjs เรียก · อ่านประวัติทั้งหมดใช้หลายวินาที จึงเก็บผลไว้ รอบหน้าอ่านเฉพาะ commit ใหม่ ประวัติโดนเขียนใหม่ค่อยเริ่มนับใหม่ทั้งหมด
import { isCode } from "./name-words.mjs";

/** เปลี่ยนน้อยกว่านี้ไม่ต้องอ่านเนื้อไฟล์เทียบคำ */
const SMALL = 12;
/** อ่านเนื้อไฟล์จาก git ทีละกี่คู่ ไม่ให้แรมบวม */
const BATCH = 600;

/** a/{b => c}/d กับ a => b เหลือชื่อใหม่ */
const newName = (s) =>
  s
    .replace(/\{(.*?) => (.*?)\}/g, "$2")
    .replace(/^.* => /, "")
    .replace(/\/\//g, "/");

/** ผลของ git log เป็น commit ละก้อน [{ kind, from, p, a, b, add, del }] a b คือรหัสเนื้อไฟล์ก่อนและหลัง */
function readLog(git, range) {
  const out = git(
    "log",
    "--first-parent",
    "--diff-merges=first-parent",
    "--reverse",
    "-M",
    "--raw",
    "--no-abbrev",
    "--numstat",
    "--format=format:@",
    range,
  );
  const commits = [];
  for (const l of out.split("\n")) {
    if (l === "@") commits.push(new Map());
    else if (l[0] === ":") {
      const [head, was, now = was] = l.split("\t"),
        [, , a, b, kind] = head.split(" ");
      commits.at(-1).set(now, { kind: kind[0], from: was, p: now, a, b, add: 0, del: 0 });
    } else if (l) {
      const [add, del, name] = l.split("\t"),
        r = commits.at(-1).get(newName(name));
      if (r) Object.assign(r, { add: Number(add) || 0, del: Number(del) || 0 });
    }
  }
  return commits.map((c) => [...c.values()]);
}

const bagOf = (text = "") => {
  const bag = new Map();
  for (const w of text.match(/[\p{L}\p{M}\p{N}_]+/gu) ?? []) bag.set(w, (bag.get(w) ?? 0) + 1);
  return bag;
};
/** สองเนื้อไฟล์มีคำต่างกันกี่คำ ไม่สนลำดับกับการขึ้นบรรทัด */
function wordsChanged(a, b) {
  let n = 0;
  for (const w of new Set([...a.keys(), ...b.keys()])) n += Math.abs((a.get(w) ?? 0) - (b.get(w) ?? 0));
  return n;
}

/** แถวที่แค่ขึ้นบรรทัดใหม่ คำในไฟล์แทบเหมือนเดิม */
function tidyRows(rows, readBlobs) {
  const big = rows.filter((r) => /[MRT]/.test(r.kind) && isCode(r.p) && r.add + r.del >= SMALL),
    tidy = new Set();
  for (let i = 0; i < big.length; i += BATCH) {
    const part = big.slice(i, i + BATCH),
      text = readBlobs([...new Set(part.flatMap((r) => [r.a, r.b]))]);
    for (const r of part)
      if (wordsChanged(bagOf(text.get(r.a)), bagOf(text.get(r.b))) < (r.add + r.del) / 5) tidy.add(r);
  }
  return tidy;
}

/** born เกิด move ย้ายที่ tidy จัดบรรทัด split แบ่งออกไป grow เขียนเพิ่ม edit แก้ */
function labelOf({ kind, add, del }, tidy) {
  if (kind === "R") return "move";
  if (tidy) return "tidy";
  if (del >= 40 && add < del / 3) return "split";
  return add > del * 1.5 ? "grow" : "edit";
}

/** hashes รหัสของทุก commit จากเก่าไปใหม่ · keep ไฟล์ที่อยู่ในผัง · saved ผลรอบก่อน
    คืน { n, head, logs } logs คือ ที่อยู่ปัจจุบัน → [[ลำดับ commit, ป้าย, เพิ่ม, ลบ], …] */
export function fileLogs({ git, readBlobs, hashes, keep, saved }) {
  const go = saved?.n > 0 && hashes[saved.n - 1] === saved.head ? saved : { n: 0, head: "", logs: {} };
  if (go.n === hashes.length) return go;
  const commits = readLog(git, go.n ? `${go.head}..HEAD` : "HEAD"),
    tidy = tidyRows(commits.flat(), readBlobs),
    logs = new Map(Object.entries(go.logs));
  commits.forEach((rows, k) => {
    const i = go.n + k,
      before = new Map(rows.map((r) => [r, logs.get(r.from)]));
    for (const r of rows) if (r.kind === "R" || r.kind === "D") logs.delete(r.from);
    for (const r of rows) {
      if (r.kind === "D" || !keep(r.p)) continue;
      const old = r.kind === "A" ? null : before.get(r);
      logs.set(r.p, [...(old ?? []), [i, old ? labelOf(r, tidy.has(r)) : "born", r.add, r.del]]);
    }
  });
  return { n: hashes.length, head: hashes.at(-1), logs: Object.fromEntries(logs) };
}

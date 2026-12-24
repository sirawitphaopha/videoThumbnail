// ข้อมูลของหน้าผังไฟล์ ไฟล์ทุกไฟล์ที่เคยมี เกิดวันไหน แก้กี่ครั้ง แต่ละวันยาวกี่บรรทัด (BUGS ข้อ 1181 · docs/wiki/ผังไฟล์.md)
// line-stats.mjs เรียกหลังนับเสร็จ เขียนลง src/generated/fileTree.json แยกจากไฟล์ของกราฟ เพราะหน้าผังไฟล์เพิ่งโหลดตอนเปิด
// ภาพรายงานไม่อยู่ในผัง พี่กันสั่งไม่เอา · วันเกิดของไฟล์ที่ย้ายหรือเปลี่ยนชื่อตามไปถึงชื่อแรก · ไฟล์ที่แบ่งออกมาใช้วันที่แบ่ง
import { existsSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { roleOf } from "./file-class.mjs";
import { describe, folderNote } from "./file-desc.mjs";

const inTree = (p) => {
  const r = roleOf(p);
  return r != null && r !== "shot";
};

/** ไล่ประวัติจากเก่าไปใหม่ คืน ชื่อปัจจุบัน → { born, last, edits } ลำดับ commit ตรงกับ points ของกราฟ */
function history(git) {
  const at = new Map();
  let i = -1;
  const rows = git(
    "log",
    "--first-parent",
    "--diff-merges=first-parent",
    "--reverse",
    "-M",
    "--name-status",
    "--format=format:@",
    "HEAD",
  );
  for (const row of rows.split("\n")) {
    if (row === "@") {
      i++;
      continue;
    }
    const [kind, a, b] = row.split("\t");
    if (!a) continue;
    if (kind === "D") at.delete(a);
    else if (kind[0] === "R") {
      const was = at.get(a) ?? { born: i, edits: 0 };
      at.delete(a);
      at.set(b, { born: was.born, last: i, edits: was.edits + (kind === "R100" ? 0 : 1) });
    } else {
      const was = kind === "A" ? null : at.get(a);
      at.set(b ?? a, { born: was?.born ?? i, last: i, edits: (was?.edits ?? 0) + 1 });
    }
  }
  return at;
}

/** commit สุดท้ายของแต่ละวัน [วันที่, รหัส] */
function lastOfDays(points, hashes) {
  const day = new Map();
  points.forEach((p, i) => day.set(p.d.slice(0, 10), hashes[i]));
  return [...day];
}

const PICTURE = /\.(png|jpe?g|webp|gif|ico|icns)$/i;
/** จำนวนบรรทัดของเนื้อไฟล์ ใช้กับไฟล์ที่กราฟไม่นับบรรทัด เช่น package.json */
const countLines = (t) => (t ? t.split("\n").length - (t.endsWith("\n") ? 1 : 0) : 0);

/** จำนวนบรรทัดของทุกไฟล์ ณ commit หนึ่ง · รูปเป็น 0 */
function linesAt(h, git, linesOf, readBlobs) {
  const out = {},
    rest = [];
  for (const ent of git("ls-tree", "-r", "-z", h).split("\0")) {
    const tab = ent.indexOf("\t"),
      p = ent.slice(tab + 1);
    if (tab < 0 || !inTree(p)) continue;
    const [, type, hash] = ent.slice(0, tab).split(" ");
    if (type !== "blob") continue;
    out[p] = linesOf(p, hash);
    if (!out[p] && !PICTURE.test(p)) rest.push([p, hash]);
  }
  const texts = readBlobs([...new Set(rest.map((x) => x[1]))]);
  for (const [p, hash] of rest) out[p] = countLines(texts.get(hash));
  return out;
}

/** git ตัวเรียก git · points ของกราฟ · hashes รหัสเต็มของแต่ละจุด · linesOf(ที่อยู่, รหัสเนื้อไฟล์) · readBlobs อ่านเนื้อไฟล์จาก git · disk ผลนับของไฟล์ในเครื่อง · days ผลรายวันที่เก็บไว้ */
export function treeStats({ root, git, points, hashes, linesOf, readBlobs, disk, days, texts }) {
  const past = history(git),
    dayList = lastOfDays(points, hashes),
    keep = {};
  // ไฟล์ → [ลำดับวัน, บรรทัด, …] เก็บเฉพาะวันที่เปลี่ยน −1 คือวันที่ไฟล์หายไป
  const runs = new Map();
  let prev = {};
  const step = (k, cur) => {
    for (const p in cur) if (cur[p] !== prev[p]) (runs.get(p) ?? runs.set(p, []).get(p)).push(k, cur[p]);
    for (const p in prev) if (!(p in cur)) runs.get(p).push(k, -1);
    prev = cur;
  };
  dayList.forEach(([d, h], k) => {
    const lines = days[h] ?? linesAt(h, git, linesOf, readBlobs);
    keep[h] = lines;
    step(k, lines);
    dayList[k] = d;
  });
  // ตอนนี้ในเครื่อง รวมงานที่ยังไม่ commit
  const now = {},
    about = {},
    seen = {};
  for (const [p, counted] of Object.entries(disk)) {
    if (!inTree(p) || !existsSync(join(root, p))) continue;
    const { mtimeMs, size } = statSync(join(root, p));
    const old = texts[p];
    if (old?.[0] === mtimeMs && old[1] === size) seen[p] = old;
    else {
      const t = PICTURE.test(p) ? "" : readFileSync(join(root, p), "utf8");
      seen[p] = [mtimeMs, size, ...describe(p, t), countLines(t.replace(/\r\n/g, "\n"))];
    }
    about[p] = [size, seen[p][2], seen[p][3]];
    now[p] = counted || seen[p][4];
  }
  step(dayList.length, now);
  const roles = [],
    roleId = (r) => (roles.includes(r) ? roles.indexOf(r) : roles.push(r) - 1);
  const files = [...runs].map(([p, run]) => {
    const h = past.get(p),
      a = about[p];
    // ไฟล์ที่ไม่อยู่แล้วเก็บแค่ชื่อ หน้าที่ กับช่วงที่มีอยู่ ไว้ให้แถบเวลา
    if (!a) return [p, roleId(roleOf(p)), run];
    return [p, roleId(roleOf(p)), run, a[0], a[1], a[2], h ? h.born : -1, h ? h.last : -1, h?.edits ?? 0];
  });
  const folders = {};
  for (const p of Object.keys(about))
    for (let cut = p.lastIndexOf("/"); cut > 0; cut = p.lastIndexOf("/", cut - 1)) {
      const dir = p.slice(0, cut);
      folders[dir] ??= folderNote(dir, (x) => about[x]?.[1]);
    }
  return { tree: { days: dayList, roles, files, folders }, days: keep, texts: seen };
}

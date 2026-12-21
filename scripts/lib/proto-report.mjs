// รายงานความคืบหน้าการดึงคลังทดสอบ (BUGS ข้อ 931.8 · แผน docs/PLAN-2026-12-21-ดึงคลัง-916-เรื่อง.md)
// อ่านจากไฟล์วิธีดึงของทุกเว็บกับ ชุด.jsonl แล้วเขียน รายงาน.md ใหม่ทั้งไฟล์ · เรียกทุกเรื่องที่ดึงเสร็จ ตัวเลขจึงเป็นของจริงเสมอ
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const lines = (f) =>
  existsSync(f)
    ? readFileSync(f, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];
const thai = (iso) => new Date(iso).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", hour12: false });

/** จดสรุปของชุดหนึ่งลง ชุด.jsonl */
export function noteBatch(dir, batch) {
  appendFileSync(join(dir, "ชุด.jsonl"), JSON.stringify(batch) + "\n");
}

/** เขียนรายงานใหม่จากไฟล์ทั้งหมด · total คือจำนวนเรื่องทั้งรายการ sites คือรายชื่อเว็บที่ดึง */
export function writeReport(dir, { total, sites }) {
  const L = ["# รายงานความคืบหน้า ดึงคลังทดสอบ", "", `> BUGS ข้อ 931.8 · อัปเดต ${thai(new Date().toISOString())}`, ""];
  L.push(
    "## แต่ละเว็บ",
    "",
    "| เว็บ | ได้ | ไม่ได้ | ข้าม ไม่ใช่หนังของเว็บนี้ | ยังไม่ดึง | เวลาเฉลี่ยต่อเรื่อง (วินาที) | เรื่องล่าสุด |",
    "|---|---|---|---|---|---|---|",
  );
  const fails = [],
    multi = [];
  // ทุกเว็บที่มีไฟล์วิธีดึงอยู่ ไม่ใช่แค่เว็บที่สคริปต์รอบนี้ดึง สคริปต์ JavLibrary เขียนรายงานแล้วเว็บอื่นจะได้ไม่หายจากรายงาน
  const dirHow = join(dir, "วิธีดึง");
  const all = existsSync(dirHow)
    ? readdirSync(dirHow)
        .filter((f) => f.endsWith(".jsonl"))
        .map((f) => f.slice(0, -6))
    : [];
  const order = [...sites, ...all.filter((s) => !sites.includes(s))];
  for (const site of order) {
    const how = lines(join(dir, "วิธีดึง", `${site}.jsonl`));
    const ok = how.filter((h) => h.ok),
      skip = how.filter((h) => h.skipped),
      bad = how.filter((h) => !h.ok && !h.skipped);
    // เวลาเฉลี่ยนับเฉพาะเรื่องที่ยิงจริง เรื่องที่ข้ามไม่นับ
    const ms = how
      .filter((h) => !h.skipped)
      .map((h) => h.ms)
      .filter(Number.isFinite);
    // เรื่องที่ดึงล่าสุดของเว็บนี้ เห็นเลขขยับทีละเรื่อง (พี่กันสั่ง 21 ธ.ค. 2569 BUGS ข้อ 934)
    const tail = how.filter((h) => !h.skipped).at(-1);
    const last = tail ? `${tail.code} ${thai(tail.at).slice(-8)}` : "-";
    const avg = ms.length ? (ms.reduce((a, b) => a + b, 0) / ms.length / 1000).toFixed(1) : "-";
    L.push(
      `| ${site} | ${ok.length} | ${bad.length} | ${skip.length} | ${total - ok.length - bad.length - skip.length} | ${avg} | ${last} |`,
    );
    // หน้าค้นหาเจอหลายผลรหัสเดียวกัน (มักเป็นแผ่น DVD กับบลูเรย์) จดว่าเลือกผลไหน (พี่กันสั่ง 21 ธ.ค. 2569 BUGS ข้อ 934)
    for (const h of how)
      for (const st of h.tried ?? [])
        if (st.hits?.length > 1)
          multi.push(`- ${h.code} ${site} เจอ ${st.hits.length} ผล เลือก ${st.hits[0]} · ทั้งหมด ${st.hits.join(" ")}`);
    for (const b of bad) fails.push(`- ${b.code} ${site} ${b.error ?? ""}`);
  }
  const batches = lines(join(dir, "ชุด.jsonl"));
  if (batches.length) {
    L.push("", "## แต่ละชุด", "", "| ชุด | เรื่อง | ดึงเสร็จ | ใช้เวลา (วินาที) | ได้ต่อเว็บ |", "|---|---|---|---|---|");
    for (const b of batches)
      L.push(
        `| ${b.no} | ${b.codes.length} | ${thai(b.end)} | ${Math.round(b.ms / 1000)} | ${Object.entries(b.got)
          .map(([s, n]) => `${s} ${n}`)
          .join(" · ")} |`,
      );
  }
  if (multi.length) L.push("", `## หน้าค้นหาเจอหลายผล (${multi.length})`, "", ...multi);
  if (fails.length) L.push("", `## เรื่องที่ไม่ได้ (${fails.length})`, "", ...fails);
  writeFileSync(join(dir, "รายงาน.md"), L.join("\n") + "\n");
  writeFileSync(join(dir, "รายงาน.html"), toHtml(L));
}

/** หน้าเว็บของรายงาน โหลดตัวเองใหม่ทุก 2 วินาที เปิดค้างไว้แล้วเห็นเลขขึ้นทีละเรื่อง (BUGS ข้อ 934) */
export function toHtml(lines) {
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const out = [];
  let inTable = false;
  for (const raw of lines) {
    const t = raw.trim();
    if (t.startsWith("|")) {
      if (/^\|[-|\s]+\|$/.test(t)) continue;
      const cells = t
        .slice(1, -1)
        .split("|")
        .map((c) => esc(c.trim()));
      const tag = inTable ? "td" : "th";
      if (!inTable) out.push("<table>");
      inTable = true;
      out.push(`<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`);
      continue;
    }
    if (inTable) out.push("</table>");
    inTable = false;
    if (t.startsWith("## ")) out.push(`<h2>${esc(t.slice(3))}</h2>`);
    else if (t.startsWith("# ")) out.push(`<h1>${esc(t.slice(2))}</h1>`);
    else if (t.startsWith("> ")) out.push(`<p class="note">${esc(t.slice(2))}</p>`);
    else if (t.startsWith("- ")) out.push(`<p>${esc(t.slice(2))}</p>`);
  }
  if (inTable) out.push("</table>");
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="2"><title>รายงานดึงคลัง</title>
<style>body{font-family:Sarabun,Tahoma,sans-serif;background:#fdf6e3;margin:24px}table{border-collapse:collapse;margin:8px 0 20px}th,td{border:1px solid #e0d6bd;padding:6px 12px;text-align:right}th{background:#efe6d0}td:first-child,th:first-child{text-align:left}.note{color:#777}</style>
${out.join("\n")}
`;
}

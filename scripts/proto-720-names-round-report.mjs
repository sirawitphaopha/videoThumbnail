// รายงานสดของรอบค้นซ้ำ minnano-av อ่านผลดิบทุก 5 วินาที แถวของรอบนี้ขึ้นบนสุด ใหม่สุดก่อน (BUGS ข้อ 973 พี่กัน "htmll มันอันเก่านี่นา")
// ใช้คู่กับ proto-720-names-v4.mjs ที่รันอยู่ ไม่ต้องหยุดงานดึง · ออกเองเมื่อผลดิบไม่ขยับ 10 นาที
// node scripts/proto-720-names-round-report.mjs <โฟลเดอร์ทั้งคลัง> <เวลาเริ่มรอบ ISO> <จำนวนคนที่รอบนี้จะค้น>
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { toHtml } from "./lib/proto-report.mjs";

const [dir, since, plannedArg] = process.argv.slice(2);
const out = join(dir, "ตัวแปลง", "v4");
const RAW = join(out, "minnano.jsonl");
const planned = Number(plannedArg);
const hhmm = (d) => new Date(d).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
let lastSize = -1,
  quietSince = Date.now();
for (;;) {
  const size = statSync(RAW).size;
  if (size !== lastSize) {
    lastSize = size;
    quietSince = Date.now();
    const byKey = new Map(
      readFileSync(RAW, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l))
        .map((r) => [r.key, r]),
    );
    const round = [...byKey.values()].filter((r) => r.at >= since).sort((a, b) => b.at.localeCompare(a.at));
    const got = round.filter((r) => r.result?.profile);
    const secs = round.map((r) => r.secs).filter(Boolean);
    const avg = secs.length ? secs.reduce((a, b) => a + b, 0) / secs.length : 0;
    const left = Math.max(0, planned - round.length);
    const L = [
      "# รอบค้นซ้ำ minnano-av คืนนี้ (ตัวแปลงรุ่น 4)",
      "",
      `> BUGS ข้อ 973 · อัปเดต ${hhmm(Date.now())} · รอบเริ่ม ${hhmm(since)} · รีเฟรชเองทุก 2 วินาที`,
      "",
      `- ค้นแล้ว ${round.length} จาก ${planned} คน · เหลือ ${left} คน`,
      `- ได้ประวัติ ${got.length} · ยังไม่ได้ ${round.length - got.length}`,
      `- เฉลี่ย ${avg.toFixed(1)} วินาทีต่อคน · คาดว่าเสร็จราว ${hhmm(Date.now() + left * Math.max(avg, 15) * 1000)}`,
      "",
      "| ลำดับ | เวลา | ค้นด้วย | รหัสหนังในคลัง | ได้ | เลข DMM | วินาที |",
      "|---|---|---|---|---|---|---|",
      ...round.map(
        (r, i) =>
          `| ${round.length - i} | ${hhmm(r.at)} | ${r.want} | ${(r.codes ?? []).join(" ") || "-"} | ${r.result?.profile?.kanji ?? r.result?.kind ?? "-"} | ${r.dmmMatch === true ? "ตรง" : r.dmmMatch === false ? "ไม่ตรง" : "-"}${r.pickedBy ? ` (${r.pickedBy})` : ""} | ${r.secs} |`,
      ),
    ];
    writeFileSync(join(out, "รายงาน-ดึง-รอบนี้.md"), L.join("\n") + "\n");
    writeFileSync(join(out, "รายงาน-ดึง-รอบนี้.html"), toHtml(L));
  }
  if (Date.now() - quietSince > 10 * 60 * 1000) break;
  await new Promise((r) => setTimeout(r, 5000));
}

/* ตัวอ่านข้อความทั้งไฟล์ของแบบ notepad จับรหัสบรรทัดเดิม อ่านเวลา หาปัญหา เวลาของบรรทัดที่เคอร์เซอร์อยู่ ไม่มีหน้าจอ (แผนหน้าแก้ซับ ขั้น 8 · BUGS ข้อ 109) (แบ่งไฟล์ BUGS ข้อ 1294) */
import { getSubPrefs } from "../../lib/subPrefs";
import { type SubDoc, type SubEvent } from "../../lib/api";
import { parseTime, plain } from "../../lib/subText";
import { cpsMax } from "./SubGrid";

const key = (e: SubEvent) =>
  JSON.stringify([
    e.comment,
    e.layer,
    e.start,
    e.end,
    e.style,
    e.actor,
    e.marginL,
    e.marginR,
    e.marginV,
    e.effect,
    e.text,
    e.ident,
    e.suffix,
  ]);
/** รหัสบรรทัดเดิม ① บรรทัดที่ทุกช่องไม่เปลี่ยน ไล่ตามลำดับ มองข้างหน้าไม่เกิน 60 บรรทัด
    ② ช่วงระหว่างบรรทัดที่ตรงกันสองบรรทัด ถ้าจำนวนบรรทัดที่ไม่ตรงทั้งสองฝั่งเท่ากัน ถือว่าเป็นบรรทัดเดิมที่ถูกแก้ จับคู่ตามลำดับ
       ตารางจึงยังจำว่าบรรทัดนั้นแก้แล้ว และแสดงต้นฉบับได้ · จำนวนไม่เท่ากัน (เพิ่มหรือลบบรรทัด) บรรทัดในช่วงนั้นได้รหัสใหม่ */
export function keepIds(base: SubDoc, parsed: SubDoc): SubDoc {
  let n = 0;
  for (const e of base.events) n = Math.max(n, e.id);
  for (const s of base.styles) n = Math.max(n, s.id);
  for (const e of parsed.events) n = Math.max(n, e.id);
  for (const s of parsed.styles) n = Math.max(n, s.id);
  const to: (number | null)[] = parsed.events.map(() => null);
  let j = 0;
  parsed.events.forEach((e, i) => {
    const k = key(e);
    for (let s = j; s < Math.min(base.events.length, j + 60); s++)
      if (key(base.events[s]) === k) {
        to[i] = s;
        j = s + 1;
        return;
      }
  });
  // ช่วงที่ไม่ตรง ระหว่างคู่ที่ตรงกัน (รวมหัวกับท้าย)
  let pi = -1,
    bi = -1;
  for (let i = 0; i <= parsed.events.length; i++) {
    if (i < parsed.events.length && to[i] == null) continue;
    const bNext = i < parsed.events.length ? (to[i] as number) : base.events.length;
    if (i - pi - 1 > 0 && i - pi - 1 === bNext - bi - 1) for (let k = 1; k < i - pi; k++) to[pi + k] = bi + k;
    pi = i;
    bi = bNext;
  }
  // บรรทัดที่ทุกช่องเหมือนเดิม (รวมข้อความดิบที่ใช้เขียนกลับทุกไบต์ ยกเว้นรหัส) ใช้ตัวบรรทัดเดิม ตัวบอกว่าแก้แล้วเทียบตัวบรรทัด
  // เดิมสร้างใหม่ทุกบรรทัด แก้ตัวเดียวแล้วทุกแถวขึ้นว่าแก้แล้ว ปุ่มย้อนกดได้ทุกบรรทัด (ผู้ช่วยตรวจทาน F16)
  const same = <T extends { id: number }>(a: T, b: T) =>
    JSON.stringify({ ...a, id: 0 }) === JSON.stringify({ ...b, id: 0 });
  const events = parsed.events.map((e, i) => {
    const b = to[i] == null ? null : base.events[to[i] as number];
    return !b ? { ...e, id: ++n } : same(b, e) ? b : { ...e, id: b.id };
  });
  const styles = parsed.styles.map((s) => {
    const o = base.styles.find((x) => x.fields[0] === s.fields[0]);
    return !o ? { ...s, id: ++n } : same(o, s) ? o : { ...s, id: o.id };
  });
  return { ...parsed, events, styles };
}

/** เวลาแบบที่ตัวอ่าน ASS ของ Aegisub อ่าน (subdoc.rs parse_time) ตัวที่ไม่ใช่ตัวเลขข้ามไป · ไว้บอกว่าเวลาที่เขียนผิดรูปแบบถูกอ่านเป็นเท่าไหร่ */
export function aegTime(text: string): number {
  let time = 0,
    cur = 0,
    after = -1;
  for (const c of text) {
    if (c === ":") {
      time = time * 60 + cur;
      cur = 0;
    } else if (c === "." || c === ",") {
      time = (time * 60 + cur) * 1000;
      cur = 0;
      after = 100;
    } else if (c >= "0" && c <= "9") {
      const d = c.charCodeAt(0) - 48;
      if (after < 0) cur = cur * 10 + d;
      else {
        time += d * after;
        after = Math.floor(after / 10);
      }
    }
  }
  if (after < 0) time = (time * 60 + cur) * 1000;
  return Math.min(Math.max(time, 0), 36_000_000 - 6);
}
const assTimeOk = (s: string) => /^\s*\d+:\d{1,2}:\d{1,2}([.,]\d+)?\s*$/.test(s);
const hms = (ms: number) =>
  `${Math.floor(ms / 3_600_000)}:${String(Math.floor(ms / 60_000) % 60).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}.${String(Math.floor((ms % 1000) / 10)).padStart(2, "0")}`;

/** detail บรรทัดที่สองของรายการ (เช่นเวลาที่อ่านได้) แสดงเป็นก้อนเดียวไม่ตัดกลางตัวเลข */
export type Prob = {
  line: number;
  kind: "time" | "order" | "overlap" | "fast" | "cut" | "short" | "long" | "gap";
  msg: string;
  detail?: string;
};
/** ปัญหาในข้อความทั้งไฟล์ · line เริ่มที่ 1
    ASS เวลาที่เขียนผิดรูปแบบ ตัวอ่านแบบ Aegisub ยังอ่านได้ (ข้ามตัวที่ไม่ใช่ตัวเลข) บรรทัดยังอยู่ในตาราง จึงบอกเวลาที่อ่านได้ แล้วตรวจข้ออื่นต่อด้วยเวลานั้น
    SRT บรรทัดเวลาที่ผิดรูปแบบตัวอ่านไม่รับ บล็อกนั้นไม่ขึ้นในตาราง แต่ยังอยู่ในไฟล์ */
export function problems(text: string, ass: boolean): Prob[] {
  const lines = text.split(/\r\n|\r|\n/);
  const out: Prob[] = [];
  const prevEnd = new Map<number, number>();
  const timed = (
    i: number,
    start: number | null,
    end: number | null,
    layer: number,
    body: string,
    comment: boolean,
  ) => {
    if (start == null || end == null) {
      out.push({ line: i + 1, kind: "time", msg: "รูปแบบเวลาผิด บล็อกนี้ไม่ขึ้นในตาราง" });
      return;
    }
    if (end < start) {
      out.push({ line: i + 1, kind: "order", msg: "เวลาจบก่อนเวลาเริ่ม" });
      return;
    }
    if (comment) return;
    const p = prevEnd.get(layer);
    if (p != null && start < p) out.push({ line: i + 1, kind: "overlap", msg: "เวลาเริ่มซ้อนกับบรรทัดก่อน" });
    // ความยาวบรรทัดกับช่องว่างตามค่าตั้งซับไตเติล (BUGS ข้อ 242.2)
    const pr = getSubPrefs(),
      len = end - start;
    if (p != null && start >= p && start - p < pr.minGapMs)
      out.push({ line: i + 1, kind: "gap", msg: `ห่างจากบรรทัดก่อน ${start - p} ms น้อยกว่า ${pr.minGapMs} ms` });
    if (len < pr.minDurMs) out.push({ line: i + 1, kind: "short", msg: `ขึ้นสั้นไป ${(len / 1000).toFixed(2)} วินาที` });
    else if (len > pr.maxDurMs) out.push({ line: i + 1, kind: "long", msg: `ขึ้นนานไป ${(len / 1000).toFixed(1)} วินาที` });
    prevEnd.set(layer, end);
    const c = plain(body).length / (Math.max(10, end - start) / 1000);
    if (c > cpsMax()) out.push({ line: i + 1, kind: "fast", msg: `อ่านไม่ทัน ${Math.round(c)} ตัวต่อวินาที` });
  };
  if (ass) {
    let inEv = false;
    lines.forEach((l, i) => {
      if (/^\s*\[.*\]\s*$/.test(l)) {
        inEv = /^\s*\[events\]\s*$/i.test(l);
        return;
      }
      if (!inEv) return;
      const m = /^\s*(Dialogue|Comment)\s*:\s*(.*)$/i.exec(l);
      if (!m) return;
      const f = m[2].split(",");
      if (f.length < 10) {
        out.push({ line: i + 1, kind: "cut", msg: "ช่องไม่ครบ 10 ช่อง" });
        return;
      }
      const s = aegTime(f[1]),
        e = aegTime(f[2]);
      if (!assTimeOk(f[1]) || !assTimeOk(f[2]))
        out.push({ line: i + 1, kind: "time", msg: "รูปแบบเวลาผิด", detail: `อ่านได้เป็น ${hms(s)} ถึง ${hms(e)}` });
      timed(i, s, e, parseInt(f[0], 10) || 0, f.slice(9).join(","), m[1].toLowerCase() === "comment");
    });
  } else {
    lines.forEach((l, i) => {
      if (!l.includes("-->")) return;
      const [a, b] = l.split("-->");
      const body: string[] = [];
      for (let k = i + 1; k < lines.length && lines[k].trim(); k++) body.push(lines[k]);
      timed(i, parseTime(a), parseTime((b ?? "").trim().split(/\s+/)[0] ?? ""), 0, body.join(""), false);
    });
  }
  return out;
}
/** เวลาเริ่มของบรรทัดที่เคอร์เซอร์อยู่ ASS บรรทัด Dialogue SRT บรรทัดเวลาเหนือเคอร์เซอร์ในบล็อกเดียวกัน */
export function startAt(lines: string[], row: number, ass: boolean): number | null {
  if (ass) {
    const m = /^\s*(Dialogue|Comment)\s*:\s*(.*)$/i.exec(lines[row] ?? "");
    return m ? parseTime(m[2].split(",")[1] ?? "") : null;
  }
  for (let i = row; i >= 0 && (i === row || lines[i].trim()); i--)
    if (lines[i].includes("-->")) return parseTime(lines[i].split("-->")[0]);
  for (let i = row + 1; i < lines.length && lines[i].trim(); i++)
    if (lines[i].includes("-->")) return parseTime(lines[i].split("-->")[0]);
  return null;
}

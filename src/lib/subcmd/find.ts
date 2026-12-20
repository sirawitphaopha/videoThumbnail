/* เลือกบรรทัดตามเงื่อนไข ค้นและแทนที่ ไปที่บรรทัด ของหน้าแก้ซับ · หลักร่วมอยู่หัวไฟล์ lib/subCmds.ts */
import type { SubDoc } from "../api";
import { isAss, parseTime } from "../subText";
import type { Framerate } from "../vidFrames";

/* ---------------------------------------------------------------- เลือกบรรทัด */

export type Field = "text" | "style" | "actor" | "effect";
export type MatchMode = "contains" | "exact" | "regex";
export type SelectOpts = {
  find: string;
  field: Field;
  mode: MatchMode;
  caseSens: boolean;
  invert: boolean;
  dialogue: boolean;
  comment: boolean;
  action: "set" | "add" | "sub" | "and";
};

/** ตัวเทียบข้อความ · regex ผิดรูปแบบคืนข้อความผิดพลาด */
export function matcher(find: string, mode: MatchMode, caseSens: boolean): ((s: string) => boolean) | string {
  if (mode === "regex") {
    try {
      const re = new RegExp(find, caseSens ? "u" : "iu");
      return (s) => re.test(s);
    } catch (e) {
      return `รูปแบบค้นหาไม่ถูกต้อง ${(e as Error).message}`;
    }
  }
  const f = caseSens ? find : find.toLowerCase();
  return mode === "exact"
    ? (s) => (caseSens ? s : s.toLowerCase()) === f
    : (s) => (caseSens ? s : s.toLowerCase()).includes(f);
}

/** เลือกบรรทัดตามเงื่อนไข (dialog_selection.cpp) · คืนเลขบรรทัดที่เลือกใหม่ หรือข้อความผิดพลาด */
export function selectLines(d: SubDoc, cur: number[], o: SelectOpts): number[] | string {
  const m = matcher(o.find, o.mode, o.caseSens);
  if (typeof m === "string") return m;
  const hit = new Set(
    d.events.filter((e) => (e.comment ? o.comment : o.dialogue) && m(e[o.field]) !== o.invert).map((e) => e.id),
  );
  const c = new Set(cur);
  const keep = (id: number) =>
    o.action === "set"
      ? hit.has(id)
      : o.action === "add"
        ? c.has(id) || hit.has(id)
        : o.action === "sub"
          ? c.has(id) && !hit.has(id)
          : c.has(id) && hit.has(id);
  return d.events.filter((e) => keep(e.id)).map((e) => e.id);
}

/** บรรทัดที่ขึ้นอยู่บนเฟรมที่แสดง (subtitle/select/visible) */
export function visibleAt(d: SubDoc, fr: Framerate, pos: number, delay: number) {
  return d.events
    .filter((e) => fr.frameAt(e.start + delay, "start") <= pos && fr.frameAt(e.end + delay, "end") >= pos)
    .map((e) => e.id);
}
/* ---------------------------------------------------------------- ค้นและแทนที่ */

export type FindOpts = {
  find: string;
  replace: string;
  fields: Field[];
  caseSens: boolean;
  regex: boolean;
  wholeWord: boolean;
  skipTags: boolean;
  skipComments: boolean;
  onlySel: boolean;
};

/** รูปแบบค้นหาแบบ global · ตรงทั้งคำ ใช้ขอบที่ไม่ใช่ตัวอักษรหรือตัวเลขทุกภาษา (ภาษาไทยไม่เว้นวรรคระหว่างคำ จึงเจอเฉพาะคำที่มีเว้นวรรคหรือเครื่องหมายคั่น) */
export function findRegex(o: FindOpts): RegExp | string {
  if (!o.find) return "พิมพ์คำที่จะค้นก่อน";
  const body = o.regex ? o.find : o.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const src = o.wholeWord ? `(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])` : body;
  try {
    return new RegExp(src, `g${o.caseSens ? "" : "i"}u`);
  } catch (e) {
    return `รูปแบบค้นหาไม่ถูกต้อง ${(e as Error).message}`;
  }
}

/** ช่วงที่ข้ามได้ (แท็ก ASS ในปีกกา แท็ก HTML ของ SRT) */
const tagSpans = (s: string, ass: boolean) => {
  const out: [number, number][] = [];
  const re = ass ? /\{[^}]*\}/g : /<[^>]*>/g;
  let m;
  while ((m = re.exec(s))) out.push([m.index, m.index + m[0].length]);
  return out;
};
const inSpan = (i: number, sp: [number, number][]) => sp.some(([a, b]) => i >= a && i < b);

export type Hit = { id: number; field: Field; at: number; len: number };
/** ที่เจอทั้งหมดเรียงตามบรรทัดและตำแหน่ง */
export function findAll(d: SubDoc, sel: Set<number>, o: FindOpts): Hit[] | string {
  const re = findRegex(o);
  if (typeof re === "string") return re;
  const ass = isAss(d),
    out: Hit[] = [];
  for (const e of d.events) {
    if (o.skipComments && e.comment) continue;
    if (o.onlySel && !sel.has(e.id)) continue;
    for (const f of o.fields) {
      const s = e[f];
      const sp = f === "text" && o.skipTags ? tagSpans(s, ass) : [];
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(s))) {
        if (!m[0].length) {
          re.lastIndex++;
          continue;
        }
        if (!inSpan(m.index, sp)) out.push({ id: e.id, field: f, at: m.index, len: m[0].length });
      }
    }
  }
  return out;
}

/** ข้อความแทนที่แบบรูปแบบค้นหา $& ทั้งที่เจอ $1 ถึง $99 กลุ่มที่จับ $$ เครื่องหมาย $ · แบบธรรมดาใช้ตามที่พิมพ์ */
const expand = (o: FindOpts, m: RegExpExecArray | string[]) =>
  o.regex
    ? o.replace.replace(/\$(\$|&|\d{1,2})/g, (_, k: string) =>
        k === "$" ? "$" : k === "&" ? m[0] : (m[parseInt(k, 10)] ?? ""),
      )
    : o.replace;

/** แทนที่ทั้งหมด · คืนเอกสารใหม่กับจำนวนที่แทน */
export function replaceAll(d: SubDoc, sel: Set<number>, o: FindOpts): { doc: SubDoc; n: number } | string {
  const re = findRegex(o);
  if (typeof re === "string") return re;
  const ass = isAss(d);
  let n = 0;
  const events = d.events.map((e) => {
    if ((o.skipComments && e.comment) || (o.onlySel && !sel.has(e.id))) return e;
    let ne = e;
    for (const f of o.fields) {
      const s = ne[f];
      const sp = f === "text" && o.skipTags ? tagSpans(s, ass) : [];
      let out = "",
        last = 0,
        m: RegExpExecArray | null;
      re.lastIndex = 0;
      while ((m = re.exec(s))) {
        if (!m[0].length) {
          re.lastIndex++;
          continue;
        }
        if (inSpan(m.index, sp)) continue;
        out += s.slice(last, m.index) + expand(o, m);
        last = m.index + m[0].length;
        n++;
      }
      if (last) ne = { ...ne, [f]: out + s.slice(last) };
    }
    return ne;
  });
  return { doc: n ? { ...d, events } : d, n };
}

/** แทนที่หนึ่งจุด · จับใหม่ตรงตำแหน่งเดิมในข้อความเต็ม กลุ่มที่จับกับขอบคำจึงตรงกับตอนค้น */
export function replaceOne(d: SubDoc, h: Hit, o: FindOpts): SubDoc {
  const e = d.events.find((x) => x.id === h.id);
  if (!e) return d;
  const s = e[h.field];
  const re = findRegex(o);
  let m: RegExpExecArray | string[] = [s.slice(h.at, h.at + h.len)];
  if (typeof re !== "string") {
    const r2 = new RegExp(re.source, re.flags.replace("g", "") + "y");
    r2.lastIndex = h.at;
    m = r2.exec(s) ?? m;
  }
  const ns = s.slice(0, h.at) + expand(o, m) + s.slice(h.at + m[0].length);
  return { ...d, events: d.events.map((x) => (x.id === h.id ? { ...x, [h.field]: ns } : x)) };
}

/** ไปที่บรรทัดหรือเวลา · เลขบรรทัด (เริ่ม 1) หรือเวลา (บรรทัดแรกที่ขึ้นอยู่ตอนนั้น ไม่มีใช้บรรทัดที่เริ่มหลังเวลานั้น) */
export function gotoTarget(d: SubDoc, q: string): number | null {
  const s = q.trim();
  if (/^\d+$/.test(s)) {
    const e = d.events[parseInt(s, 10) - 1];
    return e ? e.id : null;
  }
  const t = parseTime(s);
  if (t == null) return null;
  const on =
    d.events.find((e) => !e.comment && e.start <= t && t < e.end) ?? d.events.find((e) => !e.comment && e.start >= t);
  return on ? on.id : null;
}

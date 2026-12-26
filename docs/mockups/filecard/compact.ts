/* บีบอัดโค้ดตอนอ่าน รวมบรรทัดที่ตัวจัดบรรทัด (rustfmt prettier) ถ่างออก ให้กลับมาติดกันแบบที่เคยเขียน (มอค BUGS ข้อ 1214.9)
   เปลี่ยนแค่ที่เห็น ไฟล์จริงกับปุ่มคัดลอกยังเป็นของเดิม · ไม่แน่ใจว่ารวมแล้วความหมายเหมือนเดิมไหม ปล่อยไว้ตามเดิม */
import type { Bit } from "./codeInk";

/** หนึ่งแถวบนจอ มาจากบรรทัดที่ no ถึง last ของไฟล์จริง */
export type Row = { no: number; last: number; bits: Bit[] };
type Work = Row & { /** รวมกับแถวอื่นไม่ได้ มีความเห็นหรือข้อความหลายบรรทัด */ solid: boolean };

/** ยาวสุดหลังรวม · รายการค่าที่คั่นด้วยจุลภาคยาวได้มากกว่า เพราะเป็นข้อมูล ไม่ใช่คำสั่ง */
const WIDE = 150,
  WIDE_LIST = 300,
  WIDE_STEPS = 120,
  MOST_STEPS = 3;
/** ก้อนใหญ่ที่เปิดไว้เสมอ ข้างในเป็นคำสั่งย่อยของตัวเอง */
const STAYS_OPEN = /^((pub(\([^)]*\))? )?(impl|mod|trait|extern|class|describe)\b|export class\b|@)/;
const NEXT_PART = /^(\.(?!\.)|&&|\|\||\?(?!\.)|:(?!:)|\| )/;

export const said = (bits: Bit[]) => bits.map(([, s]) => s).join("");
const width = (s: string) => s.length;
const depth = (s: string) => s.length - s.trimStart().length;

const trimLeft = (bits: Bit[]): Bit[] => {
  const [first, ...rest] = bits;
  if (!first) return [];
  const s = first[1].trimStart();
  return s ? [[first[0], s], ...rest] : trimLeft(rest);
};
const dropComma = (bits: Bit[]): Bit[] =>
  bits.map(([k, s], i): Bit => (i === bits.length - 1 && !k ? [k, s.replace(/,\s*$/, "")] : [k, s]));
const glue = (parts: Bit[][], gap: string): Bit[] =>
  parts.flatMap((b, i): Bit[] => (i && gap ? [["", gap], ...trimLeft(b)] : i ? trimLeft(b) : b));

/** บรรทัดที่อยู่ในข้อความหลายบรรทัด ช่องว่างข้างในเป็นเนื้อหา ห้ามขยับ */
function insideText(lines: Bit[][]): boolean[] {
  let quote = "";
  return lines.map((bits) => {
    const before = quote;
    for (const [k, s] of bits) {
      if (k !== "s") continue;
      if (quote) quote = s.endsWith(quote) ? "" : quote;
      else if (s.length < 2 || s[s.length - 1] !== s[0]) quote = s[0];
    }
    return !!before || !!quote;
  });
}

export function compact(lines: Bit[][], ext: string): Row[] {
  if (!/^(rs|tsx?|mjs|js|json|css)$/.test(ext)) return lines.map((bits, i) => ({ no: i, last: i, bits }));
  const raw = insideText(lines),
    out: Work[] = [],
    open: { at: number; deep: number }[] = [];
  const opener = (r: Work) => {
    const end = r.bits[r.bits.length - 1];
    return !r.solid && end && end[0] === "" && /[{([]\s*$/.test(end[1]);
  };

  /** ปิดก้อนแล้ว ลองรวมหัว เนื้อใน และบรรทัดปิด เป็นแถวเดียว */
  const close = (at: number, end: Work): Work | null => {
    const head = out[at],
      inner = out.slice(at + 1);
    if (!inner.length || end.solid || inner.some((r) => r.solid || !r.bits.length)) return null;
    const first = said(head.bits).trim(),
      curly = first.endsWith("{"),
      says = inner.map((r) => said(r.bits).trim()),
      steps = says.filter((s) => s.endsWith(";")).length;
    if (curly && (STAYS_OPEN.test(first) || says.slice(0, -1).some((s) => !/[;,}]$/.test(s)))) return null;
    if (ext !== "css" && steps && inner.length > MOST_STEPS) return null;
    const list = !steps && says.every((s) => !s.includes("=>") && !s.includes("|"));
    const body = glue([...inner.slice(0, -1).map((r) => r.bits), dropComma(inner[inner.length - 1].bits)], " ");
    const bits = glue([head.bits, body, end.bits], curly ? " " : "");
    if (width(said(bits)) > (steps && ext !== "css" ? WIDE_STEPS : curly && list ? WIDE_LIST : WIDE)) return null;
    return { no: head.no, last: end.last, bits, solid: false };
  };

  /** ก้อนยาวเกินรวมทั้งก้อน แต่ช่องสั้นต้นก้อนยังติดหัวได้ เช่น DlModel { code: "ko", name: "เกาหลี", files: &[ */
  const hug = (at: number, end: Work): Work[] | null => {
    const [head, ...rest] = out.slice(at);
    if (head.solid || !said(head.bits).trim().endsWith("{")) return null;
    let row = head,
      n = 0;
    for (; n < rest.length; n++) {
      const next = rest[n],
        s = said(next.bits).trim();
      const fits = s.endsWith(",") ? !s.includes("=>") : n > 0 && /^\w+: .*[{([]$/.test(s);
      if (next.solid || !fits || width(said(row.bits)) + s.length >= WIDE) break;
      row = { ...row, last: next.last, bits: [...row.bits, ["", " "], ...trimLeft(next.bits)] };
    }
    if (!n) return null;
    const left = rest.slice(n),
      tail = left[left.length - 1];
    // หัวเปิดสองก้อนในแถวเดียว ท้ายก็ปิดสองก้อนในแถวเดียว
    if (
      !said(row.bits).endsWith(",") &&
      tail &&
      !tail.solid &&
      !end.solid &&
      /^[})\]]+,?$/.test(said(tail.bits).trim())
    )
      left[left.length - 1] = {
        no: tail.no,
        last: end.last,
        bits: glue([dropComma(tail.bits), end.bits], " "),
        solid: false,
      };
    else left.push(end);
    return [row, ...left];
  };

  lines.forEach((bits, i) => {
    const text = said(bits),
      deep = depth(text),
      row: Work = { no: i, last: i, bits, solid: raw[i] || bits.some(([k]) => k === "c") };
    const body = text.trim(),
      prev = out[out.length - 1],
      code = !row.solid && !!body && bits.find(([, s]) => s.trim())?.[0] === "";
    if (code && /^[})\]]/.test(body)) {
      while (open.length && open[open.length - 1].deep > deep) open.pop();
      const top = open[open.length - 1]?.deep === deep ? open.pop() : undefined,
        joined = top && close(top.at, row),
        rows = joined ? [joined] : (top && hug(top.at, row)) || null;
      if (top && rows) out.splice(top.at, Infinity, ...rows);
      else out.push(row);
    } else if (
      ext !== "css" &&
      !row.solid &&
      body &&
      prev?.bits.length &&
      !prev.solid &&
      deep > 0 &&
      ((code && NEXT_PART.test(body) && !/[{([,;]\s*$/.test(said(prev.bits))) ||
        /(^|\s)=>?\s*$/.test(said(prev.bits))) &&
      width(said(prev.bits)) + body.length < WIDE
    ) {
      // ต่อท้ายบรรทัดก่อน เช่น .map(…) ที่ขึ้นบรรทัดใหม่ หรือค่าที่อยู่ใต้เครื่องหมาย =
      const gap = /^[.?]\S/.test(body) && !body.startsWith("? ") ? "" : " ";
      out[out.length - 1] = {
        ...prev,
        last: i,
        bits: [...prev.bits, ...(gap ? [["", gap] as Bit] : []), ...trimLeft(bits)],
      };
    } else out.push(row);
    if (opener(out[out.length - 1])) open.push({ at: out.length - 1, deep });
  });
  return out;
}

/** ตัดบรรทัดข้อความไทยบนจอตามคำ ไม่ให้ขาดกลางคำ กลางตัวเลข หรือหลังคำนำ · แยกจาก ui.tsx ตอนแบ่งไฟล์ ไฟล์อื่นยังเรียกผ่าน ui ได้เหมือนเดิม */
import React from "react";

type Part = { text: string; hit?: boolean };
/** ข้อความที่มีเว้นวรรคผูก (ตัวเลขกับคำ ไม้ยมก) ล็อกเฉพาะคำที่ติดเว้นวรรคนั้น ไม่ล็อกทั้งวลีไทยที่ติดกัน
 *  เช่น "ผู้ทำแนะนำราว 256" ล็อกแค่ "ราว 256" ส่วน "ผู้ทำแนะนำ" ตัดที่ขอบคำได้ บรรทัดเต็ม กระจายแบบไทยไม่ถ่าง (พี่กันทัก 11 พ.ย. 2569 "ระยะห่างมึงไปแหกตาด้วย") */
const thaiWords =
  typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("th", { granularity: "word" }) : null;
/** เครื่องหมายหน้าตัวเลขเป็นคำเดียวกับตัวเลข ไม่งั้นบรรทัดขาดระหว่าง − กับ 120 (BUGS ข้อ 835.3)
 *  วงเล็บเปิดติดคำหลัง วงเล็บปิดติดคำหน้า ไม่ค้างท้ายหรือต้นบรรทัดตัวเดียว (BUGS ข้อ 844.3) */
const glueSign = (words: string[]) =>
  words.reduce<string[]>((out, w) => {
    const last = out.at(-1) ?? "";
    const glued =
      (/^\d/.test(w) && /^[−–+-]$/.test(last)) || /^[([“]$/.test(last) || (out.length > 0 && /^[)\]”]$/.test(w));
    if (glued) out[out.length - 1] += w;
    else out.push(w);
    return out;
  }, []);
export function keepNodes(text: string, next: () => number): React.ReactNode[] {
  const parts = text.split(" ");
  if (parts.length < 2 || !thaiWords)
    return [
      <span key={next()} className="nobr">
        {text}
      </span>,
    ];
  const seg = (p: string) => glueSign([...thaiWords.segment(p)].map((x) => x.segment));
  const out: React.ReactNode[] = [];
  let keep = "";
  parts.forEach((p, i) => {
    const w = seg(p);
    if (i === 0) {
      out.push(w.slice(0, -1).join(""));
      keep = w[w.length - 1] ?? "";
      return;
    }
    keep += " " + (w[0] ?? "");
    if (w.length > 1) {
      out.push(
        <span key={next()} className="nobr">
          {keep}
        </span>,
        w.slice(1, -1).join(""),
      );
      keep = w[w.length - 1];
    }
  });
  out.push(
    <span key={next()} className="nobr">
      {keep}
    </span>,
  );
  return out.filter((x) => x !== "");
}

/** คำประสมที่ตัวตัดคำของระบบแยกเป็นสองคำ แต่ห้ามตัดบรรทัดกลางคำ (เจอ "ตัว|แปลง" "ติด|ตั้ง" ตอนตรวจภาพ 11 พ.ย. 2569) · เจอคำใหม่เพิ่มที่นี่ */
const COMPOUNDS = [
  "ตัวแปลง",
  "ติดตั้ง",
  "เครื่องเล่น",
  "ไฟล์หนัง",
  "ไฟล์เสียง",
  "โปรแกรม",
  "โฟลเดอร์",
  "บิตเรต",
  "ความถี่",
  "ความดัง",
  "ความยาว",
  "ความเร็ว",
  "แปลงเสียง",
  "ถังขยะ",
  "ต้นฉบับ",
  "ชั้นวาง",
  "โปสเตอร์",
  "หน้าตั้งค่า",
  "ค่าตั้งต้น",
  "ช่องเสียง",
  "ลำโพง",
  "เสียงพูด",
  "เสียงร้อง",
  "ปกจับคู่",
  "จับคู่",
  "ไม่เสียคุณภาพ",
  "เสียคุณภาพ",
  "ขึ้นชั้นวาง",
  "ขึ้นชั้น",
  "ปกตั้ง",
  "ปกนอน",
  "แปลว่า",
  "ทั้งสองไฟล์",
  "รูปเดิมในเครื่อง",
];
const COMPOUND_RE = new RegExp(`(${[...COMPOUNDS].sort((a, b) => b.length - a.length).join("|")})`);
/** คำท้ายวลีที่ห้ามตกไปขึ้นต้นบรรทัด ผูกกับคำหน้าเสมอ (เจอ "แนบมากับโปรแกรม|แล้ว" ตอนตรวจภาพหน้าตั้งค่า 11 พ.ย. 2569) */
const GLUE = new Set(["แล้ว", "ด้วย", "เอง", "ก่อน", "ไว้", "อยู่", "ได้", "นั้น", "นี้", "กัน", "ไหม"]);
/** คำนำที่ห้ามค้างท้ายบรรทัด ผูกกับคำถัดไปเสมอ (เจอ "ไม่|นับเป็นปก" 11 พ.ย. 2569) */
const PREFIX = new Set(["ไม่", "การ", "ความ", "และ", "แต่", "หรือ", "ถ้า", "จะ", "ที่", "ซึ่ง", "ของ", "เมื่อ", "เพื่อ", "โดย"]);
/** ตัวเชื่อมคำ (U+2060) ใส่ระหว่างคำที่ห้ามตัดบรรทัดตรงนั้น ตัวอักษรยังกระจายได้ ไม่เป็นกล่อง · ใช้ตอนอ่านภาพแล้วเจอวลีขาดกลาง */
export const J = "\u2060";
/** ป้ายผังช่องเสียงบนจอ "5.1" เป็น "5.1 ch" (พี่กันสั่ง 11 พ.ย. 2569 "เติม ch สิ") · ค่าข้างในยังเป็น "5.1" เพราะฝั่ง Rust ใช้จับคู่ชื่อลำโพง */
export const chText = (l?: string | null) => (l ? (/^\d\.\d$/.test(l) ? l + " ch" : l) : "");
export function thaiKeep(text: string, next: () => number): React.ReactNode[] {
  // แบ่งเป็นหน่วย คำประสมเป็นหน่วยล็อก คำอื่นแยกตามพจนานุกรม แล้วผูกคำท้ายวลีเข้ากับหน่วยหน้า
  const units: { t: string; lock: boolean; pre?: boolean }[] = [];
  for (const part of text.split(COMPOUND_RE).filter(Boolean)) {
    const prev0 = units[units.length - 1];
    if (COMPOUNDS.includes(part)) {
      if (prev0?.pre) {
        prev0.t += part;
        prev0.lock = true;
        prev0.pre = false;
      } else units.push({ t: part, lock: true });
      continue;
    }
    for (const w of thaiWords ? [...thaiWords.segment(part)].map((x) => x.segment) : [part]) {
      const prev = units[units.length - 1];
      if (prev && (GLUE.has(w) || prev.pre)) {
        prev.t += w;
        prev.lock = true;
        prev.pre = PREFIX.has(w);
      } else units.push({ t: w, lock: false, pre: PREFIX.has(w) });
    }
  }
  const out: React.ReactNode[] = [];
  let plain = "";
  for (const u of units) {
    if (!u.lock) {
      plain += u.t;
      continue;
    }
    if (plain) {
      out.push(plain);
      plain = "";
    }
    out.push(
      <span key={next()} className="kw">
        {u.t}
      </span>,
    );
  }
  if (plain) out.push(plain);
  return out;
}

export function Phrases({ parts, head, tail }: { parts: Part[]; head?: React.ReactNode; tail?: React.ReactNode }) {
  let out: React.ReactNode[] = [];
  let k = 0;
  let cur: React.ReactNode[] = head ? [<span key={k++}>{head}</span>] : [];
  // ล็อกเฉพาะก้อนที่ผูกหลายคำ (ตัวเลขกับคำ ไม้ยมก) คำเดี่ยวตัดที่ขอบคำไทยได้ตามปกติ ให้กระจายแบบไทยเติมระยะน้อย
  const flush = () => {
    if (!cur.length) return;
    const bound = cur.length > 1 || cur.some((x) => typeof x === "string" && x.includes(" "));
    // ชื่อไฟล์ยาวที่ไม่มีเว้นวรรค (Interstellar.2014.2160p.UHD.BluRay.x265-TERMiNAL) ห้ามผูกทั้งก้อน ล้นกรอบ
    // ผูกนามสกุลไว้กับท้ายชื่อ 6 ตัวอักษร ส่วนหน้าตัดบรรทัดได้ทุกตัวอักษร (AUDIT 12 พ.ย. 2569 ข้อ 34)
    // เฉพาะก้อนแบบชื่อไฟล์ ไม่มีอักษรไทย หรือมีจุด ขีดล่าง ขีดกลาง · ประโยคไทยยาวที่ผูกตัวเลขกับคำไว้คงเดิม
    const fileLike = (x: React.ReactNode): x is string =>
      typeof x === "string" && !x.includes(" ") && (!/[฀-๿]/.test(x) || /[._-]/.test(x));
    const li = bound ? cur.findIndex((x) => fileLike(x) && x.length >= 16) : -1;
    if (li >= 0) {
      const s = cur[li] as string;
      // ผูกตั้งแต่ตัวคั่นสุดท้าย (จุด ขีด ขีดล่าง) ถ้าท้ายชื่อไม่เกิน 14 ตัว ไม่งั้นผูก 6 ตัวท้าย · ส่วนหน้าใส่จุดตัดหลังตัวคั่นทุกตัว คำไม่ขาดกลาง
      const sep = Math.max(s.lastIndexOf("."), s.lastIndexOf("-"), s.lastIndexOf("_"));
      const at = sep >= 0 && s.length - sep - 1 <= 14 ? sep + 1 : s.length - 6;
      const head = s
        .slice(0, at)
        .split(/(?<=[._-])/)
        .flatMap((x, i) => (i ? [<wbr key={`w${k++}`} />, x] : [x]));
      out.push(
        <span key={k++} className="phr brk">
          {cur.slice(0, li)}
          {head}
          <span className="nobr">
            {s.slice(at)}
            {cur.slice(li + 1)}
          </span>
        </span>,
      );
      cur = [];
      return;
    }
    if (
      bound &&
      cur.reduce<number>((n, x) => n + (typeof x === "string" ? x.length : 0), 0) >= 24 &&
      cur.every((x) => typeof x !== "string" || fileLike(x))
    ) {
      out.push(
        <span key={k++} className="phr brk">
          {cur}
        </span>,
      );
      cur = [];
      return;
    }
    if (bound && cur.every((x) => typeof x === "string"))
      out.push(
        <span key={k++} className="phr">
          {keepNodes((cur as string[]).join(""), () => k++)}
        </span>,
      );
    // คำที่ไม่มีตัวไทย (ตัวอังกฤษ ตัวเลข) เป็นกล่อง ไม่ถูกถ่างตอนกระจายแบบไทย
    else if (!bound && cur.length === 1 && typeof cur[0] === "string" && /[฀-๿]/.test(cur[0]))
      out.push(
        <span key={k++} className="phr">
          {thaiKeep(cur[0], () => k++)}
        </span>,
      );
    else
      out.push(
        <span
          key={k++}
          className={bound || cur.every((x) => typeof x === "string" && !/[฀-๿]/.test(x)) ? "phr nobr" : "phr"}
        >
          {cur}
        </span>,
      );
    cur = [];
  };
  // เว้นวรรคสองช่อง = รอยต่อประโยค แต่ละประโยคเป็นก้อน ไม่พอที่ย้ายลงทั้งก้อน ตัดบรรทัดตามความหมาย (CLAUDE.md · พี่กันสั่ง 11 พ.ย. 2569)
  // ข้อความที่มีประโยคเดียวไม่ห่อ หน้าอื่นหน้าตาเหมือนเดิม
  const clauses: React.ReactNode[][] = [];
  const endClause = () => {
    flush();
    clauses.push(out);
    out = [];
  };
  let numOnly = false; // วลีที่เพิ่งจบเป็นตัวเลขล้วน · เลขกับคำถัดไป (3 วินาที · 19 เรื่อง) ห้ามแยกบรรทัด
  for (const p of parts) {
    // ขึ้นบรรทัดใหม่ในข้อความแสดงเป็นบรรทัดจริง (แทนจุดคั่น · ที่ห้ามใช้บนจอ · สกิล web-craft)
    // ไม้ยมกติดกับคำหน้าและคำหลัง "พอ ๆ กัน" "ค่อย ๆ เหลื่อม" ไม่แยกบรรทัด
    const toks = p.text.split(/(\n| {2,}|(?<!ๆ)(?: +)(?!ๆ))/).filter(Boolean);
    for (let ti = 0; ti < toks.length; ti++) {
      const s = toks[ti];
      if (s === "\n") {
        flush();
        out.push(<br key={k++} />);
        numOnly = false;
        continue;
      }
      if (/^ {2,}$/.test(s)) {
        endClause();
        numOnly = false;
        continue;
      }
      // คำกับตัวเลขที่ตามมาอยู่ด้วยกัน "เสียง 5.1" "ราว 256" (CLAUDE.md ตัดบรรทัดตามความหมาย)
      // ก้อนที่มีตัวเลขอยู่แล้วไม่ผูกตัวเลขตัวถัดไปเพิ่ม กันต่อกันยาว "ระดับ 0 ถึง 127 ระดับ 91"
      const nextNum = /^[−+≈-]?\d/.test(toks[ti + 1] ?? "") && !cur.some((x) => typeof x === "string" && /\d/.test(x));
      if (!s.trim()) {
        if (numOnly || nextNum) {
          cur.push(s);
          numOnly = false;
          continue;
        }
        flush();
        out.push(s);
        continue;
      }
      // ช่วงตัวเลข เลขติดลบ ค่าประมาณ (6–512 −23 ≈5) นับเป็นตัวเลขด้วย หน่วยถัดไปไม่ตกบรรทัด (AUDIT ข้อ 138 · เดิมนับเฉพาะเลขล้วน)
      numOnly = /^[−+≈-]?[\d.,:]+(?:[–-][\d.,:]+)?$/.test(s);
      cur.push(
        p.hit ? (
          <span key={k++} className="hl">
            {s}
          </span>
        ) : (
          s
        ),
      );
    }
  }
  if (tail) cur.push(<span key={k++}>{tail}</span>);
  flush();
  if (!clauses.length) return <>{out}</>;
  clauses.push(out);
  return (
    <>
      {clauses.map((c, i) => (
        <span key={`c${i}`}>
          {i > 0 && " "}
          <span className="clause">{c}</span>
        </span>
      ))}
    </>
  );
}

export const Phr = ({ children, tail }: { children: string; tail?: React.ReactNode }) => (
  <Phrases parts={[{ text: children }]} tail={tail} />
);

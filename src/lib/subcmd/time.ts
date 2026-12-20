/* คำสั่งเวลาของหน้าแก้ซับ เลื่อนเวลา ปรับเวลาทั้งไฟล์ สอดเวลากับภาพ ทำให้เวลาต่อกัน · หลักร่วมอยู่หัวไฟล์ lib/subCmds.ts */
import type { SubDoc, SubEvent } from "../api";
import { isAss } from "../subText";
import type { Framerate } from "../vidFrames";
import { T } from "./base";

/* ---------------------------------------------------------------- เลื่อนเวลา */

export type ShiftOpts = {
  /** เลื่อนเป็นเวลา (ms) หรือเป็นเฟรม */
  byTime: boolean;
  amount: number;
  back: boolean;
  /** 0 ทุกบรรทัด · 1 บรรทัดที่เลือก · 2 ตั้งแต่บรรทัดที่เลือกลงไป */
  affect: 0 | 1 | 2;
  /** 0 ทั้งเริ่มและจบ · 1 เฉพาะเริ่ม · 2 เฉพาะจบ */
  times: 0 | 1 | 2;
};
export function shiftTimes(d: SubDoc, sel: Set<number>, o: ShiftOpts, fr: Framerate | null, delay: number): SubDoc {
  const n = o.back ? -o.amount : o.amount;
  if (!n || (!o.byTime && !fr)) return d;
  const sh = (t: number, type: "start" | "end") =>
    o.byTime ? t + n : fr!.timeAt(n + fr!.frameAt(t + delay, type), type) - delay;
  let seen = false;
  return {
    ...d,
    events: d.events.map((e) => {
      const on = sel.has(e.id);
      if (on) seen = true;
      if (!on && (o.affect === 1 || (o.affect === 2 && !seen))) return e;
      return {
        ...e,
        start: o.times !== 2 ? T(sh(e.start, "start"), d) : e.start,
        end: o.times !== 1 ? T(sh(e.end, "end"), d) : e.end,
      };
    }),
  };
}

/* ---------------------------------------------------------------- ปรับเวลาทั้งไฟล์ (Timing Post-Processor) */

export type PostOpts = {
  leadIn: number | null;
  leadOut: number | null;
  /** ต่อบรรทัดที่ใกล้กัน gap ห่างไม่เกิน overlap ซ้อนไม่เกิน bias จุดต่อ 0 ถึง 1 */
  adjacent: { gap: number; overlap: number; bias: number } | null;
  /** ดูดเข้า keyframe · เริ่มก่อน หลัง จบก่อน หลัง ms */
  keys: { sb: number; sa: number; eb: number; ea: number } | null;
  onlySel: boolean;
  /** สไตล์ที่ทำ (ASS) · null = ทุกสไตล์ */
  styles: Set<string> | null;
};
/** ค่าตั้งต้นของ Aegisub (Tool/Timing Post Processor ใน default_config.json) */
export const POST_DEFAULT: PostOpts = {
  leadIn: 100,
  leadOut: 350,
  adjacent: { gap: 300, overlap: 50, bias: 0.9 },
  keys: { sb: 200, sa: 150, eb: 200, ea: 250 },
  onlySel: false,
  styles: null,
};

type Box = { e: SubEvent; start: number; end: number };
const collides = (a: Box, b: Box) => (a.start < b.start ? b.start < a.end : a.start < b.end);

/** คืนเอกสารใหม่ หรือข้อความผิดพลาดเมื่อมีบรรทัดที่เวลาจบก่อนเริ่ม (Aegisub หยุดทั้งหมด) */
export function postProcess(
  d: SubDoc,
  sel: Set<number>,
  o: PostOpts,
  fr: Framerate | null,
  keys: number[],
  delay: number,
): SubDoc | string {
  const ok = (e: SubEvent) =>
    !e.comment && (!o.styles || !isAss(d) || o.styles.has(e.style)) && (!o.onlySel || sel.has(e.id));
  const list: Box[] = d.events.filter(ok).map((e) => ({ e, start: e.start, end: e.end }));
  const bad = list.find((b) => b.start > b.end);
  if (bad) return `บรรทัดที่ ${d.events.indexOf(bad.e) + 1} เวลาจบก่อนเวลาเริ่ม แก้บรรทัดนั้นก่อนแล้วค่อยปรับเวลา`;
  if (!list.length) return d;
  list.sort((a, b) => a.start - b.start);
  // ทุกครั้งที่ตั้งเวลา ปัดแบบที่ไฟล์เก็บทันที (AssTime ของ Aegisub ปัดเป็นหนึ่งในร้อยวินาทีตอนตั้งค่า ขั้นถัดไปเทียบกับค่าที่ปัดแล้ว)
  // เผื่อหน้า ไม่ล้ำเวลาจบของบรรทัดก่อนหน้าที่ไม่ได้ซ้อนกันอยู่แล้ว (safe_time เทียบทุกบรรทัดก่อนหน้า)
  if (o.leadIn)
    for (let i = 0; i < list.length; i++) {
      let t = list[i].start - o.leadIn;
      for (let j = i - 1; j >= 0; j--) if (!collides(list[i], list[j])) t = Math.max(t, list[j].end);
      list[i].start = T(t, d);
    }
  if (o.leadOut)
    for (let i = 0; i < list.length; i++) {
      let t = list[i].end + o.leadOut;
      for (let j = i + 1; j < list.length; j++) if (!collides(list[i], list[j])) t = Math.min(t, list[j].start);
      list[i].end = T(t, d);
    }
  // ต่อบรรทัดที่ใกล้กัน จุดต่ออยู่ที่ bias ของช่องว่าง (ตัดเศษแบบ int ของ C++)
  if (o.adjacent)
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1],
        cur = list[i];
      const dist = cur.start - prev.end;
      if ((dist < 0 && -dist <= o.adjacent.overlap) || (dist > 0 && dist <= o.adjacent.gap)) {
        const at = T(prev.end + Math.trunc(dist * o.adjacent.bias), d);
        cur.start = at;
        prev.end = at;
      }
    }
  // ดูดเข้า keyframe ที่ใกล้ที่สุด เวลาจบไปที่เฟรมก่อน keyframe หนึ่งเฟรม ซับไม่ค้างข้ามฉาก
  if (o.keys && fr) {
    const kf = [...keys];
    if (fr.count) kf.push(fr.count - 1);
    kf.sort((a, b) => a - b);
    const closest = (f: number) => {
      let lo = 0,
        hi = kf.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (kf[m] <= f) lo = m + 1;
        else hi = m;
      }
      if (lo >= kf.length) return kf[kf.length - 1];
      return lo === 0 || kf[lo] - f < f - kf[lo - 1] ? kf[lo] : kf[lo - 1];
    };
    if (kf.length)
      for (const b of list) {
        const s = b.start + delay,
          en = b.end + delay;
        const sf = fr.frameAt(s, "start"),
          ef = fr.frameAt(en, "end");
        let c = closest(sf),
          t = fr.timeAt(c, "start");
        if ((c > sf && t - s <= o.keys.sb) || (c < sf && s - t <= o.keys.sa)) b.start = T(t - delay, d);
        c = closest(ef) - 1;
        t = fr.timeAt(c, "end");
        if ((c > ef && t - en <= o.keys.eb) || (c < ef && en - t <= o.keys.ea)) b.end = T(t - delay, d);
      }
  }
  const by = new Map(list.map((b) => [b.e.id, b]));
  return {
    ...d,
    events: d.events.map((e) => {
      const b = by.get(e.id);
      return b ? { ...e, start: T(b.start, d), end: T(b.end, d) } : e;
    }),
  };
}

/* ---------------------------------------------------------------- สอดเวลากับภาพ (Ctrl+3 4 5 6) */

/** Ctrl+3 เริ่มที่เฟรมที่แสดง (จบอย่างน้อยถึงเฟรมนั้น) · Ctrl+4 จบที่เฟรมที่แสดง (เริ่มไม่ช้ากว่าเฟรมนั้น) */
export function snapVideo(
  d: SubDoc,
  sel: Set<number>,
  fr: Framerate,
  pos: number,
  setStart: boolean,
  delay: number,
): SubDoc {
  const s = fr.timeAt(pos, "start") - delay,
    en = fr.timeAt(pos, "end") - delay;
  return {
    ...d,
    events: d.events.map((e) => {
      if (!sel.has(e.id)) return e;
      let start = e.start,
        end = e.end;
      if (setStart || start > s) start = s;
      if (!setStart || end < en) end = en;
      return { ...e, start: T(start, d), end: T(end, d) };
    }),
  };
}

/** Ctrl+5 ยาวเต็มฉาก จาก keyframe ก่อนเฟรมที่แสดงถึงเฟรมก่อน keyframe ถัดไป */
export function snapScene(
  d: SubDoc,
  sel: Set<number>,
  fr: Framerate,
  pos: number,
  keys: number[],
  delay: number,
): SubDoc {
  if (!keys.length) return d;
  let prev = 0,
    next = 0;
  if (pos < keys[0]) next = keys[0];
  else if (pos >= keys[keys.length - 1]) {
    prev = keys[keys.length - 1];
    next = fr.count || pos + 1;
  } else {
    let lo = 0,
      hi = keys.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (keys[m] < pos) lo = m + 1;
      else hi = m;
    }
    if (keys[lo] === pos) {
      prev = keys[lo];
      next = keys[lo + 1];
    } else {
      prev = keys[lo - 1];
      next = keys[lo];
    }
  }
  const s = fr.timeAt(prev, "start") - delay,
    en = fr.timeAt(next - 1, "end") - delay;
  return { ...d, events: d.events.map((e) => (sel.has(e.id) ? { ...e, start: T(s, d), end: T(en, d) } : e)) };
}

/** Ctrl+6 เลื่อนบรรทัดที่เลือกทั้งหมดให้บรรทัดที่กำลังแก้เริ่มที่เฟรมที่แสดง ระยะห่างระหว่างบรรทัดเท่าเดิม */
export function shiftToFrame(
  d: SubDoc,
  sel: Set<number>,
  active: number,
  fr: Framerate,
  pos: number,
  delay: number,
): SubDoc {
  const a = d.events.find((e) => e.id === active);
  if (!a) return d;
  const by = Math.max(0, fr.timeAt(pos, "start")) - delay - a.start;
  return {
    ...d,
    events: d.events.map((e) => (sel.has(e.id) ? { ...e, start: T(e.start + by, d), end: T(e.end + by, d) } : e)),
  };
}

/** ทำให้เวลาต่อกัน · setStart เริ่มเท่าเวลาจบของบรรทัดก่อน · ไม่งั้นจบเท่าเวลาเริ่มของบรรทัดถัดไป
    เลือกบรรทัดเดียว ทำกับบรรทัดก่อนหรือถัดไปของบรรทัดนั้น (adjoin_lines ของ Aegisub) */
export function adjoin(d: SubDoc, sel: Set<number>, setStart: boolean): SubDoc {
  const ev = d.events.map((e) => ({ ...e }));
  let seen = 0,
    prevSel = false;
  for (let i = 0; i < ev.length; i++) {
    const cur = sel.has(ev[i].id);
    if (i > 0) {
      if (setStart && cur && (sel.size === 1 || prevSel)) ev[i].start = ev[i - 1].end;
      else if (!setStart && prevSel && (cur || sel.size === 1)) ev[i - 1].end = ev[i].start;
    }
    if (seen === sel.size) break;
    if (cur) seen++;
    prevSel = cur;
  }
  return {
    ...d,
    events: ev.map((e, i) => (e.start === d.events[i].start && e.end === d.events[i].end ? d.events[i] : e)),
  };
}
/** ทำให้เวลาต่อกันได้เฉพาะบรรทัดที่เลือกติดกัน (validate_adjoinable) */
export function adjoinable(d: SubDoc, sel: Set<number>) {
  if (!sel.size) return false;
  if (sel.size === 1 || sel.size === d.events.length) return true;
  const idx = d.events.map((e, i) => (sel.has(e.id) ? i : -1)).filter((i) => i >= 0);
  return idx.every((v, k) => k === 0 || v === idx[k - 1] + 1);
}

/* คำสั่งจัดบรรทัดของหน้าแก้ซับ แทรก ทำสำเนา แยก รวม เรียง ย้าย สลับ · หลักร่วมอยู่หัวไฟล์ lib/subCmds.ts */
import type { SubDoc, SubEvent } from "../api";
import type { Framerate } from "../vidFrames";
import { DEFAULT_DUR, T, fresh, newIds } from "./base";

/* ---------------------------------------------------------------- แทรก ทำสำเนา แยก รวม */

/** แทรกบรรทัดว่างก่อนหรือหลังบรรทัดที่กำลังแก้ ยาว 3 วินาทีแต่ไม่ล้ำบรรทัดอื่น · atVideo = เริ่มที่เวลาของภาพ (เวลาซับ) */
export function insertLine(
  d: SubDoc,
  active: number,
  after: boolean,
  atVideo: number | null,
): { doc: SubDoc; id: number } | null {
  const i = d.events.findIndex((e) => e.id === active);
  if (i < 0) return null;
  const a = d.events[i],
    id = newIds(d)();
  let start: number, end: number;
  if (atVideo != null) {
    start = atVideo;
    end = atVideo + DEFAULT_DUR;
  } else if (after) {
    start = a.end;
    end = start + DEFAULT_DUR;
    for (const e of d.events) if (e.start >= start) end = Math.min(end, e.start);
  } else {
    end = a.start;
    start = end - DEFAULT_DUR;
    for (const e of d.events) if (e.end <= end) start = Math.max(start, e.end);
  }
  const ne: SubEvent = fresh(
    { ...a, comment: false, layer: 0, actor: "", marginL: 0, marginR: 0, marginV: 0, effect: "", text: "", suffix: "" },
    id,
    { start: T(start, d), end: T(end, d) },
  );
  const events = d.events.slice();
  events.splice(after ? i + 1 : i, 0, ne);
  return { doc: { ...d, events }, id };
}

/** ทำสำเนาบรรทัดที่เลือก วางต่อท้ายแต่ละกลุ่มที่เลือกติดกัน · shift 1 แยกหลังเฟรมที่แสดง −1 แยกก่อนเฟรมที่แสดง (Ctrl+Shift+D Ctrl+D)
    เฟรมที่แสดงอยู่นอกช่วงบรรทัด สำเนาเป็นแค่เฟรมนั้น (duplicate_lines ของ Aegisub) */
export function duplicate(
  d: SubDoc,
  sel: Set<number>,
  shift: 0 | 1 | -1,
  fr: Framerate | null,
  pos: number | null,
  delay: number,
): { doc: SubDoc; sel: number[] } {
  const id = newIds(d);
  const out: SubEvent[] = [],
    made: number[] = [];
  const ev = d.events;
  for (let i = 0; i < ev.length;) {
    if (!sel.has(ev[i].id)) {
      out.push(ev[i]);
      i++;
      continue;
    }
    let j = i;
    while (j < ev.length && sel.has(ev[j].id)) j++;
    const olds = ev.slice(i, j).map((e) => ({ ...e }));
    const news = olds.map((e) => fresh(e, id()));
    if (shift && fr && pos != null)
      news.forEach((n, k) => {
        const o = olds[k];
        const os = fr.frameAt(o.start + delay, "start"),
          oe = fr.frameAt(o.end + delay, "end");
        if (pos < os || pos > oe) {
          n.start = T(fr.timeAt(pos, "start") - delay, d);
          n.end = T(fr.timeAt(pos, "end") - delay, d);
        } else if (shift < 0) {
          o.end = T(fr.timeAt(pos - 1, "end") - delay, d);
          n.start = T(fr.timeAt(pos, "start") - delay, d);
        } else {
          o.end = T(fr.timeAt(pos, "end") - delay, d);
          n.start = T(fr.timeAt(pos + 1, "start") - delay, d);
        }
      });
    olds.forEach((o, k) => out.push(o.end === ev[i + k].end ? ev[i + k] : o));
    out.push(...news);
    made.push(...news.map((n) => n.id));
    i = j;
  }
  return { doc: { ...d, events: out }, sel: made };
}

/** แยกบรรทัดที่กำลังแก้ตรงเคอร์เซอร์ (ตำแหน่งในข้อความดิบ) · estimate แบ่งเวลาตามสัดส่วนความยาวข้อความ · preserve สองบรรทัดเวลาเดิม · video ที่เฟรมที่แสดง */
export function splitAt(
  d: SubDoc,
  active: number,
  pos: number,
  mode: "estimate" | "preserve" | "video",
  fr: Framerate | null,
  vpos: number | null,
  delay: number,
): { doc: SubDoc; id: number } | null {
  const i = d.events.findIndex((e) => e.id === active);
  if (i < 0) return null;
  const a = d.events[i];
  // Aegisub ตัดแค่ช่องว่าง ช่องพิมพ์ของเราแสดง \N เป็นการขึ้นบรรทัดจริง เคอร์เซอร์ต้นบรรทัดที่สองจึงต้องตัด \N ที่ค้างด้วย
  const t1 = a.text.slice(0, pos).replace(/(\s|\\[Nn])+$/, ""),
    t2 = a.text.slice(pos).replace(/^(\s|\\[Nn])+/, "");
  const id = newIds(d)();
  const n1 = { ...a, text: t1 },
    n2 = fresh(a, id, { text: t2 });
  if (mode === "estimate") {
    const len = t1.length + t2.length;
    if (len) {
      const at = Math.trunc((a.end - a.start) * (t1.length / len)) + a.start;
      n1.end = n2.start = T(at, d);
    }
  } else if (mode === "video" && fr && vpos != null) {
    const f = Math.min(Math.max(fr.frameAt(a.start + delay, "start"), vpos), fr.frameAt(a.end + delay, "end"));
    n1.end = n2.start = T(fr.timeAt(f, "end") - delay, d);
  }
  const events = d.events.slice();
  events.splice(i, 1, n1, n2);
  return { doc: { ...d, events }, id };
}

/** รวมบรรทัดที่เลือกเป็นบรรทัดแรก · concat ต่อข้อความด้วยเว้นวรรค · keepFirst เก็บข้อความบรรทัดแรก · เวลาจบมากสุด (combine_lines) */
export function join(d: SubDoc, sel: Set<number>, keepFirst: boolean): { doc: SubDoc; id: number } | null {
  const lines = d.events.filter((e) => sel.has(e.id));
  if (lines.length < 2) return null;
  const first = lines[0];
  const merged = {
    ...first,
    text: keepFirst ? first.text : lines.map((e) => e.text).join(" "),
    end: Math.max(...lines.map((e) => e.end)),
  };
  const drop = new Set(lines.slice(1).map((e) => e.id));
  return {
    doc: { ...d, events: d.events.filter((e) => !drop.has(e.id)).map((e) => (e.id === first.id ? merged : e)) },
    id: first.id,
  };
}

/* ---------------------------------------------------------------- เรียง ย้าย สลับ */

export type SortKey = "start" | "end" | "style" | "actor" | "effect" | "layer";
const cmp: Record<SortKey, (a: SubEvent, b: SubEvent) => number> = {
  start: (a, b) => a.start - b.start,
  end: (a, b) => a.end - b.end,
  layer: (a, b) => a.layer - b.layer,
  style: (a, b) => (a.style < b.style ? -1 : a.style > b.style ? 1 : 0),
  actor: (a, b) => (a.actor < b.actor ? -1 : a.actor > b.actor ? 1 : 0),
  effect: (a, b) => (a.effect < b.effect ? -1 : a.effect > b.effect ? 1 : 0),
};
/** เรียงแบบคงลำดับเดิมเมื่อค่าเท่ากัน · onlySel เรียงแต่ละกลุ่มที่เลือกติดกันแยกกัน ที่เหลืออยู่ที่เดิม (AssFile::Sort) */
export function sortLines(d: SubDoc, key: SortKey, sel: Set<number> | null): SubDoc {
  const c = cmp[key];
  if (!sel) return { ...d, events: d.events.slice().sort(c) };
  const ev = d.events.slice();
  for (let i = 0; i < ev.length;) {
    if (!sel.has(ev[i].id)) {
      i++;
      continue;
    }
    let j = i;
    while (j < ev.length && sel.has(ev[j].id)) j++;
    const part = ev.slice(i, j).sort(c);
    ev.splice(i, j - i, ...part);
    i = j;
  }
  return { ...d, events: ev };
}

/** ย้ายบรรทัดที่เลือกขึ้นหรือลงหนึ่งแถว (move_one ของ Aegisub) · ไม่มีที่ให้ย้ายคืนเอกสารเดิม */
export function moveLines(d: SubDoc, sel: Set<number>, dir: -1 | 1): SubDoc {
  const ev = dir < 0 ? d.events.slice() : d.events.slice().reverse();
  let prev = -1,
    moved = 0;
  for (let i = 0; i < ev.length; i++) {
    if (!sel.has(ev[i].id)) prev = i;
    else if (prev >= 0) {
      [ev[i], ev[prev]] = [ev[prev], ev[i]];
      prev = i;
      if (++moved === sel.size) break;
    }
  }
  if (!moved) return d;
  return { ...d, events: dir < 0 ? ev : ev.reverse() };
}

/** สลับสองบรรทัดที่เลือก */
export function swapLines(d: SubDoc, sel: Set<number>): SubDoc {
  const idx = d.events.map((e, i) => (sel.has(e.id) ? i : -1)).filter((i) => i >= 0);
  if (idx.length !== 2) return d;
  const ev = d.events.slice();
  [ev[idx[0]], ev[idx[1]]] = [ev[idx[1]], ev[idx[0]]];
  return { ...d, events: ev };
}

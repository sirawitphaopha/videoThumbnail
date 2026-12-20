/* คัดลอก วาง วางทับ ของหน้าแก้ซับ · หลักร่วมอยู่หัวไฟล์ lib/subCmds.ts */
import type { SubDoc, SubEvent } from "../api";
import { fmtTime, isAss, parseTime } from "../subText";
import { T, fresh, newIds } from "./base";

/* ---------------------------------------------------------------- คัดลอก วาง */

const assTime = (ms: number) => fmtTime(ms, "ass");
/** บรรทัดเป็นข้อความแบบบรรทัด Dialogue ของ ASS (GetEntryData) · ซับ SRT ขึ้นบรรทัดเป็น \N */
export function copyText(d: SubDoc, sel: Set<number>) {
  const ass = isAss(d);
  return d.events
    .filter((e) => sel.has(e.id))
    .map((e) => {
      const text = ass ? e.text : e.text.replace(/\r?\n/g, "\\N");
      const f = (s: string) => s.replace(/,/g, ";");
      return `${e.comment ? "Comment" : "Dialogue"}: ${e.layer},${assTime(e.start)},${assTime(e.end)},${f(ass ? e.style || "Default" : "Default")},${f(e.actor)},${e.marginL},${e.marginR},${e.marginV},${f(e.effect)},${text}`;
    })
    .join("\r\n");
}

/** อ่านข้อความที่วาง · บรรทัด Dialogue หรือ Comment ของ ASS ได้ทุกช่อง บรรทัดอื่นเป็นข้อความของบรรทัดใหม่ (get_dialogue ของ Aegisub) */
export function parsePaste(d: SubDoc, text: string, base: SubEvent): SubEvent[] {
  const id = newIds(d);
  const ass = isAss(d);
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^(Dialogue|Comment):\s*(.*)$/.exec(l);
      if (m) {
        const p = m[2].split(",");
        if (p.length >= 10) {
          const [layer, s, e, style, actor, ml, mr, mv, effect] = p;
          const txt = p.slice(9).join(",");
          const st = parseTime(s),
            en = parseTime(e);
          if (st != null && en != null) {
            return fresh(base, id(), {
              comment: m[1] === "Comment",
              layer: parseInt(layer, 10) || 0,
              start: T(st, d),
              end: T(en, d),
              style: ass ? style : base.style,
              actor: ass ? actor : "",
              marginL: parseInt(ml, 10) || 0,
              marginR: parseInt(mr, 10) || 0,
              marginV: parseInt(mv, 10) || 0,
              effect: ass ? effect : "",
              text: ass ? txt : txt.replace(/\\N/g, "\n"),
            });
          }
        }
      }
      return fresh(base, id(), {
        comment: false,
        layer: 0,
        start: 0,
        end: 0,
        actor: "",
        marginL: 0,
        marginR: 0,
        marginV: 0,
        effect: "",
        text: l,
        suffix: "",
      });
    });
}

/** ช่องที่วางทับได้ (Tool/Paste Lines Over/Fields ของ Aegisub เรียงตามนี้) */
export const OVER_FIELDS = [
  "comment",
  "layer",
  "start",
  "end",
  "style",
  "actor",
  "marginL",
  "marginR",
  "marginV",
  "effect",
  "text",
] as const;
export type OverField = (typeof OVER_FIELDS)[number];
/** วางทับ เฉพาะช่องที่เลือก · เลือกไว้บรรทัดเดียว ทับตั้งแต่บรรทัดที่กำลังแก้ลงไป · เลือกหลายบรรทัด ทับเฉพาะบรรทัดที่เลือกตามลำดับในตาราง (edit_line_paste_over) */
export function pasteOver(
  d: SubDoc,
  sel: Set<number>,
  active: number,
  lines: SubEvent[],
  fields: Set<OverField>,
): { doc: SubDoc; n: number } {
  const i0 = d.events.findIndex((e) => e.id === active);
  const at =
    sel.size >= 2
      ? d.events.map((e, i) => (sel.has(e.id) ? i : -1)).filter((i) => i >= 0)
      : i0 < 0
        ? []
        : d.events.map((_, i) => i).filter((i) => i >= i0);
  const events = d.events.slice();
  let n = 0;
  for (let k = 0; k < lines.length && k < at.length; k++) {
    const old = events[at[k]],
      src = lines[k];
    const nx = { ...old } as SubEvent & Record<string, unknown>;
    for (const f of fields) (nx as Record<string, unknown>)[f] = src[f];
    events[at[k]] = nx;
    n++;
  }
  return { doc: n ? { ...d, events } : d, n };
}

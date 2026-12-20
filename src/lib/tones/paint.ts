/* ทาสีตามโทนลงหน้าจอ · กฎในไฟล์สไตล์ที่เขียนสีตรง ๆ กับสีที่ฝังในแท็ก (inline) และของที่เพิ่งวาด
   แยกจาก tones.ts ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) */
import { isParked, liveAll } from "../liveDom";
import { mapColors } from "./color";
import type { Tone } from "./list";

let tone: Tone | null = null;
/** ตั้งโทนที่จะทา · ยังไม่ทาจนกว่าเรียก paint */
export const setPaintTone = (t: Tone) => {
  tone = t;
};
const conv = (val: string, bg = false) => (tone ? mapColors(tone, val, bg) : val);

const saved: [CSSStyleRule, string, string, string][] = [];
const seen = new WeakSet<CSSRule>();
function walk(rules: CSSRuleList) {
  for (const r of Array.from(rules)) {
    const sr = r as CSSStyleRule;
    if (sr.style && !seen.has(r)) {
      seen.add(r);
      for (let i = 0; i < sr.style.length; i++) {
        const p = sr.style[i];
        if (p.startsWith("--") || p === "box-shadow" || p === "text-shadow") continue;
        const v = sr.style.getPropertyValue(p);
        if (/rgb|#[0-9a-f]{6}/i.test(v)) saved.push([sr, p, v, sr.style.getPropertyPriority(p)]);
      }
    }
    const inner = (r as CSSGroupingRule).cssRules;
    if (inner) walk(inner);
  }
}
/** เก็บกฎสีของชุดสไตล์ · ชุดที่จำนวนกฎเท่าเดิมไล่ไปแล้ว ไม่ไล่ซ้ำ (BUGS ข้อ 693.2 เดิมไล่ทุกกฎทุกครั้งที่จอเปลี่ยน) */
const walked = new WeakMap<CSSStyleSheet, number>();
const collect = () => {
  for (const sh of Array.from(document.styleSheets)) {
    try {
      const n = sh.cssRules.length;
      if (walked.get(sh) === n) continue;
      walk(sh.cssRules);
      walked.set(sh, n);
    } catch {
      /* ข้ามชุดที่อ่านไม่ได้ */
    }
  }
};
const inlineOrig = new WeakMap<
  Element,
  {
    tone?: Tone | null;
    style: string | null;
    stroke: string | null;
    fill: string | null;
    wrote: { stroke: string | null; fill: string | null; style: string | null };
  }
>();
const INLINE = "[style], svg[stroke], svg [stroke], svg[fill], svg [fill]";
export const paintInline = () => paintEls(liveAll<Element>(INLINE));
/** ของที่เพิ่งวาด แปลงสีก่อนขึ้นจอเลย · เดิมรอ 60 ms หลังขึ้นจอ ไอคอนขึ้นสีเดิมก่อนแล้วเปลี่ยนเป็นสีตามโทนให้เห็น (BUGS ข้อ 713) */
export function paintAdded(list: MutationRecord[]) {
  const els: Element[] = [];
  for (const m of list)
    for (const n of m.addedNodes) {
      if (!(n instanceof Element) || !n.isConnected || isParked(n)) continue;
      if (n.matches(INLINE)) els.push(n);
      els.push(...n.querySelectorAll(INLINE));
    }
  if (els.length) paintEls(els);
}
function paintEls(els: Element[]) {
  const root = document.getElementById("root");
  els.forEach((e) => {
    if (!root?.contains(e) || e === root || e.closest(".cover, .dposter, [data-keepcolor]")) return;
    let o = inlineOrig.get(e);
    if (!o) {
      o = {
        style: e.getAttribute("style"),
        stroke: e.getAttribute("stroke"),
        fill: e.getAttribute("fill"),
        wrote: { stroke: null, fill: null, style: null },
      };
      o.wrote = { stroke: o.stroke, fill: o.fill, style: o.style };
      inlineOrig.set(e, o);
    }
    // แปลงให้โทนนี้แล้วและไม่มีใครแก้ต่อ ข้าม · เดิมเขียนสีเดิมทับทุกชิ้นทุกครั้งที่จอเปลี่ยน เบราว์เซอร์คิดสไตล์ใหม่เปล่า ๆ (BUGS ข้อ 713)
    if (
      o.tone === tone &&
      e.getAttribute("style") === o.wrote.style &&
      e.getAttribute("stroke") === o.wrote.stroke &&
      e.getAttribute("fill") === o.wrote.fill
    )
      return;
    // หน้าจอเปลี่ยนสีเอง (เช่นลำโพงที่ปิดเป็นสีขาว) ถือค่าใหม่เป็นต้นฉบับ ไม่เอาสีเก่าทับ
    for (const a of ["stroke", "fill"] as const) {
      const cur = e.getAttribute(a);
      if (cur !== o.wrote[a]) o[a] = cur;
      const c = o[a],
        next = c && c[0] === "#" && c.length === 7 ? conv(c) : cur;
      if (next !== cur && next !== null) e.setAttribute(a, next);
      o.wrote[a] = next;
    }
    // แปลงจากค่าต้นฉบับที่จำไว้ทุกครั้งแบบ stroke fill · เดิมแปลงจากค่าที่แปลงไปแล้ว โทนมืดกลับด้านซ้ำ พื้นการ์ดสลับมืดสว่างทุกครั้งที่หน้าวาดของใหม่
    // และเปลี่ยนกลับโทนสว่างแล้วสีมืดค้าง (AUDIT ข้อ 32) · หน้าจอเปลี่ยน style เอง ถือค่าใหม่เป็นต้นฉบับ
    const curS = e.getAttribute("style");
    if (curS !== o.wrote.style) o.style = curS;
    if (o.style && /rgb|#[0-9a-f]{6}/i.test(o.style)) {
      const next = o.style
        .split(";")
        .map((d) => conv(d, /^\s*background/.test(d)))
        .join(";");
      // ตัวจริงมีกติกาความปลอดภัย (CSP) ห้ามเขียนแอตทริบิวต์ style ชิ้นจะเสียสไตล์ ต้องเขียนผ่าน cssText
      if (next !== curS) (e as HTMLElement).style.cssText = next;
    }
    o.wrote.style = e.getAttribute("style");
    o.tone = tone;
  });
}
/** กฎที่แปลงสีให้โทนนี้แล้วกี่ข้อ · เขียนซ้ำทั้งที่สีเดิม ทั้งโปรแกรมต้องคิดสไตล์ใหม่ทุกครั้งที่กด (BUGS ข้อ 693.2) */
let done = 0,
  doneTone: Tone | null = null;
export function paint() {
  collect();
  if (doneTone !== tone) {
    doneTone = tone;
    done = 0;
  }
  for (; done < saved.length; done++) {
    const [r, p, v, pr] = saved[done];
    r.style.setProperty(p, conv(v, p.startsWith("background")), pr);
  }
  paintInline();
}

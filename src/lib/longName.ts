/* ชื่อที่ยาวเกินช่อง แทนจุดสามจุด (BUGS ข้อ 51 ส่วนที่ค้าง · มอคอัป docs/mockups/ellipsis-pick.html)
   พี่กันเลือก 15 พ.ย. 2569 "เอาทุกตัว กดเปลี่ยนได้ที่หน้าตังค่า เเต่เเบบ 4 คือตัวหลัก"
   slide แบบ 4 จางท้าย ชี้แล้วชื่อค่อย ๆ เลื่อนให้อ่านจบ (ค่าตั้งต้น) · fade แบบ 2 จางท้าย
   year แบบ 3 ชื่อใต้ปกจางกลางชื่อ เก็บปีไว้ท้าย · two แบบ 1 ชื่อใต้ปกขึ้นสองบรรทัด · สองแบบนี้จุดอื่นจางท้ายแบบ 2
   ตัวกลางที่เดียว ดูทุกจุดที่เคยตัดท้ายเป็นจุดสามจุด (LONG_SEL) ติดป้าย data-ov ให้กล่องที่ชื่อล้น แล้ว app.css จัดตามแบบ
   data-ov="m" จางด้วยหน้ากาก · "c" กล่องมีพื้นหรือเส้นขอบ จางแล้วพื้นหายไปด้วย จึงตัดเฉย ๆ แล้วเลื่อนตอนชี้
   เก็บในเครื่อง (long-name) แบบเดียวกับค่าตั้งของหน้ากราฟ */
import { useEffect, useState } from "react";
import { isParked, liveAll, onPageShown } from "./liveDom";

export type LongName = "slide" | "fade" | "year" | "two";
const KEY = "long-name";
const MODES: LongName[] = ["slide", "fade", "year", "two"];

/** ทุกจุดที่เคยตัดท้ายเป็นจุดสามจุด · จุดใหม่ที่ตัดชื่อยาวเพิ่มที่นี่ · ตัดด้วย style ในแท็กให้ใส่ data-elip
    (เดิมหาจากข้อความใน style เบราว์เซอร์ต้องแปลงสไตล์ทุกชิ้นเป็นข้อความก่อน กิน 16 ms ต่อการกด BUGS ข้อ 693.2) */
export const LONG_SEL = [
  ".bn1",
  ".lvchips .ft",
  ".lvchips.tight .lvchip",
  ".runline .runtxt b",
  ".runline .runl1",
  ".runline .runl2",
  ".fchip .nm",
  ".lab span",
  ".wavelg .lgnote",
  ".thanklink",
  ".psdchecks .psdck-txt",
  ".cpcmp-grid .a",
  ".cpcmp-grid .b",
  ".avchip .nm",
  ".avchip .meta",
  ".lrow .en",
  ".avfoot-sum",
  ".cqrow .nm",
  ".cqrow .dt",
  ".cmpchip .meta",
  ".cmpchip .nm .nmtx",
  "[data-extract] .xdest > b",
  ".subpage-bar .subpage-name",
  ".pathline b",
  ".lname .fn",
  "[data-subedit] .se-grid .se-cut",
  ".se-saveas .se-path",
  ".se-auto .se-cut",
  ".se-fontlist button",
  "[data-subedit] .se-pgs .se-path",
  ".mm-head",
  ".mm-item .mm-lbl",
  ".gtop-bar .gname .dd > span:first-child",
  ".galit b",
  ".galgname",
  ".galttl-t",
  "[data-gallery] .gcap .galname",
  ".opt-t",
  ".dd-t",
  "[data-elip]",
].join(",");

export function longNameNow(): LongName {
  try {
    const v = localStorage.getItem(KEY) as LongName | null;
    if (v && MODES.includes(v)) return v;
  } catch {
    /* ไม่มีที่เก็บ */
  }
  return "slide";
}

const subs = new Set<(v: LongName) => void>();
export function setLongName(v: LongName) {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* เก็บไม่ได้ ใช้ค่านี้ถึงปิดโปรแกรม */
  }
  document.documentElement.dataset.longname = v;
  subs.forEach((f) => f(v));
  schedule();
}
export function useLongName(): LongName {
  const [v, setV] = useState(longNameNow);
  useEffect(() => {
    subs.add(setV);
    return () => {
      subs.delete(setV);
    };
  }, []);
  return v;
}

/** กล่องที่มีพื้นหรือเส้นขอบ จางด้วยหน้ากากแล้วพื้นหายไปด้วย */
const hasBox = (cs: CSSStyleDeclaration) => {
  const bg = cs.backgroundColor;
  const clear = bg === "transparent" || /rgba\([^)]*,\s*0\)$/.test(bg);
  return !clear || (parseFloat(cs.borderRightWidth) > 0 && cs.borderRightStyle !== "none");
};

/** ดูทุกกล่องว่าชื่อล้นไหม แล้วติดป้าย · ชื่อใต้ปกแบบสองบรรทัดดูความสูง */
function scan() {
  pending = false;
  measure(liveAll(LONG_SEL));
}
function measure(els: HTMLElement[]) {
  const two = document.documentElement.dataset.longname === "two";
  for (const el of els) {
    if (!watched.has(el)) {
      watched.add(el);
      sizeObs?.observe(el);
    }
    // ของนอกจอที่ยังไม่จัดวาง (offscreen.css) ถามขนาดแล้วเบราว์เซอร์ต้องจัดวางให้ทันที ข้ามไว้ เลื่อนมาถึงแล้วดูใหม่
    if (!el.isConnected || !el.checkVisibility({ contentVisibilityAuto: true }) || el.clientWidth === 0) continue;
    // กำลังชี้ ชื่อกำลังเลื่อน ไม่วัดใหม่ · เดิมวัดระหว่างเลื่อนได้ความกว้างสั้นลงตามระยะที่เลื่อนไปแล้ว ระยะเป้าหมายหดเรื่อย ๆ
    // ชื่อบนการ์ดชั้นวางเลื่อนไปนิดเดียวแล้วหยุด (BUGS ข้อ 257 "เอาเมาส์ไปชี้เเล้วมันไม่วิ่งๆเลย" · ต้นเหตุเดียวกับหัวเมนู 203.35)
    if (el.dataset.ov && (el.matches(":hover") || !!el.closest(".book:hover, .opt.hi, .dd:hover"))) continue;
    const tall = two && el.classList.contains("bn1");
    // แบบเก็บปีไว้ท้าย ส่วนชื่อเรื่องเป็นกล่องลูกที่ล้นแทนตัวกล่องเอง
    const inner = el.querySelector<HTMLElement>(".bn1-t");
    const box = inner ?? el;
    const over = tall ? el.scrollHeight > el.clientHeight + 1 : box.scrollWidth > box.clientWidth + 1;
    if (!over) {
      if (el.dataset.ov) {
        delete el.dataset.ov;
        el.style.removeProperty("--ov");
        el.style.removeProperty("--ovt");
      }
      continue;
    }
    const cs = getComputedStyle(el);
    const kind = tall ? "t" : cs.direction === "rtl" ? "r" : hasBox(cs) ? "c" : "m";
    if (el.dataset.ov !== kind) el.dataset.ov = kind;
    // ระยะที่ต้องเลื่อนให้เห็นท้ายชื่อ ความเร็วราว 60 จุดต่อวินาที
    // ระยะที่เลื่อนไปแล้ว (text-indent ติดลบ) บวกกลับ ความกว้างที่วัดได้ไม่หดตามจังหวะเลื่อน (BUGS ข้อ 257)
    const moved = Math.max(0, -parseFloat(cs.textIndent) || 0);
    const dist = box.scrollWidth - box.clientWidth + moved + 16;
    el.style.setProperty("--ov", dist + "px");
    el.style.setProperty("--ovt", Math.max(1.2, dist / 60).toFixed(2) + "s");
  }
}
let pending = false;
// กรอบกว้างหรือแคบลงเองโดยเนื้อหาไม่เปลี่ยน (พับเมนูซ้าย แผงข้างเปิดปิด) ต้องวัดใหม่ ไม่งั้นป้ายจางค้าง (เจอตอนแก้ BUGS ข้อ 146)
const watched = new WeakSet<HTMLElement>();
const sizeObs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver((l) => soon(l.map((x) => x.target)));
/** วัดเฉพาะกล่องที่ระบุในเฟรมถัดไป ไม่รอรอบใหญ่ · หลายเหตุการณ์ในเฟรมเดียวรวมเป็นรอบเดียว */
const fresh = new Set<Element>();
function soon(els: Iterable<Element>) {
  const idle = !fresh.size;
  for (const e of els) fresh.add(e);
  if (idle && fresh.size)
    requestAnimationFrame(() => {
      const l = [...fresh] as HTMLElement[];
      fresh.clear();
      measure(l);
    });
}
/** ชื่อที่เพิ่งใส่กับชื่อที่ข้อความเปลี่ยน เช่น รหัสที่แกะได้มาแทนชื่อไฟล์ ป้ายจางของข้อความเก่าต้องไม่ค้าง (BUGS ข้อ 713) */
function touched(list: MutationRecord[]): Set<Element> {
  const out = new Set<Element>();
  for (const m of list) {
    const at = m.target instanceof Element ? m.target : m.target.parentElement,
      own = at?.closest(LONG_SEL);
    if (own && !isParked(own)) out.add(own);
    for (const n of m.addedNodes)
      if (n instanceof Element && n.isConnected && !isParked(n)) {
        if (n.matches(LONG_SEL)) out.add(n);
        n.querySelectorAll(LONG_SEL).forEach((e) => out.add(e));
      }
  }
  return out;
}
/** ครั้งแรกดูในเฟรมถัดไปเลย · จอเปลี่ยนติดกันหลายเฟรม (ตัวเลขวิ่ง รายการไหลเข้า) ดูห่างกันอย่างน้อย 120 ms */
let last = 0;
function schedule() {
  if (pending) return;
  pending = true;
  const wait = 120 - (performance.now() - last);
  const go = () =>
    requestAnimationFrame(() => {
      last = performance.now();
      scan();
    });
  if (wait > 0) window.setTimeout(go, wait);
  else go();
}

/** แถวที่เพิ่งถูกจัดวางเพราะเลื่อนมาถึงหรือเพิ่งขึ้นจอ วัดเฉพาะแถวนั้นในเฟรมถัดไป
    เดิมรอรอบ 120 ms ชื่อยาวขึ้นแบบโดนตัดก่อน แล้วค่อยจางท้ายให้เห็น (BUGS ข้อ 713) */
function laidOut(e: Event) {
  if ((e as ContentVisibilityAutoStateChangeEvent).skipped || !(e.target instanceof Element)) return;
  soon(e.target.querySelectorAll(LONG_SEL));
}

/** เรียกครั้งเดียวตอนเปิดโปรแกรม (main.tsx) · ดูใหม่เมื่อหน้าจอเปลี่ยน ขนาดหน้าต่างเปลี่ยน หรือฟอนต์โหลดเสร็จ */
export function startLongName() {
  document.documentElement.dataset.longname = longNameNow();
  new MutationObserver((l) => {
    soon(touched(l));
    // แค่ข้อความเปลี่ยน เช่น เวลาเดิน วัดชิ้นนั้นพอ ไม่ต้องค้นทั้งหน้าจอทุกวินาที (BUGS ข้อ 1424.1)
    if (l.some((m) => m.type === "childList")) schedule();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener("resize", schedule);
  onPageShown(schedule);
  document.addEventListener("contentvisibilityautostatechange", laidOut, true);
  document.fonts?.ready.then(schedule).catch(() => {});
  schedule();
  // ตัวตรวจเรียกได้ (check-longname)
  (window as unknown as Record<string, unknown>).__longName = { set: setLongName, now: longNameNow, scan };
}

/* โทนสีทั้งโปรแกรม เลือกในหน้าตั้งค่า (พี่กันสั่ง 8 พ.ย. 2569 "เอาโทนสีนี้ ไปใส่ตั้งค่า พร้อมรูป")
   ไฟล์สไตล์ของโปรแกรมเขียนสีชมพูตรง ๆ หลายร้อยจุด จึงเปลี่ยนตอนรัน ตั้งตัวแปรหลัก แล้วแปลงสีตระกูลชมพูในกฎกับ inline ตาม hue ของสีเน้น
   สีสถานะ เขียว เหลือง แดง ฟ้า กับสีในรูปโปสเตอร์และกราฟเสียงไม่แตะ · ยกจากมอคอัป theme-live ที่พี่กันเลือกดูแล้ว */
/* แบ่งเป็น tones/list.ts (รายชื่อโทน) tones/color.ts (คิดเลขสี) tones/paint.ts (ทาลงหน้าจอ) ไฟล์นี้เลือกโทนและจำไว้ (BUGS ข้อ 840.1) */
import { onPageShown } from "./liveDom";
import { TONES, type Tone } from "./tones/list";
import { paint, paintAdded, paintInline, setPaintTone } from "./tones/paint";

export { TONES, type Tone } from "./tones/list";
export { minContrast, ratio } from "./tones/color";

export const DEFAULT_TONE = "quartz";
const KEY = "ms.tone";

// กฎของเมนูซ้าย · แยกเป็นชุดสไตล์ต่างหาก ไม่ปนกับกฎที่ถูกแปลงสี
const sheet = new CSSStyleSheet();
let watching = false;
export function applyTone(id: string) {
  const t = TONES.find((x) => x.id === id) ?? TONES[0];
  setPaintTone(t);
  const v = t.v,
    root = document.documentElement.style;
  const VARS: Record<string, string> = {
    "--bg": v.canvas,
    "--ink": v.txt,
    "--muted": v.txt2,
    "--win": v.surface,
    "--win2": v.panel,
    "--line": v.line,
    "--txt": v.txt,
    "--txt2": v.txt2,
    "--txt3": v.txt3,
    "--accent": v.accent,
    "--accent-d": v["accent-h"],
    "--accent-soft": v.soft,
    "--accent-ink": v["soft-ink"],
    "--info-soft": v.soft,
    "--info-ink": v["soft-ink"],
    "--ok-soft": v["ok-bg"],
    "--ok-ink": v["ok-ink"],
    // สีจางตอนชี้เมนูซ้ายผสมกับพื้นเมนูของแต่ละโทน (layout.css · BUGS ข้อ 869)
    "--side-bg": v.side,
    "--side-txt2": v["side-txt2"],
    "--warn-soft": v["warn-bg"],
    "--warn-ink": v["warn-ink"],
    "--bad-soft": v["bad-bg"],
    "--bad-ink": v["bad-ink"],
  };
  for (const [k, c] of Object.entries(VARS)) root.setProperty(k, c);
  const [from = "", to = ""] = t.btn ?? [];
  root.setProperty("--btn-a", from);
  root.setProperty("--btn-b", to);
  sheet.replaceSync(`html,body{background:${v.canvas}}
.side{background:${v.side}!important;color:${v["side-txt"]}!important;border-color:${v["side-line"]}!important}
.side .brand{color:${v["side-brand"]}!important}
.side .nav:not(.on){color:${v["side-txt"]}!important;background-color:transparent}
.side .nav:not(.on):hover{color:${v["side-ontxt"]}!important}
.side .foot{color:${v["side-txt2"]}!important}`);
  if (!document.adoptedStyleSheets.includes(sheet))
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  paint();
  try {
    localStorage.setItem(KEY, t.id);
    // public/first-paint.js อ่านก่อนหน้าโหลดเสร็จ เปิดโทนกลางคืนแล้วไม่แวบสว่าง (BUGS ข้อ 1508)
    localStorage.setItem("ms.tone.bg", v.canvas);
  } catch {
    /* ที่เก็บของหน้าใช้ไม่ได้ ไม่เป็นไร */
  }
  if (!watching) {
    watching = true;
    // ของที่วาดใหม่กับไฟล์สไตล์ที่โหลดทีหลัง ต้องได้สีตามโทนด้วย
    let timer = 0;
    const later = () => {
      clearTimeout(timer);
      timer = window.setTimeout(paint, 60);
    };
    new MutationObserver((l) => {
      paintAdded(l);
      later();
    }).observe(document, { childList: true, subtree: true });
    // หน้าที่ซ่อนอยู่ไม่ได้แปลงสี กลับขึ้นจอแล้วแปลงก่อนวาด ไม่กะพริบสีเดิม
    onPageShown(paintInline);
    window.addEventListener("load", paint);
  }
}
/** ใช้โทนที่จำไว้ก่อนวาดหน้าแรก จอจะได้ไม่กะพริบสีเดิม */
export function applySavedTone() {
  let id = DEFAULT_TONE;
  try {
    id = localStorage.getItem(KEY) ?? DEFAULT_TONE;
  } catch {
    /* ใช้ค่าตั้งต้น */
  }
  applyTone(id);
}
// หน้าเลือกโทนในมอคอัปเรียกตัวนี้ข้ามกรอบ
(window as unknown as { __applyTone: (t: Tone | string) => void }).__applyTone = (t) =>
  applyTone(typeof t === "string" ? t : t.id);

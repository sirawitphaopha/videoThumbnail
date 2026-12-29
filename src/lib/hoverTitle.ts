/* กล่องข้อความตอนชี้ที่วาดในหน้าโปรแกรม แทนกล่อง title ของ Windows (BUGS ข้อ 257.5 257.6 พี่กันสั่ง "เปลี่ยนเลย")
   กล่อง title ของ Windows ขึ้นแล้วหน้าโปรแกรมหยุดวาดภาพใหม่ ชื่อบนการ์ดที่กำลังวิ่งค้างที่ต้นชื่อ (เห็นในวิดีโอของพี่กัน)
   ใช้: ใส่ data-htitle="ข้อความ" แทน title · ขึ้นหลังชี้ 600 ms ใกล้เมาส์ วัดขอบจอก่อนวาง (สกิล popup-fit) ไม่รับเมาส์ ของข้างใต้ยังนับว่าถูกชี้
   ซ่อนเมื่อเมาส์ออก กดเมาส์ เลื่อนหน้า หรือกดแป้น */
import { codeParts } from "./codeParts";

const DELAY = 600;
let tip: HTMLDivElement | null = null;
let cur: HTMLElement | null = null;
let timer = 0;
let mx = 0,
  my = 0;

function hide() {
  window.clearTimeout(timer);
  cur = null;
  if (tip) tip.hidden = true;
}

function place() {
  if (!tip) return;
  const gap = 8,
    r = tip.getBoundingClientRect();
  // ใต้ขวาของเมาส์ ล้นขวาย้ายไปซ้าย ล้นล่างย้ายขึ้นเหนือเมาส์ ไม่ทับขอบจอ
  let x = mx + 12,
    y = my + 20;
  if (x + r.width > innerWidth - gap) x = Math.max(gap, mx - 12 - r.width);
  if (y + r.height > innerHeight - gap) y = Math.max(gap, my - 12 - r.height);
  // มีของที่ห้ามบัง เช่นหน้าปกที่ดึงออกจากชั้น วางใต้ของนั้น ไม่พอที่วางเหนือ (BUGS ข้อ 1399.9)
  const keep = document.querySelector("[data-hclear]")?.getBoundingClientRect();
  if (keep && x < keep.right && x + r.width > keep.left && y < keep.bottom && y + r.height > keep.top) {
    x = Math.max(gap, Math.min(keep.left, innerWidth - gap - r.width));
    y = keep.bottom + gap;
    if (y + r.height > innerHeight - gap) y = Math.max(gap, keep.top - gap - r.height);
  }
  tip.style.left = `${Math.round(x)}px`;
  tip.style.top = `${Math.round(y)}px`;
}

/** รหัสหนังในกล่องหน้าตาเดียวกับ JavCode ที่อื่น กล่องนี้ไม่ได้วาดด้วย React (BUGS ข้อ 1298.9) */
function codeTag(code: string) {
  const e = document.createElement("span");
  e.className = "jcode";
  e.textContent = code;
  return e;
}

function show(el: HTMLElement) {
  const text = el.dataset.htitle;
  if (!text) return;
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "htip";
    tip.setAttribute("role", "tooltip");
    tip.dataset.htip = "";
    document.body.appendChild(tip);
  }
  tip.replaceChildren(...codeParts(text).map((x) => (x.code ? codeTag(x.text) : x.text)));
  tip.hidden = false;
  place();
}

export function installHoverTitle() {
  document.addEventListener(
    "mouseover",
    (e) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>("[data-htitle]") ?? null;
      if (el === cur) return;
      hide();
      if (!el) return;
      cur = el;
      // เมาส์จอดนิ่งแล้วของเลื่อนมาอยู่ใต้เมาส์ ไม่มี mousemove บอกตำแหน่ง (BUGS ข้อ 1390.1)
      mx = e.clientX;
      my = e.clientY;
      timer = window.setTimeout(() => {
        if (cur === el && el.isConnected) show(el);
      }, DELAY);
    },
    true,
  );
  document.addEventListener(
    "mousemove",
    (e) => {
      mx = e.clientX;
      my = e.clientY;
    },
    true,
  );
  document.addEventListener("mouseleave", hide);
  for (const ev of ["mousedown", "wheel", "keydown", "scroll", "blur"]) window.addEventListener(ev, hide, true);
}

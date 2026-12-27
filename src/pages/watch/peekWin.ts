/* ภาพตัวอย่างบนแถบเวลาในหน้าต่างของ Windows ที่ลอยเหนือภาพหนัง (BUGS ข้อ 1260 · src-tauri/src/video/mpvplay/peekwin.rs)
   ภาพหนังอยู่ในหน้าต่างที่ทับหน้าจอ เดิมเจาะช่องให้เห็นภาพตัวอย่างข้างใต้ เลื่อนเร็วแล้วช่องกับภาพไม่ตรงกัน เห็นกรอบดำหรือภาพแคบ
   ที่นี่วาดกล่องเดียวกันลง canvas ตามตำแหน่งและสไตล์ของกล่องบนหน้าจอ แล้วส่งพิกเซลพร้อมตำแหน่งไปในคำสั่งเดียว */
import { inApp, vidApi } from "../../lib/api";

/** เผื่อรอบกล่องให้เงาตัวหนังสือ (จุดบนหน้าจอ) */
const PAD = 4;
const HEAD = 16;

let failed = false;
/** ใช้หน้าต่างลอยกับกล่องนี้ไหม · เฉพาะแถบล่างของหน้าดูหนังที่ mpv เล่นอยู่ */
export const usesPeekWin = (box: Element | null) =>
  inApp && !failed && !!box?.closest("[data-wbar]") && document.documentElement.classList.contains("mpv-live");

/* ส่งทีละภาพ ระหว่างส่งเก็บเฉพาะภาพล่าสุด เลื่อนเร็วแค่ไหนก็ไม่มีภาพเก่าค้างคิว */
let sending = false,
  next: (() => Promise<void>) | null = null;
function send(job: () => Promise<void>) {
  next = job;
  if (sending) return;
  sending = true;
  void (async () => {
    while (next) {
      const now = next;
      next = null;
      // ส่งไม่ได้ครั้งเดียวก็กลับไปใช้วิธีเจาะช่อง ภาพตัวอย่างต้องไม่หาย
      await now().catch(() => {
        failed = true;
      });
    }
    sending = false;
  })();
}

const canvas = document.createElement("canvas"),
  pen = canvas.getContext("2d", { willReadFrequently: true });
/** ภาพล่าสุดที่โหลดเสร็จ ใช้ไปก่อนระหว่างรอภาพใหม่ */
const photo = document.createElement("canvas");
let spin = 0;

function keepPhoto(img: HTMLImageElement) {
  if (!img.complete || !img.naturalWidth) return;
  photo.width = img.naturalWidth;
  photo.height = img.naturalHeight;
  photo.getContext("2d")?.drawImage(img, 0, 0);
}

function drawPhoto(c: CanvasRenderingContext2D, r: DOMRect) {
  c.fillStyle = "#000";
  c.fillRect(r.x, r.y, r.width, r.height);
  if (!photo.width) return;
  const k = Math.min(r.width / photo.width, r.height / photo.height),
    w = photo.width * k,
    h = photo.height * k;
  c.drawImage(photo, r.x + (r.width - w) / 2, r.y + (r.height - h) / 2, w, h);
}

function drawWait(c: CanvasRenderingContext2D, box: HTMLElement, r: DOMRect) {
  c.fillStyle = getComputedStyle(box).backgroundColor;
  c.fillRect(r.x, r.y, r.width, r.height);
  const from = (performance.now() / 700) * Math.PI * 2;
  c.lineWidth = 3;
  for (const [color, len] of [
    ["rgba(255, 255, 255, 0.3)", Math.PI * 2],
    ["#fff", Math.PI / 2],
  ] as const) {
    c.strokeStyle = color;
    c.beginPath();
    c.arc(r.x + r.width / 2, r.y + r.height / 2, 12.5, from, from + len);
    c.stroke();
  }
}

/** ตัดบรรทัดตามคำแบบเดียวกับหน้าจอ ชื่อบทยาวขึ้นหลายบรรทัด */
function linesOf(c: CanvasRenderingContext2D, text: string, max: number) {
  const out = [""];
  for (const { segment } of new Intl.Segmenter("th", { granularity: "word" }).segment(text)) {
    const line = out[out.length - 1] + segment;
    if (c.measureText(line.trimEnd()).width <= max + 0.5 || line === segment) out[out.length - 1] = line;
    else out.push(segment.trimStart());
  }
  return out;
}

function drawText(c: CanvasRenderingContext2D, el: HTMLElement) {
  const r = el.getBoundingClientRect(),
    s = getComputedStyle(el),
    side = parseFloat(s.paddingLeft) + parseFloat(s.paddingRight);
  c.fillStyle = s.backgroundColor;
  c.beginPath();
  c.roundRect(r.x, r.y, r.width, r.height, parseFloat(s.borderTopLeftRadius) || 0);
  c.fill();
  c.save();
  if (s.textShadow !== "none") {
    c.shadowColor = "rgba(0, 0, 0, 0.9)";
    c.shadowBlur = 3 * devicePixelRatio;
    c.shadowOffsetY = devicePixelRatio;
  }
  c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  c.fillStyle = s.color;
  c.textAlign = "center";
  const lines = linesOf(c, el.textContent ?? "", r.width - side),
    tall = r.height / lines.length;
  lines.forEach((line, i) => {
    const m = c.measureText(line),
      up = m.fontBoundingBoxAscent,
      down = m.fontBoundingBoxDescent;
    c.fillText(line.trimEnd(), r.x + r.width / 2, r.y + tall * i + (tall - up - down) / 2 + up);
  });
  c.restore();
}

/** วาดกล่องภาพตัวอย่างตามที่เห็นบนหน้าจอตอนนี้ แล้วส่งขึ้นหน้าต่างลอย */
export function showPeekWin(box: HTMLElement) {
  cancelAnimationFrame(spin);
  const c = pen;
  if (!c) return;
  const d = devicePixelRatio || 1,
    r = box.getBoundingClientRect(),
    x = Math.floor((r.left - PAD) * d),
    y = Math.floor((r.top - PAD) * d),
    w = Math.ceil((r.right + PAD) * d) - x,
    h = Math.ceil((r.bottom + PAD) * d) - y;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  c.setTransform(d, 0, 0, d, -x, -y);
  c.clearRect(x / d, y / d, w / d, h / d);
  const img = box.querySelector("img"),
    wait = box.querySelector<HTMLElement>("[data-wtlwait]");
  if (img) {
    keepPhoto(img);
    drawPhoto(c, img.getBoundingClientRect());
  }
  if (wait) {
    drawWait(c, wait, wait.getBoundingClientRect());
    spin = requestAnimationFrame(() => showPeekWin(box));
  }
  for (const el of box.querySelectorAll<HTMLElement>(":scope > b, [data-wtlchapname]")) drawText(c, el);
  const pic = new Uint8Array(HEAD + w * h * 4);
  new Int32Array(pic.buffer, 0, 4).set([x, y, w, h]);
  pic.set(c.getImageData(0, 0, w, h).data, HEAD);
  send(() => vidApi.mpvPeek(pic));
}

export function hidePeekWin() {
  cancelAnimationFrame(spin);
  photo.width = 0;
  send(() => vidApi.mpvPeekHide());
}

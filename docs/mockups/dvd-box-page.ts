/* หน้าลองกล่องดีวีดีสามมิติ ใช้โค้ดชุดเดียวกับที่จะเข้าโปรแกรม (BUGS ข้อ 1382) เปิดผ่าน dvd-box-serve.mjs */
import "@fontsource/sarabun/thai-400.css";
import "@fontsource/sarabun/thai-500.css";
import "@fontsource/sarabun/thai-600.css";
import "@fontsource/sarabun/thai-700.css";
import "@fontsource/sarabun/latin-400.css";
import "@fontsource/sarabun/latin-500.css";
import "@fontsource/sarabun/latin-600.css";
import "@fontsource/sarabun/latin-700.css";
import "../../src/styles/app.css";
import {
  BookImage,
  BookOpen,
  Book,
  Cog,
  FlipHorizontal2,
  GalleryHorizontalEnd,
  Grip,
  LibraryBig,
  type LucideIcon,
  Moon,
  Palette,
  Play,
  RectangleVertical,
} from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { drawJacket, FAKE_SPINE, FAKES } from "../../scripts/lib/fake-jacket.mjs";
import { arrange, slotAt } from "../../src/pages/shelf/dvd/dvdLayout";
import { CASES } from "../../src/pages/shelf/dvd/caseColors";
import { CELL, SpineSheet } from "../../src/pages/shelf/dvd/dvdSheet";
import { makeShelf, shelfHeight, type ShelfLook } from "../../src/pages/shelf/dvd/dvdShelf";
import type { ShelfTone } from "../../src/pages/shelf/dvd/dvdSign";
import { shelfTone, toneOf } from "../../src/pages/shelf/dvd/shelfLooks";
import { type Film, makeStage } from "../../src/pages/shelf/dvd/dvdStage";
import { fakeSpine } from "../../src/pages/shelf/dvd/fakeSpine";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
/* ---------- ไอคอน Lucide ชุดเดียวกับในโปรแกรม ---------- */
const ICONS: Record<string, LucideIcon> = {
  front: BookImage,
  spine: RectangleVertical,
  back: FlipHorizontal2,
  open: BookOpen,
  shut: Book,
  play: Play,
  gear: Cog,
  poses: GalleryHorizontalEnd,
  wood: LibraryBig,
  plain: Palette,
  night: Moon,
  steel: Grip,
};
function icon(el: HTMLElement, name: string, text = el.textContent ?? "") {
  const input = el.querySelector("input"),
    size = el.tagName === "H2" ? 18 : 15;
  el.innerHTML = renderToStaticMarkup(createElement(ICONS[name]!, { size, strokeWidth: 2.2, "aria-hidden": true }));
  el.append(text.trim());
  if (input) el.append(input);
}
document.querySelectorAll<HTMLElement>("[data-ic]").forEach((el) => icon(el, el.dataset.ic!));
const front = FAKE_SPINE.x + FAKE_SPINE.w;
const jacket = { spine: FAKE_SPINE, front: { x: front, w: 1 - front } };
// ผืนวาดใช้ฟอนต์ที่ยังไม่โหลดไม่ได้ ต้องเรียกมาก่อน
await Promise.all([400, 500, 600, 700].flatMap((w) => ["ก", "A"].map((t) => document.fonts.load(`${w} 40px Sarabun`, t))));
const films: Film[] = FAKES.map((f, i) => {
  const img = document.createElement("canvas");
  drawJacket(img, i);
  return { img, jacket, fill: f.base };
});
/** สองเรื่องนี้ทำเหมือนรูปปกไม่มีสัน ให้เห็นสันปลอมปนกับสันจริง */
const NO_SPINE = [5, 9];
const spines = films.map((f, i) => {
  if (NO_SPINE.includes(i)) return { spine: fakeSpine(FAKES[i]!, f.fill, "Sarabun, sans-serif"), fill: f.fill };
  const c = document.createElement("canvas"),
    img = f.img as HTMLCanvasElement;
  c.width = CELL.w;
  c.height = CELL.h;
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  x.drawImage(img, img.width * FAKE_SPINE.x, 0, img.width * FAKE_SPINE.w, img.height, 0, 0, CELL.w, CELL.h);
  return { spine: c, fill: f.fill };
});

/* ---------- กล่องใหญ่ ---------- */
const note = $("#note"),
  openBtn = $("#open"),
  lid = $<HTMLInputElement>("#lid");
let hide = 0,
  now = 4;
const say = (t: string) => {
  note.textContent = t;
  note.classList.add("on");
  clearTimeout(hide);
  hide = window.setTimeout(() => note.classList.remove("on"), 2600);
};
const big = await makeStage($("#big .cv"), {
  onOpen: (on) => {
    icon(openBtn, on ? "shut" : "open", on ? "ปิดกล่อง" : "เปิดกล่อง");
    lid.value = on ? "100" : "0";
  },
  onPlay: () => say(`ในโปรแกรมจะเปิดหน้าดูหนัง ${FAKES[now]!.code}`),
});
big.show(films[now]!);
document.querySelectorAll<HTMLElement>("[data-face]").forEach((b) => {
  b.onclick = () => big.face(b.dataset.face as "front");
});
openBtn.onclick = () => big.open(!big.isOpen());
$("#play").onclick = () => big.play();
lid.oninput = () => big.lidAt(Number(lid.value) / 100);
for (const c of CASES) {
  const b = document.createElement("button");
  b.className = "dvd-case" + (c.solid < 1 ? " see" : "") + (c.id === "black" ? " on" : "");
  b.style.cssText = `--case: ${c.color}`;
  b.title = `กล่องสี${c.label}`;
  b.dataset.dvdcase = c.id;
  b.onclick = () => {
    big.tint(c.id);
    $("#cases").querySelectorAll(".dvd-case").forEach((x) => x.classList.toggle("on", x === b));
  };
  $("#cases").append(b);
}

/* ---------- สี่ท่า ---------- */
const boxes = [...document.querySelectorAll<HTMLElement>("#four .cv")];
const poses = await Promise.all(boxes.map((el) => makeStage(el, { still: true })));
poses.forEach((s) => s.show(films[4]!));
poses[1]!.face("back");
poses[2]!.lidAt(0.45);
poses[3]!.open(true);

/* ---------- ชั้น ---------- */
const FONT = "Sarabun, sans-serif",
  dress = (look: ShelfLook, tone = "quartz") => shelfTone(look, toneOf(tone), FONT);
const LIST: [string, string, ShelfLook, ShelfTone][] = [
  ["แบบ 1 ไม้ร้านเช่า", "ไม้หนา ขอบมน รางป้ายสีครีม", "wood", dress("wood")],
  ["แบบ 2 เรียบตามธีม", "แผ่นบาง สีตามโทนที่เลือกในโปรแกรม ภาพนี้คือโทนโรสควอตซ์", "plain", dress("plain")],
  ["แบบ 2 เรียบตามธีม โทนกลางคืน", "ชั้นเดียวกันตอนเปลี่ยนโทนโปรแกรม", "plain", dress("plain", "night")],
  ["แบบ 3 เหล็กดำ", "เหล็กพ่นสี แผ่นหลังเจาะรู รางโครเมียม", "steel", dress("steel")],
];
// สี่ค่าย เรื่องไม่เท่ากัน กล่องซ้ำได้เพราะปกปลอมมีสิบสองใบ
const order = [...Array(118).keys()].map((n) => n % FAKES.length).sort((a, b) => a - b);
const width = 100,
  layout = arrange(order.map((i) => FAKES[i]!.studio), width);
const shelves = [];
// แต่ละใบมีช่องของตัวเองแบบในโปรแกรม
const sheet = new SpineSheet(order.length, "#ddd"),
  { w: resizeWidth, h: resizeHeight } = sheet.room;
sheet.claim(order.map((_, k) => String(k)));
for (const [k, i] of order.entries())
  sheet.put(k, await createImageBitmap(spines[i]!.spine, { resizeWidth, resizeHeight, resizeQuality: "high" }));
sheet.send();
for (const [name, about, look, tone] of LIST) {
  const h = document.createElement("h2"),
    p = document.createElement("p"),
    box = document.createElement("div");
  h.dataset.ic = look;
  icon(h, name.includes("กลางคืน") ? "night" : look, name);
  p.textContent = `${about} กดกล่องบนชั้นแล้วขึ้นไปอยู่ในกรอบใหญ่ข้างบน LUMI-131 กับ OPAL-221 เป็นสันปลอม`;
  box.className = "shelf";
  box.style.height = `${Math.round((1280 / (width + 4.8)) * shelfHeight(layout.rows))}px`;
  $("#shelves").append(h, p, box);
  const s = await makeShelf(box, look, sheet, tone),
    ppc = 1280 / (width + 4.8);
  s.lay(order.map((i, k) => ({ id: String(k), fill: spines[i]!.fill })), layout, width, ppc);
  s.scroll(0);
  /** กดตรงนี้โดนกล่องไหน ไม่โดนคืน null · ตัวตรวจเรียกด้วย */
  const pick = (e: { clientX: number; clientY: number }) => {
    const r = box.getBoundingClientRect(),
      hit = slotAt(layout, (e.clientX - r.left - r.width / 2) / ppc + width / 2, (e.clientY - r.top) / ppc);
    return layout.slots[hit]?.index ?? null;
  };
  box.onclick = (e) => {
    const k = pick(e);
    if (k === null) return;
    now = order[k]!;
    if (big.isOpen()) big.open(false);
    big.show(films[now]!);
    big.face("front");
    $("#big").scrollIntoView({ behavior: "smooth", block: "center" });
  };
  shelves.push({ ...s, pick });
}
Object.assign(window, { __dvd: { big, poses, shelves, layout, now: () => now }, __ready: true });

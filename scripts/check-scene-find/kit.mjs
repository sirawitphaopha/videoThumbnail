// มือของฉากตรวจการหาฉากจากบทพูดและเล่นตามแท็ก พิมพ์ค้น อ่านแถว ดูว่าภาพไปถึงไหน (แผน encode ชั้น 2.6) · ชื่อ data-* อยู่ต้นไฟล์ 2.6-ตัวตรวจ.md
import { installFine } from "../check-encode/measure-fine.mjs";
import { installMeasure } from "../check-encode/measure.mjs";
import { installSee } from "../check-encode/measure-base.mjs";
import { SP, seen } from "../check-scene/page-kit.mjs";
import { hidden, said, says, until, visible } from "../check-scene-join/kit.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { openFind } from "./sim.mjs";

export { SP, hidden, said, says, until, visible };
export const LINES = "[data-sf-lines]",
  TAGS = "[data-sf-tags]",
  PLAYER = "[data-sf-player]";
export const SF = {
  q: "[data-sf-q]",
  scope: (kind) => `[data-sf-scope="${kind}"]`,
  hit: (i) => (i === undefined ? "[data-sf-hit]" : `[data-sf-hit="${i}"]`),
  go: (i) => `[data-sf-hit="${i}"] [data-sf-go]`,
  keep: (i) => `[data-sf-hit="${i}"] [data-sf-keep]`,
  state: (kind) => (kind ? `[data-sf-state="${kind}"]` : "[data-sf-state]"),
  play: (tag) => (tag ? `[data-sf-play="${tag}"]` : "[data-sf-play]"),
  at: "[data-sf-at]",
};
/** เครื่องที่ทำงานเต็มทุกเธรดเปิดหน้าช้า รอเงื่อนไขได้นาน · รอบทำพังรอสั้นลง ของที่พังไม่มีวันมา */
const LONG = process.argv.some((a) => a.startsWith("--case=")) ? 6_000 : 15_000;

/** ตัวเปิดของทุกฉาก */
export async function opener(page, options) {
  for (const f of [installSee, installFine, installMeasure]) await page.addInitScript(f);
  page.setDefaultTimeout(40_000);
  await openFind(page, options);
  page.setDefaultTimeout(LONG);
}

/** เปิดแผง ถ้าแผงอยู่บนจอตลอดไม่ต้องกด */
export async function openPanel(t, kind) {
  const root = { lines: LINES, tags: TAGS }[kind];
  if (!(await t.count(root))) await t.one(`[data-sf-open="${kind}"]`).click();
  if (!(await visible(t, root))) throw new Error(`กดเปิดแผง ${kind} แล้วไม่ขึ้น`);
}
/** พิมพ์คำใหม่แทนของเดิมแบบที่คนทำ คลิก เลือกทั้งหมด แล้วพิมพ์ */
export async function type(t, text) {
  await t.one(SF.q).click();
  await t.page.keyboard.press("Control+a");
  await (text ? t.page.keyboard.type(text) : t.page.keyboard.press("Delete"));
}
export async function choose(t, kind) {
  await t.one(SF.scope(kind)).click();
  const on = await until(t, (css) => document.querySelector(css)?.ariaPressed === "true", SF.scope(kind));
  if (!on) throw new Error(`กดเลือกขอบเขต ${kind} แล้วไม่เลือก`);
}

/** ประโยคที่ขึ้นบนจอ ท่อนที่ไฮไลต์อยู่ใน 【 】 · ตัวคั่นที่มองไม่เห็นกับเว้นวรรคตัดออก หน้าจอขึ้นบรรทัดหรือแบ่งท่อนยังไงก็เทียบได้ */
const read = () =>
  [...document.querySelectorAll("[data-sf-hit]")]
    .filter((e) => e.checkVisibility())
    .map((row) => {
      const copy = row.cloneNode(true);
      for (const m of copy.querySelectorAll("mark, .hl")) m.textContent = `【${m.textContent}】`;
      return copy.textContent.replace(/[\s\u00a0\u200b\u2060\u00ad]/g, "").replaceAll("】【", "");
    });
const flat = (parts) =>
  parts
    .map(({ text, hit }) => (hit ? `【${text}】` : text))
    .join("")
    .replace(/\s/g, "");
export const truth = (t, q, of) => t.eva(([q, of]) => window.__find.truth(q, of), [q, of]);

/** รอจนแถวบนจอเป็นคำตอบที่ถูกครบทุกแถว คืนรายการที่ไม่ตรง */
export async function rowsMatch(t, answer) {
  const want = answer.hits.map((h) => flat(h.parts)),
    wrong = async () => {
      const rows = await t.eva(read);
      return rows.length === want.length && want.every((w, i) => rows[i].includes(w))
        ? null
        : { ได้: rows, ต้องได้: want };
    };
  for (const end = Date.now() + LONG; Date.now() < end; await t.page.waitForTimeout(40))
    if (!(await wrong())) return null;
  return wrong();
}
/** พิมพ์แล้วแถวต้องตรงกับคำตอบ คืนคำตอบ */
export async function searched(t, name, q, of) {
  await type(t, q);
  const answer = await truth(t, q, of),
    bad = await rowsMatch(t, answer);
  t.check(`${name} ขึ้นครบทุกประโยค ไฮไลต์คำที่เจอ`, !bad && answer.total, bad);
  return answer;
}

/** เวลาแบบที่คนอ่าน 42.51 เป็น 0:42 · หนังเกินชั่วโมงไม่มีในตัวอย่าง */
export const clock = (s) => new RegExp(`(^|\\D)0?${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
/** เฟรมที่เห็นตอนประโยคเริ่ม กับเฟรมที่เห็นก่อนประโยคหาย · หนังจำลอง 24 เฟรมต่อวินาที */
export const span = ({ from, to }) => [Math.floor(from * 24 + 1e-6), Math.ceil(to * 24 - 1e-6) - 1];

/** หน้าฉากอยู่เรื่องนี้เฟรมนี้และหยุด เลขบนจอกับเลขที่เผาในภาพตรงกัน · ไม่ใช่คืนที่อยู่ตอนนี้ */
export async function arrived(t, path, frame) {
  const look = async () => {
    const { movie, load, playing, posMs } = await t.eva(() => window.__watch()),
      now = { ...(await seen(t)), เวลา: Math.floor((posMs * 24) / 1000 + 0.05) },
      there = movie === path && load === "ok" && !playing && Object.values(now).every((n) => n === frame);
    return there ? null : { ...now, เรื่อง: movie, เล่นอยู่: playing };
  };
  for (const end = Date.now() + LONG; Date.now() < end; await t.page.waitForTimeout(40))
    if (!(await look())) return null;
  return look();
}

// ---------- เล่นตามแท็ก
/** จดฉากที่แถบบอก เรื่อง และเฟรมที่เล่นอยู่ทุกครั้งที่จอวาด · เรียกก่อนกดเล่น */
export const record = (t) =>
  t.eva((css) => {
    const log = (window.__played = []);
    window.__stall = 0;
    let last = performance.now();
    const look = () => {
      // เครื่องทำงานเต็ม หน้าได้วาดช้าแค่ไหน ใช้เผื่อเวลาตัดฉาก
      window.__stall = Math.max(window.__stall, performance.now() - last);
      last = performance.now();
      const at = document.querySelector(css),
        { movie, posMs } = window.__watch(),
        now = { id: at?.dataset.sfAt ?? null, path: movie, frame: Math.floor((posMs * 24) / 1000 + 0.05) },
        before = log.at(-1);
      if (before?.id !== now.id) log.push({ ...now, said: at?.innerText.replace(/[\u200b\u2060\u00ad]/g, "") });
      else if (before.frame !== now.frame || before.path !== now.path) log.push(now);
      requestAnimationFrame(look);
    };
    look();
  }, SF.at);
export const played = (t) => t.eva(() => ({ log: window.__played, stall: window.__stall }));
/** ลำดับฉากที่เล่นไปแล้ว */
export const orderOf = (log) => log.map((x) => x.id).filter((id, i, all) => id && id !== all[i - 1]);
/** แถบตอนเล่นขึ้นแล้วหายไป แปลว่าเล่นจบ */
export const ended = (t) =>
  until(t, () => {
    const at = window.__played.findLastIndex((x) => x.id);
    return at >= 0 && at < window.__played.length - 1;
  });
export const scenesOf = async (t, tag, adult = false) =>
  (await t.list()).filter((s) => s.adult === adult && (tag === "♥" ? s.liked : s.tags.includes(tag)));
/** ฉากเรื่องเดียวกันอยู่ติดกัน และเรียงตามเวลา */
export const tidy = (order, scenes) => {
  const list = order.map((id) => scenes.find((s) => s.id === id)),
    films = list.map((s) => s.file.path).filter((p, i, all) => p !== all[i - 1]);
  return (
    new Set(films).size === films.length &&
    list.every((s, i) => !i || s.file.path !== list[i - 1].file.path || s.from > list[i - 1].from)
  );
};

/** หัวข้อกับป้ายที่ต้องมีไอคอนนำหน้า นอกจากปุ่ม (BUGS ข้อ 1073) */
export const NEED = [
  "h3",
  "h4",
  "[data-sf-lang]",
  "[data-sf-state]",
  "[data-sf-error]",
  "[data-sf-used]",
  "[data-sf-at]",
  "[data-sf-lost]",
].join(", ");
/** ปุ่มกับป้ายที่เลยกรอบของกล่อง · ข้อวัดกลางเทียบกับกล่องที่ตัดขอบหรือขอบจอเท่านั้น แถบที่ลอยอยู่จึงมีปุ่มหลุดออกไปได้โดยไม่ฟ้อง · รันในหน้า */
function outside(root) {
  const { all, inView, nameOf } = window.__see,
    box = document.querySelector(root),
    b = box.getBoundingClientRect();
  return all(box, "button, input, p, span, mark, h4")
    .filter(inView)
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1;
    })
    .map(nameOf);
}
/** วัดหน้าตาทุกข้อของกล่องหนึ่งในสถานะตอนนี้ */
export async function measured(t, root, state) {
  await t.page.mouse.move(3, t.height - 3);
  await t.drawn();
  // ข้อไอคอนของกลางรู้จักเฉพาะชื่อของหน้า encode ใช้ตัวไล่ไอคอนข้างล่างแทน
  for (const [name, bad] of await t.eva((css) => window.__measure.layout(css), root))
    if (name !== "ไอคอนครบทุกจุด") t.same(`${state} ${name}`, bad, []);
  t.same(`${state} ทุกชิ้นอยู่ในกรอบ`, await t.eva(outside, root), []);
  t.same(`${state} ไอคอนครบ`, await t.eva(missingIcons, { root, need: NEED }), []);
}
/** ช่องค้นมีแว่นขยายอยู่หน้าคำ ตัวไล่ไอคอนดูข้างในช่องพิมพ์ไม่ได้ */
export const searchIcon = (t) =>
  t.eva((css) => {
    const input = document.querySelector(css),
      left = input.getBoundingClientRect().left + 1;
    for (let e = input.parentElement; e && !e.matches("[data-sf-lines]"); e = e.parentElement) {
      const svg = [...e.querySelectorAll("svg")].find((s) => s.checkVisibility());
      if (svg) return svg.getBoundingClientRect().right <= left + 8;
    }
    return false;
  }, SF.q);

// คลังตัวอย่างของเมนูท่า แดชบอร์ดแท็บท่า ตัวกรองชั้น และแถวท่าในหน้าดูหนัง (BUGS ข้อ 1232) · ต่อบนระบบจำลองของหน้าติดแท็ก
// ตัวเลขที่ต้องได้นับมือไว้ใน HAND แก้ตัวอย่างแล้วต้องนับใหม่ ไม่คัดจากที่โปรแกรมคิด
import { FILMS, labels, taggingSim } from "../check-tagging/sim.mjs";
import { still } from "../lib/still.mjs";

const HEART = { liked: true };
/** a1 กับ a3 ติดครบ a2 ยังไม่ครบ a4 หาไฟล์ไม่เจอ a5 a6 ยังไม่ติด */
export const MARKS = {
  a1: labels(
    [
      ["Cowgirl", 100, 200],
      ["Cowgirl/Squatting Cowgirl", 200, 300],
      ["Doggy Style", 400, 500, HEART],
      ["Cowgirl", 900, 1000],
    ],
    [["Kiss", 50, 90]],
  ),
  a2: labels(
    [
      ["Missionary", 100, 160],
      ["Doggy Style", 600, 700, { cast: ["Mei Demo"] }],
    ],
    [["Kiss", 20, 60]],
  ),
  a3: labels([
    ["Missionary", 100, 400],
    ["Cowgirl", 500, 600],
  ]),
  a4: labels([["Lotus", 100, 200]]),
};
const films = FILMS.map((f) => ({ ...f, spans: undefined, done: f.id === "a1" || f.id === "a3" }));
/** หมุดของ a2 ผู้ชายเสร็จที่หน้า วินาทีที่ 1,000 */
export const PIN = { id: "p1", who: "male", how: "face", at: 1000, frame: 24_000, end: null, liked: false };

export const HAND = {
  /** การ์ดที่เจอแล้ว จาก 17 */
  got: 4,
  /** ท่า ครั้ง เรื่อง วินาที เปิดเรื่อง ปิดเรื่อง · ช่วงที่ต่อกันนับครั้งเดียว */
  rows: [
    ["Cowgirl", 3, 2, 400, 1, 2],
    ["Doggy Style", 2, 2, 200, 0, 0],
    ["Missionary", 2, 2, 360, 1, 0],
    ["Lotus", 1, 1, 100, 0, 0],
  ],
  kpi: { tagged: 4, done: 2, times: 8, per: "2.5" },
  /** ฉากในคลังภาพเมื่อเลือกท่านี้ นับทุกช่วง */
  scenes: { Cowgirl: 4, "Doggy Style": 2, Missionary: 2 },
  /** ไม่ได้เลือกอะไร เห็นเฉพาะหัวใจกับหมุด */
  plain: 2,
};

/** รันในหน้าเว็บ สมุดท่าที่ผู้ใช้แต่งเอง · กติกาเดียวกับ src-tauri/src/filmtag/poses.rs */
function book(first) {
  const KEY = "sim-poses",
    read = () => JSON.parse(localStorage.getItem(KEY) ?? "null") ?? first,
    art =
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='200'%3E%3Crect width='320' height='200' fill='%23f3d9e4'/%3E%3Cpath d='M60 160 L160 40 L260 160 Z' fill='none' stroke='%23914' stroke-width='8'/%3E%3C/svg%3E";
  window.__simMore = {
    ...window.__simMore,
    pose_book: () => {
      if (window.__poseFail) throw window.__poseFail;
      return read();
    },
    pose_edit: ({ edit, builtin }) => {
      const b = structuredClone(read());
      if (edit.kind === "add") {
        const name = edit.name.replaceAll("/", " ").trim().replace(/\s+/g, " ");
        if ([...builtin, ...b.extra.map((x) => x.name)].some((x) => x.toLowerCase() === name.toLowerCase()))
          throw `มีท่า ${name} อยู่แล้ว`;
        b.extra.push({ name, means: edit.means.trim() });
      }
      if (edit.kind === "remove") {
        b.extra = b.extra.filter((x) => x.name !== edit.name);
        delete b.names[edit.name];
        delete b.art[edit.name];
      }
      if (edit.kind === "name") {
        if (!edit.name.trim() || edit.name === edit.pose) delete b.names[edit.pose];
        else b.names[edit.pose] = edit.name.trim();
      }
      if (edit.kind === "art") {
        if (edit.file) b.art[edit.pose] = art;
        else delete b.art[edit.pose];
      }
      localStorage.setItem(KEY, JSON.stringify(b));
      return b;
    },
  };
}

/** เปิดหน้า to ของโปรแกรมจำลองที่ติดท่าไว้แล้ว */
export async function openPoses(page, { url, to = "poses", crowdSpans = 0, bookFail = null, ...options }) {
  const many = crowdSpans
    ? Object.fromEntries(
        Array.from({ length: options.crowd }, (_, i) => [
          `c${i}`,
          labels(
            Array.from({ length: crowdSpans }, (_, n) => [n % 2 ? "Cowgirl" : "Missionary", n * 200, n * 200 + 90]),
          ),
        ]),
      )
    : {};
  await taggingSim(page, { films, marks: { ...MARKS, ...many }, ...options });
  await page.addInitScript({ content: `(${book})(${JSON.stringify({ names: {}, extra: [], art: {} })})` });
  if (bookFail) await page.addInitScript((why) => (window.__poseFail = why), bookFail);
  // หมุดมาตั้งแต่ก่อนเปิดหน้า
  await page.addInitScript((pin) => {
    // ตัวส่งเหตุการณ์ของระบบจำลองยังไม่มาตอนนี้
    window.__emit ??= () => {};
    window.__tag.put("a2", { pins: [pin] });
  }, PIN);
  await page.goto(url);
  await still(page);
  await page.click(`[data-nav="${to}"]`);
}

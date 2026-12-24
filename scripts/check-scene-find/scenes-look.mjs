// ฉากของ check-scene-find.mjs ส่วนหน้าตา วัดแผงค้น แผงแท็ก และแถบตอนเล่นทุกสถานะ สองขนาดจอ สว่างกับมืด (แผน encode ชั้น 2.6)
import {
  LINES,
  PLAYER,
  SF,
  TAGS,
  choose,
  measured,
  openPanel,
  rowsMatch,
  searchIcon,
  truth,
  type,
  visible,
} from "./kit.mjs";
import { FILMS, NORTH_FILM, NO_SUBS, PICTURES, TAG } from "./sim-films.mjs";
import { show } from "./sim.mjs";

/** ชื่อเรื่องกับประโยคยาวจนต้องตัดหรือขึ้นหลายบรรทัด สามภาษา */
const LONG = FILMS.map((f) =>
  f.id === "m1"
    ? {
        ...f,
        title: "Harbor Lights and the Very Long Winter Beyond the Northern Sea (2021)",
        tracks: [
          ...f.tracks,
          {
            track: 4,
            lang: "tha",
            lines: [
              [
                80.4,
                86,
                "ถ้าวันหนึ่งทะเลแห้งไปจนหมด เราสองคนยังจะเดินกลับมาที่ท่าเรือนี้ด้วยกันอีกไหม หรือจะต่างคนต่างไปตามทางของตัวเอง\nแล้วลืมกันไปในที่สุด",
              ],
            ],
          },
        ],
      }
    : f,
);
const named = (what, s) => `หน้าตา ${what} ${s.size[0]}${s.tone ? " มืด" : ""}`;

async function searching(t) {
  const shot = (name) => t.shot(`${named("ค้น", { size: [t.width], tone: t.tone })} ${name}`);
  await openPanel(t, "lines");
  t.check("ช่องค้นมีแว่นขยายหน้าคำ", await searchIcon(t));
  await measured(t, LINES, "ยังไม่พิมพ์");
  await shot("ยังไม่พิมพ์");
  await choose(t, "all");
  await type(t, "ทะเล");
  await rowsMatch(t, await truth(t, "ทะเล"));
  await measured(t, LINES, "เจอ");
  t.same("แผงค้นไม่โดนอะไรทับ อยู่ในจอทั้งแผง", await t.eva((css) => window.__measure.poke(css), LINES), []);
  await shot("เจอ");
  await type(t, "คำที่ไม่มีใครพูด");
  await visible(t, SF.state("waiting"));
  await measured(t, LINES, "อ่านไม่ครบ");
  await shot("อ่านไม่ครบ");
  await t.eva(() => window.__find.read());
  await visible(t, SF.state("empty"));
  await measured(t, LINES, "ไม่พบ");
  await choose(t, "movie");
  for (const [film, kind] of [
    [NO_SUBS, "none"],
    [PICTURES, "image"],
  ]) {
    await show(t.page, film);
    await visible(t, SF.state(kind));
    await measured(t, LINES, kind);
  }
  await shot("ซับภาพ");
}

async function tagging(t) {
  const shot = (name) => t.shot(`${named("แท็ก", { size: [t.width], tone: t.tone })} ${name}`);
  await openPanel(t, "tags");
  await visible(t, SF.play(TAG));
  await measured(t, TAGS, "เลือกแท็ก");
  t.same("แผงแท็กไม่โดนอะไรทับ อยู่ในจอทั้งแผง", await t.eva((css) => window.__measure.poke(css), TAGS), []);
  await shot("เลือก");
  await t.one(SF.play(TAG)).click();
  await visible(t, SF.at);
  await measured(t, PLAYER, "กำลังเล่น");
  t.same("แถบตอนเล่นไม่โดนอะไรทับ อยู่ในจอทั้งแถบ", await t.eva((css) => window.__measure.poke(css), PLAYER), []);
  await shot("กำลังเล่น");
}

const screens = [
  { size: [1280, 800] },
  { size: [1280, 800], tone: "night" },
  { size: [2560, 1440] },
  { size: [2560, 1440], tone: "night" },
];
export const lookScenes = screens.flatMap((s) => [
  { ...s, name: named("ค้น", s), sim: { films: LONG, unread: [FILMS[4].path] }, run: searching },
  { ...s, name: named("แท็ก", s), sim: { lost: [], film: NORTH_FILM }, run: tagging },
]);

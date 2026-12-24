// หนัง ซับ และฉากตัวอย่างของ Rust จำลองชั้นหาฉากจากบทพูด (แผน encode ชั้น 2.6) · ข้อมูลอย่างเดียว ตัวคำสั่งอยู่ sim-commands.mjs
// ทุกชื่อเรื่อง ทุกประโยค และทุกแท็กของคลังผู้ใหญ่มีคำว่า ลับเฉพาะ จึงค้นทั้งหน้าได้ว่ามีของคลังผู้ใหญ่หลุดมาไหม · คำว่า ลับ คำเดียวไม่พอ ไปตรงกับ กลับ
import { FILM } from "../check-scene/sim.mjs";
import { HARBOR } from "../check-scene-join/sim-films.mjs";

export const SECRET = "ลับเฉพาะ";
export const ADULT_DIR = "D:\\หนัง\\ผู้ใหญ่";
/** แท็กที่มีทั้งสองคลัง */
export const TAG = "ทะเล";
export const HEART = "♥";

const film = (id, title, rest) => ({ id, title, path: `D:\\หนัง\\${title}.mkv`, adult: false, tracks: [], ...rest }),
  grown = (n, lines) => ({
    ...film(`x${n}`, `${SECRET} ${n}`),
    path: `${ADULT_DIR}\\${SECRET} ${n}.mkv`,
    adult: true,
    tracks: lines ? [{ track: 2, lang: "tha", lines }] : [],
  });

/** ซับหนึ่งแทร็ก lines [เริ่ม, จบ, ประโยค] วินาทีในไฟล์ · file ไฟล์ซับข้างหนัง · เวลาตั้งใจไม่ลงขอบเฟรม แบบซับจริง */
const NORTH = [
    {
      track: 2,
      lang: "tha",
      lines: [
        [10, 12.5, "คืนนี้ดาวเหนือสว่างมาก"],
        [20.02, 22.48, "เราไป ทะเล กันไหม"],
        [42.51, 45.1, "(เสียงคลื่นทะเล) น้ำเย็นจัง"],
        [60.2, 62.9, "อย่าลืมบอกแม่ ว่าคืนนี้อยู่ดึก"],
        [88, 91.4, "ดาวดวงนั้นชื่ออะไร"],
        [120.1, 123.3, "ทะเลหน้าหนาวเงียบกว่าที่คิด\nแต่ฉันชอบ"],
      ],
    },
    {
      track: 3,
      lang: "jpn",
      lines: [
        [20.02, 22.48, "海に行こうか"],
        [120.1, 123.3, "冬の海は、静かだね"],
      ],
    },
  ],
  PORT = [
    {
      track: 2,
      lang: "eng",
      lines: [
        [15, 17.2, "The harbor is quiet tonight."],
        [33.36, 35.9, "Don't you hear the sea?"],
        [70.3, 72, "Harbor lights never go out."],
      ],
    },
    {
      track: 0,
      file: HARBOR.path.replace(".mkv", ".th.srt"),
      lang: "tha",
      lines: [[33.36, 35.9, "ไม่ได้ยินเสียงทะเลเหรอ"]],
    },
  ];

/** kind ของเรื่องที่ค้นไม่ได้ image มีแต่ซับภาพ none ไม่มีซับ failed อ่านซับไม่ได้ */
export const FILMS = [
  { ...film("m0", "ดาวเหนือ (2023)", { tracks: NORTH }), path: FILM.path },
  { ...film("m1", HARBOR.title, { tracks: PORT }), path: HARBOR.path },
  film("m2", "สายลมเดือนเมษา (2017)", { kind: "none" }),
  film("m3", "Paper Kites (2012)", { kind: "image" }),
  film("m4", "ฝนสุดท้ายของฤดู (2019)", { kind: "failed", why: "ไฟล์ซับเสีย อ่านไม่ได้" }),
  grown(1, [
    [12.3, 14.5, `${SECRET} ไปทะเลกันสองคน`],
    [50.1, 52, `${SECRET} ดาวเต็มฟ้า`],
  ]),
  grown(2, [[30.2, 32.6, `${SECRET} ทะเลตอนกลางคืน`]]),
  grown(3, null),
].map((f) => (f.adult && !f.tracks.length ? { ...f, kind: "image" } : f));

export const [NORTH_FILM, HARBOR_FILM, NO_SUBS, PICTURES, UNREADABLE, SECRET_FILM] = FILMS;

/** ฉากละหนึ่งวินาที เล่นต่อกันจบเร็ว · at วินาทีที่เริ่ม */
const brief = (key, { id, path, title, adult }, at, rest = {}) => ({
  key,
  a: at * 24,
  b: at * 24 + 24,
  path,
  title,
  movie: id,
  adult,
  name: `${adult ? `${SECRET} ` : ""}ฉาก ${key}`,
  tags: [TAG],
  ...rest,
});
/** จงใจวางสลับเวลากับสลับเรื่อง ลำดับที่เก็บไม่ใช่ลำดับที่ต้องเล่น */
export const tagged = () => [
  brief("n3", NORTH_FILM, 60, { liked: true }),
  brief("h1", HARBOR_FILM, 8),
  brief("n1", NORTH_FILM, 10),
  brief("s1", SECRET_FILM, 20, { tags: [TAG, `${SECRET}แท็ก`], liked: true }),
  brief("h2", HARBOR_FILM, 30, { liked: true, tags: [TAG, "ท่าเรือ"] }),
  brief("n2", NORTH_FILM, 40),
  brief("other", NORTH_FILM, 80, { tags: ["ภูเขา"] }),
  brief("s2", SECRET_FILM, 40),
];
/** แท็กเดียวแปดฉากสองเรื่อง ไว้ลองสุ่มกับข้าม · ยาวสิบวินาที ไม่เล่นจบเองก่อนกดข้าม */
export const many = () =>
  Array.from({ length: 8 }, (_, i) =>
    brief(`q${i}`, i < 5 ? NORTH_FILM : HARBOR_FILM, 6 + i * 12, { b: (16 + i * 12) * 24, tags: ["เยอะ"] }),
  );

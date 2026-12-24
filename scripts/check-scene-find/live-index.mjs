// ดัชนีบทพูดในโปรแกรมจริง ประโยค เวลา ภาษา ตรงกับซับที่เขียนเอง ไฟล์เปลี่ยนแล้วตามทัน สองคลังไม่ปนกัน (แผน encode ชั้น 2.6)
import { rmSync } from "node:fs";
import { LIVE_FILMS, WORD, besideOf, linesOf, writeBeside } from "./live-media.mjs";

/** อ่านซับหนึ่งเรื่องช้าสุดเท่านี้ · คลังจริงมีหลายร้อยเรื่อง เรื่องที่ถามอยู่ต้องได้คิวก่อน */
const READ_MS = 90_000,
  /** ข้อตกลง 2.6 คลังพันเรื่องค้นไม่เกินเท่านี้ */
  FAST_MS = 200;
const textOf = (h) => h.parts.map((p) => p.text).join("");

export function finder({ invoke, until }) {
  const find = (q, scope, adult = false, limit = 200) => invoke("scene_lines_find", { q, scope, adult, limit });
  /** รอจนอ่านซับเรื่องนี้จบ คืนคำตอบของคำค้น */
  const ready = async (q, path, adult) => {
    let got = null;
    await until(async () => (got = await find(q, path, adult)).state !== "waiting", READ_MS, 250);
    return got;
  };
  return { find, ready };
}

/** ทุกประโยคของทุกเรื่องค้นเจอ เวลากับข้อความตรงกับที่เขียน */
async function words({ check, films, ready }) {
  for (const [key, film] of Object.entries(LIVE_FILMS)) {
    const want = linesOf(film),
      got = await ready(WORD, films[key], !!film.adult),
      kind = film.picture ? "image" : want.length ? "ready" : "none";
    if (!check(`${film.title} อ่านแล้วบอกสถานะถูก`, got.state === kind, [got.state, kind])) continue;
    const plain = (list) =>
      list
        .map((x) => [x.from.toFixed(2), x.to.toFixed(2), x.lang, x.seen].join(" "))
        .sort()
        .join("\n");
    const seen = plain(got.hits.map((h) => ({ ...h, seen: textOf(h) })));
    check(`${film.title} ครบทุกประโยค เวลา ภาษา ข้อความตรง`, seen === plain(want) && got.total === want.length, seen);
    check(
      `${film.title} ท่อนที่เจอคือคำที่ค้น`,
      got.hits.every(
        (h) =>
          h.parts
            .filter((p) => p.hit)
            .map((p) => p.text)
            .join("") === WORD,
      ),
      got.hits.map((h) => h.parts),
    );
    check(
      `${film.title} บอกว่ามาจากในหนังหรือไฟล์ข้างหนัง`,
      got.hits.every((h) => h.path === films[key] && (h.file === null) === !film.beside),
      got.hits.map((h) => h.file),
    );
  }
}

/** เว้นวรรค วรรณยุกต์ เสียงประกอบ ขึ้นบรรทัด */
async function spelling({ check, films, find }) {
  for (const [name, q, count] of [
    ["ไม่เว้นวรรคก็เจอ", `${WORD}ไปทะเลกัน`, 1],
    ["วรรณยุกต์สลับลำดับก็เจอ", `${WORD} นำ้เย็น`, 1],
    ["คำที่ข้ามบรรทัดก็เจอ", "海の水は冷たい", 1],
    ["เสียงประกอบในวงเล็บไม่นับ", "เสียงคลื่น", 0],
    ["ป้ายจัดหน้าไม่นับ", "an8", 0],
  ]) {
    const got = await find(q, films.whole);
    check(name, got.total === count, [got.total, got.hits.map(textOf)]);
  }
}

async function apart({ check, films, find, invoke }) {
  const [plain, adult] = [await find(WORD, null), await find(WORD, null, true)],
    paths = (r) => [...new Set(r.hits.map((h) => h.path))].sort();
  check(
    "คลังทั่วไปได้เฉพาะเรื่องของคลังทั่วไป",
    paths(plain).join() === [films.whole, films.late].sort().join(),
    paths(plain).length,
  );
  check("คลังผู้ใหญ่ได้เฉพาะเรื่องของคลังผู้ใหญ่", paths(adult).join() === films.adult, paths(adult).length);
  check("ถามเรื่องของอีกคลังแล้วไม่ได้อะไร", !(await find(WORD, films.adult)).total);
  const state = await invoke("scene_lines_state"),
    has = (list, path) => list.some((f) => f.path === path);
  check(
    "เรื่องซับภาพอยู่ในรายชื่อของคลังตัวเองคลังเดียว",
    has(state.regular.image, films.picture) && !has(state.adult.image, films.picture),
  );
  for (const [name, s] of Object.entries(state))
    check(`${name} อ่านแล้วไม่เกินที่มี`, s.done <= s.total && s.total > 0, [s.done, s.total]);
}

/** แก้ ลบ และใส่ไฟล์ซับข้างหนังกลับ ไม่สั่งอะไรเพิ่ม */
async function following({ check, films, find, until }) {
  const { beside } = LIVE_FILMS.late,
    changed = { ...beside, lines: [{ from: 4.12, to: 5.55, text: `${WORD} แก้ใหม่แล้ว` }] },
    shows = (want) =>
      until(
        async () => {
          const got = await find(WORD, films.late);
          return got.state !== "waiting" && got.hits.map(textOf).join() === want;
        },
        READ_MS,
        250,
      );
  writeBeside(films.late, changed);
  check("แก้ไฟล์ซับข้างหนัง ได้ประโยคใหม่ ประโยคเก่าหาย", await shows(changed.lines[0].text));
  rmSync(besideOf(films.late, beside.lang));
  check("ลบไฟล์ซับข้างหนัง ประโยคหายด้วย", await shows(""));
  writeBeside(films.late, beside);
  check("ใส่ไฟล์ซับกลับ ประโยคกลับมา", await shows(beside.lines.map((l) => l.text).join()));
}

/** คลังจริงของพี่กัน จับเวลาอย่างเดียว ไม่พิมพ์ชื่อเรื่องหรือประโยค */
async function speed({ check, find, invoke }) {
  const { regular, adult } = await invoke("scene_lines_state");
  for (const [name, s, grown] of [
    ["คลังทั่วไป", regular, false],
    ["คลังผู้ใหญ่", adult, true],
  ])
    for (const q of ["ไม่", "the", "ประโยคที่ไม่มีใครพูดในเรื่องไหนเลย"]) {
      const times = [];
      for (let i = 0; i < 5; i++) {
        const from = performance.now();
        await find(q, null, grown);
        times.push(performance.now() - from);
      }
      const mid = Math.round(times.sort((a, b) => a - b)[2]);
      check(`${name} อ่านแล้ว ${s.done} จาก ${s.total} เรื่อง ค้น ${q.length} ตัวอักษร ${mid} มิลลิวินาที`, mid <= FAST_MS);
    }
}

export async function indexCases(kit) {
  for (const run of [words, spelling, apart, following, speed]) await run(kit);
}

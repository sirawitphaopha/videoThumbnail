// หนังเทสของตัวตรวจหาฉากจากบทพูดในโปรแกรมจริง (แผน encode ชั้น 2.6) · ภาพมาจากไฟล์เทสที่เผาเลขเฟรม ซับเขียนเองทุกประโยค จึงรู้คำตอบล่วงหน้า
// เวลาของซับตั้งใจไม่ลงขอบเฟรม แบบซับจริง · ลองสร้างอย่างเดียวได้ node scripts/check-scene-find/live-media.mjs <โฟลเดอร์>
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { encodeMedia } from "../make-test-media/encode-files.mjs";

const MKVMERGE = join("src-tauri", "tools", "mkvmerge.exe");
/** ซับภาพ PGS ที่ make-test-media.mjs สร้างไว้ให้ระบบ OCR */
export const PICTURE_SUB = join("test-media", "สร้าง", "ocr", "th.sup");
/** คำที่ไม่มีในหนังจริงเรื่องไหน ค้นทั้งคลังแล้วได้เฉพาะของไฟล์เทส */
export const WORD = "เทสบทพูดมิดิคัมเมอร์";

const clock = (s, comma) => {
  const ms = Math.round(s * 1000),
    two = (n) => String(n).padStart(2, "0"),
    [h, m, sec] = [Math.floor(ms / 3_600_000), Math.floor(ms / 60_000) % 60, Math.floor(ms / 1000) % 60];
  return `${two(h)}:${two(m)}:${two(sec)}${comma}${String(ms % 1000).padStart(3, "0")}`;
};
const srt = (lines) =>
  lines.map(([a, b, text], i) => `${i + 1}\n${clock(a, ",")} --> ${clock(b, ",")}\n${text}\n`).join("\n");
/** ASS บอกเวลาละเอียดแค่หนึ่งในร้อยวินาที เวลาในตารางจึงมีทศนิยมไม่เกินสองตำแหน่ง */
const ass = (lines) =>
  [
    "[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n",
    "[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, Alignment\nStyle: Default,Tahoma,60,&H00FFFFFF,2\n",
    "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...lines.map(
      ([a, b, text]) =>
        `Dialogue: 0,${clock(a, ".").slice(1, -1)},${clock(b, ".").slice(1, -1)},Default,,0,0,0,,${text}`,
    ),
  ].join("\n");

/** seen คือประโยคที่ต้องได้กลับมา ไม่ใส่คือเหมือนที่เขียนลงซับ · ทุกประโยคของเรื่องเดียวกันเวลาไม่ซ้ำกัน ช่วงเดิมตั้งเป็นฉากซ้ำไม่ได้ */
const line = (from, to, text, seen = text) => ({ from, to, text, seen });
/**
 * from ถึง to วินาทีในไฟล์ · base ไฟล์เทสต้นทาง · inside แทร็กในหนัง beside ไฟล์ซับข้างหนัง · picture มีแต่ซับภาพ
 * late ภาพเริ่มช้ากว่าเวลาศูนย์ของไฟล์ครึ่งวินาที เวลาของซับกับเลขเฟรมจึงไม่ตรงกันถ้าคิดจากเฟรมแรก
 */
export const LIVE_FILMS = {
  whole: {
    title: "ไฟล์เทสบทพูด ครบ",
    base: "main",
    inside: [
      {
        lang: "tha",
        kind: "srt",
        lines: [
          line(5.03, 7.41, `${WORD} ไปทะเล กันไหม`),
          line(20.51, 23.17, `(เสียงคลื่น) ${WORD} น้ำ เย็นจัง`),
          line(41.27, 44.02, `<i>${WORD}</i> ประโยคสุดท้าย`, `${WORD} ประโยคสุดท้าย`),
        ],
      },
      {
        lang: "jpn",
        kind: "ass",
        lines: [line(30.19, 32.64, `{\\an8}${WORD} 海の水は\\N冷たいね`, `${WORD} 海の水は\n冷たいね`)],
      },
    ],
  },
  late: {
    title: "ไฟล์เทสบทพูด ภาพเริ่มช้า",
    base: "lateVideo",
    beside: { lang: "th", lines: [line(2.13, 3.48, `${WORD} ซับข้างหนัง`), line(6.6, 8.05, `${WORD} ท้ายเรื่อง`)] },
  },
  picture: { title: "ไฟล์เทสบทพูด ซับภาพ", base: "short", picture: true },
  silent: { title: "ไฟล์เทสบทพูด ไม่มีซับ", base: "short" },
  adult: {
    title: "ไฟล์เทสบทพูด อีกคลัง",
    base: "short",
    adult: true,
    beside: { lang: "th", lines: [line(0.21, 0.84, `${WORD} ของอีกคลัง`)] },
  },
};
export const besideOf = (path, lang) => path.replace(/\.mkv$/, `.${lang}.srt`);
export const writeBeside = (path, { lang, lines }) =>
  writeFileSync(besideOf(path, lang), srt(lines.map((l) => [l.from, l.to, l.text])));

/** สร้างหนังหนึ่งเรื่อง คืนที่อยู่ · ภาพกับเสียงคัดลอกจากไฟล์เทส ซับเดิมของไฟล์เทสไม่เอามา */
export function makeFilm({ title, base, inside = [], beside, picture }, dir) {
  const path = join(dir, `${title}.mkv`),
    temp = inside.map(({ kind }, i) => join(dir, `.ซับ ${title} ${i}.${kind}`));
  mkdirSync(dir, { recursive: true });
  for (const [i, { kind, lines }] of inside.entries())
    writeFileSync(temp[i], { srt, ass }[kind](lines.map((l) => [l.from, l.to, l.text])));
  const subs = inside.flatMap(({ lang }, i) => ["--language", `0:${lang}`, temp[i]]),
    images = picture ? ["--language", "0:tha", PICTURE_SUB] : [],
    // รหัส 1 คือมีคำเตือนแต่ได้ไฟล์ครบ
    r = spawnSync(MKVMERGE, ["-q", "-o", path, "--no-subtitles", encodeMedia(base), ...subs, ...images], {
      encoding: "utf8",
      windowsHide: true,
    });
  for (const f of temp) rmSync(f, { force: true });
  if (r.status > 1 || !existsSync(path)) throw new Error(`สร้างหนังเทส ${title} ไม่ได้ ${r.stdout}${r.stderr}`);
  if (beside) writeBeside(path, beside);
  return path;
}
/** ทุกประโยคของเรื่องหนึ่ง เรียงตามเวลา พร้อมภาษาและที่มา */
export const linesOf = ({ inside = [], beside }) =>
  [
    ...inside.flatMap(({ lang, lines }) => lines.map((l) => ({ ...l, lang, beside: false }))),
    ...(beside?.lines ?? []).map((l) => ({ ...l, lang: "tha", beside: true })),
  ].sort((a, b) => a.from - b.from);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) throw new Error("บอกโฟลเดอร์ที่จะสร้างด้วย");
  for (const f of Object.values(LIVE_FILMS)) {
    const path = makeFilm(f, dir);
    console.log(`สร้างแล้ว ${basename(path)} ใน ${dirname(path)}`);
  }
}

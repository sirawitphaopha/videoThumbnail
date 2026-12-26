// ข้อมูลของกล่องรายละเอียดไฟล์ เส้นทาง ครอบครัว ใครใช้ใคร สัดส่วนข้างใน คำอธิบาย และพจนานุกรมชื่อ (BUGS ข้อ 1225.7 · docs/wiki/กล่องรายละเอียดไฟล์.md)
// line-stats.mjs เขียนลง src/generated/fileCards.json แยกจากผัง เพราะใช้ตอนกดเปิดไฟล์ · ข้อความกับวันของ commit อยู่ lineStats.json ที่นี่เก็บแค่ลำดับ
import { readAbout } from "./file-about.mjs";
import { linker } from "./file-links.mjs";
import { DICT, isCode, wordsOf } from "./name-words.mjs";

/** files ของผัง · logs เส้นทางทุกไฟล์ · texts ผลอ่านเนื้อไฟล์ ช่องที่ 5 คือที่ไฟล์นั้นเรียก · parts ผลนับบรรทัดแยกกลุ่ม · packs ไฟล์ที่แนบไปกับโปรแกรมอยู่ก้อนไหน */
export function treeCards({ files, logs, texts, parts, packs }) {
  const live = files.filter((f) => f.length > 3),
    paths = live.map((f) => f[0]),
    link = linker(paths),
    about = readAbout();
  const cards = live.map(([p, , , , , from]) => {
    const test = link.testOf(p),
      inside = Object.values(parts[p] ?? {}).reduce((a, v) => a.map((n, i) => n + v[i]), [0, 0, 0]);
    return {
      log: logs[p] ?? [],
      use: link.uses(p, texts[p]?.[5] ?? []),
      from: test < 0 && from ? link.parent(p, from) : -1,
      test,
      ...(packs.has(p) ? { pack: packs.get(p) } : {}),
      ...(parts[p] ? { in: inside } : {}),
      ...(isCode(p) ? { words: wordsOf(p) } : {}),
      ...(about[p] ? { say: about[p].say } : {}),
    };
  });
  return { paths, cards, dict: DICT };
}

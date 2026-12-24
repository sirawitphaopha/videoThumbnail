// คลังแต่งแทนโปรแกรมจริง ไว้พิสูจน์ว่า check-encode-worth-live.mjs เขียวกับของถูกและแดงกับของผิด (แผน encode ชั้น 4.3)
// ใช้คลังกับสูตรของ Rust จำลอง (check-encode/sim-worth.mjs) · ผ่านแปลว่าตัวตรวจถูก ไม่ได้แปลว่า Rust ถูก
import { proveRed } from "../check-encode/red-mirror.mjs";
import { simShelfItems } from "../check-encode/sim-shelf-items.mjs";
import { simWorth, simWorthFilms } from "../check-encode/sim-worth.mjs";

const wrong = (name, how, want = "ทุกเรื่องมีที่ไป") => ({ name, wrong: how, want });
export const WRONGS = [
  wrong("H.265 หลุดขึ้นมาหนึ่งเรื่อง", "modern"),
  wrong("เรื่องที่ข้อมูลไม่ครบหายไปเฉย ๆ ไม่นับว่าข้าม", "lost"),
  wrong("เรื่องที่ไฟล์เสียขึ้นมาด้วย", "bad"),
  wrong("เรียงตามขนาดไฟล์ ไม่ใช่ตามที่คืน", "order"),
  wrong("ที่คืนเป็นเลขเดียว", "single"),
  wrong("เรื่องของอีกคลังปนมา", "mixed"),
  wrong("ตอบช้าเกินหนึ่งวินาที", "slow", "ตอบภายในหนึ่งวินาที"),
  wrong("ถามสองครั้งได้คนละลำดับ", "shaky", "ถามซ้ำได้คำตอบเดิม"),
];
export const redLive = () => proveRed("scripts/check-encode-worth-live.mjs", WRONGS);

const BREAK = {
  modern: ({ rows, ...a }, S) => {
    const m = S.worthFilms(false).find((x) => x.video?.endsWith("H.265") && x.status === "ok" && !x.missing);
    if (!m) return { rows, ...a };
    const row = {
      ...rows[0],
      movie: m.id,
      path: m.path,
      title: m.name,
      size: m.size,
      gain: { low: m.size / 3, high: m.size / 2 },
    };
    const skipped = a.skipped.map((s) => (s.why === "modern" ? { ...s, count: s.count - 1 } : s));
    return {
      ...a,
      skipped,
      rows: [row, ...rows].toSorted((x, y) => y.gain.low + y.gain.high - x.gain.low - x.gain.high),
    };
  },
  lost: (a) => ({ ...a, skipped: a.skipped.filter((s) => s.why !== "unknown") }),
  bad: (a, S) => {
    const m = S.worthFilms(false).find((x) => x.status === "bad" && x.video?.endsWith("H.264"));
    const rows = a.rows.with(5, { ...a.rows[5], movie: m.id, path: m.path, size: m.size });
    return { ...a, rows };
  },
  order: (a) => ({ ...a, rows: a.rows.toSorted((x, y) => y.size - x.size) }),
  single: (a) => ({ ...a, rows: a.rows.map((r) => ({ ...r, gain: { low: r.gain.high, high: r.gain.high } })) }),
  mixed: (a, S) => ({ ...a, rows: [...a.rows, S.worthAnswer(true).rows.at(-1)] }),
};

export function fakeProgram(how) {
  const S = { commands: {}, fail: (kind, title, detail) => ({ kind, title, detail }) };
  let asked = 0;
  for (const part of [simShelfItems, simWorthFilms, simWorth]) part(S);
  return {
    invoke: async (cmd) =>
      cmd === "get_library"
        ? { movies: [false, true].flatMap((adult) => S.worthFilms(adult).map((m) => ({ ...m, root: "" }))) }
        : { settings: { folders: ["D:\\หนัง"], adultFolders: ["E:\\ผู้ใหญ่"] } },
    ask: async (adult) => {
      const from = performance.now();
      if (how === "slow") await new Promise((r) => setTimeout(r, 1100));
      const answer = S.worthAnswer(adult),
        shown = !adult && BREAK[how] ? BREAK[how](answer, S) : answer;
      // สองเรื่องที่คืนเท่ากันสลับที่กันได้โดยลำดับยังดูถูก
      if (how === "shaky" && ++asked % 2) shown.rows = shown.rows.map((r, i) => (i ? r : { ...r, thumb: "เปลี่ยน" }));
      return { ms: performance.now() - from, answer: shown };
    },
  };
}

// อ่านฝั่ง Rust ของตัวตรวจสัญญา คำสั่งที่ลงทะเบียน ช่องที่รับ และช่องของข้อมูลที่ส่งกลับ (BUGS ข้อ 729.2)
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./edited-files.mjs";

const PAIR = { "(": ")", "[": "]", "{": "}", "<": ">" };
/** ตัดคอมเมนต์ออก คงข้อความในเครื่องหมายคำพูดไว้ */
export const plain = (s) =>
  s.replace(/"(?:\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => (m[0] === '"' ? m : " "));
/** ข้อความในวงเล็บที่เปิดตรง at กับตำแหน่งหลังวงเล็บปิด · ลูกศร => กับ -> ไม่นับเป็นวงเล็บ */
export function inside(s, at) {
  const open = s[at],
    close = PAIR[open];
  for (let i = at, d = 0; i < s.length; i++) {
    if (s[i] === '"') {
      i = s.indexOf('"', i + 1);
      if (i < 0) break;
      continue;
    }
    if (s[i] === open) d++;
    else if (s[i] === close && !(close === ">" && /[=-]/.test(s[i - 1])) && --d === 0)
      return [s.slice(at + 1, i), i + 1];
  }
  return ["", s.length];
}
/** แบ่งด้วยตัวคั่นเฉพาะชั้นนอกสุด */
export function splitTop(s, sep) {
  const out = [""];
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ("([{<".includes(c)) d++;
    else if (")]}".includes(c) || (c === ">" && !/[=-]/.test(s[i - 1] ?? ""))) d--;
    if (!d && sep.includes(c)) out.push("");
    else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
const camel = (s) => s.replace(/^r#/, "").replace(/_(\w)/g, (_, c) => c.toUpperCase());
const walk = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? walk(join(d, e.name))
      : e.name.endsWith(".rs") && !e.name.endsWith("tests.rs")
        ? [join(d, e.name)]
        : [],
  );
/** ของที่ Tauri ใส่ให้เอง หน้าจอไม่ต้องส่ง */
const GIVEN = /\b(AppHandle|State|Window|Webview|WebviewWindow|Request|CommandScope|GlobalScope)\b/;

/** ชนิดที่ห่ออยู่ข้างนอกไม่มีผลกับชื่อช่อง · maybe บอกว่าเป็น null ได้ */
export function unwrapRust(t) {
  let maybe = false;
  for (let s = t.trim(); ;) {
    const m = s.match(/^(?:[\w:]+::)?(Result|Option|Vec|Box|Arc|VecDeque|Cow)\s*</);
    if (!m) return { name: /^(?:[\w:]+::)?([A-Z]\w*)$/.exec(s.replace(/^&\s*(?:'\w+\s+)?/, ""))?.[1] ?? null, maybe };
    if (m[1] === "Option") maybe = true;
    s = splitTop(inside(s, s.indexOf("<"))[0], ",")[0];
  }
}

export function readRust() {
  const commands = new Map(),
    structs = new Map();
  for (const file of walk(join(ROOT, "src-tauri/src"))) {
    const s = plain(readFileSync(file, "utf8"));
    for (const m of s.matchAll(/#\[tauri::command\b[^\]]*\]/g)) {
      const fn = /\bfn\s+(\w+)\s*(<[^(]*>)?\s*\(/g;
      fn.lastIndex = m.index;
      const f = fn.exec(s),
        [args, end] = inside(s, fn.lastIndex - 1);
      const params = splitTop(args, ",")
        .map((a) => a.match(/^(?:#\[[^\]]*\]\s*)*(?:mut\s+)?_?(\w+)\s*:\s*([\s\S]+)$/))
        .filter((a) => a && !GIVEN.test(a[2]));
      commands.set(f[1], {
        file,
        params: params.map((a) => ({ name: camel(a[1]), optional: /^Option\s*</.test(a[2]) })),
        returns:
          s
            .slice(end)
            .match(/^\s*->\s*([^{]+)/)?.[1]
            .trim() ?? "",
      });
    }
    for (const m of s.matchAll(/((?:#\[[^\]]*\]\s*)+)(?:pub(?:\([^)]*\))?\s+)?struct\s+(\w+)(?:<[^>]*>)?\s*\{/g)) {
      if (!/\bSerialize\b/.test(m[1])) continue;
      const fields = splitTop(inside(s, m.index + m[0].length - 1)[0], ",")
        .map((f) => {
          const [, attr, name, type] =
            f.match(/^((?:#\[[^\]]*\]\s*)*)(?:pub(?:\([^)]*\))?\s+)?((?:r#)?\w+)\s*:\s*([\s\S]+)$/) ?? [];
          if (!name || /serde\([^)]*\bskip(_serializing)?\b(?!_)/.test(attr)) return null;
          const own = attr.match(/\brename\s*=\s*"([^"]+)"/)?.[1];
          return {
            name: own ?? (/rename_all\s*=\s*"camelCase"/.test(m[1]) ? camel(name) : name.replace(/^r#/, "")),
            type,
            sometimes: /skip_serializing_if/.test(attr),
            flat: /\bflatten\b/.test(attr),
          };
        })
        .filter(Boolean);
      structs.set(m[2], [...(structs.get(m[2]) ?? []), { file, fields }]);
    }
  }
  // รายการร่วมอยู่ commands.rs กับ commands/studio.rs · คำสั่งเฉพาะโหมดพัฒนาส่งจาก lib.rs ตอนเรียกครั้งแรก
  const names = (file, at) => {
    const s = plain(readFileSync(join(ROOT, file), "utf8"));
    const m = s.match(at);
    return m
      ? splitTop(inside(s, m.index + m[0].length - 1)[0], ",")
          .map((x) => x.split("::").pop().trim())
          .filter((x) => /^\w+$/.test(x))
      : [];
  };
  const all = [
    ...names("src-tauri/src/commands.rs", /with_studio!\s*\{/),
    ...names("src-tauri/src/commands/studio.rs", /generate_handler!\s*\[/),
  ];
  return {
    commands,
    structs,
    dev: new Set([...all, ...names("src-tauri/src/lib.rs", /handlers!\s*\(/)]),
    real: new Set(all),
  };
}

/* แยกสีคำในโค้ดทีละบรรทัด ใช้ในหน้ามอคเท่านั้น (BUGS ข้อ 1214.2) ของจริงเลือกตัวใส่สีสำเร็จรูปอีกที
   รู้จักความเห็น ข้อความ ตัวเลข คำสั่งของภาษา ชื่อชนิด และชื่อที่ถูกเรียก */
export type Ink = "c" | "s" | "n" | "k" | "t" | "f" | "";
export type Bit = [Ink, string];

const RUST =
  "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while";
const JS =
  "as async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof interface keyof let new null of return satisfies static super switch this throw true try type typeof undefined var void while yield";
const KEYS: Record<string, Set<string>> = { rs: new Set(RUST.split(" ")), js: new Set(JS.split(" ")) };

const TOKEN =
  /(\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|<!--[\s\S]*?(?:-->|$))|(`(?:\\[\s\S]|[^`\\])*`|"(?:\\[\s\S]|[^"\\])*"|'(?:\\.|[^'\\\n])')|('(?:\\.|[^'\\\n]){2,}')|(\b\d[\w.]*)|([A-Za-z_$][\w$]*!?)/g;
const HASH = /(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'[^'\n]*')|(?!)()|(\b\d[\w.]*)|([A-Za-z_$][\w$]*)/g;

export function inkLines(text: string, ext: string): Bit[][] {
  const rust = ext === "rs",
    keys = KEYS[rust ? "rs" : "js"],
    style = ext === "css",
    plain = !/^(rs|tsx?|mjs|js|css|ps1|json|toml|sh|html)$/.test(ext);
  const out: Bit[][] = [[]];
  const put = (ink: Ink, s: string) =>
    s.split("\n").forEach((part, i) => {
      if (i) out.push([]);
      if (part) out[out.length - 1].push([ink, part]);
    });
  if (plain) {
    put("", text);
    return out;
  }
  let last = 0;
  const re = /^(ps1|toml|sh)$/.test(ext) ? HASH : TOKEN;
  for (const m of text.matchAll(re)) {
    if (m.index > last) put("", text.slice(last, m.index));
    last = m.index + m[0].length;
    const [all, note, str, long, num, word] = m;
    if (note) put("c", all);
    else if (str || long) put(ext === "json" && /^\s*:/.test(text.slice(last, last + 4)) ? "t" : "s", all);
    else if (num) put("n", all);
    else if (word) {
      const next = text[last];
      if (!style && keys.has(word)) put("k", all);
      else if (style ? next === ":" : /^[A-Z]/.test(word)) put("t", all);
      else if (next === "(" || word.endsWith("!")) put("f", all);
      else put("", all);
    }
  }
  if (last < text.length) put("", text.slice(last));
  return out;
}

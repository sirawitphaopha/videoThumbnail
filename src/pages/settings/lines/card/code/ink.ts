/* แยกสีคำในโค้ดทีละบรรทัด รู้จักความเห็น ข้อความ ตัวเลข คำสั่งของภาษา ชื่อชนิด และชื่อที่ถูกเรียก (BUGS ข้อ 1225.7)
   เทียบกับตัวสำเร็จรูปแล้ว 26 ธ.ค. 2569 ใช้ Shiki เป็นเฉลย highlight.js ผิด 10.8% ในไฟล์ tsx · Shiki หนัก 900 KB และช้ากว่าหลายสิบเท่า ตัวนี้จึงเบาและพอดีกับงานอ่าน */
export type Ink = "c" | "s" | "n" | "k" | "t" | "f" | "";
/** [สี, ข้อความ] c ความเห็น s ข้อความ n ตัวเลข k คำสั่ง t ชนิด f ชื่อที่ถูกเรียก */
export type Bit = [Ink, string];

const words = (s: string) => new Set(s.split(" "));
const RUST = words(
    "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while",
  ),
  JS = words(
    "as async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof interface keyof let new null of return satisfies static super switch this throw true try type typeof undefined var void while yield",
  );

const NOTE = String.raw`\/\*[\s\S]*?(?:\*\/|$)|<!--[\s\S]*?(?:-->|$)`,
  QUOTED = String.raw`"(?:\\[\s\S]|[^"\\])*"`,
  NUM = String.raw`(\b\d[\w.]*)`,
  WORD = String.raw`([A-Za-z_$][\w$]*!?)`;
/** ช่องที่จับได้เรียงเหมือนกันทุกภาษา ความเห็น ข้อความ ตัวเลข คำ และเครื่องหมายที่ต้องดูต่อ */
const TOKENS = {
  js: String.raw`(\/\/[^\n]*|${NOTE})|(${QUOTED}|'(?:\\.|[^'\\\n])*')|${NUM}|${WORD}|([\x60{}/])`,
  rust: String.raw`(\/\/[^\n]*|${NOTE})|(\bb?r(#*)"[\s\S]*?"\3|${QUOTED}|'(?:\\(?:u\{\w+\}|x\w\w|.)|[^'\\\n])')|${NUM}|${WORD}|(?!)()`,
  css: String.raw`(${NOTE})|(${QUOTED}|'(?:\\.|[^'\\\n])*')|${NUM}|${WORD}|(?!)()`,
  hash: String.raw`(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'[^'\n]*')|${NUM}|${WORD}|(?!)()`,
};
const LANG: Record<string, keyof typeof TOKENS> = {
  rs: "rust",
  css: "css",
  ps1: "hash",
  toml: "hash",
  sh: "hash",
  yml: "hash",
  ...Object.fromEntries(["ts", "tsx", "js", "mjs", "json", "html"].map((x) => [x, "js"])),
};

/** /…/ เป็นรูปแบบค้นหาเมื่ออยู่หลังเครื่องหมายหรือคำพวกนี้ ที่อื่นคือหารหรือแท็กปิด */
const PATTERN = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y,
  BEFORE_PATTERN =
    /(?:^|=>|[(,=:[!&|?{;+*%~^-]|(?:^|[^\w$.])(?:return|typeof|case|in|of|do|else|void|throw|yield|await))\s*$/;
/** ข้อความในเครื่องหมาย ` ไปจนปิด หรือจนเจอ ${ */
const TEMPLATE = /(?:\\[\s\S]|\$(?!\{)|[^`\\$])*(?:`|\$\{|$)/y;
const from = (re: RegExp, text: string, at: number) => {
  re.lastIndex = at;
  return re.exec(text)?.[0] ?? "";
};

export function inkLines(text: string, ext: string): Bit[][] {
  const out: Bit[][] = [[]];
  const put = (ink: Ink, s: string) =>
    s.split("\n").forEach((part, i) => {
      if (i) out.push([]);
      if (part) out[out.length - 1].push([ink, part]);
    });
  const lang = LANG[ext];
  if (!lang) {
    put("", text);
    return out;
  }
  const keys = lang === "rust" ? RUST : JS,
    re = new RegExp(TOKENS[lang], "g");
  let last = 0;
  /** ลงสีตั้งแต่ last ยาว s แล้วขยับไปต่อท้าย */
  const eat = (ink: Ink, s: string) => {
    put(ink, s);
    last += s.length;
    re.lastIndex = last;
  };
  /** วงเล็บปีกกาที่เปิดค้างในแต่ละ ${ } ซ้อนกันได้ */
  const holes: number[] = [];
  const template = (open: string) => {
    const s = open + from(TEMPLATE, text, last + open.length);
    if (!s.endsWith("${")) return eat("s", s);
    eat("s", s.slice(0, -2));
    eat("", "${");
    holes.push(0);
  };
  const sign = (s: string) => {
    if (s === "`") return template(s);
    if (s === "/") {
      const found = BEFORE_PATTERN.test(text.slice(Math.max(0, last - 40), last)) && from(PATTERN, text, last);
      return found ? eat("s", found) : eat("", s);
    }
    const deep = holes.length - 1;
    if (deep >= 0) {
      if (s === "}" && !holes[deep]) {
        holes.pop();
        eat("", s);
        return template("");
      }
      holes[deep] += s === "{" ? 1 : -1;
    }
    eat("", s);
  };
  const word = (s: string): Ink => {
    const next = text[last + s.length];
    if (lang === "css") return next === ":" ? "t" : next === "(" ? "f" : "";
    if (keys.has(s)) return "k";
    if (/^[A-Z]/.test(s)) return "t";
    return next === "(" || s.endsWith("!") ? "f" : "";
  };
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) eat("", text.slice(last, m.index));
    const s = m[0],
      [note, str] = [m[1], m[2]];
    if (note) eat("c", s);
    else if (str) eat(ext === "json" && /^\s*:/.test(text.slice(last + s.length, last + s.length + 4)) ? "t" : "s", s);
    else if (/^\d/.test(s)) eat("n", s);
    else if (/^[A-Za-z_$]/.test(s)) eat(word(s), s);
    else sign(s);
  }
  if (last < text.length) put("", text.slice(last));
  return out;
}

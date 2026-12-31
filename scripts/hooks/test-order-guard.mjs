// กันแคลร์รันเทสชุดใหญ่หรือสร้างตัวติดตั้ง ทั้งที่พี่กันไม่ได้สั่ง (BUGS ข้อ 854)
// พี่กันสั่ง 20 ธ.ค. 2569 "ทำ hook เลย" หลังแคลร์รันเทสคอมมิตเองเพื่อลอง · ห้ามถอด ห้ามแก้ให้หลวมเอง
// ผูกที่ .claude/settings.json ของโปรเจกต์ จังหวะ PreToolUse · ตรวจ node scripts/check-test-order-guard.mjs
// เทสไฟล์ เทสหน้าจอ และตัวตรวจทีละไฟล์ ผ่านเลย · อ่านไม่ออกหรือไม่แน่ใจ กันไว้ก่อน
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const NAMES = {
  file: "เทสไฟล์",
  commit: "เทสคอมมิต",
  back: "เทสคอมมิตย้อนหลัง",
  night: "เทสคอมมิตตอนนอน",
  allnight: "งานทั้งคืน",
  release: "เทสรุ่น",
  deep: "เทสลึก",
  installer: "สร้างตัวติดตั้ง",
  // เทสที่สั่งแยกทีละอย่างได้ (BUGS ข้อ 1198 พี่กัน "เราต้องมีสิทธิ สั่งเทสแยกได้ทุกอย่าง")
  install: "เทสตัวติดตั้ง",
  mutants: "mutant",
  cov: "แผนที่เทส",
  rust: "เทส Rust",
  screen: "เทสหน้าจอทั้งหมด",
  oxlint: "oxlint ทั้งโปรเจกต์",
  knip: "knip",
  jscpd: "jscpd",
  typos: "typos",
  real: "เทสคลังจริง",
};
/** สั่งแยก ปล่อยเฉพาะเทสนั้น ไม่หมดสิทธิ์ตอน commit */
const SINGLE = ["install", "mutants", "cov", "rust", "screen", "oxlint", "knip", "jscpd", "typos", "real"];
const EVERY = [...SINGLE, "installer"];
/** สั่งระดับไหน ปล่อยอะไรบ้าง · เทสลึกปิดท้ายด้วยเทสคอมมิต */
// ระดับใหญ่ครอบเทสไฟล์ · เทสไฟล์ต้องรอพี่กันสั่งด้วย (BUGS ข้อ 933 ตัวจัดบรรทัดของเทสไฟล์เขียนไฟล์ Rust ทำให้โปรแกรมปิดตอนพี่กันห้ามปิด)
const GRANTS = {
  file: ["file"],
  commit: ["commit", "file", "rust"],
  // สั่งย้อนเทสของที่ commit ไปแล้ว commit จึงไม่ทำให้คำสั่งจบ (BUGS ข้อ 1501)
  back: ["commit", "file", "rust"],
  // สั่งเทสคอมมิตตอนจะนอน ใช้ได้หลายรอบทั้งคืน ไม่หมดตอน commit แต่ไม่ปล่อยเทสรุ่น เทสลึก ตัวติดตั้ง (BUGS ข้อ 976 พี่กัน "ยกเว้นถ้าเป็นการสั่งงานตอนนอน")
  night: ["commit", "file", "rust"],
  // พิมพ์คำว่า ทั้งคืน ปลดล็อกทุกระดับ (BUGS ข้อ 1070.1 พี่กัน "แก้ hook ถ้าทั้งคืน ปลดล็อคทั้งหมด")
  allnight: ["deep", "release", "commit", "file", ...EVERY],
  release: ["release", "commit", "file", "rust"],
  deep: ["deep", "commit", "file", ...SINGLE],
  installer: ["installer"],
  // เทสตัวติดตั้งต้องสร้างก่อนถึงจะมีให้เทส จึงปล่อยการสร้างด้วย
  install: ["install", "installer"],
  ...Object.fromEntries(SINGLE.slice(1).map((k) => [k, [k]])),
};
const HOURS = { file: 2, commit: 6, back: 6, night: 16, allnight: 16, release: 12, deep: 16, installer: 6 };
const hours = (id) => HOURS[id] ?? 12;

/* ---------- คำสั่งที่แคลร์จะรัน ---------- */
const RULES = [
  [/^just\b.*\stest-deep\b/, "deep"],
  [/^just\b.*\scov\b/, "cov"],
  [/^just\b.*\slint-ui-all\b/, "oxlint"],
  [/^just\b.*\sdead-ui\b/, "knip"],
  [/^just\b.*\sdup\b/, "jscpd"],
  [/^just\b.*\stypos\b/, "typos"],
  [/^just\b.*\smutants\s+\S/, "mutants"],
  [/^just\b.*\stest-ui-all\b/, "screen"],
  [/^just\b.*\stest(\s|$)/, "rust"],
  [/^just\b.*\stest-release\b/, "release"],
  [/^just\b.*\s(test-commit|ready)(\s|$)/, "commit"],
  [/^node\b.*scripts\/test\/level\.mjs\s+deep\b/, "deep"],
  [/^node\b.*scripts\/test\/level\.mjs\s+release\b/, "release"],
  [/^node\b.*scripts\/test\/level\.mjs\s+commit\b/, "commit"],
  [/^just\b.*\stest-file\b/, "file"],
  [/^node\b.*scripts\/test\/level\.mjs\s+file\b/, "file"],
  [/^node\b.*scripts\/mutants\.mjs\s+(?!--list)\S/, "mutants"],
  [/^node\b.*scripts\/check-install\.mjs/, "install"],
  [/^node\b.*test-media\/live\/run\.mjs\b/, "real"],
  [/^(ba)?sh\b.*scripts\/run-[\w-]+-all\.sh/, "screen"],
  [/^cargo\s+llvm-cov\b/, "cov"],
  [/^cargo\s+mutants\b/, "mutants"],
  [/^(npx\s+)?vitest\s+run\s*(--\S+\s*)*$/, "commit"],
  [/^npm\s+run\s+test:rust\s*$/, "rust"],
  [/^(npm\s+run\s+tauri|npx\s+tauri|cargo\s+tauri)\s+build\b/, "installer"],
];
const FREE = /\s(--plan|--list|--dry-run|--no-run|--debug)\b/;

/** cargo test ที่ไม่ระบุว่าเทสส่วนไหน คือทั้งชุด */
function wholeCargo(c) {
  if (!/^cargo\s+(test|nextest\s+run)\b/.test(c)) return false;
  const words = c
    .replace(/^cargo\s+(test|nextest\s+run)/, "")
    .replace(/--(manifest-path|features|target|profile|jobs|test-threads|package)[= ]\S+/g, "")
    .replace(/\s-[jp]\s*\S+/g, "")
    .split(/\s+/);
  return !words.some((w) => w && !w.startsWith("-") && !/^\d?>/.test(w));
}

/** แยกเป็นคำสั่งย่อย · ข้อความในเครื่องหมายคำพูดกับ heredoc ไม่ใช่คำสั่ง เว้นแต่ส่งให้เชลล์รันต่อ */
export function commands(text) {
  let t = String(text ?? "")
    .replace(/\r/g, "")
    .replace(/\\\n/g, " ");
  t = t.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g, " $3");
  const inner = [];
  t = t.replace(
    /\b(powershell(?:\.exe)?|pwsh|bash|sh|cmd)\b([^"'\n;|&]*?\s(?:-Command|-c|-lc|\/c)\s+)(["'])([\s\S]*?)\3/gi,
    (_, a, b, q, body) => (inner.push(body), `${a}${b}`),
  );
  // ที่อยู่โปรแกรมในเครื่องหมายคำพูดตอนต้นคำสั่ง ยังเป็นคำสั่ง
  t = t
    .replace(/(^|[\n;|&(]\s*)(["'])([^"'\n]*(?:just|node|cargo|npm)(?:\.exe|\.cmd)?)\2/g, "$1$3")
    .replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, "''");
  const own = t
    .split(/&&|\|\||[;\n|&(){}]/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      let x = c.replaceAll("\\", "/").replace(/^(do|then|else|time|!|exec|nohup|start)\s+/g, "");
      for (let p = ""; p !== x;) {
        p = x;
        x = x
          .replace(/^(\w+=\S*|timeout\s+(-\S+\s+)*\S+|time|env)\s+/, "")
          .replace(/^node\s+\S*heavy-guard\.mjs\b.*?\s--\s+/, "");
      }
      return x
        .replace(/^\S*\/(?=(just|node|cargo|npm|npx|bash|sh)(\.exe|\.cmd)?(\s|$))/, "")
        .replace(/^(just|node|cargo|npm|npx|bash|sh)\.(exe|cmd)/, "$1");
    });
  return [...own, ...inner.flatMap(commands)];
}

/** ระดับที่คำสั่งนี้ต้องใช้ ไม่ต้องใช้คำสั่งได้ null */
export function needs(text) {
  for (const c of commands(text)) {
    if (FREE.test(c)) continue;
    const hit = RULES.find(([r]) => r.test(c));
    if (hit) return hit[1];
    if (wholeCargo(c)) return "rust";
  }
  return null;
}

/* ---------- สิ่งที่พี่กันพิมพ์ ---------- */
// ดูว่าพูดถึงเทสตัวไหน แล้วดูแค่ว่าห้าม ถาม หรือเล่าอยู่ไหม ไม่บังคับรูปประโยค (BUGS ข้อ 1206)
// อ่านไม่ออกไม่ได้แปลว่าห้าม ตัวกันเด้งปุ่มให้พี่กันกดอนุญาต กดจากมือถือได้
const VER = String.raw`\s*v?\d+(\.\d+)+`;
const PRE = String.raw`(?:เทสแยก|เทส|ทดสอบ|ลอง|รัน|รัส|ตรวจ)\s*`;
const WORDS = [
  ["allnight", String.raw`ทั้งคืน`],
  ["install", String.raw`(?:เทสแยก\s*|เทส|ทดสอบ|ลอง|รัน)ตัวติดตั้ง`],
  ["installer", String.raw`(?:สร้าง|ทำ)ตัวติดตั้ง`],
  ["mutants", String.raw`(?:${PRE})?(?:mutants?|มิวแทนต์?)`],
  ["cov", String.raw`แผนที่เทส`],
  ["oxlint", String.raw`oxlint\s*ทั้ง(?:โปรเจกต์|โปรเจค|หมด)`],
  ["knip", String.raw`${PRE}knip`],
  ["jscpd", String.raw`${PRE}(?:jscpd|โค้ดซ้ำ)`],
  ["typos", String.raw`${PRE}(?:typos|คำสะกดผิด)`],
  ["real", String.raw`${PRE}คลังจริง`],
  ["screen", String.raw`${PRE}(?:หน้า)?จอ(?:ทั้งหมด|ทุกหน้า|ทั้งโปรแกรม)`],
  ["rust", String.raw`${PRE}(?:rust|รัสต์?|cargo test)`],
  ["deep", String.raw`(?:เทสลึก|เทสทั้งหมด|เทสเต็ม|(?:ตรวจ|เทส)โค้ดทั้ง(?:โปรเจกต์|โปรเจค|หมด))`],
  ["release", String.raw`(?:เทสรุ่น|(?:commit|คอมมิต|คอมมิท)${VER}|ขยับรุ่น${VER})`],
  ["file", String.raw`เทส\s*ไฟล์?ล?`],
  ["back", String.raw`ย้อน(?:หลัง)?\s*เทส\s*(?:commit|คอมมิต|คอมมิท)|เทส\s*(?:commit|คอมมิต|คอมมิท)\s*(?:ย้อนหลัง|ก่อนหน้า)`],
  ["commit", String.raw`(?:เทส\s*)?(?:commit|คอมมิต|คอมมิท)`],
];
/** ถาม เล่า หรือสมมุติ ทั้งบรรทัดไม่ใช่คำสั่ง */
const TALK =
  /ไหม|มั้ย|มั๊ย|มะ\s*$|ทำไม|ตอนไหน|เมื่อไหร่|เมื่อไร|อันไหน|ตอไหน|ไหนบอก|อะไร|ยังไง|เหรอ|หรอ|เหรแอ|รึ|หรือ|ใช่มะ|ยัง(?:นะ|วะ)?\s*$|\?|สมมุ?ติ|สมมุต|แปลว่า|คือ|ถ้าเราสั่ง|เราต้องบอก|ต้องสั่ง|จนกว่า|ไว้ก่อน|ถึงไหน|แอนไหน|ไหน\s*$|ต้องบอก|ถ้าทั้งคืน|กฎบอก|ย้ายไป|มันไม่ใช่|อยู่เลย|ทีหลัง/;
/** คำที่บอกว่าไม่เอา อยู่ติดหน้าชื่อเทส ห้ามเฉพาะตัวนั้น */
const DENY = /(?:ไม่|อย่า|ห้าม|ยกเลิก|เลิก|เว้น)(?:\s|เพิ่ง|พึ่ง|ต้อง|รัน|ให้|เอา|ได้|สั่ง|ทำ|เคย|แค่|มี|สร้าง|เท|ส)*$/;
/** พูดถึงกฎหรือตัวตรวจของเทสนั้น ไม่ใช่สั่งให้เทส (BUGS ข้อ 1502) */
const ABOUT = /(?:ความหมาย|ตัวตรวจ|ตัวบังคับ|ตัวเทส|กฎ|กฏ|สกิล|hook|นิยาม|คำว่า)\s*(?:ของ|เรื่อง)?\s*$/;
/** คำว่า commit เฉย ๆ พูดถึงบ่อย ต้องอยู่ต้นหรือท้ายท่อน หรือมีคำสั่งกำกับ */
const DO = /เลย|ได้|ด้วย|ก่อน|ที\s*$|นะ|สั่ง|รัน|ไป|ให้|ตามสกิล|รอบ|^\s*(?:commit|คอมมิต|คอมมิท)/;

/** ตัดข้อความที่ระบบ ผู้ช่วย และแชทย่อยส่งมา กับที่ยกมาตอบ · ไม่ใช่คำที่พี่กันพิมพ์ (BUGS ข้อ 1070) · เเ สองตัวคือ แ */
const own = (t) =>
  String(t ?? "")
    .replace(
      /<(system-reminder|task-notification|pasted_content|agent-message|cross-session-message|side-sessions-event)[\s\S]*?<\/\1[^>]*>/g,
      "",
    )
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/เเ/g, "แ");

/** เทสทุกตัวที่บรรทัดนี้สั่ง · no เก็บตัวที่บอกว่าไม่เอา */
function asked(line, no) {
  const ids = [];
  let rest = line;
  for (const [id, w] of WORDS) {
    rest = rest.replace(new RegExp(w, "g"), (hit, ...a) => {
      const at = a.find((x) => typeof x === "number"),
        before = rest.slice(0, at);
      const ok =
        !DENY.test(before) &&
        !ABOUT.test(before) &&
        (id !== "commit" || ((DO.test(line) || hit.startsWith("เทส")) && !/แชท|รหัส|ข้อความ\s*$/.test(before)));
      if (ok) ids.push(id);
      // commit เฉย ๆ กับเทสคอมมิตคนละเรื่อง ไม่เอาแค่เทส ยัง commit ได้
      else if (DENY.test(before) && (id !== "commit" || hit.startsWith("เทส") || /เทส?\s*$/.test(before))) no.add(id);
      return "\u0001".repeat(hit.length);
    });
  }
  return ids;
}
const RANK = ["allnight", "deep", "release", "commit", "file"];

/** ข้อความนี้สั่งระดับไหน · "stop" คือสั่งหยุด · ไม่ใช่คำสั่งได้ null · สั่งหลายตัวได้ตัวแรกเป็นหลัก ที่เหลืออยู่ใน ordersIn */
export function ordersIn(text) {
  const t = own(text),
    quoted = /^\s*>/m.test(t),
    found = new Set(),
    no = new Set();
  let stop = false;
  for (const raw of t.split("\n")) {
    // เข้าใจไหม ท้ายประโยค คือย้ำคำสั่ง ไม่ใช่ถาม (BUGS ข้อ 1501)
    const l = raw
      .trim()
      .toLowerCase()
      .replace(/\s*เข้าใจ(?:ไหม|มั้ย|มั๊ย|ปะ|นะ)\s*$/, "");
    if (!l || l.startsWith(">")) continue;
    if (/หยุด/.test(l) && !/ไหม|ทำไม|ตอนไหน|อย่าหยุด|ห้ามหยุด|ไม่(ได้|เคย|ต้อง)/.test(l)) {
      stop = true;
      found.clear();
      continue;
    }
    if (TALK.test(l) || (quoted && !/รัน|เริ่ม|สั่ง|เลย/.test(l))) continue;
    for (const id of asked(l, no)) {
      if (id === "allnight" && !/เทส|ทำ|ต่อ|ยาว|ลุย|รัน|ปลดล็อ|^\s*ทั้งคืน/.test(l)) continue;
      found.add(id);
      stop = false;
    }
  }
  if (found.has("commit") && /นอน|คืนนี้/.test(t)) found.add("night");
  for (const id of no) found.delete(id);
  if (no.has("commit")) found.delete("night");
  return Object.assign(stop ? ["stop"] : [...found], { no });
}
export function orderIn(text) {
  const ids = ordersIn(text);
  if (!ids.length) return null;
  if (ids.includes("allnight")) return "allnight";
  if (ids.includes("night")) return ids.includes("deep") ? "deep" : "night";
  return (
    RANK.find((r) => ids.includes(r) && ids.every((x) => RANK.includes(x))) ??
    ids.find((x) => !RANK.includes(x)) ??
    ids[0]
  );
}

/** ข้อความที่พี่กันพิมพ์เอง เรียงจากเก่าไปใหม่ · อ่านจากท้ายไฟล์ บทสนทนายาวหลายร้อย MB */
function said(path, bytes) {
  const size = statSync(path).size,
    from = Math.max(0, size - bytes),
    buf = Buffer.alloc(size - from),
    fd = openSync(path, "r");
  try {
    readSync(fd, buf, 0, buf.length, from);
  } finally {
    closeSync(fd);
  }
  const out = [];
  for (const line of buf.toString("utf8").split("\n")) {
    if (line.length > 400_000 || !/"type":"(user|queue-operation)"/.test(line)) continue;
    let d;
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    let c = null;
    if (d.type === "queue-operation") c = d.operation === "enqueue" ? d.content : null;
    else if (
      d.type === "user" &&
      !d.isMeta &&
      !d.isSidechain &&
      !d.isCompactSummary &&
      (d.origin?.kind ?? "human") === "human"
    )
      c = d.message?.content;
    const text =
      typeof c === "string"
        ? c
        : Array.isArray(c) && !c.some((x) => x.type === "tool_result")
          ? c
              .filter((x) => x.type === "text")
              .map((x) => x.text)
              .join("\n")
          : "";
    if (text && !/^\s*<(task-notification|agent-message|cross-session-message)|^\s*Stop hook/.test(text))
      out.push({ at: Date.parse(d.timestamp) || 0, text });
  }
  return { out, whole: from === 0 };
}

/** คำสั่งทุกตัวที่ยังไม่หมดอายุ ใหม่ไปเก่า · เจอคำว่าหยุด คำสั่งก่อนหน้านั้นจบ · refused ตัวที่พี่กันบอกว่าไม่เอาหลังสุด */
export function liveOrders(path, now = Date.now()) {
  const orders = [],
    refused = new Set();
  const LONGEST = 16 * 3600e3;
  for (const mb of [8, 64, 256]) {
    const { out, whole } = said(path, mb * 1e6);
    orders.length = 0;
    refused.clear();
    for (const m of out.reverse()) {
      if (now - m.at > LONGEST) return { orders, refused };
      const ids = ordersIn(m.text);
      // หยุดที่เก่ากว่าคำสั่งล่าสุด ไม่ล้มคำสั่งนั้น (BUGS ข้อ 1501)
      if (ids[0] === "stop") return { orders, refused: orders.length ? refused : new Set([...refused, "stop"]) };
      for (const id of ids) if (!refused.has(id)) orders.push({ id, at: m.at });
      for (const id of ids.no) if (!orders.some((o) => GRANTS[o.id].includes(id))) refused.add(id);
    }
    if (whole) break;
  }
  return { orders, refused };
}

/** commit หลังคำสั่งแล้ว คำสั่งนั้นจบ รอบหน้าต้องสั่งใหม่ */
function committedAt(cwd) {
  try {
    const l = readFileSync(join(cwd, ".git/logs/HEAD"), "utf8")
      .trim()
      .split("\n")
      .filter((x) => /\tcommit/.test(x))
      .pop();
    return Number(/> (\d+) /.exec(l)?.[1] ?? 0) * 1000;
  } catch {
    return 0;
  }
}

export function allowed(need, order, { now = Date.now(), committed = 0 } = {}) {
  if (!order || !GRANTS[order.id].includes(need) || now - order.at > hours(order.id) * 3600e3) return false;
  return (
    SINGLE.includes(order.id) ||
    order.id === "deep" ||
    order.id === "night" ||
    order.id === "back" ||
    order.id === "allnight" ||
    order.id === "installer" ||
    order.id === "file" ||
    committed <= order.at
  );
}

/** กฎของเทสทุกตัวอยู่ข้อ 6 ของไฟล์นี้ ต้องอ่านก่อนรัน (BUGS ข้อ 1201 พี่กัน "Hook ต้องชี้ไปที่สกิลนั่น ให้อ่าน") */
const RULES_FILE = ".claude/skills/rust-guardrails/test-tools.md";
function section(root) {
  const path = [join(root, RULES_FILE), join(HOME, RULES_FILE)].find((p) => existsSync(p));
  if (!path) return null;
  const lines = readFileSync(path, "utf8").split(/\r?\n/),
    from = lines.findIndex((l) => l.startsWith("## 6. ")) + 1,
    to = lines.findIndex((l) => l.startsWith("## 7. "));
  return from > 0 && to > from ? { path, from, to } : null;
}

/** อ่านข้อ 6 ครบแล้วหลังย่อบทสนทนาครั้งล่าสุดไหม · แบ่งอ่านหลายท่อนได้ */
export function hasRead(path, { from, to }) {
  const size = statSync(path).size,
    start = Math.max(0, size - 256e6),
    buf = Buffer.alloc(size - start),
    fd = openSync(path, "r");
  try {
    readSync(fd, buf, 0, buf.length, start);
  } finally {
    closeSync(fd);
  }
  let seen = new Set();
  for (let s = 0, e; s < buf.length; s = e + 1) {
    e = buf.indexOf(10, s);
    if (e < 0) e = buf.length;
    const b = buf.subarray(s, e);
    if (b.includes('"isCompactSummary":true')) seen = new Set();
    if (!b.includes("test-tools.md") || !b.includes('"tool_use"')) continue;
    let d;
    try {
      d = JSON.parse(b.toString("utf8"));
    } catch {
      continue;
    }
    for (const c of Array.isArray(d?.message?.content) ? d.message.content : []) {
      if (c?.type !== "tool_use" || c.name !== "Read") continue;
      const { file_path = "", offset = 1, limit = Infinity } = c.input ?? {};
      if (!file_path.replaceAll("\\", "/").endsWith("rust-guardrails/test-tools.md")) continue;
      for (let i = from; i <= to; i++) if (i >= offset && i < offset + limit) seen.add(i);
    }
  }
  return seen.size >= to - from + 1;
}

const answer = (permissionDecision, permissionDecisionReason) =>
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason },
    }),
  );

/** ตัวเดียวกันอยู่ในบ้านแล้ว ตัวในโปรเจกต์หลบให้ เครื่องคลาวด์ที่ไม่มีตัวในบ้านใช้ตัวในโปรเจกต์ (BUGS ข้อ 1208) */
const HOME = process.env.CLAUDE_HOOK_HOME ?? homedir();
const slash = (p) => p.replaceAll("\\", "/").toLowerCase();
const yields = () => {
  const home = join(HOME, ".claude/hooks/test-order-guard.mjs");
  return existsSync(home) && slash(home) !== slash(fileURLToPath(import.meta.url));
};

/** ใช้เฉพาะโปรเจกต์ที่แบ่งระดับเทสไว้ใน justfile โปรเจกต์อื่นปล่อยผ่าน */
function hasLevels(root) {
  try {
    return /^test-commit\b/m.test(readFileSync(join(root, "justfile"), "utf8"));
  } catch {
    return false;
  }
}

function main() {
  let d = {};
  try {
    d = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return;
  }
  const need = needs(d.tool_input?.command);
  if (!need || yields()) return;
  const root = process.env.CLAUDE_PROJECT_DIR ?? d.cwd ?? ".";
  if (!hasLevels(root)) return;
  let live = { orders: [], refused: new Set() };
  try {
    live = liveOrders(d.transcript_path);
  } catch {
    // อ่านบทสนทนาไม่ได้ ถามพี่กันด้วยปุ่ม
  }
  const committed = committedAt(root),
    order = live.orders.find((o) => allowed(need, o, { committed }));
  if (order) {
    const sec = section(root);
    let read = !sec;
    try {
      read ||= hasRead(d.transcript_path, sec);
    } catch {
      read = false;
    }
    if (!read)
      return answer(
        "deny",
        `🛑 พี่กันสั่ง${NAMES[need]}แล้ว แต่ยังไม่ได้อ่านกฎเทส ใช้เครื่องมือ Read เปิด ${sec.path} บรรทัด ${sec.from} ถึง ${sec.to} (ข้อ 6 ระดับการรันเทส) ให้ครบ แล้วสั่งใหม่ได้เลย ไม่ต้องถามพี่กันซ้ำ`,
      );
    // สั่งเทสตัวติดตั้งแยก สร้างได้โดยไม่ต้องผ่านเทสรุ่น · จดเวลาที่พี่กันสั่งให้ scripts/tested.mjs อ่าน
    if (need === "installer" && order.id === "install") {
      mkdirSync(join(root, "src-tauri/target"), { recursive: true });
      writeFileSync(join(root, "src-tauri/target/install-order.json"), JSON.stringify({ at: order.at }));
    }
    return;
  }
  // พี่กันบอกว่าไม่เอาหรือสั่งหยุด กันไปเลย · แค่อ่านไม่ออกหรือยังไม่ได้สั่ง เด้งปุ่มให้กด ใช้ได้ทั้งหน้าเครื่องและรีโมต
  if (live.refused.has(need) || live.refused.has("stop"))
    return answer(
      "deny",
      `🛑 พี่กันบอกว่าไม่เอา${NAMES[need]} หรือสั่งหยุดแล้ว ห้ามรัน และห้ามหาทางเลี่ยง · กฎเต็ม ${RULES_FILE} ข้อ 6`,
    );
  answer("ask", `แคลร์ขอรัน ${NAMES[need]} · ยังไม่เจอคำสั่งในข้อความของพี่กัน กดอนุญาตถ้าให้รัน`);
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url)
    .replaceAll("\\", "/")
    .toLowerCase() === process.argv[1].replaceAll("\\", "/").toLowerCase()
)
  main();

// กันแคลร์รันเทสชุดใหญ่หรือสร้างตัวติดตั้ง ทั้งที่พี่กันไม่ได้สั่ง (BUGS ข้อ 854)
// พี่กันสั่ง 20 ธ.ค. 2569 "ทำ hook เลย" หลังแคลร์รันเทสคอมมิตเองเพื่อลอง · ห้ามถอด ห้ามแก้ให้หลวมเอง
// ผูกที่ .claude/settings.json ของโปรเจกต์ จังหวะ PreToolUse · ตรวจ node scripts/check-test-order-guard.mjs
// เทสไฟล์ เทสหน้าจอ และตัวตรวจทีละไฟล์ ผ่านเลย · อ่านไม่ออกหรือไม่แน่ใจ กันไว้ก่อน
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const NAMES = {
  file: "เทสไฟล์",
  commit: "เทสคอมมิต",
  night: "เทสคอมมิตตอนนอน",
  allnight: "งานทั้งคืน",
  release: "เทสรุ่น",
  deep: "เทสลึก",
  installer: "สร้างตัวติดตั้ง",
};
/** สั่งระดับไหน ปล่อยอะไรบ้าง · เทสลึกปิดท้ายด้วยเทสคอมมิต */
// ระดับใหญ่ครอบเทสไฟล์ · เทสไฟล์ต้องรอพี่กันสั่งด้วย (BUGS ข้อ 933 ตัวจัดบรรทัดของเทสไฟล์เขียนไฟล์ Rust ทำให้โปรแกรมปิดตอนพี่กันห้ามปิด)
const GRANTS = {
  file: ["file"],
  commit: ["commit", "file"],
  // สั่งเทสคอมมิตตอนจะนอน ใช้ได้หลายรอบทั้งคืน ไม่หมดตอน commit แต่ไม่ปล่อยเทสรุ่น เทสลึก ตัวติดตั้ง (BUGS ข้อ 976 พี่กัน "ยกเว้นถ้าเป็นการสั่งงานตอนนอน")
  night: ["commit", "file"],
  // พิมพ์คำว่า ทั้งคืน ปลดล็อกทุกระดับ (BUGS ข้อ 1070.1 พี่กัน "แก้ hook ถ้าทั้งคืน ปลดล็อคทั้งหมด")
  allnight: ["deep", "release", "commit", "file", "installer"],
  release: ["release", "commit", "file"],
  deep: ["deep", "commit", "file"],
  installer: ["installer"],
};
const HOURS = { file: 2, commit: 6, night: 16, allnight: 16, release: 12, deep: 16, installer: 6 };

/* ---------- คำสั่งที่แคลร์จะรัน ---------- */
const RULES = [
  [/^just\b.*\s(test-deep|cov|lint-ui-all|dead-ui|dup|typos)\b/, "deep"],
  [/^just\b.*\smutants\s+\S/, "deep"],
  [/^just\b.*\stest-release\b/, "release"],
  [/^just\b.*\s(test-commit|check|test|test-ui-all|ready)(\s|$)/, "commit"],
  [/^node\b.*scripts\/test\/level\.mjs\s+deep\b/, "deep"],
  [/^node\b.*scripts\/test\/level\.mjs\s+release\b/, "release"],
  [/^node\b.*scripts\/test\/level\.mjs\s+commit\b/, "commit"],
  [/^just\b.*\stest-file\b/, "file"],
  [/^node\b.*scripts\/test\/level\.mjs\s+file\b/, "file"],
  [/^node\b.*scripts\/(mutants\.mjs\s+(?!--list)\S|check-install\.mjs)/, "deep"],
  [/^node\b.*test-media\/live\/run\.mjs\b/, "deep"],
  [/^(ba)?sh\b.*scripts\/run-[\w-]+-all\.sh/, "deep"],
  [/^cargo\s+(llvm-cov|mutants)\b/, "deep"],
  [/^(npx\s+)?vitest\s+run\s*(--\S+\s*)*$/, "commit"],
  [/^npm\s+run\s+test:rust\s*$/, "commit"],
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
    if (wholeCargo(c)) return "commit";
  }
  return null;
}

/* ---------- สิ่งที่พี่กันพิมพ์ ---------- */
const VER = String.raw`\s*v?\d+(\.\d+)+`;
const WORDS = [
  ["deep", String.raw`(?:เทสลึก|เทสทั้งหมด|แกล้งโค้ดผิด|แผนที่เทส)`],
  ["release", String.raw`(?:เทสรุ่น|(?:commit|คอมมิต|คอมมิท)${VER}|ขยับรุ่น${VER})`],
  ["commit", String.raw`(?:เทส\s*)?(?:commit|คอมมิต|คอมมิท)`],
  ["installer", String.raw`(?:สร้าง|ทำ)ตัวติดตั้ง`],
  ["file", String.raw`เทสไฟล์`],
  ["allnight", String.raw`(?:(?:เทส|ทำงาน|ทำต่อ|ต่อ|ยาว|ลุย|เลย|ได้|ปลดล็อ[คก])\s*)*ทั้งคืน`],
];
const BEFORE = String.raw`(?:(?:ก็|งั้น|โอเค|เธอ|แคลร์|ช่วย|ฝาก|สั่ง|ไป|ให้|เอา|เริ่ม|รัน|ทำ|แล้ว|และ|เรา|ไปนอน|นอน|ละ|แล้วนะ|ตอนนี้)\s*)*`;
const AFTER = String.raw`(?:\s*(?:เลย|ได้|ทั้งหมด|ทั้งคืน|คืนนี้|ตอนนอน|ให้(?:หมด|เสร็จ|ครบ)|ตามสกิล|ทีเดียว|ด้วย|นะ|สิ|เถอะ|ที|ต่อ|ก่อน|ละ|วะ|โว้ย|ครับ|ค่ะ|push|พุช|และ|แล้ว|ก็|รัน|ทำ|ไป))*`;
const NOT =
  /ไหม|มั้ย|มั๊ย|มะ\s*$|ทำไม|ตอนไหน|เมื่อไหร่|เมื่อไร|อันไหน|อยู่ไหน|อะไร|ยังไง|เหรอ|หรอ|รึ|หรือ|ยัง\s*$|\?|ถ้า|สมมุ?ติ|สมมุต|แปลว่า|คือ|อย่า|ห้าม|ไม่|ยกเลิก|เดี๋ยว|ไว้ก่อน/;

/** คำบอกว่าจะไปนอนท้ายประโยค ไม่ใช่ส่วนของคำสั่ง ตัดก่อนอ่าน (BUGS ข้อ 1184 "ทำต่อให้เสร็จ เทสคอมมิตทั้งคืน เรานอนละ") · เหลือว่างคือทั้งบรรทัดมีแต่คำบอกลา ไม่ตัด */
const GOODNIGHT = /\s+(?:(?:เดี๋ยว)?(?:เรา|พี่กัน)\s*)?(?:จะ|ขอ|ไป|เข้า)*นอน(?:ก่อน|แล้ว|ละ|นะ|จ้า|\s)*$/;
const awake = (l) => l.replace(GOODNIGHT, "") || l;

/** ตัดข้อความที่ระบบ ผู้ช่วย และแชทย่อยส่งมา กับที่ยกมาตอบ · ไม่ใช่คำที่พี่กันพิมพ์ (BUGS ข้อ 1070) · เเ สองตัวคือ แ */
const own = (t) =>
  String(t ?? "")
    .replace(
      /<(system-reminder|task-notification|pasted_content|agent-message|cross-session-message|side-sessions-event)[\s\S]*?<\/\1[^>]*>/g,
      "",
    )
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/เเ/g, "แ");

/** ข้อความนี้สั่งระดับไหน · "stop" คือสั่งหยุด · ไม่ใช่คำสั่งได้ null */
export function orderIn(text) {
  const t = own(text),
    quoted = /^\s*>/m.test(t);
  const lines = t
    .split("\n")
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x && !x.startsWith(">"));
  let found = null;
  for (const l of lines) {
    if (/หยุด/.test(l) && !/ไหม|ทำไม|ตอนไหน|อย่าหยุด|ห้ามหยุด|ไม่(ได้|เคย|ต้อง)/.test(l)) found = "stop";
    const said = awake(l);
    if (NOT.test(said)) continue;
    for (const [id, w] of WORDS) {
      const m = new RegExp(`(?:^|\\s|แล้ว|และ)(${BEFORE})${w}(${AFTER})\\s*$`).exec(said);
      if (!m) continue;
      // ตอบใต้ข้อความที่ยกมาด้วยชื่อเทสเฉย ๆ คือบอกว่าให้อยู่ระดับนั้น ไม่ใช่สั่งรัน
      if (quoted && !/รัน|เริ่ม|สั่ง|เลย/.test(l)) continue;
      found = id;
      break;
    }
  }
  // สั่งเทสระดับไหนก็ตามพร้อมคำว่า ทั้งคืน ปลดล็อกทุกระดับ (BUGS ข้อ 1070.1) · ประโยคถามหรือสมมุติไม่นับ
  if (found && found !== "stop" && lines.some((l) => /ทั้งคืน/.test(l) && !NOT.test(awake(l)))) return "allnight";
  // เทสคอมมิตที่สั่งพร้อมบอกว่าจะนอน หรือคืนนี้ นับเป็นคำสั่งตอนนอน (BUGS ข้อ 976)
  if (found === "commit" && /นอน|คืนนี้/.test(t)) return "night";
  return found;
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

/** คำสั่งล่าสุดที่ยังใช้ได้ */
export function lastOrder(path) {
  for (const mb of [8, 64, 256]) {
    const { out, whole } = said(path, mb * 1e6);
    for (const m of out.reverse()) {
      const id = orderIn(m.text);
      if (id) return id === "stop" ? null : { id, at: m.at };
    }
    if (whole) break;
  }
  return null;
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
  if (!order || !GRANTS[order.id].includes(need) || now - order.at > HOURS[order.id] * 3600e3) return false;
  return (
    order.id === "deep" ||
    order.id === "night" ||
    order.id === "allnight" ||
    order.id === "installer" ||
    order.id === "file" ||
    committed <= order.at
  );
}

function main() {
  let d = {};
  try {
    d = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return;
  }
  const need = needs(d.tool_input?.command);
  if (!need) return;
  let order = null;
  try {
    if (d.transcript_path && existsSync(d.transcript_path)) order = lastOrder(d.transcript_path);
  } catch {
    order = null;
  }
  if (allowed(need, order, { committed: committedAt(process.env.CLAUDE_PROJECT_DIR ?? d.cwd ?? ".") })) return;
  const reason = `🛑 พี่กันยังไม่ได้สั่ง${NAMES[need].startsWith("สร้าง") ? "" : "รัน"}${NAMES[need]} ห้ามรัน และห้ามหาทางเลี่ยง · อยากรู้ว่าจะรันอะไรบ้างเติม --plan · จำเป็นต้องรันจริง บอกเหตุผลกับเวลาที่คาด แล้วให้พี่กันพิมพ์ชื่อ "${NAMES[need]}" เอง คำว่าทำเลยไม่นับ (BUGS ข้อ 852 854 933)`;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason },
    }),
  );
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url)
    .replaceAll("\\", "/")
    .toLowerCase() === process.argv[1].replaceAll("\\", "/").toLowerCase()
)
  main();

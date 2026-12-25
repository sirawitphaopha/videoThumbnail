// ตัวบังคับเรื่องคำด่า พี่กันด่าแล้วต้องเปิดสกิล จดบันทึกคำด่าให้เต็ม แล้วส่งไฟล์ ก่อนจบคำตอบ
// พี่กันสั่ง 20 ธ.ค. 2569 "ไปตั้งยังไงก็ได้ ที่มึงจะอ่านสกิลว่าต้องจดคำด่า" · ห้ามถอด ห้ามแก้ให้หลวมเอง
// ผูกที่ ~/.claude/settings.json สี่จังหวะ
//   start   เริ่ม session หรือหลังระบบย่อบทสนทนา สั่งให้อ่านสกิลใหม่
//   prompt  พี่กันส่งข้อความ มีคำด่า แทรกขั้นตอนให้เห็นก่อนตอบ
//   post    ใช้เครื่องมือเสร็จ ดูข้อความที่พี่กันแทรกระหว่างทำงาน และจำว่าอ่านสกิลแล้ว
//   stop    ก่อนจบคำตอบ ยังไม่อ่านสกิลหรือยังไม่จด ไม่ให้จบ
//   skip "<เหตุผล>"  คำที่จับได้ไม่ใช่คำด่าจริง เช่น อยู่ในบทแปล · ต้องบอกพี่กันว่าข้ามเพราะอะไร
import { existsSync, openSync, readFileSync, readSync, closeSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL = join(homedir(), ".claude/skills/working-with-gun"),
  RULE = "priority-and-upset.md",
  LOG = "SCOLDING-LOG.md";
const STATE = process.env.SCOLD_STATE ?? join(dirname(fileURLToPath(import.meta.url)), "scold-state.json");
const TAIL = 6_000_000;

/** คำด่าหรือทักว่าไม่ทำตามกฎ · กันคำที่สะกดคล้ายกัน เช่น กู้ไฟล์ กูเกิล สัดส่วน ห่าง */
const BAD = [
  /มึง/,
  /กู(?!้|เกิ|รู|ล)/,
  /เหี้ย|เหรี้ย|เชี่ย|สัส|สัด(?!ส่วน)|ควาย|โง่|ทุเรศ|ไอ้เวร|เฮงซวย/,
  /โว้|สิวะ|วะ+(?=\s|$|[!?.])/,
  /ตอบ(มา)?แค่นี้/,
  /ทำไมไม่(ทำตาม|ฟัง|อ่าน|จด|จำ)|ไม่ฟังเรา|ผิดกฎทำไม/,
  /บอก(ไป)?(ละ|แล้ว)(นี่|ไง|นะ|ใช่)|กี่(รอบ|ครั้ง)แล้ว|(ร้อย|หลาย)รอบ(แล้ว|ละ)/,
  /รำคาญ|ทำซาก|ขี้เกียจสั่ง|แหกตา|(จด|บันทึก)คำด่า(?!.*(hook|อ่านเฉพาะ))/,
];
/** ข้อความที่พี่กันพิมพ์เอง ตัดที่ยกมาตอบกับที่ระบบแทรก · เเ สองตัวคือ แ */
const own = (t) =>
  String(t ?? "")
    .replace(/<(system-reminder|task-notification|pasted_content)[\s\S]*?<\/\1[^>]*>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")
    .filter((l) => !l.trim().startsWith(">"))
    .join("\n")
    .replace(/เเ/g, "แ")
    .trim();
export const scold = (t) => {
  const s = own(t);
  return BAD.some((r) => r.test(s)) ? s.slice(0, 160) : "";
};

const state = () => {
  try {
    return JSON.parse(readFileSync(STATE, "utf8"));
  } catch {
    return {};
  }
};
const save = (id, patch) => {
  const all = state();
  all[id] = { ...all[id], ...patch };
  const ids = Object.keys(all);
  for (const k of ids.slice(0, -20)) delete all[k];
  writeFileSync(STATE, JSON.stringify(all));
};

/** ข้อความของพี่กันช่วงท้ายบทสนทนา รวมที่แทรกเข้าคิวระหว่างทำงาน */
function said(path) {
  if (!path || !existsSync(path)) return [];
  const size = statSync(path).size,
    from = Math.max(0, size - TAIL),
    buf = Buffer.alloc(size - from),
    fd = openSync(path, "r");
  try {
    readSync(fd, buf, 0, buf.length, from);
  } finally {
    closeSync(fd);
  }
  const out = [];
  for (const line of buf.toString("utf8").split("\n")) {
    if (!/"type":"(user|queue-operation)"/.test(line)) continue;
    let d;
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    const c =
      d.type === "queue-operation"
        ? d.operation === "enqueue"
          ? d.content
          : null
        : d.isMeta || d.isSidechain || d.isCompactSummary
          ? null
          : d.message?.content;
    const text =
      typeof c === "string"
        ? c
        : Array.isArray(c)
          ? c
              .filter((x) => x.type === "text")
              .map((x) => x.text)
              .join("\n")
          : "";
    if (text) out.push({ at: Date.parse(d.timestamp) || 0, text });
  }
  return out;
}
const logAt = (cwd) =>
  Math.max(
    0,
    ...[join(SKILL, LOG), join(cwd ?? ".", ".claude/skills/working-with-gun", LOG)].map((f) => {
      try {
        return statSync(f).mtimeMs;
      } catch {
        return 0;
      }
    }),
  );

/** ช่วงที่บอกว่าโดนด่าแล้วทำอะไร จดยังไง · อ่านแค่นี้ ไม่ต้องทั้งไฟล์ ครั้งเดียวจนกว่าจะย่อบทสนทนา (ชั้นหนัง BUGS ข้อ 1207) */
function part() {
  try {
    const l = readFileSync(join(SKILL, RULE), "utf8").split("\n");
    const from = l.findIndex((x) => x.startsWith("### เจอแล้วทำตามลำดับนี้")) + 1,
      to = l.findIndex((x) => /^### .*คำด่า ≠ คำสั่งให้หยุด/.test(x));
    if (from > 0 && to > from) return { from, to };
  } catch {
    /* อ่านไม่ได้ ใช้ทั้งไฟล์ */
  }
  return null;
}
const readStep = () => {
  const p = part();
  return `1. เปิดอ่าน ${join(SKILL, RULE)} ${p ? `บรรทัด ${p.from} ถึง ${p.to} (offset ${p.from} limit ${p.to - p.from + 1}) เฉพาะส่วนที่บอกว่าต้องจดยังไง` : "ทั้งไฟล์"}\n`;
};
const steps = (me) => `ก่อนทำอย่างอื่น ทำครบตามลำดับ
${me.readAt > 0 ? "" : readStep()}2. จดลง ${join(SKILL, LOG)} แบบเต็ม คำพี่กันทุกคำ ลำดับเหตุการณ์ ผิดอะไร เสียหายยังไง เปลี่ยนอะไร แล้วคัดลอกลง .claude/skills ของโปรเจกต์
3. ตอบพี่กันว่าทำอะไรผิด พร้อมส่งไฟล์บันทึกและบอกเลขบรรทัด ในข้อความเดียวกัน
4. กำลังทำงานที่สั่งไว้อยู่ ทำต่อ ไม่ได้อยู่กลางงาน จบข้อความแล้วรอ
"ตอบแค่นี้เหรอ" แปลว่ายังไม่ได้จดบันทึกคำด่า`;
const add = (event, text) =>
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: text } }));

function main() {
  const mode = process.argv[2];
  if (mode === "skip") {
    const why = process.argv.slice(3).join(" ").trim();
    if (!why) {
      console.log("ต้องใส่เหตุผล");
      process.exit(1);
    }
    const all = state();
    for (const k of Object.keys(all)) all[k].skipAt = Date.now();
    writeFileSync(STATE, JSON.stringify(all));
    console.log(`ข้ามแล้ว บอกพี่กันด้วยว่า ${why}`);
    return;
  }
  let d = {};
  try {
    d = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return;
  }
  const id = d.session_id ?? "x",
    me = state()[id] ?? {};
  if (mode === "start") {
    save(id, { readAt: 0 });
    return add(
      "SessionStart",
      `เริ่มงานหรือเพิ่งย่อบทสนทนา เปิดอ่านสกิลใหม่ก่อนทำงานต่อ ${join(SKILL, "SKILL.md")} กับไฟล์ลูก top-rules-1.md top-rules-2.md priority-and-upset.md identity-language-golden.md ทั้งไฟล์ บทสรุปใช้แทนกฎไม่ได้`,
    );
  }
  if (mode === "prompt") {
    const s = scold(d.prompt);
    if (s) {
      save(id, { toldAt: Date.now() });
      add("UserPromptSubmit", `พี่กันด่าหรือทักว่าไม่ทำตามกฎ "${s}"\n${steps(me)}`);
    }
    return;
  }
  if (mode === "post") {
    if (d.tool_name === "Read" && String(d.tool_input?.file_path ?? "").endsWith(RULE)) {
      const p = part(),
        o = d.tool_input?.offset ?? 1,
        n = d.tool_input?.limit ?? Infinity;
      if (!p || (o <= p.from && o + n > p.to)) save(id, { readAt: Date.now() });
      return;
    }
    const last = said(d.transcript_path)
      .filter((x) => scold(x.text))
      .at(-1);
    if (last && last.at > Math.max(me.toldAt ?? 0, me.skipAt ?? 0, logAt(d.cwd))) {
      save(id, { toldAt: Date.now() });
      add("PostToolUse", `พี่กันแทรกข้อความเข้ามา "${scold(last.text)}"\n${steps(me)}`);
    }
    return;
  }
  if (mode === "stop") {
    const last = said(d.transcript_path)
      .filter((x) => scold(x.text))
      .at(-1);
    if (!last || last.at <= (me.skipAt ?? 0)) return;
    const miss = [];
    if (!(me.readAt > 0)) miss.push("ยังไม่ได้เปิดอ่านสกิลตั้งแต่เริ่มงานหรือหลังย่อบทสนทนา");
    if (logAt(d.cwd) < last.at) miss.push("ยังไม่ได้จดบันทึกคำด่าหลังข้อความนี้");
    if (!miss.length) return;
    // กันวนไม่จบ ข้อความเดียวกันห้ามจบได้สามรอบ
    const n = me.blockFor === last.at ? (me.blocks ?? 0) : 0;
    if (n >= 3) return;
    save(id, { blockFor: last.at, blocks: n + 1 });
    process.stdout.write(
      JSON.stringify({
        decision: "block",
        reason: `ยังจบคำตอบไม่ได้ พี่กันพิมพ์ "${scold(last.text)}" ${miss.join(" และ ")}\n${steps(me)}\nถ้าคำที่จับได้ไม่ใช่คำด่าจริง เช่น อยู่ในบทแปล สั่ง node ~/.claude/hooks/scold-guard.mjs skip "<เหตุผล>" แล้วบอกพี่กัน`,
      }),
    );
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1].replaceAll("/", "\\")) main();
else if (process.argv[1]?.endsWith("scold-guard.mjs")) main();

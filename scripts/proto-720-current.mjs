// ต้นแบบข้อ 931.2 เช็กว่านักแสดงเปลี่ยนชื่อไปแล้วหรือยัง เทียบชื่อจาก FANZA กับประวัติปัจจุบันบน minnano-av
// ขั้นเหมือนปุ่มดึงประวัติของโปรแกรม (src/lib/profileFetch.ts) jav_web_open หน้า minnano แล้ว jav_actress_profile_step อ่าน · ไม่บันทึกลงคลัง
// อ่าน ชื่อนักแสดง.json ที่ proto-720-names.mjs เขียน · เขียน ชื่อปัจจุบัน.json กับ ชื่อปัจจุบัน.md
// node scripts/proto-720-current.mjs <โฟลเดอร์ต้นแบบ>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "./lib/cdp-client.mjs";

const dir = process.argv[2];
const { people } = JSON.parse(readFileSync(join(dir, "ชื่อนักแสดง.json"), "utf8"));
const c = await connect({ guard: false });
const call = (cmd, args) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then((v) => ({ ok: v }), (e) => ({ err: String(e) }))`,
  );
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** หนึ่งคน ค้นด้วยคันจิ ผลค้นหาที่มีคนเดียวพาไปหน้าคนนั้น (hop) แล้วอ่านอีกรอบ */
async function profileOf(want) {
  const opened = await call("jav_web_open", { site: "minnano", code: want, movieId: "" });
  if (opened.err) return { kind: "error", err: opened.err };
  await sleep(4500);
  let s = await call("jav_actress_profile_step", { want });
  if (s.ok?.kind === "hop") {
    await sleep(3500);
    s = await call("jav_actress_profile_step", { want });
  }
  return s.err ? { kind: "error", err: s.err } : s.ok;
}

const seen = new Map(),
  rows = [];
for (const p of people) {
  if (!seen.has(p.kanji)) seen.set(p.kanji, await profileOf(p.kanji));
  const s = seen.get(p.kanji);
  const pr = s?.profile;
  const now = pr?.kanji ?? "";
  const status = !pr
    ? `หาไม่เจอ (${s?.kind ?? "?"}${s?.candidates?.length ? ` ${s.candidates.length} คน` : ""})`
    : now === p.kanji
      ? "ชื่อเดิม"
      : `เปลี่ยนเป็น ${now}`;
  rows.push({
    code: p.code,
    fanza: p.kanji,
    now,
    nowKana: pr?.kana ?? "",
    nowRoman: pr?.roman ?? "",
    aliases: pr?.aliases ?? [],
    status,
    url: pr?.url ?? s?.url ?? "",
  });
  console.log(`${p.code} ${p.kanji} → ${status}`);
}
const L = [
  "# ชื่อปัจจุบันของนักแสดง เทียบ FANZA กับ minnano-av",
  "",
  `> BUGS ข้อ 931.2 · ${new Date().toISOString().slice(0, 16)} · อ่านผ่านหน้าต่างเว็บของโปรแกรม ไม่บันทึกลงคลัง`,
  "",
  "| เรื่อง | ชื่อใน FANZA | ชื่อปัจจุบันบน minnano-av | คำอ่าน | ชื่ออื่นที่ minnano-av จดไว้ | ผล |",
  "|---|---|---|---|---|---|",
  ...rows.map(
    (r) =>
      `| ${r.code} | ${r.fanza} | ${r.now || "-"} | ${r.nowKana || "-"} | ${r.aliases.join(" · ") || "-"} | ${r.status} |`,
  ),
];
writeFileSync(join(dir, "ชื่อปัจจุบัน.json"), JSON.stringify(rows, null, 1));
writeFileSync(join(dir, "ชื่อปัจจุบัน.md"), L.join("\n") + "\n");
process.exit(0);

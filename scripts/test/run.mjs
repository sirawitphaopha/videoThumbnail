// ตัวรันตัวตรวจ check-*.mjs หลายไฟล์ จับเวลา นับข้อ รันซ้ำไฟล์ที่ตกหนึ่งครั้ง (BUGS ข้อ 852)
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { ROOT } from "../lib/edited-files.mjs";
import { OUT, resetSettings } from "./app.mjs";
import { MAP } from "./pick.mjs";

const TIMES = join(OUT, "เวลา.json");
export const readTimes = () => (existsSync(TIMES) ? JSON.parse(readFileSync(TIMES, "utf8")) : {});
export function saveTime(name, seconds, items) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(TIMES, JSON.stringify({ ...readTimes(), [name]: { seconds: Math.round(seconds), items } }, null, 1));
}

/** อ่านโค้ดล้วน · หน้าจำลอง · โปรแกรมจริง ดูจากที่ตัวตรวจเรียก */
export function kindOf(text) {
  if (/cdp-client|9222/.test(text)) return "live";
  return /playwright/.test(text) ? "sim" : "read";
}
/** ชนิดของตัวตรวจ อ่านทั้งไฟล์หลักกับส่วนในโฟลเดอร์ชื่อเดียวกัน (แบ่งไฟล์ BUGS ข้อ 936) */
export const kindOfCheck = (name) => {
  const dir = join(ROOT, `scripts/check-${name}`);
  const parts = existsSync(dir) ? readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith(".mjs")) : [];
  return kindOf(
    [join(ROOT, `scripts/check-${name}.mjs`), ...parts.map((f) => join(dir, String(f)))]
      .map((f) => readFileSync(f, "utf8"))
      .join("\n"),
  );
};
const ONCE = { live: 1, sim: 3, read: Math.max(2, Math.floor(cpus().length / 2)) };

/** จำนวนข้อผ่านกับตกจากข้อความของตัวตรวจ */
export function tally(out) {
  const bad = out.split("\n").filter((l) => /^\s*(❌|✗)/.test(l)).length;
  const of = [...out.matchAll(/ผ่าน\s*(\d+)\s*(?:ข้อ\s*)?จาก\s*(\d+)/g)].pop();
  if (of) return { pass: +of[1], fail: Math.max(bad, +of[2] - +of[1]) };
  const two = [...out.matchAll(/ผ่าน\s*(\d+)\s*(?:ข้อ\s*)?[·,]?\s*(?:ตก|ไม่ผ่าน)\s*(\d+)/g)].pop();
  if (two) return { pass: +two[1], fail: Math.max(bad, +two[2]) };
  const slash = [...out.matchAll(/(?:ผ่าน\s*)?(\d+)\s*\/\s*(\d+)\s*(?:ข้อ|ผ่าน)?\s*$/gm)].pop();
  if (slash && +slash[1] <= +slash[2]) return { pass: +slash[1], fail: Math.max(bad, +slash[2] - +slash[1]) };
  return { pass: out.split("\n").filter((l) => /^\s*(✅|✓)/.test(l)).length, fail: bad };
}

/** ผ่านเมื่อจบรหัสศูนย์ ไม่มีข้อตก และมีข้อที่ตรวจจริงอย่างน้อยหนึ่งข้อ */
export const judge = (code, out, late = false) => {
  const t = tally(out);
  if (late) return { ...t, ok: false, why: "เกินเวลา" };
  if (t.fail) return { ...t, ok: false, why: "มีข้อตก" };
  if (code !== 0) return { ...t, ok: false, why: `หยุดกลางทาง รหัส ${code}` };
  return t.pass ? { ...t, ok: true, why: "" } : { ...t, ok: false, why: "ไม่ได้ตรวจอะไรเลย" };
};

function once(name, dir) {
  const t0 = Date.now(),
    limit = name === "spek-fakes" ? 1_200_000 : 420_000;
  return new Promise((done) => {
    let out = "",
      late = false;
    const c = spawn(process.execPath, [join(ROOT, `scripts/check-${name}.mjs`), ...(MAP.args[name] ?? [])], {
      cwd: ROOT,
      windowsHide: true,
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: "0", NOGATE: "1" },
    });
    const kill = setTimeout(() => {
      late = true;
      c.kill();
    }, limit);
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (out += d));
    c.on("close", (code) => {
      clearTimeout(kill);
      writeFileSync(join(dir, `${name}.txt`), out);
      done({ name, seconds: (Date.now() - t0) / 1000, ...judge(code, out, late) });
    });
  });
}

/** รันตามพวก อ่านโค้ดกับหน้าจำลองพร้อมกันหลายไฟล์ โปรแกรมจริงทีละไฟล์ */
export async function runChecks(
  names,
  dir,
  { log = console.log, reset = resetSettings, run = once, kind = kindOfCheck, keepTime = saveTime } = {},
) {
  mkdirSync(dir, { recursive: true });
  const results = [];
  const one = async (name, k) => {
    if (k === "live") await reset();
    let r = await run(name, dir);
    if (!r.ok) {
      // เก็บผลรอบแรกไว้ ไม่งั้นไฟล์ที่ผ่านรอบสองไม่รู้ว่าตกเพราะอะไร (BUGS ข้อ 1296)
      const first = join(dir, `${name}.txt`);
      if (existsSync(first)) copyFileSync(first, join(dir, `${name}-รอบแรก.txt`));
      if (k === "live") await reset();
      const again = await run(name, dir);
      r = { ...again, seconds: r.seconds + again.seconds, retried: true };
    }
    results.push({ ...r, kind: k });
    if (r.ok) keepTime(name, r.seconds, r.pass);
    log(
      `${r.ok ? "✅" : "❌"} ${name} ผ่าน ${r.pass} ตก ${r.fail} · ${Math.round(r.seconds)} วินาที${r.why ? ` · ${r.why}` : ""}${r.ok && r.retried ? " · ผ่านรอบสอง" : ""}`,
    );
    writeFileSync(
      join(dir, "สรุป.json"),
      JSON.stringify({ results, left: names.filter((n) => !results.some((x) => x.name === n)) }, null, 1),
    );
  };
  for (const k of ["read", "sim", "live"]) {
    const queue = names.filter((n) => kind(n) === k);
    await Promise.all(
      Array.from({ length: ONCE[k] }, async () => {
        while (queue.length) await one(queue.shift(), k);
      }),
    );
  }
  return results;
}

/** สามบรรทัดที่พี่กันสั่ง นับเป็นข้อ วงเล็บจำนวนไฟล์ */
export function threeLines(results, names, times = readTimes()) {
  const sum = (a, k) => a.reduce((s, x) => s + (x[k] ?? 0), 0),
    n = (x) => x.toLocaleString("en-US");
  const left = names.filter((x) => !results.some((r) => r.name === x));
  const pass = sum(results, "pass"),
    fail = sum(results, "fail"),
    rest = left.reduce((s, x) => s + (times[x]?.items ?? 0), 0);
  return [
    `① ทั้งหมด ${n(pass + fail + rest)} ข้อ (${n(names.length)} ไฟล์)`,
    `② ทำไปแล้ว ${n(pass + fail)} ข้อ (${n(results.length)} ไฟล์) ผ่าน ${n(pass)} ตก ${n(fail)}`,
    `③ เหลือ ${n(rest)} ข้อ (${n(left.length)} ไฟล์)`,
  ].join("\n");
}

export function estimate(names, times = readTimes(), kind = kindOfCheck) {
  const by = { live: 0, sim: 0, read: 0 },
    unknown = names.filter((n) => !times[n]);
  for (const n of names) by[kind(n)] += times[n]?.seconds ?? 30;
  return {
    minutes: Math.max(1, Math.ceil((by.live + by.sim / ONCE.sim + by.read / ONCE.read) / 60)),
    unknown: unknown.length,
  };
}

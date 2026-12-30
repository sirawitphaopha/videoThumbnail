// ตัวบังคับ แก้หน้าจอแล้วต้องลองในโปรแกรมจริงก่อนจบคำตอบ (BUGS ข้อ 1261)
// พี่กันสั่ง 27 ธ.ค. 2569 "มึงรันหน้าจอจริงเท่านั้น ... จดยังไงให้มันไม่พลาดอีกรอบ" · กฎเป็นข้อความ (ข้อ 820) เคยพลาดมาแล้ว จึงต้องบังคับ
// ผูกที่ .claude/settings.json จังหวะ Stop · เทียบเวลาแก้ไฟล์กับเวลาที่ตัวตรวจต่อโปรแกรมจริงครั้งล่าสุด (lib/real-stamp.mjs)
// กันครั้งเดียวต่อคำตอบ คำตอบที่เขียนแล้วว่ายังไม่ได้ลองในโปรแกรมจริงจบได้เลย · 🔴 ห้ามถอด ห้ามแก้ให้หลวมเอง
// เดิมไม่เคยอ่านคำตอบ เขียนบอกแล้วก็ยังเด้ง พี่กันเห็นคำตอบซ้ำทุกข้อความ (BUGS ข้อ 1419 พี่กันสั่งแก้ 30 ธ.ค. 2569)
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { join, resolve } from "node:path";
import { realAt } from "../lib/real-stamp.mjs";

const ROOT = process.env.MS_REAL_ROOT ?? resolve(import.meta.dirname, "../.."),
  /** แก้นานกว่านี้เป็นงานของวันก่อน ไม่ใช่ของคำตอบนี้ */
  FRESH = 12 * 3_600_000;
/** ไฟล์หน้าจอ ไม่นับเทส ข้อมูลที่สร้างเอง และมอคอัป */
const SCREEN = /^src\/(?!generated\/|mockups\/)(?!.*\.test\.).*\.(tsx?|css)$/,
  /** ของที่มีภาพจริงของ mpv อยู่ด้วย ต้องผ่านทั้งชุด */
  WATCH =
    /^src\/(pages\/watch\/|styles\/watch\.css|lib\/(mpv|coverScan|watch|useVolumeWheel|keymap)|components\/CtxMenu)/;

export function untested(files, any, watch) {
  const late = files.filter((f) => SCREEN.test(f.path) && f.at > (WATCH.test(f.path) ? watch : any));
  return { film: late.filter((f) => WATCH.test(f.path)), other: late.filter((f) => !WATCH.test(f.path)) };
}

/** คำตอบบอกพี่กันตรง ๆ แล้วไหมว่ายังไม่ได้ลองในโปรแกรมจริง */
export const told = (text) => /ยังไม่ได้(ลอง|เทส|ตรวจ)[^\n]{0,40}โปรแกรมจริง/.test(text ?? "");

function changed() {
  const out = execFileSync("git", ["-c", "core.quotepath=off", "status", "--porcelain", "-uall", "--", "src"], {
    cwd: ROOT,
    encoding: "utf8",
    windowsHide: true,
  });
  return out
    .split("\n")
    .map((l) => l.slice(3).trim())
    .filter(Boolean)
    .flatMap((path) => {
      const s = statSync(join(ROOT, path), { throwIfNoEntry: false });
      return s && Date.now() - s.mtimeMs < FRESH ? [{ path, at: s.mtimeMs }] : [];
    });
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("hooks/real-screen-guard.mjs")) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  let ev = {};
  try {
    ev = JSON.parse(input || "{}");
  } catch {
    /* ไม่มีข้อมูล ตรวจตามปกติ */
  }
  try {
    const { film, other } = untested(changed(), realAt("any"), realAt("watch"));
    if (!ev.stop_hook_active && !ev.agent_id && !told(ev.last_assistant_message) && (film.length || other.length)) {
      const names = (list) =>
        list
          .slice(0, 6)
          .map((f) => f.path)
          .join(" ");
      const reason = [
        "🔴🔴 แก้หน้าจอแล้วยังไม่ได้ลองในโปรแกรมจริง (BUGS ข้อ 1261 พี่กันสั่งให้รันหน้าจอจริงเท่านั้น)",
        film.length && `หน้าดูหนัง ${names(film)} · รัน node scripts/check-watch-real.mjs ให้ผ่านครบ`,
        other.length && `หน้าอื่น ${names(other)} · เปิดหน้านั้นในโปรแกรมจริงแล้วรันตัวตรวจที่ต่อโปรแกรมจริง`,
        "ใช้จอได้เลย ไม่ต้องรอให้พี่กันว่าง ห้ามใช้ผลจากหน้าจำลองแทน",
        "ตอบคำถามพี่กันกลางงานอยู่ ตอบได้ แต่ต้องเขียนตรง ๆ ว่ายังไม่ได้ลองในโปรแกรมจริง",
      ];
      process.stdout.write(JSON.stringify({ decision: "block", reason: reason.filter(Boolean).join("\n") }));
    }
  } catch {
    /* ตัวบังคับพังเอง ไม่ขวางงาน */
  }
}

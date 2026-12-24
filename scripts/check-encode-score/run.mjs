// ตัวเดินฉากของตัวตรวจชั้น 4.3 แบ่งรันหลายหน้าพร้อมกัน พิมพ์ผล ออกรหัสผิดเมื่อมีข้อตก (แผน encode ชั้น 4.3) · ใช้กับ check-encode-score.mjs และ check-encode-worth.mjs
import { readdirSync, rmSync } from "node:fs";
import { cpus } from "node:os";
import "../lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "../check-encode/mirror.mjs";

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

/** scenes [{ name, weight, on, sim, run }] · open ตัวเปิดหน้าตาม on ไม่ใส่คือตัวแรก · standIn เปิดหน้าตัวแทน ว่างคือหน้าจริง · mark คำนำหน้าชื่อภาพของตัวตรวจนี้ */
export async function runScenes({ scenes: every, open, cases, shots, mark = "", standIn }) {
  const only = option("only"),
    broken = cases[option("case")],
    scenes = only ? every.filter((s) => s.name.includes(only)) : every;
  if (!scenes.length) throw new Error(`ไม่มีฉากชื่อ ${only} · มี ${every.map((s) => s.name).join(" · ")}`);
  // ภาพตอนตกของรอบก่อน อ่านปนกับรอบนี้แล้วเข้าใจผิด
  if (shots) for (const f of readdirSync(shots)) if (f.startsWith(`${mark}ตก-`)) rmSync(`${shots}/${f}`);

  const start = Date.now(),
    mirror = await (standIn ?? openMirror)(),
    // Windows สุ่มพอร์ตว่างให้ได้เลขที่ Chromium ห้ามเปิด เช่น 1723
    browser = await chromium.launch({ args: [`--explicitly-allowed-ports=${new URL(mirror.url).port}`] });
  let pass = 0,
    fail = 0;
  const print = ({ ok, name, info }) => {
    if (ok) pass++;
    else fail++;
    console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
  };
  async function play(scene) {
    const from = Date.now();
    let log = [];
    try {
      const t = await open[scene.on ?? Object.keys(open)[0]](browser, mirror.url, scene, broken);
      log = t.log;
      await scene
        .run(t)
        .catch((e) => t.check(`ฉาก ${scene.name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 2).join(" ")));
      await t.page.close();
    } catch (e) {
      log = [...log, { ok: false, name: `ฉาก ${scene.name} เปิดไม่สำเร็จ`, info: e.message.split("\n")[0] }];
    }
    console.log(`\n── ${scene.name} · ${((Date.now() - from) / 1000).toFixed(1)} วินาที`);
    log.forEach(print);
  }
  // ฉากใหญ่เริ่มก่อน ไม่งั้นท้ายรอบเหลือหน้าเดียวทำฉากยาวอยู่คนเดียว
  const queue = scenes.toSorted((a, b) => b.weight - a.weight),
    hands = Math.min(8, Math.max(2, cpus().length - 4));
  await Promise.all(
    Array.from({ length: hands }, async () => {
      while (queue.length) await play(queue.shift());
    }),
  );
  await browser.close();
  mirror.close();
  const seconds = ((Date.now() - start) / 1000).toFixed(0);
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${seconds} วินาที${standIn ? " · หน้าตัวแทน ไม่ใช่หน้าจริง" : ""}`);
  process.exit(fail ? 1 : 0);
}

// ตัวเดินฉากของตัวตรวจระบบฉาก ใช้ร่วมกันสองตัว check-scene-mark check-scene-page (BUGS ข้อ 1112)
// รวมหน้าจอครั้งเดียวแล้วทำหลายฉากพร้อมกัน ไม่ต้องเปิด vite · --only=ชื่อฉาก · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไฟล์จริงไม่ถูกแตะ
import { cpus } from "node:os";
import "../lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "../check-encode/mirror.mjs";
import { proveRed } from "../check-encode/red-mirror.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { stage } from "./kit.mjs";

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

/** ที่ที่ไล่ไอคอนท้ายทุกฉาก และหัวข้อกับป้ายที่ต้องมีไอคอนนอกจากปุ่ม (BUGS ข้อ 1073.1)
 * หน้าอื่นใส่ icons มากับฉากเอง */
const ICONS = {
  page: {
    root: "[data-scenepage]",
    need: ".sp-phead b, .sp-draft, .sp-hint, .sp-none, .sp-tag, .sp-note, [data-sp-empty], [data-sp-gone]",
    skip: "[data-sp-strip], [data-sp-over], [data-sp-row]",
  },
  watch: { root: "[data-wbar]", skip: "[data-wtlbar]" },
};

/** scenes [{ name, open, sim, size, tone, run(t) }] · alone คือฉากที่จับเวลา ทำทีละฉากก่อน · cases แบบที่ทำพัง */
export async function runScenes({ script, shots, scenes, cases }) {
  if (process.argv.includes("--red")) process.exit((await proveRed(script, cases)) ? 1 : 0);
  const only = option("only"),
    broken = cases[option("case")],
    picked = only ? scenes.filter((s) => s.name.includes(only)) : scenes;
  if (!picked.length) throw new Error(`ไม่มีฉากชื่อ ${only}`);
  const start = Date.now(),
    mirror = await openMirror(broken?.file ? broken : undefined),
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
    const from = Date.now(),
      log = [];
    try {
      const t = await stage(browser, mirror.url, scene, { log, shots: broken ? null : shots, hurt: broken });
      await scene.run(t);
      const icons = scene.icons ?? ICONS[scene.open];
      if (icons) t.same("ไอคอนครบทุกจุด", await t.eva(missingIcons, icons), []);
      t.check("หน้าไม่ล้ม", !t.errors.length, t.errors);
      await t.page.close();
    } catch (e) {
      log.push({ ok: false, name: `ฉาก ${scene.name} ทำไม่จบ`, info: e.message.split("\n").slice(0, 2).join(" ") });
    }
    console.log(`\n── ${scene.name} · ${((Date.now() - from) / 1000).toFixed(1)} วินาที`);
    log.forEach(print);
  }
  for (const scene of picked.filter((s) => s.alone)) await play(scene);
  const queue = picked.filter((s) => !s.alone);
  await Promise.all(
    Array.from({ length: Math.min(8, Math.max(2, cpus().length - 4)) }, async () => {
      while (queue.length) await play(queue.shift());
    }),
  );
  await browser.close();
  mirror.close();
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - start) / 1000).toFixed(0)} วินาที`);
  process.exit(fail ? 1 : 0);
}

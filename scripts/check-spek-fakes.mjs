// ตัววิเคราะห์ FLAC ปลอมในหน้ากราฟเสียง (SpekView edgeOf spekVerdict · BUGS ข้อ 500.7.2) · รันกับโปรแกรมจริง เปิด scripts/dev-app.ps1 ก่อน
// ใช้: node scripts/check-spek-fakes.mjs [โฟลเดอร์เพลง]  ตั้งต้น G:/ (FLAC ของพี่กัน ไม่ขึ้น git) ไม่มีโฟลเดอร์ใช้ test-media/จากพี่กัน
// หยิบ FLAC ไฟล์แรกของทุกโฟลเดอร์ (ของจริงต้องไม่โดนเตือน) แล้วทำปลอมจาก 8 ไฟล์แรก MP3 128k กับ AAC 128k แปลงกลับเป็น FLAC (ต้องโดนเตือนทุกไฟล์)
// ผล 13 ธ.ค. 2569 จริง 19 อัลบั้มเตือนผิด 0 · ปลอม 16 ไฟล์จับได้ 16 (เดิมเกณฑ์ −90 dB จับได้ 7)
import { connect, sleep } from "file:///D:/movie-shelf/scripts/lib/cdp-client.mjs";
import { execFileSync } from "node:child_process";
import { readdirSync, statSync, existsSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
const FF = "D:/movie-shelf/src-tauri/tools/ffmpeg.exe";
const OUT = join(process.env.TEMP ?? ".", "medikammer-spek-fakes").replace(/\\/g, "/");
mkdirSync(OUT, { recursive: true });
const ROOT = process.argv[2] ?? (existsSync("G:/") ? "G:/" : "D:/movie-shelf/test-media/จากพี่กัน");
const walk = (d, depth = 0) => {
  let o = [];
  let ents = [];
  try {
    ents = readdirSync(d);
  } catch {
    return o;
  }
  for (const n of ents) {
    const p = join(d, n);
    let s;
    try {
      s = statSync(p);
    } catch {
      continue;
    }
    if (s.isDirectory() && depth < 2) o = o.concat(walk(p, depth + 1));
    else if (/\.flac$/i.test(n)) o.push(p);
  }
  return o;
};
const all = walk(ROOT);
const byDir = new Map();
for (const p of all) {
  const d = join(p, "..");
  if (!byDir.has(d)) byDir.set(d, p);
}
const real = [...byDir.values()];
const fakes = [];
for (const [i, p] of real.slice(0, 8).entries()) {
  const m = join(OUT, `fake${i}-mp3.flac`),
    a = join(OUT, `fake${i}-aac.flac`);
  if (!existsSync(m)) {
    execFileSync(FF, [
      "-v",
      "error",
      "-y",
      "-i",
      p,
      "-map",
      "0:a",
      "-t",
      "90",
      "-ar",
      "44100",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "128k",
      join(OUT, "t.mp3"),
    ]);
    execFileSync(FF, ["-v", "error", "-y", "-i", join(OUT, "t.mp3"), "-c:a", "flac", m]);
  }
  if (!existsSync(a)) {
    execFileSync(FF, [
      "-v",
      "error",
      "-y",
      "-i",
      p,
      "-map",
      "0:a",
      "-t",
      "90",
      "-ar",
      "44100",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      join(OUT, "t.m4a"),
    ]);
    execFileSync(FF, ["-v", "error", "-y", "-i", join(OUT, "t.m4a"), "-c:a", "flac", a]);
  }
  fakes.push(m, a);
}
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const waitFor = async (js, ms = 8000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(250);
  }
  return false;
};
await q("[...document.querySelectorAll('button.nav')].find(b => b.innerText.includes('กราฟเสียง'))?.click(); return 1;");
await sleep(800);
await q("document.querySelector('[data-gmode=graph]')?.click(); return 1;");
await sleep(500);
const res = [];
for (const p of [...real, ...fakes]) {
  await c.evaluate(
    `window.__TAURI_INTERNALS__.invoke('plugin:event|emit_to', { target: { kind: 'Webview', label: 'main' }, event: 'tauri://drag-drop', payload: { paths: [${JSON.stringify(p)}], position: { x: 700, y: 400 } } })`,
  );
  await waitFor(
    `return (document.querySelector('.fchip .nm')?.innerText ?? '').includes(${JSON.stringify(
      basename(p)
        .replace(/\.flac$/i, "")
        .slice(0, 12),
    )})`,
    15000,
  );
  await waitFor(
    "return !!document.querySelector('[data-plot]') && !document.querySelector('[data-graphloading]')",
    180000,
  );
  await q("document.querySelector('[data-view=\"spek\"]')?.click(); return 1;");
  await sleep(1200);
  await waitFor("return !!document.querySelector('[data-spekverdict]')", 60000);
  const v = await q(
    "const e = document.querySelector('[data-spekverdict]'); return e ? (e.classList.contains('warn') ? 'เตือน ' : 'ไม่เตือน ') + e.innerText.trim() + ' | ' + (e.dataset.full ?? '').slice(0, 90) : 'ไม่มีผล'",
  );
  const fake = p.replace(/\\/g, "/").startsWith(OUT);
  res.push({ fake, name: fake ? basename(p) : basename(join(p, "..")).slice(0, 40), v });
  console.log(fake ? "ปลอม" : "จริง", "·", res.at(-1).name, "·", v);
}
const missFake = res.filter((r) => r.fake && !r.v.startsWith("เตือน")).length,
  falseReal = res.filter((r) => !r.fake && r.v.startsWith("เตือน")).length;
const ok = missFake === 0 && falseReal === 0;
console.log(
  `${ok ? "✅" : "❌"} สรุป จริง ${res.filter((r) => !r.fake).length} ไฟล์ เตือนผิด ${falseReal} · ปลอม ${res.filter((r) => r.fake).length} ไฟล์ จับไม่ได้ ${missFake}`,
);
process.exit(ok ? 0 : 1);

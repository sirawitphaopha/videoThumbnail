// ตัวตรวจถอดเสียงเล่นจากหน้ากราฟในโปรแกรมจริง ไฟล์ยาวทุกชนิดกับตัวถอดทุกตัว (BUGS ข้อ 163.4 · 164.3)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-decoders-real.mjs
// ทำเพลงทดสอบ 20 นาทีใน D:\dev\tmp\ชั้นเทสตัวถอดเสียง (เสียงรบกวนสีชมพูที่ไม่ซ้ำกันทั้งเพลง ตำแหน่งผิดแค่ไหนก็จับได้)
// แปลงเป็น FLAC WavPack MP3 ด้วยเครื่องมือที่แนบมา APE กับ TAK ด้วยคำสั่งแปลงเสียงของโปรแกรม DTS กับ TrueHD ด้วย ffmpeg ทั้งไฟล์ดิบกับใส่ MKA
// แล้วเรียก graph_pcm คำสั่งเดียวกับที่หน้ากราฟใช้เล่น ขอช่วงนาทีที่ 15 ยาว 3 วินาที ด้วยตัวถอดทุกตัวที่ใช้กับไฟล์นั้นได้
// เทียบกับเสียงต้นฉบับช่วงเดียวกัน หาว่าเลื่อนไปกี่จุดเสียง (ต้องเท่ากับที่ไฟล์เลื่อนเองตั้งแต่ต้นไฟล์ ไฟล์ส่วนใหญ่เป็นศูนย์ DTS ที่ ffmpeg ทำเป็น 512)
// และความต่างจากต้นฉบับ (SNR) จับเวลาที่ใช้ทุกครั้ง
// การฟังจริงทางลำโพงยังเป็นของพี่กัน · ไม่แตะไฟล์ของผู้ใช้
import { mkdirSync, rmSync, existsSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools";
const DIR = "D:/dev/tmp/ชั้นเทสตัวถอดเสียง";
const win = (p) => p.split("/").join("\\");
const DUR = 1200,
  T0 = 900,
  LEN = 3,
  RATE = 48000;
const keep = process.argv.includes("--keep") && existsSync(`${DIR}/ต้นฉบับ.wav`);
const ff = (args) =>
  execFileSync(`${T}/ffmpeg.exe`, ["-hide_banner", "-loglevel", "error", "-y", ...args], { maxBuffer: 64 << 20 });
const tool = (name, args) => execFileSync(`${T}/${name}.exe`, args, { stdio: "ignore" });
const WAV = `${DIR}/ต้นฉบับ.wav`;
const t = Date.now();
if (!keep) {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  ff([
    "-f",
    "lavfi",
    "-i",
    `anoisesrc=d=${DUR}:c=pink:r=48000:a=0.3:seed=7`,
    "-af",
    "pan=stereo|c0=c0|c1=0.6*c0",
    "-c:a",
    "pcm_s16le",
    WAV,
  ]);
  tool("flac", ["-5", "-s", "-f", "-o", `${DIR}/เพลงยาว.flac`, WAV]);
  tool("wavpack", ["-q", "-y", WAV, "-o", `${DIR}/เพลงยาว.wv`]);
  tool("lame", ["--quiet", "-V", "2", WAV, `${DIR}/เพลงยาว.mp3`]);
  ff(["-i", WAV, "-c:a", "dca", "-strict", "-2", "-b:a", "1509k", `${DIR}/เพลงยาว.dts`]);
  ff(["-i", WAV, "-c:a", "truehd", "-strict", "-2", `${DIR}/เพลงยาว.thd`]);
  execFileSync(`${T}/mkvmerge.exe`, ["-q", "-o", `${DIR}/เพลงยาว DTS.mka`, `${DIR}/เพลงยาว.dts`]);
  execFileSync(`${T}/mkvmerge.exe`, ["-q", "-o", `${DIR}/เพลงยาว TrueHD.mka`, `${DIR}/เพลงยาว.thd`]);
}
console.log(`   ทำไฟล์ทดสอบ ${((Date.now() - t) / 1000).toFixed(0)} วินาที`);

const c = await connect();
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e?.message ?? e) }))`,
  );
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};

// APE กับ TAK ด้วยคำสั่งแปลงเสียงของโปรแกรม (ตัวแปลงตัวเดียวกับที่ผู้ใช้ใช้)
const conv = async (codec, p) => {
  if (existsSync(`${DIR}/ต้นฉบับ.${codec}`)) return `${DIR}/ต้นฉบับ.${codec}`;
  const req = {
    id: `dec-${codec}`,
    path: win(WAV),
    outDir: null,
    spec: {
      codec,
      encoder: "native",
      channels: null,
      bits: null,
      rate: null,
      gain: 0,
      loudnorm: false,
      speed: null,
      p,
    },
  };
  const r = await inv("convert_one", { req });
  const out = readdirSync(DIR).find((f) => f.toLowerCase().endsWith(`.${codec}`));
  if (!out) console.log(`   แปลง ${codec} ไม่สำเร็จ`, JSON.stringify(r).slice(0, 300));
  return out ? `${DIR}/${out}` : null;
};
const ape = await conv("ape", { level: "Normal" });
const tak = await conv("tak", { preset: 2 });

// เสียงต้นฉบับช่วงเดียวกัน (ค่ากลางของสองช่อง) 48 kHz
const truth = ff([
  "-ss",
  String(T0),
  "-t",
  String(LEN),
  "-i",
  WAV,
  "-ac",
  "2",
  "-ar",
  String(RATE),
  "-f",
  "s16le",
  "-",
]);
const toArr = (b) => {
  const a = new Int16Array(b.length >> 1);
  for (let i = 0; i < a.length; i++) a[i] = b.readInt16LE(i * 2);
  return a;
};
const ref = toArr(truth);
// ช่องซ้ายของเสียงสองช่องสลับกัน
const left = (a) => {
  const o = new Float64Array(a.length >> 1);
  for (let i = 0; i < o.length; i++) o[i] = a[i * 2];
  return o;
};
const R = left(ref);
// หาว่าเลื่อนกี่จุดเสียง (±3000) ที่สหสัมพันธ์สูงสุด แล้วคิด SNR ช่วงกลาง 2 วินาที
const align = (x) => {
  const mid0 = RATE * 0.5,
    n = RATE * 2;
  let best = { off: 0, corr: -2 };
  for (let off = -3000; off <= 3000; off += 1) {
    let sxy = 0,
      sxx = 0,
      syy = 0;
    for (let i = mid0; i < mid0 + n; i += 7) {
      const a = R[i],
        b = x[i + off] ?? 0;
      sxy += a * b;
      sxx += a * a;
      syy += b * b;
    }
    const corr = sxy / Math.sqrt(sxx * syy || 1);
    if (corr > best.corr) best = { off, corr };
  }
  let es = 0,
    en = 0;
  for (let i = mid0; i < mid0 + n; i++) {
    const a = R[i],
      b = x[i + best.off] ?? 0;
    es += a * a;
    en += (a - b) * (a - b);
  }
  return { ...best, snr: 10 * Math.log10(es / (en || 1e-9)) };
};
// เรียก graph_pcm ในหน้าโปรแกรม คืนไบต์เป็น base64 กับเวลาที่ใช้
const pcm = async (path, decoder) => {
  const js = `(async () => { const t = performance.now(); try { const b = await window.__TAURI_INTERNALS__.invoke("graph_pcm", ${JSON.stringify({ path: win(path), track: 0, t0: T0, dur: LEN, ch: 2, decoder })});
    const u = new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { ms: performance.now() - t, b64: btoa(s) }; } catch (e) { return { ms: performance.now() - t, err: String(e?.message ?? e) }; } })()`;
  const r = await c.evaluate(js);
  if (r.err) return { ms: r.ms, err: r.err };
  return { ms: r.ms, a: toArr(Buffer.from(r.b64, "base64")) };
};

const files = [
  ["FLAC", `${DIR}/เพลงยาว.flac`, ["ffmpeg", "flac"], true],
  ["WavPack", `${DIR}/เพลงยาว.wv`, ["ffmpeg", "wvunpack"], true],
  ["Monkey's Audio", ape, ["ffmpeg", "mac"], true],
  ["TAK", tak, ["ffmpeg", "takc"], true],
  ["MP3", `${DIR}/เพลงยาว.mp3`, ["ffmpeg", "lame"], false],
  ["DTS ไฟล์ดิบ", `${DIR}/เพลงยาว.dts`, ["ffmpeg"], false],
  ["DTS ใน MKA", `${DIR}/เพลงยาว DTS.mka`, ["ffmpeg"], false],
  ["TrueHD ไฟล์ดิบ", `${DIR}/เพลงยาว.thd`, ["ffmpeg"], true],
  ["TrueHD ใน MKA", `${DIR}/เพลงยาว TrueHD.mka`, ["ffmpeg"], true],
];
// ช่วงหน่วงที่ตัวเข้ารหัสใส่ไว้ในไฟล์เอง ถอดต้นไฟล์ 0 ถึง 3 วินาทีด้วย ffmpeg ตรง ๆ ไม่ผ่านโปรแกรม เทียบกับต้นฉบับ
// (ตัวเข้ารหัส DTS ของ ffmpeg ใส่ช่วงหน่วง 512 จุดเสียงที่ไฟล์ไม่ได้บอกไว้ ถอดด้วยโปรแกรมไหนก็เลื่อนเท่ากัน) ตัวเล่นต้องเลื่อนเท่านี้พอดี
const R0 = left(toArr(ff(["-i", WAV, "-t", "3", "-ac", "2", "-ar", String(RATE), "-f", "s16le", "-"])));
const baseOf = (path) => {
  const x = left(toArr(ff(["-i", path, "-t", "3", "-ac", "2", "-ar", String(RATE), "-f", "s16le", "-"])));
  let best = { off: 0, c: -2 };
  for (let off = -3000; off <= 3000; off++) {
    let a = 0,
      b = 0,
      d = 0;
    for (let i = 24000; i < 120000; i += 7) {
      const r = R0[i],
        v = x[i + off] ?? 0;
      a += r * v;
      b += r * r;
      d += v * v;
    }
    const k = a / Math.sqrt(b * d || 1);
    if (k > best.c) best = { off, c: k };
  }
  return best.off;
};
for (const [name, path, decs, lossless] of files) {
  if (!path || !existsSync(path)) {
    check(`${name} มีไฟล์ทดสอบ`, false, "ทำไฟล์ไม่สำเร็จ");
    continue;
  }
  const base = baseOf(path);
  console.log(`   ${name} ${(statSync(path).size / 1048576).toFixed(1)} MB · ไฟล์เลื่อนจากต้นฉบับตั้งแต่ต้นไฟล์ ${base} จุดเสียง`);
  for (const dec of decs) {
    const first = await pcm(path, dec);
    const again = first.err ? first : await pcm(path, dec);
    if (first.err) {
      check(`163.4 164.3 ${name} ถอดด้วย ${dec} ได้`, false, first.err);
      continue;
    }
    const len = first.a.length / 2 / RATE;
    const al = align(left(first.a));
    const same = again.a && again.a.length === first.a.length && again.a.every((v, i) => v === first.a[i]);
    const need = lossless ? 60 : 8;
    console.log(
      `     ${dec} ครั้งแรก ${first.ms.toFixed(0)} ms ครั้งที่สอง ${again.ms.toFixed(0)} ms ยาว ${len.toFixed(3)} วินาที เลื่อน ${al.off} จุดเสียง สหสัมพันธ์ ${al.corr.toFixed(5)} SNR ${al.snr.toFixed(1)} dB`,
    );
    check(
      `163.4 164.3 ${name} ตัวถอด ${dec} ได้เสียงนาทีที่ 15 ตรงตำแหน่งเดียวกับถอดตั้งแต่ต้นไฟล์ (ยาว ${LEN} วินาที SNR อย่างน้อย ${need} dB) และถอดซ้ำได้ผลเดิม`,
      Math.abs(len - LEN) < 0.01 && al.off === base && al.snr >= need && same,
      `เลื่อน ${al.off} ไฟล์เลื่อนเอง ${base} SNR ${al.snr.toFixed(1)} ถอดซ้ำเหมือนเดิม ${same}`,
    );
    check(
      `163.4 164.3 ${name} ตัวถอด ${dec} ครั้งที่สองตอบใน 3 วินาที (หน้ากราฟขอทีละก้อนระหว่างเล่น)`,
      again.ms < 3000,
      `${again.ms.toFixed(0)} ms`,
    );
  }
}
// ตัวถอดที่ใช้กับไฟล์ชนิดนั้นไม่ได้ ต้องถอยไปใช้ ffmpeg ไม่ล้ม
const wrong = await pcm(`${DIR}/เพลงยาว.mp3`, "flac");
check(
  "164.3 เลือกตัวถอด flac กับไฟล์ MP3 ถอยไปใช้ ffmpeg ได้เสียงตรงตำแหน่ง",
  !wrong.err && align(left(wrong.a)).off === 0,
  wrong.err ?? "",
);
const bad = await inv("graph_pcm", {
  path: win(`${DIR}/เพลงยาว.flac`),
  track: 0,
  t0: 1,
  dur: 1,
  ch: 2,
  decoder: "cmd",
});
check("164.3 ชื่อตัวถอดที่ไม่รู้จักโดนปฏิเสธ ไม่รันโปรแกรมอื่น", /ไม่ถูกต้อง/.test(bad?.error ?? ""), bad?.error ?? "ไม่ปฏิเสธ");
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ · ไฟล์ทดสอบอยู่ ${win(DIR)} (รันซ้ำแบบไม่ทำไฟล์ใหม่ใส่ --keep)`);
c.close();
process.exit(fail ? 1 : 0);

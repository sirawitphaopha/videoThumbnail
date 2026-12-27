// แก้สีเหลืองของระบบเสียงสิบข้อในรายงาน AUDIT-2026-12-12 ข้อ 51 ถึง 60 (BUGS ข้อ 453 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์ส และดึงฟังก์ชันฝั่งหน้าจอมารันจริง (ตัดชนิดข้อมูลด้วย stripTypeScriptTypes ของ Node 22 · TypeScript 7 ไม่มีตัวเรียกจาก JS) ใช้ได้บนเครื่องคลาวด์ ไม่ต้องเปิดโปรแกรม
// พฤติกรรมฝั่ง Rust ตรวจด้วยเทส audio/encode/depth_tests.rs merge/audit_tests.rs audio/convert/tests.rs app/tools_tests.rs audio/audiograph/play_tests.rs
// ของที่ต้องลองบนคอม (BUGS ข้อ 453 ⏳) แปลงไฟล์ 32 บิตจริงด้วย flac 1.5.0 กับ wavpack 5.9 ที่แนบมา · MP4 จริงที่มีซับ forced · ฟังอัลบั้ม MP3 ด้วยตัวถอด lame · กดหยุดคิวตอนไฟล์ถัดไปเพิ่งเริ่ม
// node scripts/check-audit-453.mjs
import { readFileSync } from "fs";
import { stripTypeScriptTypes } from "node:module";
process.removeAllListeners("warning");

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const rd = (p) => {
  try {
    return readFileSync(p, "utf8").replace(/\r\n/g, "\n");
  } catch {
    return "";
  }
};
const slice = (s, a, b) => {
  const i = s.indexOf(a);
  return i < 0 ? "" : s.slice(i, b ? s.indexOf(b, i + a.length) : undefined);
};
/** ดึงฟังก์ชันชื่อนี้ทั้งก้อน (ถึงวงเล็บปีกกาปิดที่ต้นบรรทัด) */
const fnText = (src, head) => {
  const i = src.indexOf(head);
  if (i < 0) return "";
  const j = src.indexOf("\n}", i);
  return j < 0 ? "" : src.slice(i, j + 2);
};
const run = (code, names, env = {}) => {
  const js = stripTypeScriptTypes(code.replace(/^export /gm, ""));
  try {
    return new Function(...Object.keys(env), `${js}\nreturn { ${names.join(", ")} };`)(...Object.values(env));
  } catch (e) {
    return { err: String(e) };
  }
};

// ---------------------------------------------------------------- ฝั่ง Rust (อ่านซอร์ส)
/** ยุบช่องว่าง โค้ดที่ Prettier กับ rustfmt แตกหลายบรรทัดก็ยังหาเจอ (BUGS ข้อ 1194) */
const flat = (s) => s.replace(/\s+/g, " ");
const dep = flat(rd("src-tauri/src/audio/encode/depth.rs"));
const enc = flat(
  rd("src-tauri/src/audio/encode/mod.rs") +
    rd("src-tauri/src/audio/encode/lossless.rs") +
    rd("src-tauri/src/audio/encode/filters.rs"),
);
check(
  "ข้อ 51 ตัวกรองที่แต่งเสียงนับครบ Gain ความเร็ว ความดังมาตรฐาน อัตราสุ่ม ลดช่อง",
  ["spec.gain.abs()", "spec.loudnorm", "speed", "spec.src_rate != Some(r)", "spec.channels.is_some()"].every((k) =>
    slice(dep, "pub fn alters_samples", "/// ").includes(k),
  ),
  null,
);
check(
  "ข้อ 51 ต้นทาง 16 บิตที่แต่งเสียงไม่ส่ง 16 บิต (keep16 ต้องไม่แต่ง)",
  dep.includes("let keep16 = spec.bits.is_none() && src16 && !altered;"),
  null,
);
check("ข้อ 51 ตั้ง 16 บิตเองแล้วแต่งเสียง ใส่ dither", dep.includes("(!src16 || altered)"), null);
check(
  "ข้อ 51 คำอธิบายใต้คำสั่งไม่บอกครบทุกบิตเมื่อแต่งเสียง",
  enc.includes('if depth.altered || depth.cut24 || pipe == 32 { "" } else { " ครบทุกบิต" }'),
  null,
);
check(
  "ข้อ 52 flac กับ wavpack ตัวต้นฉบับรับ 32 บิต ต้นทาง float ไม่นับ",
  dep.includes("&& !spec.src_float &&") && dep.includes('matches!(spec.codec.as_str(), "flac" | "wv")'),
  null,
);
check("ข้อ 52 ท่อเสียงดิบส่ง pcm_s32le ได้", enc.includes('32 => "pcm_s32le"'), null);
check("ข้อ 52 คำอธิบายบอกว่าลดเป็น 24 บิต", dep.includes("ลดเป็น 24 บิต เสียงจึงไม่ครบทุกบิต"), null);
// แบ่งไฟล์แล้ว อ่านต่อกัน ยุบช่องว่าง (BUGS ข้อ 1194)
const conv = ["run", "run_steps", "run_tags", "exact", "remux"]
  .map((n) => rd(`src-tauri/src/audio/convert/${n}.rs`))
  .join("\n")
  .replace(/\s+/g, " ");
check(
  "ข้อ 52 ตัวเทียบเสียงบอกเหตุว่าลดบิต ไม่ขึ้นว่าไม่ตรงเฉย ๆ",
  conv.includes("depth::cuts_to_24(spec, f.bits)") && conv.includes("ตัวแปลงนี้เก็บได้ 24 บิต ลดบิตแล้ว"),
  null,
);
check(
  "ข้อ 52 หน้าแปลงเสียงกับงานรวมบอกฝั่ง Rust ว่าต้นทางเป็น float",
  conv.includes('spec_r.src_float = f.codec.starts_with("pcm_f")') &&
    rd("src-tauri/src/merge/convaudio.rs").includes('spec.src_float = t.codec.starts_with("pcm_f")'),
  null,
);
const args = rd("src-tauri/src/merge/args.rs");
check(
  "ข้อ 53 MP4 ส่งธง forced ป้ายหูหนวก ป้ายคนตาบอด คำบรรยายภาพ เสียงบรรยาย",
  ['"forced"', '"hearing_impaired"', '"visual_impaired"', '"descriptions"', '"comment"'].every((k) =>
    slice(args, "pub fn mp4_disposition", "\n}").includes(k),
  ) && args.includes("a.push(mp4_disposition(t).into());"),
  null,
);
check(
  "ข้อ 53 ป้ายภาษาต้นฉบับที่ MP4 เก็บไม่ได้ บอกในผล",
  rd("src-tauri/src/merge/run_prep.rs").includes("MP4 เก็บป้ายภาษาต้นฉบับไม่ได้"),
  null,
);
const ver = rd("src-tauri/src/merge/verify.rs");
check(
  "ข้อ 53 ตัวตรวจไฟล์ใหม่ดูธง forced ทั้ง MKV และ MP4",
  ver.includes('p["forced_track"]') && ver.includes('(t.forced, "forced", "ธง forced")'),
  null,
);
const tools = rd("src-tauri/src/app/tools.rs");
const sweep = (tools.match(/pub const TMP_SWEEP[\s\S]*?\];/) ?? [""])[0];
check(
  "ข้อ 54 รายชื่อกวาดมี merge-cover merge-verify- sizeprobe- delay-preview-",
  ['"merge-cover"', '"merge-verify-"', '"sizeprobe-"', '"delay-preview-"'].every((k) => sweep.includes(k)),
  sweep,
);
check(
  "ข้อ 55 ที่ว่างของคิวแปลงคิดสองไฟล์ตอนใส่ข้อมูลเพลงรอบสอง",
  conv.includes("let copies = if remux_kind(codec) && has_meta { 2.0 } else { 1.0 };") &&
    conv.includes("let need = need_bytes("),
  null,
);
check(
  "ข้อ 56 ฝั่ง Rust ใช้ขนาดที่ลองแปลงได้ก่อนสูตร และสูตรดูบิตจริง",
  args.includes("t.conv_est.filter(|b| *b > 0)") && args.includes("lossless_bytes_per_sample(t, spec)"),
  null,
);
const play = rd("src-tauri/src/audio/audiograph/play_whole.rs");
check(
  "ข้อ 58 เก็บไฟล์ WAV ที่ถอดไว้ฟังไม่เกิน 2 ไฟล์ และเช็กที่ว่างก่อนถอด",
  play.includes("pub const PLAY_KEEP: usize = 2;") &&
    slice(play, "fn whole(", "\n}").includes("prune_play(work, &out);") &&
    slice(play, "fn whole(", "\n}").includes("free_space(work)"),
  null,
);

// ---------------------------------------------------------------- ฝั่งหน้าจอ (รันจริง)
const calc = rd("src/components/codec/codecCalc.ts");
// ข้อนี้ตรวจเฉพาะค่าที่ไม่ได้แต่งเสียงด้วยแผงแต่งเสียง ตัวแต่งเสียงมีตัวตรวจของตัวเอง
const env = { polished: () => false };
const C = run(
  fnText(calc, "export function alters(") + "\n" + fnText(calc, "export function pipeBits("),
  ["alters", "pipeBits"],
  env,
);
const pb = C.pipeBits ?? (() => null),
  al = C.alters ?? (() => null);
check(
  "ข้อ 51 หน้าจอ ต้นทาง 16 บิตที่แต่งเสียงคิด 24 บิต ไม่แต่งคิด 16",
  pb("flac", "native", 16, false, true) === 24 && pb("flac", "native", 16, false, false) === 16,
  [pb("flac", "native", 16, false, true), pb("flac", "native", 16, false, false)],
);
check(
  "ข้อ 52 หน้าจอ ต้นทาง 32 บิต flac wavpack ได้ 32 · float ALAC TAK ได้ 24",
  pb("flac", "native", 32, false, false) === 32 &&
    pb("wv", "native", 32, false, false) === 32 &&
    pb("flac", "native", 32, true, false) === 24 &&
    pb("alac", "native", 32, false, false) === 24 &&
    pb("tak", "native", 32, false, false) === 24,
  null,
);
check(
  "ข้อ 51 หน้าจอ กติกาแต่งเสียงตรงกับฝั่ง Rust",
  al({ codec: "flac", encoder: "", p: {}, gain: -3 }, 2) === true &&
    al({ codec: "flac", encoder: "", p: {}, channels: 2 }, 2) === false &&
    al({ codec: "flac", encoder: "", p: {}, channels: 2 }, 6) === true &&
    al({ codec: "flac", encoder: "", p: {} }, 2) === false,
  null,
);
const out = flat(rd("src/components/codec/useCodecOut.ts"));
check(
  "ข้อ 52 แผงตั้งค่าเสียงส่ง srcFloat ไปกับคำสั่งตัวอย่างและตัวลองแปลง",
  out.includes("encodeApi.preview({ ...ask, srcFloat }") &&
    /convertApi\s*\.sizeProbe\([^;]*\{ \.\.\.spec, srcFloat \}/.test(out),
  null,
);
check(
  "ข้อ 56 ปุ่มใช้ค่านี้ส่งขนาดที่ลองแปลงได้ไปกับแทร็ก",
  out.includes('p.onApply(spec, pair, pair && t.inMovie ? name : "", probed ? probed.bytes : null);') &&
    rd("src/pages/av/AvToolDialogs.tsx").includes("convEst: convert && est != null ? Math.round(est) : null"),
  null,
);
check(
  "ข้อ 56 ตัวลองแปลงตอบว่างไม่ทำหน้าล้ม (เจอในระบบจำลองตอนเปิดแผงตั้งค่าเสียง)",
  out.includes("if (alive && r) setProbe("),
  null,
);
const sum = rd("src/pages/av/useAvSummary.ts");
const S = run(
  fnText(calc, "export function alters(") +
    "\n" +
    fnText(calc, "export function pipeBits(") +
    "\n" +
    (sum.match(/export const rawBytes[^\n]*/) ?? [""])[0] +
    "\n" +
    fnText(sum, "export function convBytes("),
  ["convBytes", "rawBytes"],
  env,
);
const cb = S.convBytes ?? (() => null);
const tr = (o) => ({
  codec: "flac",
  duration: 100,
  channels: 2,
  rate: 48000,
  bits: 16,
  convert: { codec: "flac", encoder: "", p: {} },
  ...o,
});
check("ข้อ 56 ข้างปุ่มรวมใช้ขนาดที่ลองแปลงได้ก่อนสูตร", cb(tr({ convEst: 12345 })) === 12345, cb(tr({ convEst: 12345 })));
check(
  "ข้อ 56 สูตรสำรอง ต้นทาง 16 บิตคิด 2 ไบต์ (เดิม 3 ไบต์ เกินจริงครึ่งเท่า)",
  cb(tr({})) === 100 * 48000 * 2 * 2 * 0.6,
  cb(tr({})),
);
check(
  "ข้อ 56 สูตรสำรอง ต้นทาง 16 บิตที่ตั้ง Gain คิด 3 ไบต์",
  cb(tr({ convert: { codec: "flac", encoder: "", p: {}, gain: 2 } })) === 100 * 48000 * 2 * 3 * 0.6,
  null,
);
const rb = S.rawBytes ?? (() => null);
check(
  "ข้อ 57 ขนาดแทร็กที่ไม่มีป้ายขนาดคิดจากบิตเรตกับความยาว",
  rb({ bytes: null, bitrate: 3_000_000, duration: 8000 }) === (3_000_000 / 8) * 8000,
  null,
);
check(
  "ข้อ 57 เอาแทร็กออกใช้ rawBytes ไม่ใช่ t.bytes ?? 0",
  sum.includes("reduce((s, t) => s + rawBytes(t), 0)") && !sum.includes("reduce((s, t) => s + (t.bytes ?? 0), 0)"),
  null,
);
const psd = rd("src/pages/graph/psd/usePsdChecks.ts");
const iL = psd.indexOf("const lossy = cliff"),
  iU = psd.indexOf("upsampled = !lossy &&");
check(
  "ข้อ 59 ตรวจหน้าผาก่อนอัปแซมเปิล ไฟล์ 88.2 kHz ขึ้นไปยังขึ้นเตือนไฟล์ไม่ลดคุณภาพปลอม",
  iL > 0 && iU > iL && /if \(lossy\)\s+out\.push\(/.test(psd),
  [iL, iU],
);
const spek = rd("src/pages/graph/spek/spekEdge.ts");
check(
  "ข้อ 59 เสียงหนัง TrueHD DTS-HD MA PCM บอกว่าอาจมาจาก AC-3 DTS",
  spek.includes('export const MOVIE_LOSSLESS = ["TrueHD", "MLP", "DTS-HD MA", "PCM"]') &&
    spek.includes("แปลงมาจาก AC-3 DTS MP3 หรือ AAC") &&
    psd.includes('"AC-3 DTS MP3 หรือ AAC"'),
  null,
);
const job = rd("src/lib/convertJob.ts");
let cancels = 0;
const q = { stopping: false, items: [{ id: "b", state: "work" }] };
const J = run("let recancelled = null;\n" + fnText(job, "export function onConvProgress("), ["onConvProgress"], {
  q,
  patchItem: () => {},
  convertApi: {
    cancel: () => {
      cancels++;
      return Promise.resolve();
    },
  },
});
const op = J.onConvProgress ?? (() => {});
op({ id: "b", percent: 1 });
const before = cancels;
q.stopping = true;
op({ id: "b", percent: 2 });
op({ id: "b", percent: 3 });
check("ข้อ 60 ได้ความคืบหน้าของไฟล์ระหว่างคิวกำลังหยุด ส่งคำสั่งหยุดซ้ำครั้งเดียวต่อไฟล์", before === 0 && cancels === 1, {
  before,
  cancels,
});
check(
  "ข้อ 60 ตัวรับความคืบหน้าเรียก onConvProgress",
  job.includes('listen<ConvProgress>("convert-progress", (e) => onConvProgress(e.payload));'),
  null,
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);

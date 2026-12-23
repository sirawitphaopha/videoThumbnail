// ตัวตรวจข้อมูลระบบ encode ในโปรแกรม ชุดตั้งต้นกับค่าทุกตัวของตัวเข้ารหัส (BUGS ข้อ 1068 · แผน encode ชั้น 1.1)
// ใช้: node scripts/check-encode-data.mjs        ไม่ต้องเปิดโปรแกรม
//      node scripts/check-encode-data.mjs --red  ทำข้อมูลพังทีละแบบ ข้อที่คาดต้องแดง แล้วคืนไฟล์
// ช่องของ spec กับชนิดอ่านจาก spec.rs ตรง ๆ เพิ่มช่องฝั่ง Rust แล้วลืมใส่ในชุด ตัวนี้แดง · ค่าของชุดเทียบกับตารางที่คนอ่าน presets.md คนละทางกับตัวแปลง
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { redRun } from "./lib/red-run.mjs";
import { PRESET_IDS } from "./make-encode-data/ids.mjs";

const DATA = "src/lib/encode/data",
  RESEARCH = "docs/research/encode",
  FFMPEG = "src-tauri/tools/ffmpeg.exe",
  CPU = ["x264", "x265", "svt-av1", "aom", "rav1e", "vvenc"];
const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n"),
  json = (path) => JSON.parse(read(path));

let pass = 0,
  fail = 0;
/** wrong คือรายการที่ผิด ว่างคือผ่าน */
const check = (name, wrong) => {
  const bad = [wrong].flat().filter(Boolean);
  if (bad.length) fail++;
  else pass++;
  console.log(
    `${bad.length ? "✗" : "✓"} ${name}${bad.length ? ` · ผิด ${bad.length} · ${bad.slice(0, 4).join(" | ")}` : ""}`,
  );
};

// ── ทำพังแล้วต้องแดง ──
if (process.argv.includes("--red")) {
  const presets = `${DATA}/presets.json`,
    text = read(presets),
    /** ก้อนของชุดหนึ่งในไฟล์ ใช้ชี้จุดที่จะทำพังให้เจอที่เดียว */
    part = (id, end) => {
      const at = text.indexOf(`"id": "${id}"`);
      return text.slice(at, text.indexOf(end, at) + end.length);
    };
  const bits = part("preservation-h264-lossless", `"bits": 0`),
    aq = part("matroska-h265-hq", `"aq-mode": "3"`),
    cover = part("general-h264-hq", `"cover": true`),
    first = read(`${DATA}/params/x264.json`).match(/^ {4}\{"name":"keyint",.*\n/m)[0];
  const cases = [
    {
      name: "id ของชุดเปลี่ยน",
      from: part("general-h264-fast", `"name": "H.264 Fast"`),
      to: `"id": "x"`,
      want: "id ตรงกับที่ออกไปแล้ว",
    },
    { name: "ช่องหาย", from: cover, to: cover.replace(/, *"cover": true/, ""), want: "มีครบทุกช่อง" },
    { name: "ชนิดผิด", from: cover, to: cover.replace(`"cover": true`, `"cover": "true"`), want: "ชนิดถูก" },
    { name: "ชื่อค่าไม่มีจริง", from: aq, to: aq.replace("aq-mode", "aq-mod"), want: "ชื่อใน params มีจริง" },
    { name: "ค่าคุมบิตเรตอยู่ผิดช่อง", from: aq, to: aq.replace("aq-mode", "vbv-maxrate"), want: "ไม่อยู่ใน params" },
    {
      name: "lossless ล็อก 8 บิต",
      from: bits,
      to: bits.replace(`"bits": 0`, `"bits": 8`),
      want: "lossless ใช้บิตกับสีเท่าต้นฉบับ",
    },
    {
      name: "crf ไม่ตรงตาราง",
      from: part("general-h264-fast", `"crf": 22`),
      to: part("general-h264-fast", `"crf": 22`).replace("22", "23"),
      want: "ตรงกับตาราง",
    },
    { name: "ค่าหายจากรายการ", file: `${DATA}/params/x264.json`, from: first, to: "", want: "x264 ครบ" },
    {
      name: "คำอธิบายหาย",
      file: `${DATA}/params/x264.json`,
      from: first,
      to: first.replace(/"what":"[^"]*"/, `"what":""`),
      want: "คำอธิบายไทย",
    },
  ].map((c) => ({ file: presets, ...c }));
  process.exit(redRun(["node", "scripts/check-encode-data.mjs"], cases) ? 1 : 0);
}

// ── ชุดตั้งต้น ──
const presets = json(`${DATA}/presets.json`),
  original = json(`${RESEARCH}/data/presets.json`).presets,
  each = (fn) =>
    presets.flatMap((p) =>
      [fn(p, p.spec)]
        .flat()
        .filter(Boolean)
        .map((text) => `${p.id} ${text === true ? "" : text}`),
    );

const made = spawnSync("node", ["scripts/make-encode-data.mjs", "--check"], { encoding: "utf8", windowsHide: true });
check("ไฟล์ในโปรแกรมตรงกับที่สร้างจากต้นทาง", made.status === 0 ? [] : (made.stdout + made.stderr).trim().split("\n"));

const groups = (list) =>
  JSON.stringify(Object.entries(Object.groupBy(list, (p) => p.group)).map(([g, l]) => [g, l.length]));
check("ชุดตั้งต้นครบ 55 ชุด 8 กลุ่ม เรียงเหมือนต้นทาง", [
  presets.length !== 55 && `ได้ ${presets.length} ชุด`,
  groups(presets) !== groups(original) && groups(presets),
]);
check("id ไม่ซ้ำ และเป็นคำอังกฤษตัวเล็กคั่นด้วยขีด", [
  new Set(presets.map((p) => p.id)).size !== presets.length && "มี id ซ้ำ",
  ...each((p) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)),
]);
check("id ตรงกับที่ออกไปแล้วทุกตัว", [
  ...PRESET_IDS.filter((id) => !presets.some((p) => p.id === id)).map((id) => `หาย ${id}`),
  ...each((p) => !PRESET_IDS.includes(p.id) && "ยังไม่อยู่ใน ids.mjs"),
]);

/** ช่องกับชนิดของ struct ในไฟล์ Rust เป็นชื่อแบบที่ส่งให้หน้าจอ · ช่องที่ serde ข้ามไม่นับ */
function rustFields(file, struct) {
  const from = new RegExp(`pub struct ${struct} \\{\\n([\\s\\S]*?)\\n\\}`);
  const body = [file, PICTURE].map((f) => read(f).match(from)?.[1]).find(Boolean);
  if (!body) throw new Error(`ไม่เจอ ${struct} ใน ${file} กับ ${PICTURE}`);
  return [...body.matchAll(/((?:^\s*(?:\/\/\/|#\[).*\n)*)^\s*pub (\w+): (.+),$/gm)]
    .filter(([, above]) => !above.includes("serde(skip)"))
    .map(([, , name, type]) => [name.replace(/_(\w)/g, (_, c) => c.toUpperCase()), type]);
}
const SPEC = "src-tauri/src/vencode/spec.rs",
  PICTURE = "src-tauri/src/vencode/picture.rs",
  AUDIO = "src-tauri/src/audio/encode/mod.rs",
  /** ช่องที่เพิ่มทีหลัง ชุดตั้งต้นไม่ตั้ง Rust เติมค่าว่างให้ */
  LATER = ["picture.filters", "video.device"],
  /** สองช่องนี้คนเรียกฝั่ง Rust ตั้งเองจากไฟล์ต้นทาง หน้าจอไม่ส่ง */
  FROM_HOST = ["srcRate", "srcFloat"];
const TYPES = {
  String: (v) => typeof v === "string",
  bool: (v) => typeof v === "boolean",
  f64: (v) => Number.isFinite(v),
  u8: (v) => Number.isInteger(v) && v >= 0 && v < 256,
  u32: (v) => Number.isInteger(v) && v >= 0,
  "Option<u32>": (v) => v === null || TYPES.u32(v),
  "Option<[f64; 2]>": (v) => v === null || (v.length === 2 && v.every(TYPES.f64)),
  "BTreeMap<String, String>": (v) => Object.values(v).every(TYPES.String),
  "serde_json::Map<String, Value>": (v) =>
    Object.values(v).every((x) => ["string", "number", "boolean"].includes(typeof x)),
};
function shape(value, file, struct, at = "") {
  const missing = [],
    wrong = [],
    fields = rustFields(file, struct).filter(([n]) => !FROM_HOST.includes(n));
  for (const n of Object.keys(value)) if (!fields.some(([f]) => f === n)) missing.push(`เกิน ${at}${n}`);
  for (const [name, type] of fields) {
    if (!(name in value)) missing.push(!LATER.includes(`${at}${name}`) && `ขาด ${at}${name}`);
    else if (TYPES[type]) wrong.push(!TYPES[type](value[name]) && `${at}${name} ต้องเป็น ${type}`);
    else {
      const inner = type.startsWith("crate::audio")
        ? shape(value[name], AUDIO, "EncodeSpec", `${at}${name}.`)
        : shape(value[name], file, type, `${at}${name}.`);
      missing.push(...inner.missing);
      wrong.push(...inner.wrong);
    }
  }
  return { missing, wrong };
}
const shapes = presets.map((p) => ({ id: p.id, ...shape(p.spec, SPEC, "EncodeSpec") })),
  listed = (key) => shapes.flatMap((s) => s[key].filter(Boolean).map((t) => `${s.id} ${t}`));
check("spec มีครบทุกช่องตาม spec.rs ไม่มีช่องเกิน", listed("missing"));
check("ทุกช่องของ spec ชนิดถูกตาม spec.rs", listed("wrong"));

const VALUES = {
  container: ["mkv", "mp4", "mov", "webm", "m2ts"],
  "video.rate.mode": ["crf", "size", "lossless", "fixed"],
  "video.bits": [0, 8, 10],
  "video.chroma": ["", "420", "422"],
  "video.extra": [""],
  "video.hdr": ["keep"],
  "picture.aspect": ["", "9:16", "4:5", "1:1"],
  "picture.aspectFit": ["", "crop"],
  "audio.mode": ["copy", "convert"],
};
const dig = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
check(
  "ค่าที่เลือกจากรายการอยู่ในรายการ และไม่เหลือข้อความคำสั่งใน extra",
  each((_, spec) =>
    Object.entries(VALUES).map(([path, ok]) => !ok.includes(dig(spec, path)) && `${path} ${dig(spec, path)}`),
  ),
);
check(
  "ชุด lossless ใช้บิตกับสีเท่าต้นฉบับ",
  each(
    (p, { video: v }) =>
      (v.rate.mode === "lossless") !== (p.group === "Preservation") ||
      (v.rate.mode === "lossless" && (v.bits !== 0 || v.chroma !== "")) ||
      (v.rate.mode !== "lossless" && !v.bits),
  ),
);

// ── ชื่อค่าใน params ──
const params = Object.fromEntries([...CPU, "gpu"].map((n) => [n, json(`${DATA}/params/${n}.json`)]));
const FF_NAME = { vp9: "libvpx-vp9", prores: "prores_ks", dnxhr: "dnxhd", cineform: "cfhd" };
const help = (what) =>
    spawnSync(FFMPEG, ["-hide_banner", "-h", what], {
      encoding: "utf8",
      windowsHide: true,
      maxBuffer: 1e9,
    }).stdout.replaceAll("\r\n", "\n"),
  optionNames = (text) => new Set([...text.matchAll(/^ {2}-([\w-]+) .*E\.\.V/gm)].map((m) => m[1]));
const hasFfmpeg = existsSync(FFMPEG);
/** ตัวเลือกที่ทุกตัวเข้ารหัสใช้ร่วมกัน เช่น g level slices profile */
const shared = hasFfmpeg ? optionNames(help("full").match(/AVCodecContext AVOptions:\n([\s\S]*?)\n\n/)[1]) : new Set();
const names = new Map();
function accepted(encoder) {
  if (!names.has(encoder)) {
    const items = params[encoder]?.items.filter((i) => !i.sub && ["ok", "own"].includes(i.ffmpeg)).map((i) => i.name);
    names.set(
      encoder,
      items ? new Set(items) : new Set([...shared, ...optionNames(help(`encoder=${FF_NAME[encoder] ?? encoder}`))]),
    );
  }
  return names.get(encoder);
}
if (!hasFfmpeg) console.log("– ข้าม ชื่อใน params ของตัวที่ใช้ชื่อตัวเลือกของ ffmpeg เพราะไม่มี ffmpeg.exe");
check(
  "ชื่อใน params มีจริงและส่งผ่าน ffmpeg ได้ทุกตัว",
  each(
    (_, { video: v }) =>
      (CPU.includes(v.encoder) || hasFfmpeg) &&
      Object.keys(v.params).map((n) => !accepted(v.encoder).has(n) && `${v.encoder} ${n}`),
  ),
);
/** คุณภาพ บิตเรต เพดาน จำนวนรอบ บิต และสี มีช่องใน rate กับ video แล้ว อยู่สองที่แล้วแก้ที่หนึ่งอีกที่ไม่ตาม */
const HAS_SLOT = new Set(
  "crf cq qp qp_i qp_p qp_b global_quality bitrate b rc pass passes vbv-maxrate vbv-bufsize maxrate bufsize lossless pix_fmt output-depth output-csp".split(
    " ",
  ),
);
check(
  "ค่าที่มีช่องของตัวเองไม่อยู่ใน params",
  each((_, { video: v }) => Object.keys(v.params).filter((n) => HAS_SLOT.has(n))),
);

// ── เทียบกับตารางที่คนอ่าน ──
const rows = read(`${RESEARCH}/presets.md`)
  .split("\n")
  .filter((l) => l.startsWith("| **"))
  .map((l) => l.split(" | ").map((c) => c.replace(/^\| |\*\*/g, "")));
/** แถวของตารางตามค่าใน spec · คืนข้อที่ไม่ตรง */
function differs({ spec }, [, container, quality, preset, more, sound]) {
  const { video: v, picture: pic, audio } = spec,
    { rate, params: own } = v;
  const [word, num] = quality.split(" "),
    tune = preset.split(" · tune ")[1];
  const right =
    {
      crf: () => rate.crf === Number(num),
      cq: () => rate.crf === Number(num),
      qp_i: () => rate.crf === Number(num),
      global_quality: () => rate.crf === Number(num),
      ไม่เกิน: () => rate.mode === "size" && rate.sizeMb === Number(num) && rate.passes === 2,
      lossless: () => rate.mode === "lossless",
    }[word] ?? (() => rate.mode === "fixed" && [own.profile, own.quality].includes(quality));
  const speed = preset.split(" ")[0],
    extras = more === "—" ? [] : more.split(", ");
  const SLOTS = {
    "vbv-maxrate": rate.maxKbps,
    "vbv-bufsize": rate.bufKbps,
    lossless: Number(rate.mode === "lossless"),
    "no-sao": Number(own.sao === "0"),
  };
  const extraOk = (text) => {
    const [name, value] = text.split("=");
    if (text === "10 บิต") return v.bits === 10 || rate.mode === "lossless";
    if (/^\d+x\d+$/.test(text)) {
      const [w, h] = text.split("x").map(Number),
        [a, b] = pic.aspect.split(":").map(Number);
      return pic.short === Math.min(w, h) && a / b === w / h;
    }
    return String(SLOTS[name] ?? own[name]) === value;
  };
  const [codec, kbps] = sound.split(" "),
    copy = sound.startsWith("คัดลอก"),
    a = audio.spec;
  return [
    spec.container !== container.toLowerCase() && `กล่อง ${container}`,
    !right() && quality,
    !["—", "medium", "good"].includes(speed) && own.preset !== speed && `preset ${speed}`,
    speed === "medium" && "preset" in own && "medium เป็นค่าตั้งต้น ไม่ต้องเก็บ",
    v.encoder.match(/^(x26|svt)/) &&
      own.tune !== (tune ?? extras.find((e) => e.startsWith("tune="))?.slice(5)) &&
      `tune ${tune}`,
    ...extras.map((e) => !extraOk(e) && e),
    v.bits === 10 && !extras.includes("10 บิต") && /^(x26|svt|vp9)|_/.test(v.encoder) && "10 บิตเกินมา",
    copy !== (audio.mode === "copy") && sound,
    !copy && a.codec !== codec && `เสียง ${codec}`,
    !copy && kbps?.endsWith("k") && a.p.bitrate !== parseInt(kbps, 10) && `เสียง ${kbps}`,
    ["aac", "opus"].includes(a.codec) !== (a.channels === 2) && "aac กับ opus ต้องเป็นสเตอริโอ",
    audio.alsoCopy !== sound.includes("เดิม") && "เก็บแทร็กเดิม",
  ].filter(Boolean);
}
check(
  "ค่าของทุกชุดตรงกับตารางใน presets.md",
  rows.length === presets.length
    ? presets.flatMap((p, i) => differs(p, rows[i]).map((t) => `${p.id} ${t}`))
    : `ตารางมี ${rows.length} แถว`,
);

// ── ค่าทุกตัวของตัวเข้ารหัส ──
const table = new Map(
  [
    ...read(`${RESEARCH}/README.md`).matchAll(
      /^\| \[([\w-]+)\]\(.*?\) \| [^|]+ \| (\d+) \| (\d+)[^|]*\| (\d+) \| (\d+) \| (\d+) \|/gm,
    ),
  ].map(([, n, ...c]) => [n, c.map(Number)]),
);
let total = 0;
for (const n of CPU) {
  const items = params[n].items,
    main = items.filter((i) => !i.sub),
    of = (...routes) => main.filter((i) => routes.includes(i.ffmpeg)).length,
    got = [main.length, of("ok"), of("own"), of("no"), of("cli")],
    want = table.get(n) ?? [],
    from = json(`${RESEARCH}/data/${n}.json`).items.length;
  total += main.length;
  check(`${n} ครบ ${want[0]} ค่า แยกตามทางส่งตรงกับ README`, [
    String(got) !== String(want) && `ได้ ${got}`,
    items.length !== from && `รวมค่าย่อยได้ ${items.length} ต้นทาง ${from}`,
  ]);
}
const gpu = params.gpu.items,
  subs = gpu.flatMap((i) => (i.subs ?? []).map((s) => ({ ...s, name: `${i.name} ${s.name}` })));
check("ตัวซีพียูรวม 1,060 ค่า การ์ดจอ 378 ค่า ค่าย่อย 594", [
  total !== 1060 && `ซีพียู ${total}`,
  gpu.length !== 378 && `การ์ดจอ ${gpu.length}`,
  subs.length !== 594 && `ค่าย่อย ${subs.length}`,
]);
const every = [...CPU.flatMap((n) => params[n].items.map((i) => ({ ...i, name: `${n} ${i.name}` }))), ...gpu, ...subs];
check(
  `ทุกค่ามีคำอธิบายไทย (${every.length.toLocaleString("en")} ค่า)`,
  every.filter((i) => !/[ก-๙]/.test(i.what ?? "")).map((i) => i.name),
);
check(
  "ทุกค่ามีหมวด ค่าตั้งต้น และช่วง",
  every.filter((i) => !subs.includes(i) && !(i.group && i.default && i.range)).map((i) => i.name),
);
const words = [
  ...every.flatMap((i) => [i.group, i.default, i.range, i.what, i.tip, i.ffmpegNote]),
  ...presets.flatMap((p) => [p.name, p.note]),
];
check(
  "ข้อความขึ้นจอไม่มีจุดกลางคั่น ไม่มีเครื่องหมายคำถาม ไม่เรียกชื่อคน",
  words.filter((t) => /·|\?|พี่กัน|แคลร์/.test(t ?? "")),
);
check(
  "ค่าที่ห้ามใช้ติดป้าย warn (ctu-info ของ x265 sframe-mode ของ aom)",
  [
    ["x265", "ctu-info"],
    ["aom", "sframe-mode"],
  ].map(([n, name]) => params[n].items.find((i) => i.name === name)?.ffmpeg !== "warn" && `${n} ${name}`),
);

console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);

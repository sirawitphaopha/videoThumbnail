// คำสั่ง ffmpeg ของ Rust จำลอง ตัดเป็นชิ้นพร้อมชื่อช่อง แทน venc_command_parts กับ venc_command (BUGS ข้อ 1075)
// ลำดับกับรูปแบบตาม vencode/args.rs params.rs · ตัวกรองภาพกับเวลาเขียนย่อ ไม่มีช่องไหนในหน้าต่างนี้คุม
// ต่อ text ทุกชิ้นติดกันตรง ๆ ได้คำสั่งเดิม เว้นวรรคกับ : เป็นชิ้นที่ field ว่าง (1.4-Rust.md)
import { codecOf, fieldsOf, routeOf, sent } from "./adv-data.mjs";
import { pipeParts } from "./exe-command.mjs";

const HEAD = "-hide_banner -nostdin -nostats -loglevel level+info -progress pipe:1 -n";
const quote = (word) => (/[\s"]/.test(word) ? `"${word.replaceAll('"', '\\"')}"` : word);
const escape = (value) => value.replace(/([\\':])/g, "\\$1");
const isOn = (value) => !["", "0", "false", "no", "off"].includes(value.trim());
const own = (text) => ({ text, field: "" });

/** ภาพที่ตัวเข้ารหัสรับ ว่างหรือ 0 คือเท่าต้นฉบับ ถ้าตัวเข้ารหัสทำได้ */
function pixels(codec, video, src) {
  const bits = video.bits || (codec.bits.includes(src.bits) ? src.bits : 8),
    chroma = video.chroma || (codec.chroma.includes(src.chroma) ? src.chroma : "420");
  if (codec.hardware && chroma === "420") return bits > 8 ? "p010le" : codec.hardware === "NVIDIA" ? "yuv420p" : "nv12";
  return `yuv${chroma}p${bits > 8 ? `${bits}le` : ""}`;
}

function quality(codec, crf) {
  if (codec.hardware === "NVIDIA") return `-rc vbr -cq ${crf} -b:v 0`;
  if (codec.hardware === "AMD") return `-rc cqp -qp_i ${crf}`;
  if (codec.hardware === "Intel") return `-global_quality ${crf}`;
  if (["rav1e", "vvenc"].includes(codec.id)) return `-qp ${crf}`;
  return `-crf ${crf}${["aom", "vp9"].includes(codec.id) ? " -b:v 0" : ""}`;
}

/** ชื่อช่องของตัวเข้ารหัสนี้ที่คุมค่ากลางตัวหนึ่ง */
const boundTo = (codec, bind) => [...fieldsOf(codec.id).values()].find((f) => f.bind === bind)?.name ?? "";

function rateParts(codec, rate) {
  const out = [];
  if (rate.mode === "crf") out.push({ text: quality(codec, rate.crf), field: "crf" });
  if (rate.mode === "bitrate") out.push({ text: `-b:v ${rate.kbps}k`, field: "bitrate" });
  if (rate.mode === "size") out.push(own(`-b:v ${Math.round((rate.sizeMb * 8000) / 60)}k`));
  if (rate.mode === "lossless" && codec.id === "x264") out.push(own("-qp 0"));
  if (rate.maxKbps && codec.caps.includes(rate.mode))
    out.push(
      { text: `-maxrate ${rate.maxKbps}k`, field: boundTo(codec, "rate.maxKbps") },
      { text: `-bufsize ${rate.bufKbps || rate.maxKbps}k`, field: boundTo(codec, "rate.bufKbps") },
    );
  return out;
}

const COLOR = [
  ["-color_primaries", "primaries"],
  ["-color_trc", "transfer"],
  ["-colorspace", "matrix"],
  ["-color_range", "range"],
];
/** ช่วงเวลาเป็นเฟรมของไฟล์ใหม่ · qp ล็อกค่า bitrate เป็นตัวคูณ · x264 นับ QP ของภาพเกิน 8 บิตสูงขึ้นบิตละ 6 */
const zoneText = (zones, fps, shift) =>
  zones
    .map((z) => {
      const [from, to] = [z.from, z.to].map((s) => Math.round(s * fps));
      return `${from},${to - 1},${z.mode === "qp" ? `q=${z.value + shift}` : `b=${z.value}`}`;
    })
    .join("/");

/** คั่นทุกชิ้นด้วยชิ้นว่าง */
const between = (parts, text) => parts.flatMap((p, i) => (i ? [own(text), p] : [p]));

/** ค่าในช่องรวมเป็นคำเดียวของ ffmpeg แต่กดได้ทีละค่า */
function paramParts(codec, job, src) {
  const { video } = job.spec,
    { color } = video,
    options = [],
    joined = [];
  for (const name of Object.keys(video.params).sort()) {
    const value = sent(video.params[name]),
      way = routeOf(codec, name);
    if (way.joined) joined.push({ text: `${way.joined}=${escape(value)}`, field: name });
    else if (way.fixed) options.push(...(isOn(value) ? [{ text: `${way.option} ${way.fixed}`, field: name }] : []));
    else if (way.option) options.push({ text: `${way.option} ${quote(value)}`, field: name });
  }
  for (const [flag, part] of COLOR)
    if (color[part]) options.push({ text: `${flag} ${color[part]}`, field: boundTo(codec, `color.${part}`) });
  // ตัวเลือกของ ffmpeg ตัดเศษทิ้ง สองตัวนี้รับเศษทางช่องรวม ตรงกับ fine_quality ใน rate.rs
  const fine = { "svt-av1": "crf", vvenc: "qp" }[codec.id];
  if (fine && video.rate.mode === "crf" && video.rate.crf % 1)
    joined.push({ text: `${fine}=${video.rate.crf}`, field: "crf" });
  if (video.rate.mode === "lossless" && ["x265", "svt-av1"].includes(codec.id))
    joined.push({ text: "lossless=1", field: "lossless" });
  const deep = video.bits || (codec.bits.includes(src.bits) ? src.bits : 8),
    shift = codec.id === "x264" ? (deep - 8) * 6 : 0;
  if (job.zones?.length) joined.push({ text: `zones=${escape(zoneText(job.zones, src.fps, shift))}`, field: "zones" });
  // มีเว้นวรรคในค่าไหน ครอบทั้งคำ ไม่ใช่เฉพาะค่านั้น
  const cover = joined.some((p) => /[\s"]/.test(p.text)) ? '"' : "",
    last = [own(`${codec.paramsFlag} ${cover}`), ...between(joined, ":"), ...(cover ? [own(cover)] : [])];
  return [...options.map((p) => [p]), ...(joined.length ? [last] : [])];
}

/** หนึ่งรายการต่อหนึ่งรอบ · exe ตัวต้นฉบับที่งานเลือก ไม่มีคือ ffmpeg ที่แนบ */
export function commandParts(job, source, exe = null) {
  const codec = codecOf(job.spec.video.encoder),
    { video, container } = job.spec,
    src = source.video;
  if (!codec) throw `ไม่รู้จักตัวเข้ารหัส ${video.encoder}`;
  const passes = ["bitrate", "size"].includes(video.rate.mode)
    ? { 1: [0], 2: [1, 2], 3: [1, 3, 2] }[Math.max(1, Math.min(video.rate.passes, codec.passes))]
    : [0];
  // หนึ่งรายการคือหนึ่งคำหรือหนึ่งคู่ตัวเลือกกับค่า คั่นกันด้วยเว้นวรรค
  const head = [
      [own(`ffmpeg ${HEAD} -i ${quote(job.src)} -map 0:0 -an -sn -dn -map_metadata -1 -map_chapters -1`)],
      [
        video.hdr === "sdr" && src.hdr
          ? { text: "-vf setpts=PTS-STARTPTS,zscale=t=linear,tonemap=mobius,zscale=t=bt709", field: "hdr" }
          : own("-vf setpts=PTS-STARTPTS"),
      ],
    ],
    bound = (bind) => boundTo(codec, bind);
  if (exe)
    return passes.map((pass) => pipeParts({ head, pixels: pixels(codec, video, src), job, source, exe, pass, bound }));
  const body = [
    ...head,
    [{ text: `-c:v ${codec.lib}`, field: "encoder" }],
    ...rateParts(codec, video.rate).map((p) => [p]),
    [{ text: `-pix_fmt ${pixels(codec, video, src)}`, field: video.chroma && !video.bits ? "chroma" : "bits" }],
    ...paramParts(codec, job, src),
    ...(video.extra.trim() ? [[{ text: video.extra.trim(), field: "extra" }]] : []),
  ];
  const box = container === "raw" ? codec.rawExt : container === "mkv" ? "matroska" : container;
  return passes.map((n) =>
    [
      ...body,
      ...(n ? [[{ text: `-pass ${n}`, field: "passes" }], [own("-passlogfile partial-pass")]] : []),
      [own(n === 1 || n === 3 ? "-f null -" : `-f ${box} partial-video.${container}`)],
    ].flatMap((word, i) => (i ? [own(" "), ...word] : word)),
  );
}

export const lineOf = (parts) => parts.map((p) => p.text).join("");

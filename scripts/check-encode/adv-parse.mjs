// อ่านคำสั่งของคนอื่นกับค่าที่ฝังในไฟล์ ของ Rust จำลอง แทน venc_parse กับ venc_embedded (BUGS ข้อ 1075)
// รับสี่แบบตามข้อตกลง 1.4 หัวข้อ 2 บรรทัด ffmpeg บรรทัดของตัวเข้ารหัส ค่าล้วน และ Encoding settings ของ MediaInfo · ใช้ไม่ได้ลง left พร้อมเหตุผลเสมอ
import { embedded } from "../make-encode-fields/embedded.mjs";
import { wrong } from "./adv-check.mjs";
import { FIELDS, TABLE, codecOf, fieldsOf, routeOf } from "./adv-data.mjs";

const FILES = "เป็นเรื่องของไฟล์เข้าออก โปรแกรมจัดการให้เอง";
const PROGRAMS = {
  x264: "x264",
  x265: "x265",
  svtav1encapp: "svt-av1",
  aomenc: "aom",
  rav1e: "rav1e",
  vvencapp: "vvenc",
  nvencc: "h264_nvenc",
  nvencc64: "h264_nvenc",
};
const CODEC = /^-(c|codec|c:v|codec:v|vcodec)$/;
const QUALITY = ["-crf", "-cq", "-cq:v", "-qp", "-qp_i", "-global_quality", "-q:v"];
/** ตัวเลือกของ ffmpeg ที่ไม่มีค่าตามหลัง */
const ALONE = ["-y", "-n", "-an", "-sn", "-dn", "-vn", "-hide_banner", "-nostdin", "-nostats", "-stats"];
/** ตัวเลือกที่โปรแกรมใส่ให้ทุกครั้งอยู่แล้ว */
const OURS = /^-(hide_banner|nostdin|nostats|loglevel|progress|n|an|sn|dn|map|map_metadata|map_chapters|fps_mode)$/;
/** ชื่อกลางของช่องที่ไม่ได้ลง params ช่องที่เหลือใช้ชื่อของตัวเข้ารหัสนั้น */
const COMMON = { "rate.crf": "crf", "rate.kbps": "bitrate", "rate.passes": "passes", bits: "bits", chroma: "chroma" };
const kbps = (text) => Math.round(Number.parseFloat(text) * (/m$/i.test(text) ? 1000 : /k$/i.test(text) ? 1 : 0.001));
const words = (text) => [...text.matchAll(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g)].map(([word]) => word.replace(/["']/g, ""));
const same = (name) => name.toLowerCase().replaceAll("_", "-");

/** สะสมค่าที่อ่านได้ลงงานหนึ่งก้อน */
function reader(spec) {
  const out = structuredClone(spec),
    { video } = out,
    taken = [],
    left = [];
  const drop = (text, why) => {
    const last = left.at(-1);
    if (last?.why === why) last.text += ` ${text}`;
    else left.push({ text, why });
  };
  const encoder = (id) => {
    if (id !== video.encoder) Object.assign(video, { encoder: id, params: {}, extra: "" });
    taken.push({ name: "encoder", value: id });
  };
  const bind = (key, value, name = COMMON[key]) => {
    const { rate, color } = video,
      [group, part] = key.split(".");
    if (key === "rate.crf") Object.assign(rate, { mode: "crf", crf: Number(value) });
    else if (key === "rate.kbps") Object.assign(rate, { mode: "bitrate", kbps: Number(value) });
    else if (key === "rate.lossless") Object.assign(rate, ["1", "true"].includes(value) && { mode: "lossless" });
    else if (group === "rate") rate[part] = Number(value);
    else if (group === "color") color[part] = value;
    else video[key] = key === "bits" ? Number(value) : value;
    taken.push({ name, value: String(value) });
  };
  const find = (name) => {
    const all = fieldsOf(video.encoder),
      hit = all.get(name) ?? [...all.values()].find((f) => same(f.name) === same(name));
    return hit?.same ? all.get(hit.same) : hit;
  };
  /** ชื่อช่องของตัวเข้ารหัสนี้ที่คุมค่ากลางตัวหนึ่ง */
  const bound = (key) => [...fieldsOf(video.encoder).values()].find((f) => f.bind === key)?.name;
  /** ค่าหนึ่งตัว text คือที่คนพิมพ์มา */
  const take = (name, value, text) => {
    const field = find(name);
    if (!field) return drop(text, `${codecOf(video.encoder).label} ไม่มีค่าชื่อนี้`);
    if (!field.bind && field.use !== "yes") return drop(text, field.why);
    const flag = { 1: field.on ?? "1", true: field.on ?? "1", 0: field.off ?? "0", false: field.off ?? "0" },
      put =
        field.kind === "switch"
          ? (flag[value] ?? value)
          : field.kind === "parts"
            ? value.replaceAll(",", field.join)
            : value,
      bad = wrong(field, put);
    if (bad) return drop(text, bad);
    if (field.bind) return bind(field.bind, put, COMMON[field.bind] ?? field.name);
    video.params[field.name] = put;
    taken.push({ name: field.name, value: put });
  };
  return { out, video, taken, left, drop, encoder, find, take, bind, bound };
}

/** a=b:c=d ค่าอย่าง deblock=-1:-1 คั่นด้วยเครื่องหมายเดียวกัน เลขที่ตามมาจึงเป็นของค่าก่อนหน้า */
function pairs(r, text, name = (n) => n) {
  const parts = [],
    kept = [];
  // เครื่องหมายที่กันไว้ด้วยแบ็กสแลชเป็นเนื้อของค่า เก็บออกไปก่อนแยก
  const hidden = text.replace(/\\(.)/g, (_, c) => `\uE000${kept.push(c) - 1}\uE001`);
  for (const bit of hidden.split(":")) {
    if (parts.length && !bit.includes("=") && /^[-+\d.,]+$/.test(bit)) parts[parts.length - 1] += `:${bit}`;
    else if (bit.trim()) parts.push(bit.trim());
  }
  for (const part of parts.map((p) => p.replace(/\uE000(\d+)\uE001/g, (_, i) => kept[i]))) {
    const at = part.indexOf("=");
    if (at > 0) r.take(name(part.slice(0, at)), part.slice(at + 1), part);
    else if (part.startsWith("no-") && !r.find(part)) r.take(part.slice(3), "0", part);
    else r.take(name(part), "1", part);
  }
}

function pixels(r, value) {
  r.bind("bits", /p010|10le/.test(value) ? 10 : /12le/.test(value) ? 12 : 8);
  const chroma = /^yuvj?(4\d\d)/.exec(value)?.[1] ?? "420";
  if (chroma !== "420") r.bind("chroma", chroma);
}

/** ตัวเลือกหนึ่งตัวของ ffmpeg */
function option(r, now, all, word, value) {
  const text = `${word} ${value}`.trim();
  if (/^-(x264|x265|svtav1|aom|rav1e|vvenc)-(params|opts)$/.test(word)) {
    const key = new Map(all.map((n) => [routeOf(now, n).joined, n]));
    return pairs(r, value, (n) => key.get(n) ?? n);
  }
  if (QUALITY.includes(word)) return r.bind("rate.crf", value);
  // เลขศูนย์กับเพดานหลอกของ libaom เป็นส่วนหนึ่งของโหมดคุณภาพ
  if (word === "-b:v" && ["0", "100M"].includes(value)) return;
  if (word === "-b:v") return r.bind("rate.kbps", kbps(value));
  if (now.hardware && word === "-rc") return;
  if (word === "-maxrate") return r.bind("rate.maxKbps", kbps(value), r.bound("rate.maxKbps") ?? "maxrate");
  if (word === "-bufsize") return r.bind("rate.bufKbps", kbps(value), r.bound("rate.bufKbps") ?? "bufsize");
  if (word === "-pass") return r.bind("rate.passes", 2);
  if (word === "-pix_fmt") return pixels(r, value);
  if (/^-(vf|filter|filter:v|filter_complex)$/.test(word)) return r.drop(text, "ตัวกรองภาพตั้งในหน้าต่างปรับภาพ");
  const name = all.find((n) => routeOf(now, n).option === word) ?? (now.paramsFlag ? null : word.slice(1));
  // ตัวเลือกที่ค่าตายตัว เช่น -fastfirstpass 0 แปลว่าเปิดช่องนั้น
  if (name && r.find(name)) return r.take(name, routeOf(now, name).fixed === value ? "1" : value, text);
  const file = /^-(i|f|ss|t|to|passlogfile|movflags|metadata|disposition)$|^-(c|codec|b|ac|ar|af|filter):?[as]/.test(
    word,
  );
  r.drop(text, file ? FILES : "โปรแกรมไม่รู้จักตัวเลือกนี้");
}

function ffmpeg(r, list) {
  const lib = list.findIndex((w) => CODEC.test(w)),
    codec = TABLE.codecs.find((c) => c.lib === list[lib + 1]);
  if (codec) r.encoder(codec.id);
  else if (lib >= 0) r.drop(`${list[lib]} ${list[lib + 1]}`, "โปรแกรมไม่มีตัวเข้ารหัสนี้");
  const now = codecOf(r.video.encoder),
    all = [...fieldsOf(now.id).keys()],
    ours = [];
  for (let i = 0; i < list.length; i++) {
    const word = list[i];
    if (/(^|[\\/])ffmpeg(\.exe)?$/i.test(word)) continue;
    if (!word.startsWith("-") || word === "-") r.drop(word, FILES);
    else {
      const value = ALONE.includes(word) ? "" : (list[++i] ?? "");
      if (OURS.test(word)) ours.push(`${word} ${value}`.trim());
      else if (!CODEC.test(word)) option(r, now, all, word, value);
    }
  }
  if (ours.length) r.drop(ours.join(" "), "โปรแกรมใส่ให้เองอยู่แล้ว");
}

/** บรรทัดของตัวเข้ารหัสเอง --name value · --name=value · --no-name */
function program(r, list) {
  for (let i = 0; i < list.length; i++) {
    const word = list[i],
      next = list[i + 1];
    if (!/^-[-A-Za-z]/.test(word)) {
      r.drop(word, FILES);
      continue;
    }
    const at = word.indexOf("="),
      name = (at > 0 ? word.slice(0, at) : word).replace(/^--?/, ""),
      field = r.find(name),
      bare =
        next === undefined || next.startsWith("--") || (field?.kind === "switch" && !/^(0|1|true|false)$/.test(next));
    if (at > 0) r.take(name, word.slice(at + 1), word);
    else if (!field && name.startsWith("no-") && r.find(name.slice(3))) r.take(name.slice(3), "0", word);
    else if (bare) r.take(name, "1", word);
    else {
      i++;
      if (/^(o|i|output|input)$/.test(name)) r.drop(`${word} ${next}`, FILES);
      else r.take(name, next, `${word} ${next}`);
    }
  }
}

/** ข้อความที่ x264 กับ x265 ฝังมีครบทุกค่า หา preset กับ tune ที่ใกล้ที่สุดแล้วเอาเฉพาะที่ต่าง */
function told(r, id, text) {
  r.encoder(id);
  const { base, speed, tune, pair } = FIELDS[id].defaults,
    now = Object.fromEntries(
      Object.entries(embedded(id, text)).filter(([n]) => {
        const f = r.find(n);
        return f?.use === "yes" && !f.bind;
      }),
    ),
    near = Object.keys(speed)
      .flatMap((s) => ["", ...Object.keys(tune)].map((t) => [s, t]))
      .map(([s, t]) => {
        const usual = { ...base, ...speed[s], ...tune[t], ...pair[`${s}/${t}`] };
        return { s, t, far: Object.entries(now).filter(([n, v]) => usual[n] !== v) };
      })
      .reduce((a, b) => (b.far.length < a.far.length ? b : a));
  r.video.params = {};
  r.take("preset", near.s, near.s);
  if (near.t) r.take("tune", near.t, near.t);
  const crf = /(?:^|\s)crf=([\d.]+)/.exec(text)?.[1];
  if (crf) r.bind("rate.crf", Number(crf));
  for (const [name, value] of near.far) r.take(name, value, `${name}=${value}`);
  const machine = text.split(" ").filter((w) => /^(threads|lookahead_threads|frame-threads|numa-pools|cpuid)=/.test(w));
  if (machine.length) r.drop(machine.join(" "), "ตัวเข้ารหัสคิดเองจากเครื่องหรือจากค่าอื่น ไม่ต้องตั้ง");
}

export function parseText(text, spec) {
  const r = reader(spec),
    plain = text.trim(),
    list = words(plain),
    first = list[0]
      ?.split(/[\\/]/)
      .pop()
      .replace(/\.exe$/i, "")
      .toLowerCase();
  if (/ \/ /.test(plain) && plain.includes("="))
    told(r, /(^| )cabac=/.test(plain) ? "x264" : "x265", plain.replaceAll(" / ", " "));
  else if (first === "ffmpeg" || list.some((w) => CODEC.test(w) || /^-(x26[45]|svtav1)-params$/.test(w)))
    ffmpeg(r, list);
  else if (PROGRAMS[first]) {
    r.encoder(PROGRAMS[first]);
    program(r, list.slice(1));
  } else if (list[0]?.startsWith("--")) program(r, list);
  else if (plain.includes("=")) for (const word of list) pairs(r, word);
  else if (plain) r.drop(plain.slice(0, 200), "อ่านไม่ออกว่าเป็นคำสั่งของตัวเข้ารหัส");
  return { spec: r.out, taken: r.taken, left: r.left, encoder: r.video.encoder };
}

/** ค่าที่ฝังในไฟล์หนึ่ง file คือ { encoder, version, text } คั่นด้วยเว้นวรรคแบบที่อยู่ในไฟล์ */
export function readEmbedded({ encoder, version, text }, spec) {
  const r = reader(spec);
  told(r, encoder, text);
  return { encoder, version, text: text.replaceAll(" ", " / "), spec: r.out, taken: r.taken, left: r.left };
}

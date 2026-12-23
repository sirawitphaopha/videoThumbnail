// อ่านข้อความที่ x264 กับ x265 ฝังในไฟล์ เป็นชื่อค่าที่ตั้งได้ (BUGS ข้อ 1075)
// ฝั่ง Rust อ่านข้อความเดียวกันจากไฟล์ของคนอื่นที่ vencode/ (venc_embedded) ชื่อที่ไม่ตรงกันใช้ตารางเดียวกันจาก NAMES

/** ชื่อที่ฝัง → ชื่อค่า เฉพาะที่ไม่ตรงกัน */
export const NAMES = {
  x264: {
    mixed_ref: "mixed-refs",
    me_range: "merange",
    chroma_me: "chroma-me",
    fast_pskip: "fast-pskip",
    sliced_threads: "sliced-threads",
    decimate: "dct-decimate",
    bluray_compat: "bluray-compat",
    constrained_intra: "constrained-intra",
    b_pyramid: "b-pyramid",
    b_adapt: "b-adapt",
    b_bias: "b-bias",
    open_gop: "open-gop",
    intra_refresh: "intra-refresh",
    rc_lookahead: "rc-lookahead",
    ip_ratio: "ipratio",
    pb_ratio: "pbratio",
    psy_rd: "psy-rd",
    nal_hrd: "nal-hrd",
    vbv_maxrate: "vbv-maxrate",
    vbv_bufsize: "vbv-bufsize",
    crf_max: "crf-max",
  },
  x265: {},
};
/** เลขที่ฝังไว้แทนชื่อ เรียงตามลำดับในซอร์สของตัวเข้ารหัส */
const WORDS = {
  x264: {
    "b-pyramid": ["none", "strict", "normal"],
    direct: ["none", "spatial", "temporal", "auto"],
    cqm: ["flat", "jvt"],
  },
  x265: { me: ["dia", "hex", "umh", "star", "sea", "full"] },
};
/** ตัวเข้ารหัสคิดให้จากค่าอื่นหรือจากเครื่อง เอามาตั้งซ้ำแล้วผิด */
const DERIVED = {
  x264: [
    "chroma_qp_offset",
    "keyint_min",
    "threads",
    "lookahead_threads",
    "interlaced",
    "rc",
    "crf",
    "qpmax",
    "slices",
  ],
  x265: [
    "min-keyint",
    "frame-threads",
    "interlace",
    "crf",
    "sar",
    "videoformat",
    "overscan",
    "chromaloc",
    "cll",
  ].concat([
    "analysis-save-reuse-level",
    "analysis-load-reuse-level",
    "min-luma",
    "max-luma",
    "display-window",
    "vbv-end",
    "vui-hrd-info",
    "level-idc",
    "high-tier",
    "input-res",
    "fps",
  ]),
};
const PARTITIONS = [
  [0x10, "p8x8"],
  [0x20, "p4x4"],
  [0x100, "b8x8"],
  [0x2, "i8x8"],
  [0x1, "i4x4"],
];
/** ค่าหนึ่งตัวที่ฝัง แตกเป็นหลายค่า */
const SPLIT = {
  x264: {
    deblock: (v) => ({ deblock: v.startsWith("0") ? "false" : v.slice(2) }),
    analyse: (v) => {
      const bits = Number(v.split(":")[1]);
      const on = PARTITIONS.filter(([bit]) => bits & bit).map(([, name]) => name);
      return { partitions: on.join(",") || "none" };
    },
    deadzone: (v) => ({ "deadzone-inter": v.split(",")[0], "deadzone-intra": v.split(",")[1] }),
    aq: (v) => ({ "aq-mode": v.split(":")[0], ...(v.includes(":") && { "aq-strength": v.split(":")[1] }) }),
  },
  x265: {
    "scenecut-bias": (v) => ({ "scenecut-bias": String(Number(v) * 100) }),
    // x265 ลืมเว้นวรรคหลังค่านี้ ค่าถัดไปติดมาด้วย
    "scenecut-aware-qp": (v) => ({ "scenecut-aware-qp": /^\d*/.exec(v)[0] }),
  },
};
const tidy = (v) =>
  v
    .split(":")
    .map((n) => (/^-?\d+\.\d+$/.test(n) ? String(Number(n)) : n))
    .join(":");

export function embedded(id, text) {
  const out = {};
  for (const word of text.split(" ")) {
    const [key, value] = word.includes("=")
      ? [word.slice(0, word.indexOf("=")), word.slice(word.indexOf("=") + 1)]
      : word.startsWith("no-")
        ? [word.slice(3), "0"]
        : [word, "1"];
    if (DERIVED[id].includes(key)) continue;
    const parts = SPLIT[id][key]?.(value) ?? { [NAMES[id][key] ?? key]: value };
    for (const [name, v] of Object.entries(parts)) out[name] = tidy(WORDS[id][name]?.[v] ?? v);
  }
  if (id === "x265" && out.deblock === "0") out.deblock = "false";
  return out;
}

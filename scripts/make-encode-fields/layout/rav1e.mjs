// ค่าของ rav1e อยู่แท็บไหน หัวข้อไหน (รายงานข้อ 15.1.1)
import { MATRIX, PRIMARIES, RANGE, TRANSFER } from "../colors.mjs";
import { GRAIN_TABLE, plain } from "../shape.mjs";

const tiles = { kind: "number", min: 0, step: 1, words: [{ value: "0", label: "อัตโนมัติ" }] };

export default {
  flag: { on: "true", off: "false" },
  /** ทุกช่องเลขเป็นจำนวนเต็ม พิมพ์จุดแล้วไม่รับและทำต่อโดยไม่มีค่านั้น */
  decimal: [],
  sections: [
    ["main", "ชุดค่าและมาตรฐาน", "speed tune level still-picture"],
    ["main", "คุณภาพ", "quantizer bitrate"],
    ["main", "เกรนสังเคราะห์", "photon-noise film-grain-table"],
    ["frame", "เฟรมหลัก", "keyint min-keyint no-scene-detection scd-speed switch-frame-interval"],
    ["frame", "มองล่วงหน้า", "rdo-lookahead-frames low-latency"],
    ["rate", "กระจายบิต", "min-quantizer reservoir-frame-delay"],
    ["rate", "หลายรอบ", "first-pass second-pass"],
    ["misc", "ป้ายสีและ HDR", "range primaries transfer matrix mastering-display content-light high-bitdepth"],
    ["misc", "เธรดและการแบ่งภาพ", "threads tiles tile-rows tile-cols slots"],
    [
      "misc",
      "โปรแกรมจัดการให้",
      "input output overwrite limit skip frame-rate time-scale reconstruction benchmark verbose quiet psnr metrics",
    ],
  ],
  bind: {
    quantizer: "rate.crf",
    bitrate: "rate.kbps",
    range: "color.range",
    primaries: "color.primaries",
    transfer: "color.transfer",
    matrix: "color.matrix",
  },
  program: {
    "mastering-display": "คัดลอกจากต้นฉบับให้เอง",
    "content-light": "คัดลอกจากต้นฉบับให้เอง",
  },
  parent: {
    "switch-frame-interval": ["low-latency", "false"],
    "reservoir-frame-delay": ["bitrate", "0"],
  },
  set: {
    "film-grain-table": GRAIN_TABLE,
    level: {
      kind: "choice",
      choices: plain("auto unconstrained 2.0 2.1 3.0 3.1 4.0 4.1 5.0 5.1 5.2 5.3 6.0 6.1 6.2 6.3"),
    },
    keyint: { kind: "number", min: 0, step: 1, unit: "เฟรม", words: [{ value: "0", label: "ไม่กำหนด" }] },
    "reservoir-frame-delay": { kind: "number", min: 12, step: 1, unit: "เฟรม" },
    threads: { ...tiles, words: [{ value: "0", label: "ทุกเธรด" }] },
    tiles,
    "tile-rows": tiles,
    "tile-cols": tiles,
    range: { kind: "choice", choices: RANGE },
    primaries: { kind: "choice", choices: PRIMARIES },
    transfer: { kind: "choice", choices: TRANSFER },
    matrix: { kind: "choice", choices: MATRIX },
  },
};

// ค่าของ aom อยู่แท็บไหน หัวข้อไหน (รายงานข้อ 15.1.1)
import { MATRIX, PRIMARIES, TRANSFER } from "../colors.mjs";
import { GRAIN_TABLE, choices, plain } from "../shape.mjs";

const PERCENT = { kind: "number", min: 0, step: 1, unit: "%" };
const FRAMES = { kind: "number", min: 0, step: 1, unit: "เฟรม" };
const SIZES = { kind: "choice", choices: plain("4 8 16 32 64 128") };
const onOff = { kind: "switch" };

export default {
  sections: [
    ["main", "ชุดค่าและมาตรฐาน", "cpu-used tune tune-content usage profile bit-depth monochrome"],
    ["main", "คุณภาพ", "cq-level target-bitrate passes lossless"],
    [
      "main",
      "เกรนสังเคราะห์",
      "denoise-noise-level denoise-block-size enable-dnl-denoising film-grain-table film-grain-test",
    ],
    ["frame", "เฟรมหลัก", "kf-max-dist kf-min-dist disable-kf enable-fwd-kf fwd-kf-dist enable-keyframe-filtering"],
    [
      "frame",
      "โครงเฟรมและมองล่วงหน้า",
      "lag-in-frames auto-alt-ref enable-overlay min-gf-interval max-gf-interval gf-min-pyr-height gf-max-pyr-height kf-max-pyr-height max-reference-frames reduced-reference-set",
    ],
    ["frame", "กรองข้ามเฟรม", "arnr-maxframes arnr-strength"],
    ["frame", "เฟรมสลับสตรีม", "sframe-dist sframe-mode"],
    ["frame", "กรองหลังเข้ารหัส", "enable-cdef enable-restoration loopfilter-control delta-lf-mode"],
    ["rate", "วิธีคุมบิตเรต", "end-usage min-q max-q force-max-q"],
    [
      "rate",
      "เพดานบิตเรตและบัฟเฟอร์",
      "undershoot-pct overshoot-pct buf-sz buf-initial-sz buf-optimal-sz bias-pct minsection-pct maxsection-pct max-intra-rate max-inter-rate gf-cbr-boost vbr-corpus-complexity-lap min-cr drop-frame",
    ],
    [
      "rate",
      "กระจายบิต",
      "aq-mode deltaq-mode deltaq-strength enable-tpl-model enable-chroma-deltaq enable-rate-guide-deltaq rate-distribution-info frame-boost quant-b-adapt disable-trellis-quant sb-qp-sweep use-fixed-qp-offsets fixed-qp-offsets",
    ],
    ["rate", "ตาราง quant", "enable-qm qm-min qm-max"],
    ["rate", "หลายรอบ", "pass fpf second-pass-log two-pass-input two-pass-output two-pass-width two-pass-height"],
    ["analysis", "ความคมและรายละเอียด", "sharpness enable-adaptive-sharpness dist-metric noise-sensitivity"],
    [
      "analysis",
      "ขนาดบล็อกและการแปลง",
      "sb-size min-partition-size max-partition-size enable-rect-partitions enable-ab-partitions enable-1to4-partitions enable-tx64 enable-rect-tx enable-flip-idtx enable-tx-size-search reduced-tx-type-set use-intra-dct-only use-inter-dct-only use-intra-default-tx-only",
    ],
    [
      "analysis",
      "ทำนายในเฟรม",
      "enable-intra-edge-filter enable-filter-intra enable-smooth-intra enable-paeth-intra enable-cfl-intra enable-directional-intra enable-diagonal-intra enable-angle-delta enable-palette enable-intrabc auto-intra-tools-off screen-detection-mode",
    ],
    [
      "analysis",
      "ทำนายข้ามเฟรม",
      "enable-dual-filter enable-order-hint enable-ref-frame-mvs enable-global-motion enable-warped-motion enable-obmc enable-dist-wtd-comp enable-masked-comp enable-onesided-comp enable-interintra-comp enable-smooth-interintra enable-diff-wtd-comp enable-interinter-wedge enable-interintra-wedge static-thresh",
    ],
    [
      "analysis",
      "เปลี่ยนขนาดระหว่างทาง",
      "superres-mode superres-denominator superres-kf-denominator superres-qthresh superres-kf-qthresh resize-mode resize-denominator resize-kf-denominator",
    ],
    [
      "misc",
      "ป้ายสีและ HDR",
      "color-primaries transfer-characteristics matrix-coefficients chroma-sample-position stereo-mode",
    ],
    [
      "misc",
      "มาตรฐานและโครงสตรีม",
      "timing-info target-seq-level-idx strict-level-conformance set-tier-mask annexb full-still-picture-hdr force-video-mode large-scale-tile validate-hbd-input use-16bit-internal",
    ],
    [
      "misc",
      "เธรดและการแบ่งภาพ",
      "threads row-mt fp-mt tile-columns tile-rows auto-tiles tile-width tile-height num-tile-groups mtu-size",
    ],
    [
      "misc",
      "การถอดและการอัปเดตตาราง",
      "frame-parallel error-resilient global-error-resilient enable-low-complexity-decode cdf-update-mode coeff-cost-upd-freq mode-cost-upd-freq mv-cost-upd-freq dv-cost-upd-freq",
    ],
    [
      "misc",
      "โปรแกรมจัดการให้",
      "good rt allintra output nv12 yv12 i420 i422 i444 codec limit skip cfg fps webm ivf obu input-bit-depth input-chroma-subsampling-x input-chroma-subsampling-y width height forced_max_frame_width forced_max_frame_height timebase debug quiet verbose psnr test-decode q-hist rate-hist disable-warnings disable-warning-prompt vmaf-model-path partition-info-path",
    ],
  ],
  bind: {
    "cq-level": "rate.crf",
    "target-bitrate": "rate.kbps",
    passes: "rate.passes",
    "buf-sz": "rate.bufKbps",
    "bit-depth": "bits",
    "color-primaries": "color.primaries",
    "transfer-characteristics": "color.transfer",
    "matrix-coefficients": "color.matrix",
  },
  // ตารางตัวเข้ารหัสไม่ให้เลือกด้วยเหตุเดียวกัน (codec_table.rs)
  no: { lossless: "ลองแล้วสี 4:4:4 กับ 10 บิตถอดกลับมาไม่ตรงต้นฉบับ ใช้ x265 หรือ FFV1 แทน" },
  // ลองค่า 1 แล้วล้มกลางทาง
  crash: ["sframe-mode"],
  /** ช่องเลขที่เหลือรับเฉพาะจำนวนเต็ม พิมพ์จุดแล้ว ffmpeg ไม่ยอมเริ่ม */
  decimal: ["bias-pct"],
  program: {
    monochrome: "โปรแกรมตั้งให้จากชนิดสีของภาพ",
    fpf: "โปรแกรมตั้งชื่อไฟล์จดของหลายรอบให้เอง",
    profile: "โปรแกรมตั้งให้จากบิตกับสี",
    "buf-initial-sz": "โปรแกรมคิดให้จากบัฟเฟอร์ที่ตั้ง",
    "end-usage": "โปรแกรมตั้งให้จากวิธีคุมคุณภาพในแท็บ Main",
    pass: "โปรแกรมสั่งทีละรอบให้เอง",
    good: "ใช้ช่อง usage แทน",
    rt: "ใช้ช่อง usage แทน",
    allintra: "ใช้ช่อง usage แทน",
    "full-still-picture-hdr": "ใช้ตอนทำภาพนิ่ง AVIF โปรแกรมตั้งให้เอง",
    "partition-info-path": "ใช้ตอนทดสอบตัวเข้ารหัสเท่านั้น",
  },
  parent: {
    "denoise-block-size": ["denoise-noise-level", "0"],
    "enable-dnl-denoising": ["denoise-noise-level", "0"],
    "arnr-maxframes": ["auto-alt-ref", "0"],
    "arnr-strength": ["auto-alt-ref", "0"],
    "enable-overlay": ["auto-alt-ref", "0"],
    "deltaq-strength": ["deltaq-mode", "0"],
    "delta-lf-mode": ["deltaq-mode", "0"],
    "qm-min": ["enable-qm", "0"],
    "qm-max": ["enable-qm", "0"],
    "enable-smooth-interintra": ["enable-interintra-comp", "0"],
    "enable-interintra-wedge": ["enable-interintra-comp", "0"],
    "enable-diff-wtd-comp": ["enable-masked-comp", "0"],
    "enable-interinter-wedge": ["enable-masked-comp", "0"],
    "enable-diagonal-intra": ["enable-directional-intra", "0"],
    "enable-angle-delta": ["enable-directional-intra", "0"],
  },
  set: {
    "film-grain-table": GRAIN_TABLE,
    "cpu-used": { kind: "number", min: 0, max: 8, step: 1 },
    tune: { kind: "choice", choices: plain("psnr ssim") },
    monochrome: { kind: "switch" },
    "denoise-block-size": { kind: "choice", choices: plain("8 16 32") },
    // ffmpeg รับเป็นสัดส่วนของ 1 ไม่ใช่ร้อยละแบบ aomenc
    "bias-pct": { kind: "number", min: 0, max: 1, step: 0.01, def: "0.5" },
    "max-gf-interval": { kind: "number", min: 4, step: 1, unit: "เฟรม", words: [{ value: "0", label: "อัตโนมัติ" }] },
    "kf-max-dist": FRAMES,
    "fwd-kf-dist": { kind: "number", min: -1, step: 1, unit: "เฟรม", words: [{ value: "-1", label: "ปิด" }] },
    "min-partition-size": SIZES,
    "max-partition-size": SIZES,
    "screen-detection-mode": { kind: "choice", choices: choices(["1", "2"]) },
    "max-intra-rate": PERCENT,
    "max-inter-rate": PERCENT,
    "deltaq-strength": PERCENT,
    "target-seq-level-idx": {
      kind: "number",
      min: 0,
      max: 31,
      step: 1,
      words: [{ value: "31", label: "ไม่จำกัด" }],
    },
    "tile-width": { kind: "text" },
    "tile-height": { kind: "text" },
    "global-error-resilient": onOff,
    "color-primaries": { kind: "choice", choices: PRIMARIES },
    "transfer-characteristics": { kind: "choice", choices: TRANSFER },
    "matrix-coefficients": { kind: "choice", choices: MATRIX },
    threads: { kind: "number", min: 0, step: 1, words: [{ value: "0", label: "ทุกเธรด" }] },
  },
};

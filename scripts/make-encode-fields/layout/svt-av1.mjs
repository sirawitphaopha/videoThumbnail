// ค่าของ SVT-AV1 อยู่แท็บไหน หัวข้อไหน (รายงานข้อ 15.1.1)
import { GRAIN_TABLE, plain } from "../shape.mjs";

const num = (min, max, rest = {}) => ({ kind: "number", min, max, step: 1, ...rest });
const said = (text) =>
  text.split("|").map((line) => {
    const at = line.indexOf(" ");
    return { value: line.slice(0, at), label: line };
  });

export default {
  sections: [
    ["main", "ชุดค่าและมาตรฐาน", "preset tune fast-decode profile tier level input-depth color-format"],
    ["main", "คุณภาพ", "crf tbr pass"],
    ["main", "เกรนสังเคราะห์", "film-grain film-grain-denoise adaptive-film-grain fgs-table"],
    ["frame", "เฟรมหลัก", "keyint irefresh-type scd force-key-frames enable-kf-tf"],
    [
      "frame",
      "โครงเฟรมและมองล่วงหน้า",
      "hierarchical-levels pred-struct lookahead enable-dg startup-mg-size enable-overlays rtc",
    ],
    ["frame", "กรองข้ามเฟรม", "enable-tf tf-strength"],
    ["frame", "เฟรมสลับสตรีม", "sframe-dist sframe-mode sframe-posi sframe-qp sframe-qp-offset"],
    ["frame", "กรองหลังเข้ารหัส", "enable-dlf enable-cdef enable-restoration"],
    ["rate", "วิธีคุมบิตเรต", "rc cqp qp max-qp min-qp"],
    [
      "rate",
      "เพดานบิตเรตและบัฟเฟอร์",
      "mbr mbr-overshoot-pct undershoot-pct overshoot-pct buf-sz buf-initial-sz buf-optimal-sz recode-loop minsection-pct maxsection-pct gop-constraint-rc",
    ],
    [
      "rate",
      "กระจายบิต",
      "enable-variance-boost variance-boost-strength variance-octile aq-mode luminance-qp-bias qp-scale-compress-strength startup-qp-offset",
    ],
    ["rate", "ตาราง quant", "enable-qm qm-min qm-max chroma-qm-min chroma-qm-max"],
    [
      "rate",
      "QP แยกชั้นและแยกสี",
      "use-fixed-qindex-offsets qindex-offsets chroma-qindex-offsets key-frame-qindex-offset key-frame-chroma-qindex-offset luma-y-dc-qindex-offset chroma-u-dc-qindex-offset chroma-u-ac-qindex-offset chroma-v-dc-qindex-offset chroma-v-ac-qindex-offset",
    ],
    ["rate", "หลายรอบและไฟล์ QP", "stats passes use-q-file qpfile roi-map-file"],
    ["analysis", "ความคมและรายละเอียด", "ac-bias sharpness max-tx-size hbd-mds lambda-scale-factors"],
    ["analysis", "เครื่องมือของ AV1", "enable-mfmv scm enable-intrabc"],
    [
      "analysis",
      "เปลี่ยนขนาดระหว่างทาง",
      "superres-mode superres-denom superres-kf-denom superres-qthres superres-kf-qthres resize-mode resize-denom resize-kf-denom frame-resz-events frame-resz-kf-denoms frame-resz-denoms",
    ],
    [
      "misc",
      "ป้ายสีและ HDR",
      "color-primaries transfer-characteristics matrix-coefficients color-range chroma-sample-position mastering-display content-light",
    ],
    ["misc", "เธรดและการแบ่งภาพ", "lp tile-rows tile-columns asm"],
    ["misc", "ป้ายข้อมูลภาพ", "forced-max-frame-width forced-max-frame-height avif"],
    [
      "misc",
      "โปรแกรมจัดการให้",
      "fps-num fps-denom skip nb -i -b -o -w -h -n errlog stat-file progress no-progress enable-stat-report inj inj-frm-rt svtav1-params",
    ],
  ],
  bind: {
    crf: "rate.crf",
    tbr: "rate.kbps",
    pass: "rate.passes",
    mbr: "rate.maxKbps",
    "input-depth": "bits",
    "color-primaries": "color.primaries",
    "transfer-characteristics": "color.transfer",
    "matrix-coefficients": "color.matrix",
    "color-range": "color.range",
  },
  program: {
    "color-format": "ตัวเข้ารหัสนี้ทำได้แบบเดียวคือ 4:2:0",
    profile: "สี 4:2:0 ใช้ได้แบบเดียวคือ Main",
    "use-q-file": "ใช้คู่กับ qpfile ซึ่งส่งผ่าน ffmpeg ไม่ได้",
    rc: "โปรแกรมตั้งให้จากวิธีคุมคุณภาพในแท็บ Main",
    avif: "ใช้ตอนทำภาพนิ่ง AVIF โปรแกรมตั้งให้เอง",
    stats: "โปรแกรมตั้งชื่อไฟล์จดของหลายรอบให้เอง",
  },
  same: { passes: "pass" },
  /** ที่ตัวเข้ารหัสรับทศนิยมจริง นอกนั้นไม่รับและทำต่อโดยไม่มีค่านั้น */
  decimal: ["crf", "cqp", "ac-bias"],
  parent: {
    "film-grain-denoise": ["film-grain", "0"],
    "adaptive-film-grain": ["film-grain", "0"],
    "tf-strength": ["enable-tf", "0"],
    "enable-kf-tf": ["enable-tf", "0"],
    "variance-boost-strength": ["enable-variance-boost", "0"],
    "variance-octile": ["enable-variance-boost", "0"],
    "qm-min": ["enable-qm", "0"],
    "qm-max": ["enable-qm", "0"],
    "chroma-qm-min": ["enable-qm", "0"],
    "chroma-qm-max": ["enable-qm", "0"],
    "qindex-offsets": ["use-fixed-qindex-offsets", "0"],
    "chroma-qindex-offsets": ["use-fixed-qindex-offsets", "0"],
    "key-frame-qindex-offset": ["use-fixed-qindex-offsets", "0"],
    "key-frame-chroma-qindex-offset": ["use-fixed-qindex-offsets", "0"],
    "sframe-mode": ["sframe-dist", "0"],
    "superres-denom": ["superres-mode", "0"],
    "superres-kf-denom": ["superres-mode", "0"],
    "superres-qthres": ["superres-mode", "0"],
    "superres-kf-qthres": ["superres-mode", "0"],
    "resize-denom": ["resize-mode", "0"],
    "resize-kf-denom": ["resize-mode", "0"],
    "frame-resz-events": ["resize-mode", "0"],
    "frame-resz-kf-denoms": ["resize-mode", "0"],
    "frame-resz-denoms": ["resize-mode", "0"],
    "mbr-overshoot-pct": ["mbr", "0"],
  },
  set: {
    "fgs-table": GRAIN_TABLE,
    preset: num(0, 13),
    tune: { kind: "choice", choices: said("0 ตาเห็น|1 PSNR|2 SSIM|4 MS-SSIM|5 VMAF") },
    "fast-decode": num(0, 2),
    // กับภาพ 10 บิต 2 ล้มทั้งโปรแกรมทุกความเร็ว 1 ล้มตั้งแต่ความเร็ว 5 ขึ้นไป ลองครบ 0 ถึง 13 แล้ว
    "hbd-mds": num(-1, 1, {
      words: [{ value: "-1", label: "ตามความเร็ว" }],
      limit: { value: "1", name: "preset", max: 4 },
      tip: "1 แม่นขึ้น ช้าลง ใช้กับไฟล์เข้า 10 บิต และใช้ได้เฉพาะความเร็ว 0 ถึง 4 เร็วกว่านั้นตัวเข้ารหัสล้มกลางทาง",
    }),
    tier: { kind: "choice", choices: said("0 Main|1 High") },
    level: {
      kind: "choice",
      // ตัวเข้ารหัสรับเป็นเลขล้วน 5.1 ต้องส่งว่า 51
      choices: [
        { value: "0", label: "อัตโนมัติ" },
        ..."2.0 2.1 3.0 3.1 4.0 4.1 5.0 5.1 5.2 5.3 6.0 6.1 6.2 6.3"
          .split(" ")
          .map((label) => ({ value: label.replace(".", ""), label })),
      ],
    },
    keyint: {
      kind: "number",
      min: -2,
      step: 1,
      unit: "เฟรม",
      words: [
        { value: "-2", label: "ราว 5 วินาที" },
        { value: "-1", label: "มีเฟรมหลักเฟรมเดียว" },
      ],
    },
    lookahead: num(0, 120, { unit: "เฟรม" }),
    "irefresh-type": { kind: "choice", choices: said("1 GOP เปิด|2 GOP ปิด") },
    "pred-struct": { kind: "choice", choices: said("1 หน่วงต่ำ|2 ปกติ") },
    "startup-mg-size": { kind: "choice", choices: said("0 เท่าปกติ|2 สองชั้น|3 สามชั้น|4 สี่ชั้น") },
    scm: { kind: "choice", choices: said("0 ปิด|1 เปิด|2 ตรวจเอง|3 ตรวจเองแบบละเอียด") },
    "max-tx-size": { kind: "choice", choices: plain("32 64") },
    "lambda-scale-factors": { kind: "text" },
    "qindex-offsets": { kind: "text" },
    "chroma-qindex-offsets": { kind: "text" },
    "sframe-posi": { kind: "text" },
    "force-key-frames": { kind: "times" },
    "frame-resz-events": { kind: "text" },
    "frame-resz-kf-denoms": { kind: "text" },
    "frame-resz-denoms": { kind: "text" },
    "mastering-display": { kind: "text" },
    "content-light": { kind: "text" },
    asm: { kind: "text" },
    "color-primaries": { kind: "text" },
    "transfer-characteristics": { kind: "text" },
  },
};

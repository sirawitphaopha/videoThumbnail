// ชื่อ data-* กับช่องทุกช่องของหน้าต่างปรับภาพ ที่เดียว (BUGS ข้อ 1074 · ข้อตกลง 1.3 หัวข้อ 1) · หน้าจอเปลี่ยนชื่อ แก้ที่ไฟล์นี้ไฟล์เดียว
const at = (name) => (value) => (value === undefined ? `[data-${name}]` : `[data-${name}="${value}"]`);

/** ในหน้า encode */
export const ENC = {
  open: "[data-enc-picture]",
  found: at("enc-found"),
  fix: at("enc-fix"),
  /** เลิกใช้ค่าที่เพิ่งกดใช้ */
  unfix: at("enc-unfix"),
  looking: "[data-enc-looking]",
  /** ป้ายเล็กในแถวว่าเจออะไรที่ยังไม่ได้ใช้ */
  hint: at("enc-hint"),
  used: "[data-enc-pics]",
};
/** ทั้งหน้าต่าง · data-encpic ครอบแค่เนื้อใน หัวกับปุ่มล่างอยู่นอกกล่องนั้น วัดแค่ข้างในแล้วพลาดสองส่วนนี้ */
export const WIN = ".dlg:has([data-encpic])";
export const PIC = {
  apply: "[data-pic-apply]",
  cancel: "[data-pic-cancel]",
  reset: "[data-pic-reset]",
  tab: at("pic-tab"),
  off: "[data-pic-off]",
  use: at("pic-use"),
  unsure: "[data-pic-unsure]",
  /** หาขอบกับภาพสลับเส้นตอนนี้ ระหว่างหาเป็นปุ่มหยุด */
  look: "[data-pic-look]",
  movie: "[data-pic-movie]",
  why: at("pic-why"),
  field: at("pic-f"),
  stage: "[data-pic-stage]",
  before: "[data-pic-before]",
  after: "[data-pic-after]",
  split: "[data-pic-split]",
  busy: "[data-pic-busy]",
  error: "[data-pic-error]",
  subs: "[data-pic-subs]",
  line: at("pic-line"),
  loupe: "[data-pic-loupe]",
  time: "[data-pic-time]",
  jump: at("pic-jump"),
  frame: "[data-pic-frame]",
  step: at("pic-step"),
  zoom: at("pic-zoom"),
  full: "[data-pic-full]",
  /** เอาไฟล์ที่เลือกออก · ปัดเลขคี่เป็นเลขคู่ */
  clear: at("pic-clear"),
  even: at("pic-even"),
};
/** หมวดเรียงตามข้อตกลงหัวข้อ 3 */
export const TABS = {
  crop: "ตัดขอบ",
  size: "ขนาดและสัดส่วน",
  scan: "ภาพสลับเส้น",
  fps: "เฟรมเรต",
  clean: "ทำความสะอาด",
  sharp: "คม",
  color: "สี",
  text: "ซับและข้อความ",
};
export const SIDES = { top: "บน", bottom: "ล่าง", left: "ซ้าย", right: "ขวา" };

const pick = (path, name, values, more) => ({ path, name, type: "pick", values, ...more });
const flag = (path, name, more) => ({ path, name, type: "flag", ...more });
/** min กับ max คือค่าที่ Rust รับ · try คือค่าที่พิมพ์ลอง */
const num = (path, name, min, max, tries, more) => ({ path, name, type: "num", min, max, try: tries, ...more });
const file = (path, name, picked, more) => ({ path, name, type: "file", picked, ...more });
const text = (path, name, typed, more) => ({ path, name, type: "text", typed, ...more });
const rgb = (key, name) =>
  ["แดง", "เขียว", "น้ำเงิน"].map((c, i) => num(`color.${key}.${i}`, `${name} ${c}`, -100, 100, 20 + i * 5));
const CORNERS = ["tl", "tr", "bl", "br", "center"];

/**
 * ทุกช่องในข้อตกลง ช่องไหนไม่มีบนจอนับเป็นตก
 * need ค่าที่ต้องตั้งก่อนช่องนี้ถึงใช้ได้ · quiet ภาพเฟรมเดียวไม่เปลี่ยน ไม่บังคับว่าต้องขอภาพใหม่ · seen ค่าว่างที่นับเป็นค่าเดียวกัน
 */
export const FIELDS = [
  pick("short", "ด้านสั้น", null, { least: 5 }),
  flag("enlarge", "ขยายได้"),
  pick("scaler", "วิธีย่อ", ["lanczos", "bicubic", "spline", "bilinear", "area"], { need: { short: 720 } }),
  pick("aspect", "สัดส่วน", null, { least: 4, has: ["", "9:16", "4:5", "1:1"] }),
  pick("aspectFit", "วิธีทำให้ได้สัดส่วน", ["crop", "pad", "blur"], { need: { aspect: "9:16" }, seen: { "": "crop" } }),
  num("aspectX", "เลือกส่วนของภาพ", 0, 1, null, { need: { aspect: "9:16", aspectFit: "crop" } }),
  pick("rotate", "หมุน", [0, 90, 180, 270]),
  pick("flip", "กลับด้าน", ["", "h", "v"]),
  ...Object.entries(SIDES).map(([side, name], i) => num(`pad.${side}`, `เติมขอบ${name}`, 0, 4320, 20 + i * 10)),
  pick("scan", "ภาพสลับเส้น", ["", "deint", "ivtc", "ivtcAnime"]),
  pick("deint", "ตัวแก้สลับเส้น", ["bwdif", "yadif", "nnedi"], { need: { scan: "deint" }, mayBeOff: ["nnedi"] }),
  flag("double", "เฟรมเรตสองเท่า", { need: { scan: "deint" } }),
  flag("onlyMarked", "แก้เฉพาะเฟรมที่เป็น", { need: { scan: "deint" } }),
  pick("fps.mode", "เฟรมเรต", ["", "cfr", "cap", "smooth"], { quiet: true }),
  { path: "fps.value", name: "เลขเฟรมเรต", type: "fps", need: { "fps.mode": "cfr" }, quiet: true },
  pick("noise.kind", "ลดนอยส์", ["", "hqdn3d", "nlmeans", "bm3d"]),
  num("noise.level", "แรงลดนอยส์", 1, 5, 4, { need: { "noise.kind": "hqdn3d" } }),
  num("deblock", "แก้ภาพเป็นบล็อก", 0, 5, 3),
  num("deband", "แก้สีเป็นขั้น", 0, 5, 3),
  num("chroma", "เกลี่ยเฉพาะสี", 0, 5, 2),
  flag("dedup", "ลบเฟรมซ้ำ", { quiet: true }),
  flag("deflicker", "แก้ภาพวูบวาบ"),
  flag("deshake", "กันภาพสั่น"),
  pick("sharpen.kind", "เพิ่มความคม", ["", "unsharp", "cas"]),
  num("sharpen.level", "แรงเพิ่มความคม", 1, 5, 4, { need: { "sharpen.kind": "unsharp" } }),
  num("color.brightness", "ความสว่าง", -100, 100, 25),
  num("color.contrast", "คอนทราสต์", -100, 100, -20),
  num("color.saturation", "ความสด", -100, 100, 30),
  num("color.gamma", "แกมมา", -100, 100, 15),
  num("color.temperature", "อุณหภูมิสี", -100, 100, -35),
  ...rgb("shadows", "เงา"),
  ...rgb("mids", "กลาง"),
  ...rgb("highs", "สว่าง"),
  flag("color.gray", "ขาวดำ"),
  file("lut", "ไฟล์ LUT", "D:\\สี\\หนังเก่า.cube"),
  num("fadeIn", "เข้าจากจอดำ", 0, 60, 2, { quiet: true }),
  num("fadeOut", "ออกเป็นจอดำ", 0, 60, 3, { quiet: true }),
  file("logo.path", "ไฟล์โลโก้", "D:\\โลโก้\\ห้องสมุด.png"),
  pick("logo.corner", "มุมของโลโก้", CORNERS, { need: { "logo.path": "D:\\โลโก้\\ห้องสมุด.png" } }),
  num("logo.size", "ขนาดโลโก้", 1, 100, 18, { need: { "logo.path": "D:\\โลโก้\\ห้องสมุด.png" } }),
  num("logo.alpha", "ความทึบของโลโก้", 0, 1, null, { need: { "logo.path": "D:\\โลโก้\\ห้องสมุด.png" } }),
  text("text.value", "ข้อความบนภาพ", "ตัวอย่างห้ามเผยแพร่"),
  pick("text.corner", "มุมของข้อความ", CORNERS, { need: { "text.value": "ตัวอย่าง" } }),
  num("text.size", "ขนาดข้อความ", 1, 100, 9, { need: { "text.value": "ตัวอย่าง" } }),
  flag("text.timecode", "รหัสเวลา", { need: { "text.value": "ตัวอย่าง" } }),
];

const OWN = /^(crop|burn)(\.|$)/,
  SHAPE = ["short", "aspect", "aspectFit"];
/** ชื่อช่องบนจอเป็นที่อยู่ในงานที่ส่งไป Rust */
export const jobPath = (path) =>
  OWN.test(path) ? path : `spec.picture.${SHAPE.includes(path) ? "" : "filters."}${path}`;
export const dig = (o, path) => path.split(".").reduce((x, k) => x?.[k], o);

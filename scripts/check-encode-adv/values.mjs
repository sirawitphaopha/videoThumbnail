// เลือกค่าที่จะตั้งในแต่ละช่อง กับที่ที่ค่านั้นต้องไปโผล่ในงาน (BUGS ข้อ 1075) · คิดจากข้อมูลช่องกับตารางตัวเข้ารหัสตรง ๆ ไม่ใช้โค้ดของหน้าจอ
import { FIELDS, codecOf } from "../check-encode/adv-data.mjs";

export const fieldsIn = (id, tab) => FIELDS[id].fields.filter((f) => f.tab === tab);
export const editable = (f) => f.use === "yes";

/** ค่าที่ทำให้ช่องลูกไม่มีผล เลี่ยงไว้ ไม่งั้นแก้ช่องแม่แล้วช่องอื่นในชุดเดียวกันจางตาม */
const kills = (id, name) =>
  new Set(FIELDS[id].fields.filter((f) => f.parent?.name === name).flatMap((f) => f.parent.off));

const COLORS = { primaries: "bt2020", transfer: "smpte2084", matrix: "bt2020nc", range: "pc" };
/** ช่องที่คุมค่ากลางของงาน ค่ากับชื่อบนตัวเลือกมาจากตารางตัวเข้ารหัส */
function boundValue(bind, now, codec) {
  const [group, part] = bind.split("."),
    other = (list) => list.map(String).find((v) => v !== String(now));
  if (group === "color") return { value: COLORS[part], label: COLORS[part] };
  if (bind === "rate.crf") {
    const mid = Math.round((codec.crf.min + codec.crf.max) / 2);
    return { value: String(mid === Number(now) ? mid + 1 : mid) };
  }
  if (bind === "rate.passes") return { value: "1", label: "1 รอบ" };
  if (bind === "bits") return { value: other(codec.bits), label: `${other(codec.bits)} บิต` };
  if (bind === "chroma") return { value: other(codec.chroma), label: other(codec.chroma)?.split("").join(":") };
  if (bind === "rate.lossless") return { value: "1" };
  return { value: { "rate.kbps": "4321", "rate.maxKbps": "9000", "rate.bufKbps": "9500" }[bind] };
}

/** ค่าที่ถูกต้องและต่างจากที่ใช้อยู่ · ไม่มีให้เลือกคืน value ว่าง */
export function otherValue(id, f, now) {
  if (f.bind) return boundValue(f.bind, now, codecOf(id));
  const bad = kills(id, f.name),
    fits = (v) => v !== now && !bad.has(v) && Number(v) !== Number(now === "" ? NaN : now);
  switch (f.kind) {
    case "switch":
      return { value: [f.on ?? "1", f.off ?? "0"].find((v) => v !== now) };
    case "choice": {
      const pick =
        f.choices.find((c) => c.value !== now && !bad.has(c.value)) ?? f.choices.find((c) => c.value !== now);
      return pick;
    }
    case "number": {
      const { min, max, step = 1 } = f,
        low = min ?? 0,
        tidy = (n) => String(Number(n.toFixed(4)));
      return {
        value: [low + step * 3, max ?? low + step * 5, low, low + step]
          .map(tidy)
          .find((v) => fits(v) && !(Number(v) > max)),
      };
    }
    case "parts":
      return { value: ["max", "min"].map((k) => f.parts.map((p) => p[k]).join(f.join)).find((v) => v !== now) };
    case "matrix":
      return { value: Array(f.size).fill(16).join(",") };
    case "file":
      return { value: "D:\\เทส encode\\ค่า ของฉัน.txt" };
    default:
      return { value: "1" };
  }
}

/** ค่าของช่องในงานที่หน้าจอส่ง ว่างคือไม่ได้ตั้ง */
export function inJob({ spec }, f) {
  const { video } = spec;
  if (!f.bind) return video.params[f.name] ?? "";
  if (f.bind === "rate.lossless") return video.rate.mode === "lossless" ? "1" : "0";
  const value = f.bind.split(".").reduce((at, key) => at[key], video);
  return value ? String(value) : "";
}
const COMMON = { "rate.crf": "crf", "rate.kbps": "bitrate", "rate.passes": "passes", bits: "bits", chroma: "chroma" };
/** ชื่อชิ้นในคำสั่งของช่องนี้ */
export const chipOf = (f) => COMMON[f.bind] ?? f.name;
/** ช่องที่คุมค่ากลาง หน้าจอทำเป็นตัวเลือกจากตารางตัวเข้ารหัส ไม่ว่าข้อมูลเขียนเป็นเลขหรือข้อความ */
export const kindOf = (f) =>
  /^(rate\.passes|bits|chroma|color\..+)$/.test(f.bind ?? "") ? "choice" : f.many ? "many" : f.kind;
/** ช่องที่ใส่เลขแล้วเปลี่ยนวิธีคุมคุณภาพ ตั้งพร้อมกันไม่ได้ */
export const steers = (f) => (f.bind ?? "").startsWith("rate.");

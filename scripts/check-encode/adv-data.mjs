// ข้อมูลช่องกับทางส่งของค่าละเอียด อ่านไฟล์เดียวกับที่ Rust กับหน้าจอใช้ (BUGS ข้อ 1075) · Rust จำลองและตัวตรวจหน้าตั้งค่าละเอียดใช้ร่วมกัน
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeTable } from "./table.mjs";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "../../src/lib/encode/data");
const read = (path) => JSON.parse(readFileSync(join(DATA, path), "utf8"));
const folder = (name) =>
  Object.fromEntries(readdirSync(join(DATA, name)).map((f) => [f.replace(".json", ""), read(`${name}/${f}`)]));

export const TABLE = encodeTable();
export const FIELDS = folder("fields");
export const DEVICES = read("devices.json");
const PARAMS = folder("params");

export const codecOf = (id) => TABLE.codecs.find((c) => c.id === id);
/** ช่องของตัวเข้ารหัสหนึ่ง หาด้วยชื่อ · ตัวที่ไม่มีค่าละเอียดได้รายการว่าง */
const NAMED = Object.fromEntries(
  Object.entries(FIELDS).map(([id, d]) => [id, new Map(d.fields.map((f) => [f.name, f]))]),
);
export const fieldsOf = (id) => NAMED[id] ?? new Map();

/** ค่าหนึ่งส่งทางไหน ตรงกับ route() ใน vencode/params.rs · joined ช่องรวม option ตัวเลือกของ ffmpeg fixed ค่าตายตัวใส่เมื่อเปิด */
/** คำของค่า ISO เป็นชื่อไฟล์ตารางเกรนในโฟลเดอร์ทำงาน (vencode/grain.rs · BUGS ข้อ 1159) */
export const sent = (value) => value.replace(/^iso:(\d+)$/, "partial-grain-iso$1.tbl");
export function routeOf(codec, name) {
  if (!codec.paramsFlag) return { option: name === "profile" ? "-profile:v" : `-${name}` };
  if (name === codec.speedParam) return { option: `-${name}` };
  if (codec.id === "x264" && name === "level") return { option: "-level:v" };
  const item = PARAMS[codec.id]?.items.find((i) => i.name === name && !i.sub);
  if (item?.ffmpeg === "ok") return { joined: item.ffmpegKey ?? name };
  if (item?.ffmpeg !== "own") return {};
  const [option, fixed] = item.ffmpegNote.split(" ");
  return { option, fixed };
}

// ค่าทุกตัวของตัวเข้ารหัส เลือกเฉพาะช่องที่หน้าจอ กล่อง ⓘ คู่มือ และตัวสร้างคำสั่งใช้ (BUGS ข้อ 1068)
import { screenText, source } from "./source.mjs";

const HEAD = ["encoder", "codec", "ffmpegEncoder", "ffmpegParams", "checked", "tools"];
const FIELDS = [
  "name",
  "sub",
  "group",
  "tools",
  "default",
  "range",
  "what",
  "tip",
  "ffmpeg",
  "ffmpegKey",
  "ffmpegNote",
  "subs",
];

const pick = (from, keys) => Object.fromEntries(keys.filter((k) => from[k] !== undefined).map((k) => [k, from[k]]));
const clean = (value) =>
  typeof value === "string"
    ? screenText(value)
    : Array.isArray(value)
      ? value.map((v) => (v?.name ? tidy(v) : v))
      : value;
const tidy = (item) => Object.fromEntries(Object.entries(item).map(([k, v]) => [k, clean(v)]));

export function params(name) {
  const data = source(name);
  return { ...pick(data, HEAD), items: data.items.map((i) => tidy(pick(i, FIELDS))) };
}

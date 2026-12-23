/* ตัวกรองภาพที่ปิดทุกตัว ตรงกับ PictureFilters::default ฝั่ง Rust ทุกช่อง (BUGS ข้อ 1074 · ข้อตกลง 1.3 หัวข้อ 1) */
import type { Edges, PictureFilters, PictureSpec } from "../api";

export const NO_EDGES: Edges = { top: 0, bottom: 0, left: 0, right: 0 };
export const FILTERS_OFF: PictureFilters = {
  scan: "",
  deint: "bwdif",
  double: false,
  onlyMarked: false,
  fps: { mode: "", value: "" },
  scaler: "lanczos",
  enlarge: false,
  noise: { kind: "", level: 2 },
  deband: 0,
  deblock: 0,
  sharpen: { kind: "", level: 2 },
  chroma: 0,
  color: {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    gamma: 0,
    temperature: 0,
    shadows: [0, 0, 0],
    mids: [0, 0, 0],
    highs: [0, 0, 0],
    gray: false,
  },
  lut: "",
  rotate: 0,
  flip: "",
  pad: NO_EDGES,
  fadeIn: 0,
  fadeOut: 0,
  dedup: false,
  deflicker: false,
  deshake: false,
  logo: null,
  text: null,
  aspectX: 0.5,
};
/** ชุดที่บันทึกไว้ก่อนชั้น 1.3 ไม่มีช่องตัวกรอง นับว่าปิดทุกตัว */
export const filtersOf = (p: PictureSpec): PictureFilters => ({ ...FILTERS_OFF, ...p.filters });

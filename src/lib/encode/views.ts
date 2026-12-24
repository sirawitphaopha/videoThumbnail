/* ป้ายหนังสามมิติกับวิดีโอ 360 องศา (แผน encode ชั้น 5.3) · ชื่อค่าเดียวกับ src-tauri/src/vencode/view.rs */
export type ViewSet = "" | "none" | "sbs" | "sbsr" | "tab" | "tabr" | "360" | "360sbs" | "360tab";
/** ของต้นฉบับ ว่างคือไม่มีป้าย other คือแบบที่โปรแกรมไม่รู้จัก เก็บตามเดิมได้อย่างเดียว */
export type ViewSeen = Exclude<ViewSet, "none"> | "other";

const NAME: Record<Exclude<ViewSet, "">, string> = {
  none: "ไม่มีป้าย",
  sbs: "สามมิติ ซ้ายขวา",
  sbsr: "สามมิติ ซ้ายขวา ตาขวาก่อน",
  tab: "สามมิติ บนล่าง",
  tabr: "สามมิติ บนล่าง ตาขวาก่อน",
  "360": "360 องศา",
  "360sbs": "360 องศา สามมิติ ซ้ายขวา",
  "360tab": "360 องศา สามมิติ บนล่าง",
};
export const VIEWS = Object.keys(NAME) as Exclude<ViewSet, "">[];
export const viewName = (v: ViewSeen | ViewSet): string => (v === "" ? NAME.none : v === "other" ? "แบบอื่น" : NAME[v]);

/** MP4 กับ MOV จดแบบตาขวาก่อนไม่ได้ กล่องอื่นนอกจาก MKV ไม่มีที่จดเลย · null คือใช้ได้ */
export function viewOff(v: ViewSet, container: string): string | null {
  if (v === "" || v === "none" || container === "mkv") return null;
  if (container !== "mp4" && container !== "mov") return "กล่องไฟล์นี้ไม่มีที่จดป้าย ใช้ MKV หรือ MP4";
  return v.endsWith("r") ? "จดแบบตาขวาก่อนได้เฉพาะ MKV" : null;
}

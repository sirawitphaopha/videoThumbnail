/* กิ่งที่เปิดอยู่เป็นข้อความ Markdown ไว้วางในเอกสารหรือแชท (BUGS ข้อ 1181) คำอธิบายเรียงตรงกันหลังเครื่องหมาย # */
import { fmt } from "../lineCalc";
import type { Row } from "./treeCalc";
import { dayText } from "./treeData";

/** คำอธิบายเริ่มห่างไม่เกินคอลัมน์นี้ ชื่อที่ยาวกว่าดันของตัวเองออกไป */
const MAX_COL = 56;

export function treeText(rows: Row[]): string {
  const names = rows.map((r) => {
    const branch = r.depth ? r.rails.map((on) => (on ? "│   " : "    ")).join("") + (r.last ? "└── " : "├── ") : "";
    return branch + r.node.name + (r.node.kids ? "/" : "");
  });
  const col = Math.min(MAX_COL, Math.max(...names.map((n) => n.length)));
  const lines = rows.map(({ node }, i) => {
    const size = node.kids
      ? `${fmt(node.files)} ไฟล์ ${fmt(node.lines)} บรรทัด`
      : `${node.lines ? `${fmt(node.lines)} บรรทัด ` : ""}${dayText(node.first)}`;
    return `${names[i].padEnd(col)}  # ${node.desc ? `${node.desc} (${size})` : size}`;
  });
  return ["```text", ...lines, "```"].join("\n");
}

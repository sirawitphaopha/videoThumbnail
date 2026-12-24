/* ป้ายในแถวคิวว่า Dolby Vision กับ HDR10+ ของเรื่องนี้จะไปกับไฟล์ใหม่ไหม เห็นก่อนกดเริ่ม (แผน encode ชั้น 5.2) */
import type { EncodeItem } from "../../../lib/api";
import { hasDynamic, hintText, lineText, useDynamicRows } from "../../../lib/encode/dynamic";
import { fateMark } from "./dynamicMarks";

export default function DynamicHint({ it }: { it: EncodeItem }) {
  const rows = useDynamicRows(it.id);
  if (!rows || !hasDynamic(it)) return null;
  return rows.map((row) => (
    <span
      key={row.kind}
      className={"enc-hint" + (row.fate === "drop" ? " bad" : "")}
      title={lineText(row)}
      data-enc-hint={row.kind}
      data-enc-dv={row.kind === "dv" ? row.fate : undefined}
      data-enc-plus={row.kind === "plus" ? row.fate : undefined}
    >
      {fateMark(row.fate)}
      {hintText(row)}
    </span>
  ));
}

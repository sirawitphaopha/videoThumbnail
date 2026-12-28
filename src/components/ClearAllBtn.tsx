/* ปุ่มล้างทั้งหมดของทั้งโปรแกรม ไอคอนถังขยะ IbTrash กับคำว่า ล้างทั้งหมด อยู่ที่นี่ที่เดียว (BUGS ข้อ 224)
   พี่กันถาม "เธอทำไฟล์ส่วนกลางของปุ่มล้างได้ไหม จะได้รู้ว่าใช้ icon อะไร"
   สองแบบ big ปุ่มแบบ btn ความสูงตามที่หน้ากำหนด (พี่กันว่า "ความสูงไม่จำเป็นต้องเท่ากัน เเค่มันปรับตามที่อยู่") · text ปุ่มตัวหนังสือเล็กในหัวข้อ เช่น แผงกรองบรรทัดโค้ด
   ห้ามเขียนปุ่มล้างทั้งหมดเองในหน้า ตัวตรวจ check-clear-central.mjs ฟ้อง */
import type { ButtonHTMLAttributes } from "react";
import { IbTick, IbTrash } from "./icons";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children"> & {
  /** big ปุ่มแบบ btn (ค่าตั้งต้น) ความสูงให้หน้าที่ใช้กำหนดผ่าน style ให้เข้ากับปุ่มข้าง ๆ (BUGS ข้อ 224.1) · text ปุ่มตัวหนังสือเล็ก */
  kind?: "big" | "text";
  /** มีงานทำอยู่ ปุ่มเป็นสีรอ ชี้แล้วบอกเหตุผล busyWhy · การกดยังส่งต่อให้หน้าตัดสินเองเหมือนปุ่มเดิม */
  busy?: boolean;
  busyWhy?: string;
  /** คำบนปุ่ม ค่าตั้งต้น ล้างทั้งหมด */
  label?: string;
};

/** ปุ่มเลือกทั้งหมดแบบตัวหนังสือ ไอคอนติ๊ก IbTick คู่กับปุ่มล้างทั้งหมด (BUGS ข้อ 230) */
export function SelectAllBtn({
  label = "เลือกทั้งหมด",
  className,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children"> & { label?: string }) {
  return (
    <button type="button" className={"clear-text" + (className ? " " + className : "")} {...rest}>
      <IbTick size={13} />
      {label}
    </button>
  );
}

export default function ClearAllBtn({
  kind = "big",
  busy,
  busyWhy,
  label = "ล้างทั้งหมด",
  className,
  style,
  title,
  onClick,
  ...rest
}: Props) {
  if (kind === "text") {
    return (
      <button
        type="button"
        className={"clear-text" + (className ? " " + className : "")}
        style={style}
        title={title}
        onClick={onClick}
        {...rest}
      >
        <IbTrash size={13} />
        {label}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={"btn " + (busy ? "btn-wait" : "btn-ghost") + (className ? " " + className : "")}
      style={style}
      aria-disabled={busy || undefined}
      title={busy ? busyWhy : title}
      onClick={onClick}
      {...rest}
    >
      <IbTrash size={15} />
      {label}
    </button>
  );
}

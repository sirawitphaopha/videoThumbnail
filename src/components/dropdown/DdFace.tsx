/* ข้อความบนปุ่มดรอปดาวน์ กันความกว้างไม่ให้ปุ่มหดขยาย · แยกจาก Dropdown.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { IcChevronDown } from "../icons";
import type { DdProps } from "./types";

export default function DdFace<T extends string>({ p, text, shown }: { p: DdProps<T>; text: string; shown: string[] }) {
  return (
    <>
      {p.icon}
      {p.cap ? (
        <span className="dd-t">{text}</span>
      ) : p.stretch ? (
        // ตัดที่ขอบปุ่มที่เดียว ตัวหนังสือห้ามตัดเอง ไม่งั้นหัว ไ ใ โ ที่ยื่นซ้ายโดนเฉือน (สกิล form-input ⑧ · พี่กันทัก 11 พ.ย. 2569 "หัว ไ ขาด")
        // ตัดแนวนอนที่ขอบช่องข้อความ (clip ไม่บังคับแนวตั้ง หัวสระบนล่างยังไม่โดนเฉือน) เว้นซ้าย 2 จุดแล้วดึงกลับให้หัว ไ ใ โ ไม่โดนตัด
        // เดิมข้อความยาวล้นไปใต้ลูกศร ปุ่มแปลงเป็นในคิวแปลงเสียงเห็น (VBR 160 ชนลูกศร (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.7.9)
        <span
          data-dd-text
          style={{
            whiteSpace: "nowrap",
            minWidth: 0,
            flex: "1 1 auto",
            overflowX: "clip",
            paddingLeft: 2,
            marginLeft: -2,
          }}
        >
          {text}
        </span>
      ) : (
        <span style={{ display: "grid", minWidth: 0 }}>
          {shown.map((s) => (
            <span
              key={s}
              aria-hidden="true"
              style={{
                gridArea: "1 / 1",
                visibility: "hidden",
                whiteSpace: "nowrap",
                paddingRight: p.fit ? 14 : undefined,
              }}
            >
              {s}
            </span>
          ))}
          <span style={{ gridArea: "1 / 1", whiteSpace: "nowrap", minWidth: 0 }}>{text}</span>
        </span>
      )}
      <IcChevronDown />
    </>
  );
}

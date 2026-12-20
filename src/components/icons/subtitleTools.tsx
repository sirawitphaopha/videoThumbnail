/* ไอคอนเส้นชุดเดิม แถบปุ่มหลักกับแถบใต้ภาพของหน้าแก้ซับ · หน้าต่าง ๆ เรียกผ่าน components/icons.tsx เท่านั้น */
import { type P, svg } from "./svg";

/* แถบปุ่มหลักกับแถบใต้ภาพของหน้าแก้ซับ (BUGS ข้อ 113 แบบ default_toolbar.json ของ Aegisub) */
/** ซูมภาพเข้า แว่นขยายบวก */
export const IbZoomIn_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
      <path d="M7.5 10.5h6M10.5 7.5v6" />
    </>,
  );
/** ซูมภาพออก แว่นขยายลบ */
export const IbZoomOut_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
      <path d="M7.5 10.5h6" />
    </>,
  );
/** ภาพไปเวลาเริ่มของบรรทัด วงเล็บเปิดกับลูกศรชี้เข้า */
export const IbJumpStart_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M8 5H5v14h3" />
      <path d="M20 12H10" />
      <path d="m13 9-3 3 3 3" />
    </>,
  );
/** ภาพไปเวลาจบของบรรทัด วงเล็บปิดกับลูกศรชี้เข้า */
export const IbJumpEnd_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M16 5h3v14h-3" />
      <path d="M4 12h10" />
      <path d="m11 9 3 3-3 3" />
    </>,
  );
/** เวลาเริ่มเป็นเฟรมที่เห็น วงเล็บเปิดคู่กรอบภาพ */
export const IbSnapStart_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M7 5H4v14h3" />
      <rect x="10" y="7" width="10" height="10" rx="1.5" />
    </>,
  );
/** เวลาจบเป็นเฟรมที่เห็น กรอบภาพคู่วงเล็บปิด */
export const IbSnapEnd_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M17 5h3v14h-3" />
      <rect x="4" y="7" width="10" height="10" rx="1.5" />
    </>,
  );
/** เลือกบรรทัดที่ขึ้นบนภาพ กรอบภาพมีแถวซับ */
export const IbSelVisible_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 13h10M9 16.5h6" />
    </>,
  );
/** สอดเวลาไปยังฉาก วงเล็บกับเพชร keyframe */
export const IbSnapScene_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M7 5H4v14h3" />
      <path d="m15 6 5 6-5 6-5-6z" />
    </>,
  );
/** เลื่อนบรรทัดไปเฟรมที่เห็น ก้อนบรรทัดกับลูกศรเข้าเส้นภาพ */
export const IbToFrame_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M14 4v16" />
      <path d="M3 12h7" />
      <path d="m7 9 3 3-3 3" />
      <rect x="15.5" y="9" width="5" height="6" rx="1" />
    </>,
  );
/** ตัวจัดการสไตล์ ตัว A กับวงสี */
export const IbStyles_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="m3 19 5.5-14L14 19" />
      <path d="M5.2 14h6.6" />
      <circle cx="18.5" cy="15.5" r="3" />
    </>,
  );
/** คุณสมบัติสคริปต์ เอกสารมีแถวข้อมูล */
export const IbProps_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4" />
      <path d="M9 11h7M9 14.5h7M9 18h4" />
    </>,
  );
/** ตัวช่วยแปล ตัวอักษรสองภาษา */
export const IbTranslate_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M3 5h9M7.5 3v2" />
      <path d="M10 5c-1 4-3.5 7-7 8.5" />
      <path d="M5.5 8.5c1.5 2.5 3.5 4 6 5" />
      <path d="m13 21 4-10 4 10" />
      <path d="M14.5 17.5h5" />
    </>,
  );
/** เปลี่ยนความละเอียด กรอบเล็กกับลูกศรขยาย */
export const IbResample_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="12" width="9" height="9" rx="1.5" />
      <path d="M14 3h7v7" />
      <path d="m21 3-8 8" />
    </>,
  );
/** สลับการแสดงแท็กในตาราง วงเล็บปีกกา */
export const IbTagCycle_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M8 4c-2 0-3 1-3 3v2c0 1.5-1 3-2.5 3C4 12 5 13.5 5 15v2c0 2 1 3 3 3" />
      <path d="M16 4c2 0 3 1 3 3v2c0 1.5 1 3 2.5 3-1.5 0-2.5 1.5-2.5 3v2c0 2-1 3-3 3" />
      <path d="M10 12h4" />
    </>,
  );
/** ปุ่มอื่นที่ไม่พอที่ในแถบ จุดสามจุด */
export const IbMore_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <circle cx="5" cy="12" r="1.3" fill={stroke} />
      <circle cx="12" cy="12" r="1.3" fill={stroke} />
      <circle cx="19" cy="12" r="1.3" fill={stroke} />
    </>,
  );
/** เล่นเฉพาะบรรทัด วงเล็บแดงคร่อมปุ่มเล่น (Aegisub button_playline) */
export const IbPlayLine_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M6 4H3v16h3M18 4h3v16h-3" stroke="crimson" />
      <path d="M9 7.5v9l7.5-4.5z" />
    </>,
  );

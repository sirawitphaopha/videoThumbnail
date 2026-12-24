/* ไอคอนของสภาพตัวเข้ารหัส ใช้ทั้งช่องเลือก ตาราง และแถวในคิว (แผน encode ชั้น 3.2 · BUGS ข้อ 1073) */
import { IcCodec } from "../../../components/icons/guide";
import { IcWarn } from "../../../components/icons/encode";
import type { ExeState } from "../../../lib/api";

/** ใช้ได้เป็นตัวเข้ารหัส ใช้ไม่ได้เป็นเครื่องหมายเตือน */
export const exeMark = (state: ExeState, size = 14) =>
  state === "gone" || state === "changed" ? <IcWarn size={size} /> : <IcCodec size={size} />;

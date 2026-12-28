/* ทางส่งงานอ่านประวัตินักแสดงไปหน้าต่างตรวจในหน้าต่างโปรแกรม (BUGS ข้อ 584.122 584.123)
   ปุ่มในแถบบนของหน้าต่างเว็บส่งเหตุการณ์ของ Tauri ข้ามหน้าต่าง · ปุ่มในแผงนักแสดงส่งเหตุการณ์ของหน้าเว็บพร้อมชื่อคน */
export const EV_PROFILE_READ = "jav-actress-profile-read";
export const PROFILE_REVIEW = "jav-profile-review";
/** หน้าต่างดึงประวัติหลายคนบอกแถบบนของหน้าต่างเว็บว่ากำลังอ่านใคร ลำดับที่เท่าไหร่ · ส่ง null ตอนจบ (BUGS ข้อ 584.201) */
export const EV_BULK_SCAN = "jav-profile-bulk-scan";
/** แถบบนเพิ่งเปิด ถามว่ากำลังอ่านใครอยู่ หน้าต่างเว็บปิดเองหลังดึงเสร็จ รอบถัดไปเปิดใหม่ทีหลังข้อความแรก (BUGS ข้อ 584.201) */
export const EV_BULK_SCAN_HELLO = "jav-profile-bulk-scan-hello";
export type BulkScan = { name: string; i: number; n: number; step: "open" | "read" } | null;

/** เปิดหน้าต่างตรวจประวัติ · name คือนักแสดงที่เลือกไว้ก่อน (กดจากแผงของคนนั้น) */
/** ช่องที่ติ๊กในหน้าต่างแบบดูอย่างเดียว ส่งกลับให้หน้าต่างดึงรวมใช้ตอนบันทึก (BUGS ข้อ 584.234.2 พี่กัน "มันต้องติ๊กได้") · keys ว่างคือยังไม่เคยเลือก ใช้ทุกช่อง */
export type ViewPick = { keys?: string[]; photo?: boolean };
export function openProfileReview(
  name?: string,
  profile?: import("./api").ActressProfile,
  view = false,
  pick?: ViewPick,
  onPick?: (p: Required<ViewPick>) => void,
) {
  // profile ส่งมาด้วยเมื่ออ่านแล้ว (ปุ่มดึงของคนเดียว) ไม่ต้องอ่านจากหน้าต่างเว็บซ้ำ (BUGS ข้อ 584.210.2)
  // view เปิดไว้ดูอย่างเดียว ไม่มีปุ่มบันทึก (ปุ่มดูทั้งหมดในหน้าต่างดึงรวม BUGS ข้อ 584.234.1 พี่กัน "ปุ่มบันทึก กับไม่บันทึกไม่ต้องมีก็ได้นะ เพราะมันเอาไว้ดู")
  window.dispatchEvent(new CustomEvent(PROFILE_REVIEW, { detail: { name, profile, view, pick, onPick } }));
}

/* ทางส่งงานอ่านประวัตินักแสดงไปหน้าต่างตรวจในหน้าต่างโปรแกรม (BUGS ข้อ 584.122 584.123)
   ปุ่มในแถบบนของหน้าต่างเว็บส่งเหตุการณ์ของ Tauri ข้ามหน้าต่าง · ปุ่มในแผงนักแสดงส่งเหตุการณ์ของหน้าเว็บพร้อมชื่อคน */
export const EV_PROFILE_READ = "jav-actress-profile-read";
export const PROFILE_REVIEW = "jav-profile-review";

/** เปิดหน้าต่างตรวจประวัติ · name คือนักแสดงที่เลือกไว้ก่อน (กดจากแผงของคนนั้น) */
export function openProfileReview(name?: string) {
  window.dispatchEvent(new CustomEvent(PROFILE_REVIEW, { detail: { name } }));
}

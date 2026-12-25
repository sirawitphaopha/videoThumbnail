/* ค่าตั้งของแผนที่ภาพ ช่อง filmTag ใน settings.json (BUGS ข้อ 1229 · แผนใหญ่ข้อ 1.41) · บันทึกลงไฟล์ก่อน จอจึงเปลี่ยน */
import { useMemo } from "react";
import { TAG_SET_DEFAULT, type TagSet } from "../api";
import { useSettings } from "../settings";

export function useMapPrefs() {
  const { settings, update } = useSettings(),
    had = settings?.filmTag;
  return useMemo(() => {
    const now: TagSet = { ...TAG_SET_DEFAULT, ...had };
    return {
      /** เปิดเรื่องแล้วช่องละกี่วินาที */
      base: now.cell,
      size: now.size,
      set: (patch: Partial<TagSet>) => void update({ filmTag: { ...now, ...patch } }),
    };
  }, [had, update]);
}

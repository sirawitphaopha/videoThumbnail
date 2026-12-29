/* ปุ่มเลือกหน้าตาชั้นกล่องดีวีดี ในแผงการแสดงผล (BUGS ข้อ 1390)
   ไม่ใช้ Seg เพราะแผงนี้อยู่ในแถบบนของชั้นวาง แถบนั้นถอดกรอบและยืดความสูงของ Seg ทุกตัวข้างใน */
import { Grip, LibraryBig, type LucideIcon, Palette } from "lucide-react";
import { useSettings } from "../../../lib/settings";
import type { ShelfLook } from "./dvdShelf";
import { LOOKS, lookOf } from "./shelfLooks";

const ICON: Record<ShelfLook, LucideIcon> = { wood: LibraryBig, plain: Palette, steel: Grip };

export default function LookPick() {
  const { settings, update } = useSettings(),
    now = lookOf(settings?.dvdShelf);
  return (
    <div className="dvd-looks" role="group" aria-label="หน้าตาชั้น">
      {LOOKS.map(({ id, label }) => {
        const Icon = ICON[id];
        return (
          <button
            key={id}
            type="button"
            data-dvdlook={id}
            aria-pressed={now === id}
            onClick={() => void update({ dvdShelf: id })}
          >
            <Icon size={14} strokeWidth={2.2} aria-hidden />
            {label}
          </button>
        );
      })}
    </div>
  );
}

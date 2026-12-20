/* ช่องติ๊กของแถวจับคู่ปก บันทึกแล้วเป็นเครื่องหมายถูก · แยกจาก RowView.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import { Check as LuCheck } from "lucide-react";
import { Swap } from "../../components/icons";
import { rowGuard, rowPicks, type RowProps } from "./rowShared";

export default function RowTick(p: RowProps) {
  const { r } = p;
  const { has, saved } = rowPicks(r);
  const { dis } = rowGuard(p);
  return (
    <div>
      {saved ? (
        <Swap
          L={LuCheck}
          c={
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              style={{ color: "var(--ok-ink)" }}
              strokeWidth="2.6"
              aria-label="บันทึกแล้ว"
              data-link-savedtick
            >
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          }
        />
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={r.ticked}
          aria-label={"ติ๊กเลือก " + r.title}
          aria-disabled={!has || p.busy || undefined}
          title={p.busy ? dis.title : !has ? "แถวนี้ยังไม่มีรูป เลือกรูปก่อนจึงติ๊กได้" : undefined}
          className={"cbx " + (r.ticked ? "on" : "off")}
          data-link-tick
          onClick={() => {
            if (has && !p.busy) p.onTick(!r.ticked);
          }}
        >
          {r.ticked && (
            <Swap
              L={LuCheck}
              c={
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              }
            />
          )}
        </button>
      )}
    </div>
  );
}

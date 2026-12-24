/* ชื่อชุดกับปุ่มบันทึก อยู่บนแถบชื่อโปรแกรมแบบเดียวกับหน้าฉาก ภาพจึงได้ที่เต็ม (แผน encode ชั้น 4.1) */
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IbSave, IbTick, IcCompare, IcLayers } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { Keep } from "../../components/ui";
import type { CompareSet } from "../../lib/api/compare";
import { useClickOutside, useEscClose } from "../../lib/popup";
import { useDropPlacement } from "../../lib/popupFit";
import { tip } from "../../lib/tips";
import type { ComparePg } from "./ComparePage";
import { SetList, useSets } from "./SetList";

const HOW_TIP = tip("compare.HOW");
const SAVES = ["บันทึกเป็นชุด", "บันทึกทับชุดเดิม", "บันทึกแล้ว", "กำลังบันทึก"];

export default function CompareTop({ pg }: { pg: ComparePg }) {
  const { cmp } = pg,
    { doc, base, saved } = cmp,
    [slot] = useState(() => document.querySelector<HTMLElement>("[data-ttl-slot]")),
    [saving, setSaving] = useState(false),
    why = doc.files.length < 2 && "ต้องมีสองไฟล์ขึ้นไป จึงบันทึกเป็นชุดได้";
  if (!slot || !pg.active) return null;
  const save = async () => {
    if (why || saved || saving) return;
    setSaving(true);
    await cmp.save(doc.name || base?.label || "ชุดเทียบเฟรม");
    setSaving(false);
  };
  const text = saving ? SAVES[3] : saved ? SAVES[2] : doc.id ? SAVES[1] : SAVES[0];
  return createPortal(
    <div className="cmp-top" data-cmp-top>
      <span className="cmp-title">
        <IcCompare size={16} />
        <b>เทียบเฟรม</b>
        <span data-elip data-cmp-title>
          {doc.name || base?.label}
        </span>
        <InfoTip title="เทียบเฟรม" tip={HOW_TIP} />
      </span>
      <SetMenu now={doc.id} onOpen={cmp.load} />
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : saved ? "btn-ok" : "btn-main")}
        aria-disabled={!!why || saving || saved || undefined}
        title={why || (saved ? "ชุดนี้บันทึกไว้แล้ว" : "จำไฟล์ เฟรม และการจับคู่ไว้เปิดดูทีหลัง")}
        onClick={() => void save()}
        data-cmp-save={saving ? "busy" : saved ? "done" : ""}
      >
        <Keep
          all={SAVES}
          icon={
            saving ? (
              <span className="spinner" aria-hidden="true" />
            ) : saved ? (
              <IbTick size={14} />
            ) : (
              <IbSave size={14} />
            )
          }
        >
          {text}
        </Keep>
      </button>
    </div>,
    slot,
  );
}

/** กางจากปุ่มบนแถบชื่อซึ่งตัดของที่ล้น จึงวาดที่ตัวหน้าแล้ววางใต้ปุ่มเอง */
function SetMenu({ now, onOpen }: { now: string; onOpen: (s: CompareSet) => void }) {
  const [at, setAt] = useState<DOMRect | null>(null),
    btn = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    open = !!at,
    sets = useSets(open),
    { max } = useDropPlacement(open, btn, panel),
    close = () => setAt(null),
    // กดที่ปุ่มเดิมให้ปุ่มเป็นคนปิด ไม่งั้นปิดแล้วเปิดใหม่ทันที
    inside = useMemo(
      () => ({
        current: {
          contains: (n: Node) => !!panel.current?.contains(n) || !!btn.current?.contains(n),
        } as HTMLElement,
      }),
      [],
    );
  useEscClose(open, close);
  useClickOutside(open, inside, close);
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={"btn btn-sm btn-ghost" + (open ? " pressed" : "")}
        aria-expanded={open}
        title="เปิดชุดที่บันทึกไว้"
        onClick={(e) => setAt(open ? null : e.currentTarget.getBoundingClientRect())}
        data-cmp-sets
      >
        <IcLayers size={14} />
        ชุดที่บันทึก
      </button>
      {at &&
        createPortal(
          <div
            ref={panel}
            className="menu pop-in cmp-menu"
            style={{ top: at.bottom + 6, right: window.innerWidth - at.right, maxHeight: Math.min(max, 460) }}
            data-cmp-menu
          >
            <SetList
              sets={sets}
              now={now}
              onOpen={(s) => {
                close();
                onOpen(s);
              }}
            />
          </div>,
          document.body,
        )}
    </>
  );
}

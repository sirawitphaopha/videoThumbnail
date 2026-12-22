/* ดูรูปหลายใบเต็มจอ ปุ่มสลับด้านบน ปุ่มซ้ายขวาบนจอ และลูกศรบนแป้นพิมพ์ สุดใบท้ายวนกลับใบแรก (BUGS ข้อ 804)
   ภาพเลื่อนผ่านกับข้อมูลรูปอยู่ FullView */
import type { CompareImg } from "./ImageCompare";
import FullView from "./FullView";
import ViewerSwitch from "./ViewerSwitch";

/** รูปทั้งชุดกับใบที่ดูอยู่ · ปิดเป็น null */
export type ImagesView = { imgs: CompareImg[]; i: number } | null;

export default function ImagesViewer(p: {
  view: ImagesView;
  onChange: (v: ImagesView) => void;
  /** รูปเยอะจนปุ่มสลับไม่พอที่ ขึ้นเป็นลำดับ 5 / 26 แทน */ counter?: boolean;
}) {
  const { view, onChange } = p;
  if (!view) return null;
  const { imgs, i } = view;
  const many = imgs.length > 1;
  const go = (to: number) => onChange({ imgs, i: (to + imgs.length) % imgs.length });
  return (
    <>
      <FullView
        src={imgs[i]?.src ?? ""}
        at={i}
        onClose={() => onChange(null)}
        info={imgs[i]?.info ?? { name: imgs[i]?.label }}
        hasPrev={many}
        hasNext={many}
        onPrev={() => go(i - 1)}
        onNext={() => go(i + 1)}
      />
      <ViewerSwitch options={imgs.map((x) => x.label)} index={i} onChange={go} counter={p.counter} />
    </>
  );
}

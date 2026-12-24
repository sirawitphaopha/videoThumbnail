/* หน้าเทียบเฟรมตอนยังไม่มีไฟล์ กับโครงจางตอนกำลังเปิด (แผน encode ชั้น 4.1) */
import { IcCompare, IcLayers, IcPlus } from "../../components/icons";
import { pickCompareFiles } from "../../lib/api/compare";
import type { ComparePg } from "./ComparePage";
import { SetList, useSets } from "./SetList";

export function CompareEmpty({ pg }: { pg: ComparePg }) {
  const sets = useSets(pg.active),
    some = !!sets.items?.length || !!sets.trouble;
  return (
    <div className="cmp-empty" data-cmp-empty>
      <span className="cmp-badge">
        <IcCompare size={34} />
      </span>
      <h2>เทียบเฟรมเดียวกันจากหลายไฟล์</h2>
      <p>เลือกไฟล์หนังสองถึงสี่ไฟล์ หรือลากมาวางในหน้านี้ ไฟล์หนังไม่ถูกแก้</p>
      <button
        type="button"
        className="btn btn-main"
        onClick={() => void pickCompareFiles().then(pg.cmp.add)}
        data-cmp-add
      >
        <IcPlus size={16} />
        เลือกไฟล์
      </button>
      {some && (
        <div className="cmp-saved">
          <h3>
            <IcLayers size={15} />
            ชุดที่บันทึกไว้
          </h3>
          <SetList sets={sets} onOpen={pg.cmp.load} now={pg.cmp.doc.id} />
        </div>
      )}
    </div>
  );
}

/** รูปร่างเท่าหน้าจริงตอนเปิดสองไฟล์ */
export function CompareSkeleton() {
  return (
    <>
      <div className="cmp-files" aria-label="กำลังเปิดไฟล์" data-cmp-wait>
        {[62, 74].map((w) => (
          <div key={w} className="cmp-card">
            <div className="cmp-pick">
              <span className="skel" style={{ width: `${w}%`, height: 13 }} />
              <span className="skel" style={{ width: "80%", height: 10 }} />
              <span className="skel" style={{ width: "56%", height: 10 }} />
            </div>
            <span className="cmp-l4">
              <span className="skel" style={{ width: 90, height: 12 }} />
            </span>
          </div>
        ))}
      </div>
      <div className="cmp-bar" />
      <div className="cmp-stage">
        <span className="cmp-ghost" aria-hidden="true" />
        <span className="cmp-busy" role="status" data-cmp-busy>
          <span className="spinner" aria-hidden="true" />
          กำลังเปิดไฟล์
        </span>
      </div>
      <div className="cmp-strip" />
    </>
  );
}

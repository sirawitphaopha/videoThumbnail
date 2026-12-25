/* ตัวกราฟของหน้าเทียบ อ่านไม่ได้ กำลังอ่าน และกราฟของแต่ละแท็บ
   แยกจาก CompareView.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import type { CmpCtx } from "./cmpCtx";
import { LABELS } from "./cmpLabels";
import { Elapsed } from "./compareParts";
import { graphApi } from "../../lib/api";
import { IbStop } from "../../components/icons";
import { LoadLanes } from "./common";
import { cmpNotes, cmpTools } from "./cmp/cmpTools";
import { cmpLanes } from "./cmp/cmpLanes";
import { cmpLoud } from "./cmp/cmpLoud";
import { cmpOver } from "./cmp/cmpOver";
import { cmpPsd, cmpSpek } from "./cmp/cmpFreq";
import { CardIcon, Phr } from "../../components/ui";

/** กำลังอ่านไฟล์ที่เทียบ */
export function cmpLoading(pg: CmpCtx) {
  const { S, files } = pg;
  const at = Math.max(
      0,
      S.findIndex((s) => !s.ov),
    ),
    pct = S[at].pct ?? 0,
    since = S[at].since;
  return (
    <div className="plot" data-cmploading>
      {/* ปุ่มหยุดแบบหน้าเดี่ยว (AUDIT ข้อ 104 · เดิมหน้ารอของการเทียบไม่มีปุ่มหยุด) */}
      <div style={{ fontSize: 13.5, marginBottom: 8, display: "flex", alignItems: "center", gap: 10 }}>
        <span>
          อ่านเสียง{LABELS[at]} <b>{Math.round(pct)}%</b>
          {since != null && (
            <>
              {" "}
              <Elapsed since={since} />
            </>
          )}{" "}
          อ่านทีละไฟล์ตามลำดับ
        </span>
        <button
          type="button"
          className="btn btn-bad btn-sm"
          style={{ marginLeft: "auto" }}
          onClick={() => void graphApi.cancel()}
          data-cmpstop
        >
          <IbStop size={15} />
          หยุด
        </button>
      </div>
      <div className="bar">
        <i style={{ width: `${pct}%` }} />
      </div>
      <LoadLanes n={files.length * 2} />
    </div>
  );
}

/** กราฟของแท็บที่เลือก */
export function cmpPlot(pg: CmpCtx) {
  const { tab } = pg;
  const c1 = { ...pg, ...cmpTools(pg) };

  const c = { ...c1, ...cmpNotes(c1) };

  if (tab === "wave" || tab === "spec") return cmpLanes(c);
  if (tab === "loud") return cmpLoud(c);
  if (tab === "cmp") return cmpOver(c);
  if (tab === "spek") return cmpSpek(c);
  return cmpPsd(c);
}

export function cmpBody(pg: CmpCtx) {
  const { S, ready } = pg;
  let body: React.ReactNode;
  const errAt = S.findIndex((s) => s.err);
  if (errAt >= 0) {
    body = (
      <div className="plot">
        <div className="stat bad">
          <CardIcon kind="bad" />
          <div>
            <b>อ่าน{LABELS[errAt]}ไม่ได้</b>
            <Phr>{S[errAt].err ?? ""}</Phr>
          </div>
        </div>
      </div>
    );
  } else if (!ready) {
    body = cmpLoading(pg);
  } else {
    body = cmpPlot(pg);
  }
  return { body, errAt };
}

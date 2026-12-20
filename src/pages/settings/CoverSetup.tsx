/* หน้าต่างตั้งค่าปกของเรื่องหนึ่ง เปิดจากหน้าต่างดึงข้อมูลจากรหัส (BUGS ข้อ 410 741)
   บน ตัวครอประดับจุดภาพชุดเดียวกับหน้าครอปละเอียด ลากกรอบบนภาพได้เลย ปกที่จะได้เปลี่ยนตามทันที
   ล่าง ปกจากทุกเว็บ กดใบไหนภาพใหญ่เปลี่ยนตาม · กรอบที่ขยับเก็บให้เอง ขึ้นชั้นเมื่อกดยืนยัน */
import JavCode from "../../components/JavCode";
import Dialog from "../../components/Dialog";
import { IbRotR, IbSave, IcClose } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type CoverRec } from "../../lib/api";
import type { CompareImg } from "../../components/ImageCompare";
import { CROP_HINT } from "./AdultCropEditor";
import { CROP_TURN_TIP, cropPatch, isTurned, partOfRec } from "./coverParts";
import { CoverPills, DiffersRow, TwoTypes } from "./CoverRows";
import JavCoverCands from "./JavCoverCands";
import PixelCropStage from "./PixelCropStage";
import type { Part } from "./pixelStage";
import { useCoverCard } from "./useCoverCard";
import { usePixelCrop } from "./usePixelCrop";

type Props = {
  rec: CoverRec;
  onClose: () => void;
  onView: (imgs: CompareImg[], i: number) => void;
  onChange: (r: CoverRec) => void;
};

export default function CoverSetup(p: Props) {
  const { rec, onChange } = p;
  const toast = useToast();
  const w = useCoverCard({ ...p, toast });
  // เก็บกรอบให้เองหลังหยุดขยับ ปิดหน้าต่างแล้วกรอบไม่หาย ยังไม่นับว่ายืนยัน
  const keep = (part: Required<Part>) => {
    javApi
      .coverUpdate(rec.code, cropPatch(rec, part))
      .then(onChange, (e) => toast({ kind: "bad", title: "เก็บกรอบที่ขยับไม่ได้", detail: String(e) }));
  };
  const crop = usePixelCrop({
    src: w.src,
    start: partOfRec(rec),
    turn: rec.geo ?? undefined,
    fit: "contain",
    onSettle: keep,
  });
  const now = () => (crop.part ? cropPatch(rec, crop.part) : {});
  const many = (rec.cands ?? []).length > 0;
  const savePng = () =>
    void w
      .run(async () => javApi.coverUpdate(rec.code, now()))
      .then((ok) => {
        if (ok) void w.savePng();
      });
  return (
    <Dialog
      open
      onClose={p.onClose}
      kind="work"
      width={1680}
      height="calc(100vh - 48px)"
      title={
        <span className="cset-head" data-jcov={rec.code}>
          ตั้งค่าปก <JavCode>{rec.code}</JavCode>
          <CoverPills rec={rec} />
        </span>
      }
      actions={
        <>
          <span className="small pxc-hintbar">{CROP_HINT}</span>
          <div className="cset-acts" data-jcov-acts>
            {w.btn(<IbRotR size={14} />, "ครอป/แปลงรูป", w.openFull, { tip: CROP_TURN_TIP })}
            {w.btn(<IbSave size={14} />, "บันทึกปกตั้งเป็น PNG", savePng)}
            <button type="button" className="btn btn-sm btn-ghost" onClick={p.onClose}>
              <IcClose size={13} />
              ปิด
            </button>
            {w.confirmBtn(14, now, crop.nat ? undefined : "กำลังเปิดรูป")}
          </div>
        </>
      }
    >
      <div className="cset jcov-big" data-cset>
        {crop.nat ? (
          <PixelCropStage
            crop={crop}
            path={isTurned(rec.geo) ? null : w.path}
            note="ขยับแล้วเก็บกรอบให้เอง ขึ้นชั้นเมื่อกดยืนยันและจับคู่"
            onOpenResult={() => w.openView("crop")}
          >
            <DiffersRow rec={rec} w={w} />
            {many ? (
              <JavCoverCands row rec={rec} busy={w.busy} run={(f, ok) => void w.run(f, ok)} onView={p.onView} />
            ) : (
              <TwoTypes rec={rec} w={w} />
            )}
          </PixelCropStage>
        ) : (
          <div className="small">กำลังเปิดรูป…</div>
        )}
      </div>
      {w.dialogs}
    </Dialog>
  );
}

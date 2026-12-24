/* หน้าต่างค่าของไฟล์ที่รวม ชุดค่า ขนาด เฟรมเรต และวิธีจัดภาพคนละสัดส่วน (BUGS ข้อ 1112 · รายงานข้อ 14.13.4)
   เปลี่ยนแล้วใช้ทันที แผงรวมข้างหลังบอกขนาดกับจำนวนเฟรมใหม่ให้เลย */
import Dialog from "../../../components/Dialog";
import { IbResample, IbShiftTime, IbTick, IbUndo } from "../../../components/icons";
import { IcFit, IcOut, IcRatio } from "../../../components/icons/encode";
import { fpsText } from "../../../lib/encode/fps";
import { tip } from "../../../lib/tips";
import { titled } from "../../encode/marks";
import { PickFld } from "../../encode/picture/Fld";
import { FITS, RATE_LIST, SHORTS } from "../../encode/picture/picMarks";
import Sec from "../../encode/Sec";
import SpecField from "../make/SpecField";
import { FIRST_SHAPE, sizeText, type Fit } from "./joinShape";
import type { JoinPg } from "./useJoin";

export default function JoinSpec({ jp, onClose }: { jp: JoinPg; onClose: () => void }) {
  const { pick, job, first, out, shape, setShape, join } = jp,
    { picture } = job.spec,
    { mode, value } = picture.filters?.fps ?? { mode: "", value: "" },
    own = first && { size: sizeText({ w: first.video.width, h: first.video.height }), fps: fpsText(first.video.fps) },
    clean = JSON.stringify(shape) === JSON.stringify(FIRST_SHAPE);
  return (
    <Dialog
      open
      onClose={onClose}
      width={560}
      title={titled(<IcOut size={17} />, "ค่าของไฟล์ที่รวม")}
      actions={
        <>
          <button
            type="button"
            className={"btn btn-ghost" + (clean ? " an-off" : "")}
            aria-disabled={clean || undefined}
            title={clean ? "ใช้ค่าตามฉากแรกอยู่แล้ว" : "ขนาด เฟรมเรต และวิธีจัดภาพกลับไปตามฉากแรก"}
            onClick={() => !clean && setShape(FIRST_SHAPE)}
            data-sc-first
          >
            <IbUndo size={15} />
            ตามฉากแรก
          </button>
          <button type="button" className="btn btn-main" onClick={onClose} data-sc-done>
            <IbTick size={15} />
            เสร็จ
          </button>
        </>
      }
    >
      <div className="enc-dlg sj-spec" data-sc-spec-dialog>
        <SpecField pick={pick} job={job} source={first} title={join.name} />
        <Sec icon={<IcRatio size={15} />} title="ขนาดและเฟรมเรต" tip={tip("scene.JOIN_SHAPE")}>
          <PickFld
            f="short"
            icon={<IbResample size={14} />}
            label="ด้านสั้น"
            value={String(picture.short)}
            display={(o) => (picture.short || !own ? (o?.label ?? String(picture.short)) : `ตามฉากแรก ${own.size}`)}
            options={SHORTS.map((o) => (o.value === "0" ? { ...o, label: "ตามฉากแรก", note: own?.size } : o))}
            onChange={(v) => setShape({ short: Number(v) })}
          />
          <PickFld
            f="fps"
            icon={<IbShiftTime size={14} />}
            label="เฟรมเรต"
            value={mode ? value : ""}
            display={(o) => (mode || !own ? (o?.label ?? "") : `ตามฉากแรก ${own.fps}`)}
            options={[
              { value: "", label: "ตามฉากแรก", note: own?.fps, icon: <IbShiftTime size={14} /> },
              ...RATE_LIST.map((o) => ({ ...o, icon: <IbShiftTime size={14} /> })),
            ]}
            onChange={(fps) => setShape({ fps })}
          />
          <PickFld
            f="aspectFit"
            icon={<IcFit size={14} />}
            label="ภาพคนละสัดส่วน"
            value={picture.aspectFit}
            options={FITS}
            onChange={(fit) => setShape({ fit: fit as Fit })}
          />
        </Sec>
        <p className="sj-result">
          <IcOut size={15} />
          {out ? `ทุกฉากจะเป็น ${sizeText(out)} ที่ ${fpsText(out.fps)}` : "กำลังอ่านไฟล์หนังของฉากแรก"}
        </p>
      </div>
    </Dialog>
  );
}

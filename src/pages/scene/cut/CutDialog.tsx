/* หน้าต่างตัดฉากเป็นไฟล์ (BUGS ข้อ 1112 · แผน encode ชั้น 2.5 · รายงานข้อ 14.8) · ไม่แตะไฟล์หนัง
   เห็นก่อนกดว่าจะได้ภาพช่วงไหน กี่เฟรม เริ่มเร็วขึ้นกี่วินาที · สลับวิธีแล้วกรอบไม่ขยับ */
import Dialog from "../../../components/Dialog";
import { IbCross, IcCopy, IcSubtitle } from "../../../components/icons";
import { IcEncode, IcScene } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { Keep } from "../../../components/ui";
import type { SavedScene } from "../../../lib/api";
import { clock1 } from "../../../lib/scene/scale";
import { tip } from "../../../lib/tips";
import "../../../styles/encode.css";
import "../../../styles/scene/anim.css";
import "../../../styles/scene/make.css";
import SpecField from "../make/SpecField";
import CutFilm from "./CutFilm";
import CutGain from "./CutGain";
import CutState from "./CutState";
import { useCut, type CutPg, type How } from "./useCut";

export type CutProps = {
  s: SavedScene;
  /** ชื่อเรื่อง */
  title: string;
  onClose: () => void;
  go: { onEncode?: () => void; onGallery: () => void };
};
const WAYS: { how: How; name: string; say: string; Mark: (p: { size?: number }) => React.ReactElement }[] = [
  { how: "copy", name: "ไม่เข้ารหัสใหม่", say: "เสร็จในไม่กี่วินาที คุณภาพเท่าเดิม", Mark: IcCopy },
  { how: "encode", name: "เข้ารหัสใหม่", say: "ตรงเฟรมทั้งต้นและปลาย เลือกชุดค่าได้", Mark: IcEncode },
];
const GO: Record<How, string> = { copy: "ตัดฉากนี้", encode: "ส่งเข้าคิว encode" };

export default function CutDialog({ s, title, onClose, go }: CutProps) {
  const pg = useCut(s, title),
    { work, how, why } = pg,
    { busy } = work;
  return (
    <Dialog
      open
      // Esc ระหว่างตัดคือหยุด กดอีกครั้งจึงปิด
      onClose={busy ? work.stop : onClose}
      width={680}
      title={
        <span className="enc-dlgt pic-title">
          <IcScene size={17} />
          ตัดฉากเป็นไฟล์
          <b data-elip title={`${title} ${s.name}`}>
            {s.name || `${title} ฉากที่ ${clock1(s.from * 1000)}`}
          </b>
        </span>
      }
    >
      <div data-sc-cut={s.id}>
        <div className="enc-dlg sm-cut">
          <CutFilm pg={pg} />
          <Ways pg={pg} />
          <CutGain pg={pg} />
          <div className="sm-swap">
            <div className={how === "encode" ? "" : "away"}>
              <SpecField
                one
                pick={pg.pick}
                job={pg.job}
                source={pg.source}
                title={s.name || title}
                off={busy ? "กำลังทำอยู่" : undefined}
              />
            </div>
            <p className={"sm-with" + (how === "copy" ? "" : " away")}>
              <IcSubtitle size={15} />
              ภาพ เสียง ซับ บท และฟอนต์คัดลอกไปครบ เหมือนในไฟล์หนัง
            </p>
          </div>
          <CutState pg={pg} go={go} />
        </div>
        <div className="acts">
          <button
            type="button"
            className={"btn btn-ghost" + (busy ? " an-off" : "")}
            aria-disabled={busy || undefined}
            title={busy ? "กำลังตัดอยู่ กดหยุดก่อน" : undefined}
            onClick={() => !busy && onClose()}
            data-sc-close
          >
            <IbCross size={14} />
            ปิด
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={pg.go}
            data-sc-go
          >
            <Keep
              all={Object.values(GO)}
              icon={
                busy ? (
                  <span className="spinner" aria-hidden="true" />
                ) : how === "copy" ? (
                  <IcScene size={15} />
                ) : (
                  <IcEncode size={15} />
                )
              }
            >
              {GO[how]}
            </Keep>
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** สองวิธี บอกข้อดีของแต่ละแบบในปุ่ม วิธีที่ใช้ไม่ได้จางและบอกเหตุผล */
function Ways({ pg }: { pg: CutPg }) {
  return (
    <div className="sm-ways">
      <div role="group" aria-label="วิธีตัด">
        {WAYS.map(({ how, name, say, Mark }) => {
          const why = how === "copy" ? pg.noCopy : null,
            on = pg.how === how;
          return (
            <button
              key={how}
              type="button"
              className={"sm-way" + (on ? " on" : "") + (why ? " off" : "")}
              aria-pressed={on}
              aria-disabled={!!why || pg.work.busy || undefined}
              title={why ?? undefined}
              onClick={() => !why && pg.choose(how)}
              data-sc-how={how}
            >
              <Mark size={18} />
              <span>
                <b>{name}</b>
                <small>{say}</small>
              </span>
            </button>
          );
        })}
      </div>
      <InfoTip title="วิธีตัด" tip={tip("scene.CUT_HOW")} />
    </div>
  );
}

/* ฝั่งซ้ายของหน้าต่างแปลงซับภาพ เรียงหัวข้อตั้งค่าทั้งหมด หัวข้อละไฟล์
   แยกจาก ImgConvDialog.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 9) */
import InfoTip from "../InfoTip";
import { Phr } from "../ui";
import { IcFolder } from "../icons";
import { INTRO_TIP } from "./icvData";
import { row } from "./icvRow";
import { IcvEngine } from "./IcvEngine";
import { IcvSize, IcvTime } from "./IcvSizeTime";
import { IcvPlace, IcvColor } from "./IcvPlace";
import { IcvForced, IcvVob } from "./IcvForced";
import type { IcvCtx } from "./icvCtx";

export function IcvLeft({ pg }: { pg: IcvCtx }) {
  const { browse, busy, ft, opts, path, se } = pg;
  return (
    <div className="icv-l" data-icv-left>
      <div className="icv-intro">
        <Phr>{`แปลงซับภาพ ${ft} เป็นไฟล์ชนิดอื่น และย่อขยายภาพ เปลี่ยนอัตราเฟรม หรือเลื่อนเวลาได้ในรอบเดียว`}</Phr>{" "}
        <InfoTip title="แปลงซับภาพ" tip={INTRO_TIP} />
      </div>
      {row(
        "ที่เก็บ",
        <>
          <span className="icv-path small" title={path} data-icv-path>
            {path.split(/(?<=[\\/])/).map((s, i) => (
              <span key={i}>
                {s}
                <wbr />
              </span>
            ))}
          </span>
          <button
            type="button"
            className={"btn btn-ghost btn-sm" + (busy ? " btn-wait" : "")}
            aria-disabled={busy || undefined}
            onClick={() => {
              if (!busy) void browse();
            }}
            data-icv-browse
          >
            <IcFolder size={15} />
            เปลี่ยนที่เก็บ
          </button>
        </>,
      )}
      <IcvEngine pg={pg} />
      {se ? (
        <div className="small icv-note" data-icv-se-note>
          <Phr>Subtitle Edit ทำได้แค่เปลี่ยนชนิดไฟล์ เลื่อนเวลาให้ซับขึ้นช้าลง และเลือกเฉพาะซับบังคับ ตัวเลือกอื่นจึงซ่อนไว้</Phr>
        </div>
      ) : (
        <IcvSize pg={pg} />
      )}
      <IcvTime pg={pg} />
      {!se && (
        <>
          <IcvPlace pg={pg} />
          <IcvColor pg={pg} />
        </>
      )}
      <IcvForced pg={pg} />
      {opts.out === "idx" && <IcvVob pg={pg} />}
    </div>
  );
}

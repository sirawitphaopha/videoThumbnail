/* หมวดตัดขอบ ขอบที่โปรแกรมหาให้ กับเลขสี่ด้าน (BUGS ข้อ 1074 · รายงานข้อ 18.2.4) · ลากเส้นบนภาพอยู่ CropLines.tsx
   เลขคือจุดภาพของต้นฉบับจริง ไม่ใช่ของจอ */
import { IbCrop, IbStop, IbTick, IcRefresh } from "../../../components/icons";
import { IcFound } from "../../../components/icons/encode";
import { CardIcon } from "../../../components/ui";
import type { EncodeLook } from "../../../lib/api";
import { barsOf, edgesOf, edgesText, SIDE_NAME, SIDES } from "../../../lib/encode/filters";
import { NO_EDGES } from "../../../lib/encode/filtersOff";
import { sameSpec } from "../../../lib/encode/same";
import { tip } from "../../../lib/tips";
import Sec from "../Sec";
import { NumFld } from "./Fld";
import OneOnly from "./OneOnly";
import { CROP_MARK } from "./picMarks";
import type { Pic } from "./usePicture";
import { LEAST } from "./usePicture";

export default function CropTab({ pic }: { pic: Pic }) {
  const { draft, setCrop, layout, odd, cropChroma, many, gone } = pic,
    crop = draft.crop ?? NO_EDGES,
    full = layout?.full ?? { w: 7680, h: 4320 };
  if (many) return <OneOnly what="ขอบดำของแต่ละเรื่องหนาไม่เท่ากัน" how="ตัดขอบ" />;
  const turned = draft.filters.rotate > 0 || !!draft.filters.flip;
  return (
    <>
      <Sec icon={<IcFound size={15} />} title="ที่โปรแกรมหาให้" tip={tip("encode.pic.found")}>
        <FoundBars pic={pic} />
      </Sec>
      <Sec icon={<IbCrop size={15} />} title="ตัดออกด้านละกี่จุด" tip={tip("encode.pic.crop")}>
        {SIDES.map((s) => {
          const M = CROP_MARK[s],
            room = s === "top" || s === "bottom" ? full.h - crop.top - crop.bottom : full.w - crop.left - crop.right;
          return (
            <NumFld
              key={s}
              f={`crop.${s}`}
              icon={<M size={14} />}
              label={SIDE_NAME[s]}
              value={crop[s]}
              min={0}
              max={Math.max(crop[s], crop[s] + room - LEAST)}
              unit="px"
              onChange={(v) => setCrop({ [s]: v })}
              why={odd.includes(s) && `${crop[s]} เป็นเลขคี่ สี ${cropChroma.split("").join(":")} ตัดได้เฉพาะเลขคู่`}
              fix={
                <button
                  type="button"
                  className="enc-link"
                  onClick={() => setCrop({ [s]: crop[s] + 1 })}
                  data-pic-even={s}
                >
                  <IbTick size={13} />
                  ใช้ {crop[s] + 1}
                </button>
              }
            />
          );
        })}
        {gone && <p className="enc-note bad">ตัดจนไม่เหลือภาพ ลดตัวเลขของขอบลง</p>}
        {turned && <Said kind="info" text={"ขอบตัดก่อนหมุนและกลับด้าน\nภาพใหญ่จึงเป็นต้นฉบับที่ยังไม่หมุน"} />}
        <p className="enc-note">
          ลากเส้นบนภาพได้ทั้งสี่ด้าน หรือกดที่เส้นแล้วใช้ลูกศร
          <br />
          ขยับทีละจุดภาพ กด Shift ค้างไว้ขยับทีละสิบจุด
        </p>
      </Sec>
    </>
  );
}

/** ผลที่หาได้ สี่สภาพที่ต้องไม่สับสนกัน ยังไม่มีผล ดูขอบไม่ได้ ไม่มีขอบ และเจอขอบ */
function FoundBars({ pic }: { pic: Pic }) {
  const { found, draft, edit } = pic,
    bars = barsOf(found.look),
    used = !!bars && sameSpec(draft.crop, edgesOf(bars));
  if (!found.look) return <NoLook pic={pic} />;
  if (!found.look.crop) return <Said kind="warn" text={"ภาพมืดทั้งเรื่องหรือถอดภาพไม่ได้ จึงบอกขอบไม่ได้\nลากเส้นบนภาพเองได้"} />;
  if (!bars) return <Said kind="done" text={`ไม่มีขอบดำ ดูแล้ว ${found.look.crop.samples} ช่วงทั่วเรื่อง`} />;
  return (
    <>
      <div className="pic-found">
        <span>
          <b>{edgesText(bars)}</b>
          <small>ดูแล้ว {(found.look as EncodeLook).crop!.samples} ช่วงทั่วเรื่อง</small>
        </span>
        <button
          type="button"
          className={"btn btn-sm " + (used ? "btn-ghost" : "btn-main")}
          aria-disabled={used || undefined}
          title={used ? "ใช้ค่านี้อยู่แล้ว" : "ตั้งขอบทั้งสี่ด้านตามที่หาได้"}
          onClick={() => {
            if (!used) edit((d) => ({ ...d, crop: edgesOf(bars) }));
          }}
          data-pic-use="crop"
        >
          <IbTick size={14} />
          {used ? "ใช้อยู่" : "ตัดตามนี้"}
        </button>
      </div>
      {!bars.sure && (
        <Said
          kind="warn"
          mark="data-pic-unsure"
          text={"บางช่วงขอบไม่เท่ากัน ค่านี้คือขอบที่แคบที่สุด\nตัดแล้วไม่กินภาพ แต่บางช่วงยังเหลือขอบดำ"}
        />
      )}
    </>
  );
}

/** ใช้ทั้งหมวดตัดขอบกับหมวดภาพสลับเส้น */
export function NoLook({ pic }: { pic: Pic }) {
  const { found, src } = pic;
  if (!src) return <p className="enc-note">ขึ้นเมื่อเลือกเรื่องที่อ่านไฟล์เสร็จแล้ว</p>;
  return (
    <div className="pic-found">
      <span>
        <small>
          {found.busy ? "กำลังดูภาพหลายช่วงทั่วเรื่อง" : (found.error?.detail[0] ?? "ยังไม่มีผลของเรื่องนี้\nคิวหาให้เองเมื่อไม่ได้แปลงอยู่")}
        </small>
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => (found.busy ? found.stop() : void found.find())}
        data-pic-look
      >
        {found.busy ? <IbStop size={12} /> : <IcRefresh size={14} />}
        {found.busy ? "หยุด" : "หาตอนนี้"}
      </button>
    </div>
  );
}

/** หมายเหตุสั้นใต้ช่อง ขึ้นบรรทัดใหม่ตรง \n ที่ใส่ไว้ */
export function Said({ kind, text, mark }: { kind: "warn" | "done" | "info"; text: string; mark?: `data-${string}` }) {
  return (
    <p className={"pic-said " + kind} {...(mark ? { [mark]: "" } : {})}>
      <CardIcon kind={kind} />
      <span>{text}</span>
    </p>
  );
}

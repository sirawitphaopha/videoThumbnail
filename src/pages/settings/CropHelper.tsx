/* ตัวช่วยหาสันในหน้าครอปละเอียด เครต jacket-split ดูรูปแล้วบอกว่ามีสันไหม ขอบอยู่จุดไหน กดแล้ววางกรอบให้ (BUGS ข้อ 787.2)
   ดูอย่างเดียว ไม่บันทึก คนลากกรอบต่อเองได้ */
import { useEffect, useState } from "react";
import { IbCrop, IbJumpEnd, IbWand, IcClose, IcTall } from "../../components/icons";
import { javApi, type JacketHelp } from "../../lib/api";
import { KIND_LABEL } from "./coverState";
import { frameOf, sameFrame, type Part } from "./pixelStage";
import type { PixelCrop } from "./usePixelCrop";

export default function CropHelper({ crop, path }: { crop: PixelCrop; path: string }) {
  const { nat, frame, setFrame, setMarks } = crop;
  /** คนบอกเองว่ามีหรือไม่มีสัน · ว่างให้เครตตัดสิน */
  const [told, setTold] = useState<{ path: string; has: boolean } | null>(null);
  const has = told?.path === path ? told.has : null;
  const key = `${path}|${has}`;
  const [got, setGot] = useState<{ key: string; help: JacketHelp | null; err: string } | null>(null);
  useEffect(() => {
    let live = true;
    javApi.jacketHelp(path, has).then(
      (help) => {
        if (!live) return;
        setGot({ key, help, err: "" });
        setMarks(help?.kind === "spine" ? [help.spineX, help.frontX] : []);
      },
      (e) => {
        if (live) setGot({ key, help: null, err: String(e) });
      },
    );
    return () => {
      live = false;
    };
  }, [path, has, key, setMarks]);
  if (!nat) return null;
  const now = got?.key === key ? got : null;
  const help = now?.help;
  const at = (part: number) => Math.round(part * nat.w);
  const put = (icon: React.ReactNode, label: string, part: Part, tip: string) => {
    const to = frameOf(nat, part);
    const on = sameFrame(to, frame);
    return (
      <button
        type="button"
        className={"btn btn-sm " + (on ? "btn-wait" : "btn-ghost")}
        aria-disabled={on || undefined}
        title={on ? "กรอบอยู่ตรงนี้แล้ว" : tip}
        onClick={() => {
          if (!on) setFrame(to);
        }}
        data-pxc-help-put={label}
      >
        {icon}
        {label}
      </button>
    );
  };
  const tell = (say: boolean) => (
    <button
      type="button"
      className="btn btn-sm btn-ghost"
      title={say ? "บอกว่าปกนี้มีสัน ให้หาขอบที่น่าจะเป็นที่สุด" : "บอกว่าปกนี้ไม่มีสัน ให้เสนอกรอบแบบอื่น"}
      onClick={() => setTold({ path, has: say })}
      data-pxc-help-tell={say ? "yes" : "no"}
    >
      {say ? <IbWand size={14} /> : <IcClose size={13} />}
      {say ? "มีสัน หาให้" : "ไม่มีสัน"}
    </button>
  );
  const spine = help?.kind === "spine";
  return (
    <div className="pxc-card" data-pxc-help={help?.kind ?? ""}>
      <div className="pxc-lab pxc-help-head">
        ตัวช่วยหาสัน
        {help && (
          <span className={"javpill " + (help.level === "high" && spine ? "ok" : "warn")} data-pxc-help-kind>
            {KIND_LABEL[help.kind]}
            {spine && ` มั่นใจ ${Math.round(help.sure)}%`}
          </span>
        )}
      </div>
      {/* สองบรรทัดเสมอ ผลมาแล้วปุ่มไม่ขยับ */}
      <div className="small pxc-help-say" role="status">
        {now?.err ? (
          `ดูรูปนี้ไม่ได้ ${now.err}`
        ) : !help ? (
          "กำลังดูรูป…"
        ) : (
          <>
            <span>
              {spine
                ? `สันจุด ${at(help.spineX)} ถึง ${at(help.frontX)} กว้าง ${at(help.frontX) - at(help.spineX)} จุด`
                : help.faceX === null
                  ? "ไม่เห็นหน้านักแสดงในรูป"
                  : "เห็นหน้านักแสดงในรูป"}
            </span>
            <span title="ลายตัดกันคือสัดส่วนจุดที่สีตัดกันแรง ปกที่มีตัวหนังสือสูง รูปถ่ายต่ำกว่า 3%">
              คะแนนขอบ {help.score.toFixed(1)} ลายตัดกัน {(help.density * 100).toFixed(1)}%
            </span>
          </>
        )}
      </div>
      <div className="pxc-actions">
        {spine ? (
          <>
            {put(<IbCrop size={14} />, "ครอปตามสัน", { x: help.frontX, w: help.frontW }, "วางกรอบตั้งแต่ท้ายสันถึงขอบขวา")}
            {tell(false)}
          </>
        ) : (
          help && (
            <>
              {tell(true)}
              {help.faceX !== null &&
                put(<IcTall size={14} />, "ตามหน้า", { x: help.faceX, w: help.posterW }, "วางกรอบให้หน้านักแสดงอยู่กลาง")}
              {put(
                <IbJumpEnd size={14} />,
                "ปกตั้งชิดขวา",
                { x: 1 - help.posterW, w: help.posterW },
                "กรอบสัดส่วนปกดีวีดีชิดขอบขวา",
              )}
            </>
          )
        )}
      </div>
    </div>
  );
}

/* การ์ดของนักแสดงหนึ่งคนในหน้าต่างดึงรูป ช่องติ๊ก จำนวนลิงก์ รูปทุกรูป ปุ่มใส่รูปเองกับครอปจากปก (แบ่งไฟล์ BUGS ข้อ 1294) */
import { Swap } from "../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { IbCrop, IcPoster } from "../../components/icons";
import { thumbUrl } from "../../lib/api";

export type Row = {
  name: string;
  urls: number;
  /** ลิงก์ที่ยังไม่เคยดึง ศูนย์คือดึงครบแล้ว ช่องติ๊กจาง (BUGS ข้อ 584.65) · -1 ยังไม่รู้ */ pending: number;
  checked: boolean;
  all: string[];
  state: "" | "busy" | "ok" | "none" | "bad";
  err: string;
};

export const Cbx = ({ on }: { on: boolean }) => (
  <span className={"cbx " + (on ? "on" : "off")}>
    {on && (
      <Swap
        L={LuCheck}
        c={
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        }
      />
    )}
  </span>
);

type CardProps = {
  r: Row;
  /** รูปที่จะใช้ รวมที่เลือกไว้แต่ยังไม่บันทึก */
  chosen: string | null;
  onCheck: () => void;
  onChoose: (path: string) => void;
  onPickOwn: () => void;
  onCropCover: () => void;
};
export function PhotoCard(p: CardProps) {
  const { r, chosen } = p,
    can = r.pending > 0;
  const pics = chosen && !r.all.includes(chosen) ? [chosen, ...r.all] : r.all;
  return (
    // กดตรงไหนในกรอบการ์ดก็ติ๊ก ยกเว้นรูปซึ่งเป็นการเลือกรูปที่ใช้ (BUGS ข้อ 584.62 พี่กัน "ให้กดจุดไหนในกรอบ มันจะติ๊กเลย")
    <div
      className={
        "jphoto-card" +
        (r.checked ? " picked" : "") +
        (can ? " can" : "") +
        (r.urls > 0 && r.pending === 0 ? " done" : "")
      }
      data-jav-photo-row={r.name}
      onClick={() => {
        if (can) p.onCheck();
      }}
    >
      <div className="jphoto-top">
        {can ? (
          <span
            className="chk"
            aria-checked={r.checked}
            aria-label={`ดึงรูปของ ${r.name}`}
            role="checkbox"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                p.onCheck();
              }
            }}
          >
            <Cbx on={r.checked} />
          </span>
        ) : (
          <span
            className="chk off-pick"
            aria-disabled="true"
            title={
              r.urls === 0
                ? "ข้อมูลเรื่องของคนนี้ไม่มีลิงก์รูป ดึงข้อมูลเรื่องจากรหัสก่อน"
                : r.pending < 0
                  ? "กำลังเช็กลิงก์"
                  : "ดึงรูปจากลิงก์ครบแล้ว ดึงข้อมูลเรื่องใหม่ถ้ามีลิงก์รูปเพิ่มจึงเลือกได้"
            }
            data-jav-photo-done={(r.urls > 0 && r.pending === 0) || undefined}
          >
            <Cbx on={false} />
          </span>
        )}
        <div className="jphoto-name">
          <b title={r.name}>{r.name}</b>
          <span className="small">
            {r.urls
              ? r.pending === 0
                ? `ดึงครบ ${r.urls} ลิงก์แล้ว`
                : r.pending > 0
                  ? `ลิงก์รูปใหม่ ${r.pending} จาก ${r.urls}`
                  : `ลิงก์รูป ${r.urls}`
              : "ไม่มีลิงก์รูป"}
            {r.state === "busy" ? " กำลังดึง…" : r.state === "ok" ? " ได้รูปใหม่" : r.state === "none" ? " ไม่มีรูปใหม่" : ""}
          </span>
          {r.state === "bad" && (
            <span className="small toolbad" title={r.err}>
              ดึงไม่สำเร็จ
            </span>
          )}
          {r.state !== "bad" && r.err && (
            <span className="small toolbad" title={r.err} data-jav-photo-broken>
              {r.err.split(" · ")[0]}
            </span>
          )}
        </div>
      </div>
      <div className="jphoto-list">
        {pics.map((path) => (
          <button
            key={path}
            type="button"
            className={"jphoto-item" + (path === chosen ? " on" : "")}
            aria-pressed={path === chosen}
            title={path === chosen ? "รูปที่ใช้อยู่" : "ใช้รูปนี้"}
            onClick={(e) => {
              e.stopPropagation();
              p.onChoose(path);
            }}
          >
            <img src={thumbUrl(path) ?? ""} alt="" draggable={false} />
            {path === chosen && (
              <span className="jphoto-tick" aria-hidden="true">
                <Swap
                  L={LuCheck}
                  c={
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  }
                />
              </span>
            )}
          </button>
        ))}
        {!pics.length && (
          <span className="jphoto-item none" title="ยังไม่มีรูป">
            <span className="small">ยังไม่มีรูป</span>
          </span>
        )}
      </div>
      {/* ไม่มีลิงก์รูปจากเว็บ ใส่รูปเองหรือครอปจากปกได้เลย ไม่ติดตัน (BUGS ข้อ 584.67 พี่กัน "คนนี้ไม่มีรูป เเต่่กดดึงไม่ได้เลย") */}
      {r.urls === 0 && (
        <div className="jphoto-own" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="เลือกไฟล์รูปในเครื่องแล้วครอป"
            onClick={p.onPickOwn}
            data-jav-photo-pick
          >
            <IcPoster size={13} />
            ใส่รูปเอง
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="ครอปหน้านักแสดงจากปกหนังเรื่องแรกของคนนี้"
            onClick={p.onCropCover}
            data-jav-photo-crop
          >
            <IbCrop size={13} />
            ครอปจากปก
          </button>
        </div>
      )}
    </div>
  );
}

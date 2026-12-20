/* แผงรายละเอียด ปุ่มใต้รูปปก (BUGS ข้อ 871) · ครอปสองปุ่มชื่อเดียวกับหน้าจัดการปก (ข้อ 874)
   เอาปกออก รูปที่โปรแกรมคัดลอกเองลงถังขยะ (พี่กันตอบตอนทำแผน) · การทำงานอยู่ useLinkCard.ts */
import JavCode from "../../components/JavCode";
import Dialog from "../../components/Dialog";
import { IbCrop, IbRotR, IbTrash, IcClose, IcPoster } from "../../components/icons";
import { Keep } from "../../components/ui";
import { thumbUrl, type Movie } from "../../lib/api";
import { codeParts } from "../../lib/codeParts";
import { CROP_FINE_TIP, CROP_TURN_TIP } from "../settings/coverParts";
import { baseName } from "./common";
import LinkCrop from "./LinkCrop";
import { useLinkTools, type LinkToolsProps } from "./useLinkCard";

/** ยืนยันก่อนเอาปกออก บอกว่าไฟล์ไหนลงถังขยะ */
function RemoveDialog({
  m,
  open,
  busy,
  onClose,
  onRemove,
}: {
  m: Movie;
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onRemove: () => void;
}) {
  const linked = m.linked ?? [];
  const [first, ...tail] = codeParts(m.name);
  const code = first?.code ? first.text : null;
  const rest = code
    ? tail
        .map((x) => x.text)
        .join("")
        .trim()
    : m.name;
  const trash = linked.filter((x) => x.owned && x.store === "beside" && x.file).map((x) => baseName(x.file!));
  const hasApp = linked.some((x) => (x.owned && x.store === "app") || x.appCopy);
  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      kind="work"
      confirm
      title="เอาปกจับคู่ออก"
      width={500}
      actions={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              if (!busy) onClose();
            }}
          >
            <IcClose size={13} />
            ไม่เอาออก
          </button>
          <button
            type="button"
            className={"btn " + (busy ? "btn-wait" : "btn-bad")}
            aria-disabled={busy || undefined}
            data-link-remove-ok
            onClick={onRemove}
          >
            <Keep icon={<IbTrash size={15} />} all={["กำลังเอาออก…", "เอาปกออก"]}>
              {busy ? "กำลังเอาออก…" : "เอาปกออก"}
            </Keep>
          </button>
        </>
      }
    >
      <div className="unlinkbox">
        {/* ปกทุกใบที่จะหายไป เรื่องที่มีทั้งปกตั้งและปกนอนเอาออกพร้อมกัน */}
        <div className="unlinkbox-pics">
          {linked.map((x) => (
            <img key={x.thumb} src={thumbUrl(x.thumb) ?? undefined} alt={x.orient === "wide" ? "ปกนอน" : "ปกตั้ง"} />
          ))}
        </div>
        <div style={{ minWidth: 0 }}>
          {code && (
            <div className="unlinkbox-code">
              <JavCode>{code}</JavCode>
            </div>
          )}
          <div className="unlinkbox-name">{rest}</div>
          <div className="small" style={{ fontSize: 13.5, color: "var(--txt2)" }}>
            {trash.length > 0 && (
              <div style={{ overflowWrap: "anywhere" }}>รูปที่โปรแกรมคัดลอกไว้ {trash.join(", ")} จะย้ายลงถังขยะ กู้คืนได้</div>
            )}
            {hasApp && <div>สำเนาในโปรแกรมจะย้ายลงถังขยะ กู้คืนได้</div>}
            <div>รูปต้นฉบับและไฟล์หนังไม่ถูกแตะ ส่วนไฟล์ที่โปรแกรมไม่ได้สร้างจะไม่ถูกลบ</div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

export function LinkTools(p: LinkToolsProps) {
  const { m, c, found } = p;
  const { ask, setAsk, busy, cropOpen, setCropOpen, closeCrop, picked, changing, changeCover, remove, go } =
    useLinkTools(p);
  const cropBlock = found.noSource ? "หารูปต้นฉบับไม่เจอ ครอปไม่ได้ กดเปลี่ยนรูปแทน" : null;
  return (
    <>
      <div className="dcover-tools" data-link-tools>
        <button
          type="button"
          className={"btn btn-sm " + (cropBlock ? "btn-wait" : "btn-ghost")}
          aria-disabled={!!cropBlock || undefined}
          title={cropBlock ?? CROP_FINE_TIP}
          data-link-fine
          onClick={() => {
            if (!cropBlock) setCropOpen("precise");
          }}
        >
          <IbCrop size={13} />
          ครอปละเอียด
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (cropBlock ? "btn-wait" : "btn-ghost")}
          aria-disabled={!!cropBlock || undefined}
          title={cropBlock ?? CROP_TURN_TIP}
          data-link-recrop
          onClick={() => {
            if (!cropBlock) setCropOpen("full");
          }}
        >
          <IbRotR size={13} />
          ครอป/แปลงรูป
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (changing ? "btn-wait" : "btn-ghost")}
          aria-disabled={changing || undefined}
          data-link-rechange
          onClick={() => void changeCover()}
        >
          <IcPoster size={13} />
          เปลี่ยนรูป
        </button>
        <button type="button" className="btn btn-ghost btn-sm" data-link-remove onClick={() => setAsk(true)}>
          <IbTrash size={13} />
          เอาปกออก
        </button>
      </div>
      <RemoveDialog m={m} open={ask} busy={busy} onClose={() => setAsk(false)} onRemove={remove} />
      {cropOpen && (
        <LinkCrop
          movieId={m.id}
          orient={c.orient === "wide" ? "wide" : "tall"}
          pick={picked}
          precise={cropOpen === "precise"}
          onClose={closeCrop}
          onDone={() => {
            closeCrop();
            void go();
          }}
        />
      )}
    </>
  );
}

/* ถามก่อนทับปกที่คนจับคู่และครอปไว้เอง หลังดึงใหม่แล้วกดจับคู่ · วางปกบนชั้นกับปกใหม่ข้างกัน (BUGS ข้อ 794) */
import JavCode from "../../components/JavCode";
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import { IbBack, IbTick, IcClose } from "../../components/icons";
import { javApi, posterApi, thumbUrl, type Geometry } from "../../lib/api";

export type OverSay = "over" | "keep" | "no";

type Pics = { old: string | null; now: string | null };

/** เตรียมสองรูปครั้งเดียวตอนกดจับคู่ · ทำในหน้าต่างไม่ได้ React วาดซ้ำแล้วรูปใหม่ของรอบแรกถูกลบ */
export async function overPics(code: string, path: string, geo: Geometry): Promise<Pics> {
  const [old, now] = await Promise.all([
    javApi.coverOnShelf(code).catch(() => null),
    posterApi.view(path, geo).then(
      (v) => v.preview,
      () => null,
    ),
  ]);
  return { old: thumbUrl(old), now: thumbUrl(now) };
}

export default function CoverOverAsk(p: { code: string; load: Promise<Pics>; onSay: (say: OverSay) => void }) {
  const { code, load, onSay } = p;
  const [pics, setPics] = useState<Pics | null>(null);
  useEffect(() => {
    let live = true;
    void load.then((x) => {
      if (live) setPics(x);
    });
    return () => {
      live = false;
    };
  }, [load]);
  const pic = (label: string, src: string | null | undefined, at: string) => (
    <figure className="cover-over-fig" data-cover-over={at}>
      {src ? (
        <img src={src} alt="" draggable={false} />
      ) : (
        <span className={pics ? "jcov-empty" : "skel"} aria-label={pics ? "เปิดรูปไม่ได้" : "กำลังเปิดรูป"} />
      )}
      <figcaption>{label}</figcaption>
    </figure>
  );
  return (
    <Dialog
      open
      confirm
      kind="work"
      width={620}
      onClose={() => onSay("no")}
      title={
        <>
          <JavCode>{code}</JavCode> จับคู่และครอปเองไว้แล้ว ทับภาพเดิมไหม
        </>
      }
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => onSay("no")}>
            <IcClose size={13} />
            ยกเลิก
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            title="ปกบนชั้นไม่เปลี่ยน เรื่องนี้ไม่ขึ้นว่ารอจับคู่อีก"
            onClick={() => onSay("keep")}
            data-cover-over-keep
          >
            <IbBack size={14} />
            เก็บภาพเดิม
          </button>
          <button
            type="button"
            className="btn btn-main"
            title="ปกบนชั้นเปลี่ยนเป็นปกใหม่ทันที"
            onClick={() => onSay("over")}
            data-cover-over-go
          >
            <IbTick size={14} />
            ทับด้วยปกใหม่
          </button>
        </>
      }
    >
      <div className="cover-over">
        {pic("ปกบนชั้นตอนนี้", pics?.old, "old")}
        {pic("ปกใหม่", pics?.now, "new")}
      </div>
    </Dialog>
  );
}

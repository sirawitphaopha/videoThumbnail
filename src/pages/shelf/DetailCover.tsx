/* แผงรายละเอียด รูปปกด้านบน กดดูเต็มจอ สลับปกตั้งกับปกนอน เมนูคลิกขวาของปกหนังผู้ใหญ่ · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import { useState } from "react";
import { Image as LuImage } from "lucide-react";
import CtxMenu from "../../components/CtxMenu";
import HoverBig from "../../components/HoverBig";
import { IbNext, IbSave, IcDownload, IcLike, Swap } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { thumbUrl, type LinkedCover, type Movie } from "../../lib/api";
import { artRatio } from "../../lib/coverRatio";
import { useMovieFrame } from "../../lib/frames";
import { actressLabel, saveCoverAs, useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import JavActressCrop, { resolveMovieCoverPath } from "./JavActressCrop";

export function DetailCover(p: {
  m: Movie;
  adult?: boolean;
  showFrames: boolean;
  /** ปกอีกแนวของเรื่องเดียวกัน มีแล้วมีปุ่มสลับ */
  other: LinkedCover | null;
  onFlip: () => void;
  onOpenBatch?: () => void;
}) {
  const { m, other } = p;
  const toast = useToast();
  const src = thumbUrl(m.thumb);
  /** ภาพที่โหลดไม่ขึ้น จำเป็นที่อยู่รูป เปลี่ยนรูปแล้วลองใหม่เอง */
  const [badSrc, setBadSrc] = useState<string | null>(null);
  const [coverCtx, setCoverCtx] = useState<{ x: number; y: number } | null>(null);
  const [actCrop, setActCrop] = useState<{ name: string; path: string } | null>(null);
  const { settings } = useSettings();
  const jav = useJavMeta();
  const javMeta = p.adult ? jav.map[m.id] : undefined;
  const actNames = (javMeta?.actresses ?? [])
    .map((a) => actressLabel(a, settings?.javNameMode ?? "romaji"))
    .filter(Boolean);
  const [firstAct] = actNames;
  const startActCrop = async (name: string) => {
    const path = await resolveMovieCoverPath(m, javMeta);
    if (!path) {
      toast({ kind: "info", title: "ยังไม่มีรูปปกของเรื่องนี้" });
      return;
    }
    setActCrop({ name, path });
  };
  const frame = useMovieFrame(m, p.showFrames && !src);
  // รูปต้นทางของตัวดูรูป · ปกจับคู่เปิดไฟล์ที่โปรแกรมเก็บไว้ หรือรูปต้นฉบับพร้อมค่าครอป · ปกในไฟล์หนังใช้ภาพที่มี
  const shownCover = m.shownLink ? ((m.linked ?? []).find((c) => c.thumb === m.thumb) ?? null) : null;
  // มีค่าครอปกับรูปต้นฉบับ เปิดจากต้นฉบับพร้อมค่าครอป ได้ภาพขนาดจริงของส่วนที่ครอป · ไฟล์ที่เก็บไว้ก่อน 19 ธ.ค. 2569 ถูกขยายตอนจับคู่ ดูที่ 100% ใหญ่เกินจริง (BUGS ข้อ 581 735)
  const linkedView = shownCover
    ? shownCover.source && shownCover.geo
      ? { path: shownCover.source, geo: shownCover.geo, name: m.name, folder: null }
      : {
          path: shownCover.file ?? shownCover.source,
          geo: shownCover.file ? null : shownCover.geo,
          name: m.name,
          folder: null,
        }
    : undefined;
  // รูปต้นฉบับทั้งใบของปกที่จับคู่ สลับดูกับภาพครอปในตัวดูรูป (BUGS ข้อ 403)
  const originalView = shownCover?.source
    ? { path: shownCover.source, geo: null, name: m.name + " ภาพจริง", folder: null }
    : undefined;
  return (
    <>
      {src && src !== badSrc ? (
        <div
          className={"dcover" + (other ? " flip" : "")}
          onContextMenu={(e) => {
            if (p.adult && (javMeta?.coverUrl || actNames.length > 0)) {
              e.preventDefault();
              setCoverCtx({ x: e.clientX, y: e.clientY });
            }
          }}
        >
          <HoverBig noPop clickOpen className="dpbig" src={src} name={m.name} view={linkedView} original={originalView}>
            <img
              className={"dposter" + ((m.coverAspect ?? 0) >= 1 ? " wide" : "")}
              style={
                (m.coverAspect ?? 0) < 1
                  ? { width: 300 * artRatio(m.coverAspect, p.adult) }
                  : { maxWidth: 300 * m.coverAspect! }
              }
              src={src}
              alt={"โปสเตอร์ " + m.name}
              onError={() => setBadSrc(src)}
            />
          </HoverBig>
          {other && (
            <button
              type="button"
              className="dcover-next"
              onClick={p.onFlip}
              aria-label={(m.coverAspect ?? 0) >= 1 ? "ดูปกตั้ง" : "ดูปกนอน"}
              title={(m.coverAspect ?? 0) >= 1 ? "ถัดไป ดูปกตั้ง" : "ถัดไป ดูปกนอน"}
              data-dcover-next
            >
              <IbNext size={16} />
            </button>
          )}
        </div>
      ) : frame.url ? (
        <div data-frame>
          <img className="dposter wide" src={thumbUrl(frame.url) ?? undefined} alt="" />
          <div className="small" style={{ textAlign: "center", marginTop: 6 }}>
            ภาพจากหนัง ยังไม่ใช่ปก
          </div>
        </div>
      ) : (
        <div ref={frame.ref} className="dposter none">
          <Swap
            L={LuImage}
            c={
              <svg
                width="34"
                height="34"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#c99aad"
                strokeWidth="2"
                aria-hidden="true"
              >
                <rect x="4" y="3" width="16" height="18" rx="2" />
                <path d="M8 15l3-3 2 2 3-3 2 2" />
              </svg>
            }
          />
          ยังไม่มีโปสเตอร์
        </div>
      )}
      {p.adult && coverCtx && (
        <CtxMenu
          menu="jav-detail-cover"
          title={javMeta?.code || m.name}
          x={coverCtx.x}
          y={coverCtx.y}
          onClose={() => setCoverCtx(null)}
          groups={[
            [
              ...(firstAct && actNames.length === 1
                ? [
                    {
                      id: "act-photo",
                      label: `สร้างรูปนักแสดง (${firstAct})`,
                      icon: <IcLike size={15} />,
                      run: () => void startActCrop(firstAct),
                    },
                  ]
                : actNames.length > 1
                  ? [
                      {
                        id: "act-photo",
                        label: "สร้างรูปนักแสดงจากปกนี้",
                        icon: <IcLike size={15} />,
                        sub: actNames.map((nm) => ({ id: `act:${nm}`, label: nm, run: () => void startActCrop(nm) })),
                      },
                    ]
                  : []),
              ...(javMeta?.coverUrl
                ? [
                    {
                      id: "dl",
                      label: "ดาวน์โหลดรูปปก",
                      icon: <IbSave size={15} />,
                      run: () =>
                        void saveCoverAs(javMeta.coverUrl, javMeta.code || m.name).then(
                          (s) => {
                            if (s) toast({ kind: "ok", title: "บันทึกรูปปกแล้ว", detail: s });
                          },
                          (e) => toast({ kind: "bad", title: "ดาวน์โหลดรูปปกไม่สำเร็จ", detail: String(e) }),
                        ),
                    },
                  ]
                : []),
              ...(p.onOpenBatch
                ? [{ id: "fetch", label: "ดึงข้อมูลจากรหัส", icon: <IcDownload size={15} />, run: p.onOpenBatch }]
                : []),
            ],
          ]}
        />
      )}
      {actCrop && (
        <JavActressCrop actressName={actCrop.name} imagePath={actCrop.path} onClose={() => setActCrop(null)} />
      )}
    </>
  );
}

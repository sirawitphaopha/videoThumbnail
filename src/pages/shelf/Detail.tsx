/* ชั้นวาง แผงรายละเอียดด้านขวา โครงของแผงกับข้อมูลไฟล์ · แต่ละส่วนอยู่ไฟล์ของตัวเอง (BUGS ข้อ 739)
   DetailCover รูปปก · DetailName ชื่อไฟล์กับข้อมูลไฟล์ · DetailActions แถวปุ่ม · DetailLink ปกจับคู่ · DetailLinkTools ปุ่มใต้ปก · DetailPairs เสียงซับที่จับคู่ · DetailStatus สถานะไฟล์ · DetailFrames ปุ่มเล่นกับเฟรม */
import { useLayoutEffect, useState } from "react";
import { useSlideIn } from "../../lib/slideIn";
import { X as LuX } from "lucide-react";
import { Swap } from "../../components/icons";
import type { Page } from "../../components/Sidebar";
import { CardIcon, Phr } from "../../components/ui";
import { requestActress } from "../../lib/actressNav";
import type { Movie } from "../../lib/api";
import { kindOf } from "../../lib/status";
import type { CheckReq } from "../check/CheckPage";
import type { PosterStart } from "../poster/PosterPage";
import { DetailActions } from "./DetailActions";
import { DetailCover } from "./DetailCover";
import { FramesCard } from "./DetailFrames";
import { LinkCard, LinkWhere } from "./DetailLink";
import { LinkTools } from "./DetailLinkTools";
import { DetailName, FileFacts, useDetailRename } from "./DetailName";
import { PairCard } from "./DetailPairs";
import { StatusCard } from "./DetailStatus";
import { EncodeLine } from "./EncodeMark";
import { JavDetailCard } from "./JavParts";
import { coverMerge, useLinkFound } from "./useLinkCard";

/* ---------- แผงรายละเอียด (ต้นแบบบรรทัด 388–426) ---------- */
type DetailProps = {
  m: Movie;
  adult?: boolean;
  /** ตัวกรองที่ใช้อยู่ ชิปที่กรองอยู่ไฮไลต์ (BUGS ข้อ 584.36) */ javActive?: {
    actress: string;
    studio: string;
    label: string;
    series: string;
    tag: string;
  };
  onFilterActress?: (name: string) => void;
  onFilterStudio?: (name: string) => void;
  onFilterLabel?: (name: string) => void;
  onFilterSeries?: (name: string) => void;
  onFilterTag?: (tag: string) => void;
  onOpenBatch?: () => void;
  onOpenRename?: () => void;
  renameAsk?: boolean;
  onRenameAsked?: () => void;
  unlinkAsk?: boolean;
  onUnlinkAsked?: () => void;
  showFrames: boolean;
  scanning: boolean;
  reminder: number;
  onPage: (pg: Page) => void;
  onCheck: (r: CheckReq) => void;
  onGraph: (path: string) => void;
  onBitrate: (path: string) => void;
  onAv: (path: string) => void;
  onPoster: (path: string) => void;
  onMerge: (path: string, image: PosterStart) => void;
  onInfo: () => void;
  onPlay: () => void;
  onWatch: (fromStart?: boolean) => void;
  onGrab: () => void;
  onReveal: () => void;
  onClose: () => void;
};

export function Detail(p: DetailProps) {
  const { m: m0 } = p;
  const box = useSlideIn<HTMLElement>();
  // เรื่องใหม่เริ่มอ่านจากบนสุด
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0);
  }, [box, m0.id]);
  // ปุ่มถัดไปบนปก สลับปกตั้งกับปกนอนของปกจับคู่ เฉพาะเรื่องที่มีทั้งสองแบบ (BUGS ข้อ 584.161 พี่กัน "กดถัดไปเเล้วรูปปกเเนวนอนจะมา")
  // จำเป็นเลขเรื่อง เปลี่ยนเรื่องแล้วกลับเป็นปกแรก
  const [flipped, setFlipped] = useState<string | null>(null);
  const flip = flipped === m0.id;
  const other = m0.shownLink
    ? ((m0.linked ?? []).find((c) => c.orient !== m0.shownLink?.orient && c.thumb !== m0.thumb) ?? null)
    : null;
  const m = flip && other ? { ...m0, shownLink: other, thumb: other.thumb, coverAspect: other.aspect } : m0;
  return (
    <aside ref={box} className="detail" aria-label="รายละเอียดไฟล์" data-detail data-over={p.adult ? "" : undefined}>
      <div className="dhead">
        <span>รายละเอียดไฟล์</span>
        <button
          type="button"
          className="dclose"
          onClick={p.onClose}
          aria-label="ปิดแผงรายละเอียด"
          title={p.adult ? "ปิดแผงรายละเอียด" : "ปิดแผงรายละเอียด ชั้นวางกว้างขึ้น"}
          data-detailclose
        >
          <Swap
            L={LuX}
            c={
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            }
          />
        </button>
      </div>
      <DetailCover
        m={m}
        adult={p.adult}
        showFrames={p.showFrames}
        other={other}
        onFlip={() => setFlipped(flip ? null : m0.id)}
        onOpenBatch={p.onOpenBatch}
      />
      {/* key ต่อเรื่อง สลับเรื่องแล้วสร้างปุ่มใหม่ ไม่ใช้ปุ่มเดิมซ้ำ (เดิมปุ่มชมพูค่อย ๆ เปลี่ยนเป็นเขียวตอนสลับเรื่อง)
          ช่องรูปปกอยู่นอกนี้ ไม่ถูกสร้างใหม่ รูปจึงไม่กะพริบตอนเปลี่ยนเรื่อง (BUGS ข้อ 873) */}
      <DetailBody key={m.id} {...p} m={m} />
    </aside>
  );
}

/** ทุกอย่างใต้รูปปก */
function DetailBody(p: DetailProps) {
  const { m } = p;
  const cover = m.linked?.length ? (m.shownLink ?? m.linked[0]) : undefined;
  const found = useLinkFound(cover);
  const merge = cover ? coverMerge(m, cover, found, p.onMerge) : null;
  // ยังไม่ได้ห่อเป็น MKV มีปุ่มห่อปุ่มเดียว มีปกจับคู่แล้วใส่รูปนั้นให้เลย รูปหายแล้วค่อยให้เลือกเอง (BUGS ข้อ 872.1)
  const unwrapped = kindOf(m, p.reminder) === "info";
  const wrap = () => (merge && !merge.block ? merge.run() : p.onPoster(m.path));
  const openActress = (name: string) => {
    requestActress(name);
    p.onPage("actresses");
  };
  const rn = useDetailRename(m, p.scanning, p.renameAsk, p.onRenameAsked);
  return (
    <>
      {cover && (
        <LinkTools
          m={m}
          c={cover}
          found={found}
          onPage={p.onPage}
          removeAsk={p.unlinkAsk}
          onRemoveAsked={p.onUnlinkAsked}
        />
      )}
      <DetailName m={m} rn={rn} />
      <EncodeLine m={m} />
      {/* คลังหนังผู้ใหญ่ การ์ดข้อมูลเรื่องขึ้นก่อนข้อมูลไฟล์ ไม่ต้องเลื่อนผ่านขนาดไฟล์กับแทร็กก่อน (BUGS ข้อ 583.6 แคลร์ลองใช้จริงแล้วการ์ดอยู่ล่างสุดของแผง) */}
      {p.adult && (
        <JavDetailCard
          m={m}
          active={p.javActive}
          onFilterActress={p.onFilterActress}
          onFilterStudio={p.onFilterStudio}
          onFilterLabel={p.onFilterLabel}
          onFilterSeries={p.onFilterSeries}
          onFilterTag={p.onFilterTag}
          onOpenBatch={p.onOpenBatch}
          onOpenRename={p.onOpenRename}
          onOpenActress={openActress}
        />
      )}
      <FileFacts m={m} />
      <StatusCard
        m={m}
        reminder={p.reminder}
        onCheck={p.onCheck}
        onPoster={wrap}
        beside={cover && unwrapped ? <LinkWhere m={m} c={cover} beside /> : null}
      />
      {/* ปกเสียไม่ใช่อ่านไฟล์ไม่ได้ การ์ดสภาพไฟล์ยังอยู่ บอกสั้น ๆ ต่อใต้ (AUDIT ข้อ 47) · ข้อความจากเครื่องมืออยู่ใน title */}
      {m.coverError && !m.missing && !m.error && (
        <div className="stat warn" data-cover-error title={m.coverError}>
          <CardIcon kind="warn" />
          <div>
            <b>ทำภาพปกไม่ได้</b>
            <Phr>{"รูปปกที่แนบในไฟล์อาจเสีย\nส่วนภาพ เสียง และซับอ่านได้ครบ"}</Phr>
          </div>
        </div>
      )}
      {(m.pairs?.length ?? 0) > 0 && <PairCard m={m} onEdit={() => p.onAv(m.path)} />}
      <FramesCard m={m} onPage={p.onPage} onMerge={p.onMerge} />
      {cover && <LinkCard m={m} c={cover} found={found} merge={unwrapped ? null : merge} besideWrap={unwrapped} />}
      <DetailActions {...p} m={m} renameBlock={rn.block} onRename={rn.start} />
    </>
  );
}

/* ชั้นวาง แผงรายละเอียดด้านขวา โครงของแผงกับข้อมูลไฟล์ · แต่ละส่วนอยู่ไฟล์ของตัวเอง (BUGS ข้อ 739)
   DetailCover รูปปก · DetailName ชื่อไฟล์กับข้อมูลไฟล์ · DetailActions แถวปุ่ม · DetailLink ปกจับคู่ · DetailPairs เสียงซับที่จับคู่ · DetailStatus สถานะไฟล์ · DetailFrames ปุ่มเล่นกับเฟรม */
import { useState } from "react";
import { X as LuX } from "lucide-react";
import { Swap } from "../../components/icons";
import type { Page } from "../../components/Sidebar";
import { CardIcon, Phr } from "../../components/ui";
import { requestActress } from "../../lib/actressNav";
import type { Movie } from "../../lib/api";
import type { CheckReq } from "../check/CheckPage";
import type { PosterStart } from "../poster/PosterPage";
import { DetailActions } from "./DetailActions";
import { DetailCover } from "./DetailCover";
import { FramesCard } from "./DetailFrames";
import { LinkCard } from "./DetailLink";
import { DetailName, FileFacts, useDetailRename } from "./DetailName";
import { PairCard } from "./DetailPairs";
import { StatusCard } from "./DetailStatus";
import { JavDetailCard } from "./JavParts";

/* ---------- แผงรายละเอียด (ต้นแบบบรรทัด 388–426) ---------- */
export function Detail(p: {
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
}) {
  const { m: m0 } = p;
  // ปุ่มถัดไปบนปก สลับปกตั้งกับปกนอนของปกจับคู่ เฉพาะเรื่องที่มีทั้งสองแบบ (BUGS ข้อ 584.161 พี่กัน "กดถัดไปเเล้วรูปปกเเนวนอนจะมา")
  const [flip, setFlip] = useState(false);
  const other = m0.shownLink
    ? ((m0.linked ?? []).find((c) => c.orient !== m0.shownLink?.orient && c.thumb !== m0.thumb) ?? null)
    : null;
  const m = flip && other ? { ...m0, shownLink: other, thumb: other.thumb, coverAspect: other.aspect } : m0;
  const cover = m.linked?.length ? (m.shownLink ?? m.linked[0]) : undefined;
  const openActress = (name: string) => {
    requestActress(name);
    p.onPage("actresses");
  };
  const rn = useDetailRename(m, p.scanning, p.renameAsk, p.onRenameAsked);
  return (
    <aside className="detail" aria-label="รายละเอียดไฟล์" data-detail>
      <div className="dhead">
        <span>รายละเอียดไฟล์</span>
        <button
          type="button"
          className="dclose"
          onClick={p.onClose}
          aria-label="ปิดแผงรายละเอียด"
          title="ปิดแผงรายละเอียด ชั้นวางกว้างขึ้น"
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
        onFlip={() => setFlip((f) => !f)}
        onOpenBatch={p.onOpenBatch}
      />
      <DetailName m={m} rn={rn} />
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
      <StatusCard m={m} reminder={p.reminder} onCheck={p.onCheck} onPoster={() => p.onPoster(m.path)} />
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
      {cover && (
        <LinkCard
          m={m}
          c={cover}
          onPage={p.onPage}
          onMerge={p.onMerge}
          removeAsk={p.unlinkAsk}
          onRemoveAsked={p.onUnlinkAsked}
        />
      )}
      <DetailActions {...p} m={m} renameBlock={rn.block} onRename={rn.start} />
    </aside>
  );
}

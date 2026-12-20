/* แผงรายละเอียด แถวปุ่มของไฟล์ เล่น เปลี่ยนชื่อ เปลี่ยนโปสเตอร์ ตรวจ เปิดหน้าอื่น · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import type { ReactNode } from "react";
import {
  AudioLines as LuAudioLines,
  Folder as LuFolder,
  Info as LuInfo,
  SlidersVertical as LuSlidersVertical,
} from "lucide-react";
import { IbPencil, IcBitrate, IcCheck, IcPoster, Swap } from "../../components/icons";
import type { Page } from "../../components/Sidebar";
import type { Movie } from "../../lib/api";
import type { CheckReq } from "../check/CheckPage";
import { PlayButtons } from "./DetailFrames";
import { LinkPairButton } from "./DetailLink";

/** ปุ่มหนึ่งปุ่ม · why คือเหตุผลที่กดไม่ได้ ขึ้นตอนชี้ */
function Act({
  why,
  onClick,
  children,
  ...rest
}: {
  why?: string | null;
  onClick: () => void;
  children: ReactNode;
  "data-shelfgraph"?: boolean;
  "data-shelfav"?: boolean;
  "data-shelfbitrate"?: boolean;
}) {
  return (
    <button
      type="button"
      className={"btn " + (why ? "btn-wait" : "btn-ghost")}
      aria-disabled={!!why || undefined}
      title={why ?? undefined}
      onClick={() => {
        if (!why) onClick();
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

/** ไอคอน Lucide กับไอคอนชุดเดิมของปุ่มในแถว */
function Ico({ L, children }: { L: typeof LuInfo; children: ReactNode }) {
  return (
    <Swap
      L={L}
      c={
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          {children}
        </svg>
      }
    />
  );
}

export function DetailActions(p: {
  m: Movie;
  renameBlock: string | null;
  onRename: () => void;
  onPage: (pg: Page) => void;
  onCheck: (r: CheckReq) => void;
  onGraph: (path: string) => void;
  onBitrate: (path: string) => void;
  onAv: (path: string) => void;
  onPoster: (path: string) => void;
  onInfo: () => void;
  onPlay: () => void;
  onWatch: (fromStart?: boolean) => void;
  onGrab: () => void;
  onReveal: () => void;
}) {
  const { m } = p;
  const gone = m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : null;
  return (
    <div className="actions">
      {/* ปุ่มเล่นในแผงรายละเอียด เลือกได้ว่าดูในโปรแกรมหรือโปรแกรมข้างนอก ไม่ใช้ดับเบิลคลิก (BUGS ข้อ 170 · ROADMAP 28.27.3) */}
      <PlayButtons m={m} onWatch={p.onWatch} onGrab={p.onGrab} onPlay={p.onPlay} />
      <Act why={p.renameBlock && "เปลี่ยนชื่อไม่ได้ " + p.renameBlock} onClick={p.onRename}>
        <IbPencil size={15} />
        เปลี่ยนชื่อ
      </Act>
      <Act why={gone} onClick={() => p.onPoster(m.path)}>
        <IcPoster size={15} />
        เปลี่ยนโปสเตอร์
      </Act>
      <Act onClick={() => p.onCheck({ ids: [m.id] })}>
        <IcCheck size={15} />
        ตรวจไฟล์
      </Act>
      <Act why={gone} onClick={p.onInfo}>
        <Ico L={LuInfo}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6M12 7.5h.01" />
        </Ico>
        MediaInfo
      </Act>
      <Act onClick={p.onReveal}>
        <Ico L={LuFolder}>
          <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
        </Ico>
        เปิดโฟลเดอร์
      </Act>
      {!m.linked?.length && <LinkPairButton m={m} onPage={p.onPage} />}
      {/* ปุ่มที่ 7 กราฟเสียง คู่กับปุ่มที่ 8 เสียงและซับ (มอคอัปเสียงและซับ *"แผงขวาของชั้นวางเพิ่มปุ่มที่ 8 คู่กับกราฟเสียง"*) */}
      <Act
        why={gone ?? (m.audio.length === 0 ? "ไฟล์นี้ไม่มีแทร็กเสียง" : null)}
        onClick={() => p.onGraph(m.path)}
        data-shelfgraph
      >
        <Ico L={LuAudioLines}>
          <path d="M3 12h2M7 7v10M11 4v16M15 8v8M19 10v4" />
        </Ico>
        กราฟเสียง
      </Act>
      <Act why={gone} onClick={() => p.onAv(m.path)} data-shelfav>
        <Ico L={LuSlidersVertical}>
          <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
        </Ico>
        เสียงและซับ
      </Act>
      {/* ปุ่ม Bitrate (พี่กันสั่ง 10 พ.ย. 2569 "บิตเรต ภาษาอังกฤษ") เปิดหน้าบิตเรตพร้อมไฟล์นี้ ไฟล์มีหลายแทร็กหน้าบิตเรตถามก่อน · ไม่มีวิดีโอก็ดูบิตเรตเสียงได้ (พี่กันสั่ง 10 พ.ย. 2569 "เพิ่ม สามารถกดดูบิตเรตได้จาก ชั้นหนัง หน้าโปรไฟล์") */}
      <Act why={gone} onClick={() => p.onBitrate(m.path)} data-shelfbitrate>
        <IcBitrate size={15} />
        Bitrate
      </Act>
    </div>
  );
}

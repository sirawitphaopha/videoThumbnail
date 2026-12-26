/* เมนูท่า สมุดสะสมท่าของคลังหนังผู้ใหญ่ (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.8 1.86)
   การ์ดใบละท่า ท่าที่ยังไม่เจอเป็นสีจาง กดแล้วเห็นแบบย่อย วิธีดูท่า และนักแสดงที่เจอบ่อยในแผงขวา */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { IbTick, IcPlus, IcRefresh, IcUnknown } from "../../components/icons";
import { IcPose } from "../../components/icons/scene";
import { IcByList, IcByMost } from "../../components/icons/tagging";
import InfoTip from "../../components/InfoTip";
import PoseArtSeg from "../../components/PoseArtSeg";
import { Seg } from "../../components/ui";
import { TAG_SET_DEFAULT } from "../../lib/api";
import { usePageActive } from "../../lib/pageActive";
import { bestFace } from "../../lib/poses/bestFace";
import { usePoseBook } from "../../lib/poses/poseBook";
import { usePoseStats } from "../../lib/poses/usePoseStats";
import { useSettings } from "../../lib/settings";
import { tip } from "../../lib/tips";
import "../../styles/poses.css";
import PoseAdd from "./PoseAdd";
import PoseDetail, { type PlayAll } from "./PoseDetail";
import PoseFace from "./PoseFace";
import { collected, countText, poseItems, type PoseItem, type PoseOrder } from "./posesCalc";

export default function PosesPage({ onPlay }: { onPlay: PlayAll }) {
  const active = usePageActive(),
    { stats, failed, partial, reload } = usePoseStats(),
    book = usePoseBook(),
    { settings } = useSettings(),
    set = { ...TAG_SET_DEFAULT, ...settings?.filmTag },
    [order, setOrder] = useState<PoseOrder>("list"),
    [open, setOpen] = useState<string | null>(null),
    [adding, setAdding] = useState(false),
    items = useMemo(() => poseItems(book.list, stats, order), [book.list, stats, order]),
    { got, of } = collected(items),
    cur = items.find((x) => x.name === open) ?? null;
  // แผงขวากางแล้วกริดแคบลง การ์ดที่กดตกไปแถวล่าง ๆ เลื่อนให้ยังเห็นอยู่
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (open) grid.current?.querySelector(`[data-ps-card="${CSS.escape(open)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <div className="ps-page" data-poses data-state={failed ? "failed" : stats ? "ready" : "loading"}>
      <div className="ps-bar">
        <b className="ps-title">
          <IcPose size={18} />
          ท่า
        </b>
        <span className="ps-got" data-ps-got={stats ? got : undefined}>
          <IbTick size={14} />
          เก็บได้ {stats ? got : "–"} จาก {of} ท่า
          <i aria-hidden="true">
            <i style={{ width: `${(got / Math.max(1, of)) * 100}%` }} />
          </i>
        </span>
        <Seg
          small
          label="เรียงการ์ด"
          value={order}
          onChange={setOrder}
          options={[
            {
              value: "list",
              label: (
                <>
                  <IcByList size={14} /> ตามรายชื่อ
                </>
              ),
            },
            {
              value: "often",
              label: (
                <>
                  <IcByMost size={14} /> เจอบ่อยก่อน
                </>
              ),
            },
          ]}
        />
        <PoseArtSeg />
        <InfoTip title="เมนูท่า" tip={tip("poses.PAGE")} />
        <span className="ps-fill" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(true)} data-ps-add>
          <IcPlus />
          เพิ่มท่า
        </button>
      </div>
      {!!failed && (
        <div className="ps-note" role="alert" data-ps-failed>
          <IcUnknown size={18} />
          <span>
            <b>อ่านแท็กที่ติดไว้ไม่ได้</b> จึงยังไม่รู้ว่าเจอท่าไหนบ้าง
          </span>
          <code title={String(failed)}>{String(failed)}</code>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void reload()}>
            <IcRefresh />
            อ่านใหม่
          </button>
        </div>
      )}
      {!!book.failed && (
        <div className="ps-note" role="alert" data-ps-bookfail>
          <IcUnknown size={18} />
          <span>
            <b>อ่านชื่อกับท่าที่เพิ่มเองไม่ได้</b> ตอนนี้จึงเห็นเฉพาะท่าที่มากับโปรแกรม
          </span>
          <code title={String(book.failed)}>{String(book.failed)}</code>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void book.reload()}>
            <IcRefresh />
            อ่านใหม่
          </button>
        </div>
      )}
      {partial && (
        <div className="ps-note">
          <IcUnknown size={18} />
          <span>อ่านฉากที่จำเองไม่ได้ ตัวเลขในหน้านี้จึงนับเฉพาะที่ติดในหน้าติดแท็ก</span>
        </div>
      )}
      <div className="ps-body">
        <div className="ps-grid" ref={grid} data-ps-grid>
          {items.map((x) => (
            <Card
              key={x.name}
              x={x}
              label={book.label(x.name)}
              art={book.art[x.name]}
              mode={set.art}
              on={x.name === open}
              loading={!stats && !failed}
              onOpen={() => setOpen(x.name === open ? null : x.name)}
            />
          ))}
        </div>
        {active && cur && (
          <PoseDetail
            key={cur.name}
            x={cur}
            book={book}
            mode={set.art}
            onPlay={onPlay}
            onOpen={setOpen}
            onClose={() => setOpen(null)}
          />
        )}
      </div>
      {adding && (
        <PoseAdd
          onClose={() => setAdding(false)}
          onAdded={(name) => {
            setAdding(false);
            setOpen(name);
          }}
        />
      )}
    </div>
  );
}

type CardProps = {
  x: PoseItem;
  label: string;
  art?: string;
  mode: "video" | "drawing";
  on: boolean;
  loading: boolean;
  onOpen: () => void;
};
function Card({ x, label, art, mode, on, loading, onOpen }: CardProps) {
  const face = useMemo(() => bestFace(x.sum), [x.sum]);
  return (
    <button
      type="button"
      className={"ps-card" + (on ? " on" : "") + (x.sum || loading ? "" : " none")}
      aria-pressed={on}
      title={x.means || label}
      onClick={onOpen}
      data-ps-card={x.name}
    >
      <PoseFace pose={x.name} art={art} mode={mode} face={face} />
      <b>{label}</b>
      <small>{x.means}</small>
      {loading ? <span className="skel ps-count" /> : <em className="ps-count">{countText(x.sum)}</em>}
    </button>
  );
}

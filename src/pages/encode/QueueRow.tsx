/* หนึ่งเรื่องในคิว ภาพ ชื่อ ของเดิมไปเป็นของใหม่ สภาพ และปุ่มของเรื่องนั้น (BUGS ข้อ 1069)
   กดแถวคือเลือกมาตั้งค่า ปุ่มในแถวไม่นับเป็นการเลือก */
import { ArrowRight } from "lucide-react";
import { memo } from "react";
import { IbCrop, IbDrag, IcRefresh, Swap } from "../../components/icons";
import { IcFilmRoll, IcInterlace } from "../../components/icons/encode";
import { CardIcon, Phr, Skel } from "../../components/ui";
import type { EncodeItem, EncodeTable } from "../../lib/api";
import { sourceLine, targetLine } from "../../lib/encode/describe";
import { exeById, exeTitle } from "../../lib/encode/exeList";
import { useExes } from "../../lib/encode/exes";
import { barsOf, scanFix } from "../../lib/encode/filters";
import { filtersOf } from "../../lib/encode/filtersOff";
import { exeMark } from "./exe/exeMarks";
import RowActs, { type RowDo } from "./RowActs";
import Kept from "./segment/Kept";
import DynamicHint from "./dynamic/DynamicHint";
import SegmentHint from "./segment/SegmentHint";
import RowStatus from "./RowStatus";
import RowThumb from "./RowThumb";

export const ARROW = (
  <Swap
    L={ArrowRight}
    c={
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden="true"
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    }
  />
);

type Props = {
  it: EncodeItem;
  table: EncodeTable | null;
  cover: string | null;
  selected: boolean;
  /** เส้นบอกจุดที่จะวาง */
  drop: "before" | "after" | null;
  dragged: boolean;
  onPick: (id: string, keys?: React.MouseEvent | React.KeyboardEvent) => void;
  onGrab: (id: string, e: React.PointerEvent<HTMLElement>) => void;
  onNudge: (id: string, e: React.KeyboardEvent) => void;
  doIt: RowDo;
};

const flag = (on: boolean) => (on ? "" : undefined);

function QueueRow({ it, table, cover, selected, drop, dragged, onPick, onGrab, onNudge, doIt }: Props) {
  const reading = !it.source && !it.bad;
  return (
    <div
      className={
        "encrow s-" + it.state + (selected ? " on" : "") + (drop ? ` drop-${drop}` : "") + (dragged ? " dragged" : "")
      }
      role="option"
      aria-selected={selected}
      tabIndex={0}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("button")) onPick(it.id, e);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        onPick(it.id, e);
      }}
      data-enc-row={it.id}
      data-state={it.state}
      data-sel={flag(selected)}
      data-reading={flag(reading)}
      data-bad={flag(!!it.bad)}
    >
      <button
        type="button"
        className="enc-grip"
        aria-label={`ย้ายลำดับ ${it.title} กดลูกศรขึ้นหรือลง`}
        title="ลากเพื่อสลับลำดับ"
        onPointerDown={(e) => onGrab(it.id, e)}
        onKeyDown={(e) => onNudge(it.id, e)}
        data-enc-grip
      >
        <IbDrag size={14} />
      </button>
      <RowThumb it={it} cover={cover} />
      <div className="encrow-main">
        <div className="encrow-t" data-elip title={it.job.src} data-enc-title>
          {it.title}
        </div>
        {it.source ? (
          <div className="encrow-io">
            <span data-elip title={sourceLine(it.source)} data-enc-from>
              {sourceLine(it.source)}
            </span>
            {ARROW}
            <b data-elip data-enc-to>
              {targetLine(it, table)}
            </b>
            <Hints it={it} />
          </div>
        ) : (
          <div className="encrow-io">{reading ? <Skel w="72%" h={11} /> : <span data-elip>{it.job.src}</span>}</div>
        )}
        <RowStatus it={it} />
      </div>
      <RowActs it={it} doIt={doIt} />
      <Why it={it} doIt={doIt} />
      <Kept it={it} onDrop={doIt.dropSegments} />
    </div>
  );
}

/** เจออะไรในไฟล์ที่ยังไม่ได้ใช้ ปุ่มกดใช้อยู่แผงขวา · HDR บอกอยู่ในบรรทัดของต้นฉบับแล้ว */
function Hints({ it }: { it: EncodeItem }) {
  if (it.state === "done" || it.state === "work") return null;
  const bars = barsOf(it.look) && !it.job.crop,
    scan = !!scanFix(it.look) && !filtersOf(it.job.spec.picture).scan,
    film = it.look?.scan.kind === "telecine";
  return (
    <>
      {bars && (
        <span className="enc-hint" title="เจอขอบดำ เลือกเรื่องนี้แล้วกดตัดตามนี้ในหัวข้อปรับภาพ" data-enc-hint="crop">
          <IbCrop size={12} />
          ขอบดำ
        </span>
      )}
      {scan && (
        <span className="enc-hint" title={it.look?.scan.text} data-enc-hint="scan">
          {film ? <IcFilmRoll size={12} /> : <IcInterlace size={12} />}
          {film ? "ฟิล์ม" : "สลับเส้น"}
        </span>
      )}
      <DynamicHint it={it} />
      <SegmentHint it={it} />
      {it.job.spec.video.exe && <ExeHint id={it.job.spec.video.exe} />}
    </>
  );
}

/** เรื่องนี้เลือกตัวเข้ารหัสที่เพิ่มเองไว้ ใช้ไม่ได้แล้วบอกตั้งแต่ในแถว (แผน encode ชั้น 3.2) */
function ExeHint({ id }: { id: string }) {
  const { list } = useExes(),
    own = exeById(list, id);
  if (!list) return null;
  const why = own ? own.why : "ตัวเข้ารหัสที่เลือกไว้ไม่อยู่ในรายชื่อแล้ว";
  return (
    <span
      className={"enc-hint" + (why ? " bad" : "")}
      title={why || `เข้ารหัสด้วย ${exeTitle(own!.exe)}`}
      data-enc-hint="exe"
    >
      {exeMark(own?.state ?? "gone", 12)}
      {own?.exe.name ?? "ไม่มีตัวเข้ารหัส"}
    </span>
  );
}

/** เหตุผลใต้แถว เรื่องที่พังค้างไว้จนกว่าจะลองใหม่หรือเอาออก */
function Why({ it, doIt }: { it: EncodeItem; doIt: RowDo }) {
  if (it.bad)
    return (
      <div className="encrow-why bad" role="alert" data-enc-why>
        <CardIcon kind="bad" />
        <span>
          <Phr>{it.bad}</Phr>
        </span>
      </div>
    );
  if (it.state === "fail" && it.problem)
    return (
      <div className="encrow-why bad" role="alert" data-enc-why>
        <CardIcon kind="bad" />
        <span>
          <b>{it.problem.title}</b> <Phr>{it.problem.detail.join("  ")}</Phr>
        </span>
        <button type="button" className="btn btn-ghost btn-xs" onClick={() => doIt.retry(it.id)} data-enc-retry>
          <IcRefresh size={13} />
          ลองใหม่
        </button>
      </div>
    );
  if (it.state === "done" && it.result?.notes.length)
    return (
      <div className="encrow-why" data-enc-notes>
        <CardIcon kind="warn" />
        <div>
          {it.result.notes.map((note) => (
            <div key={note}>
              <Phr>{note}</Phr>
            </div>
          ))}
        </div>
      </div>
    );
  return null;
}

export default memo(QueueRow);

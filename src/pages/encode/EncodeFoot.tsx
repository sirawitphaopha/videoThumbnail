/* แถบล่างของหน้า encode ทำพร้อมกันกี่เรื่อง เสร็จแล้วทำอะไร ขนาดรวม และปุ่มเดินคิว (BUGS ข้อ 1069)
   เริ่มไม่ได้บอกเหตุผลติดปุ่มเสมอ เหตุจากค่าที่ขัดกันกดแล้วพาไปเรื่องนั้น */
import Dropdown, { type DdOption } from "../../components/Dropdown";
import { IbPause, IbPlay, IbStop, IcClock, IcInfo, IcPlus } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { Keep, Switch } from "../../components/ui";
import type { EncodeAfter } from "../../lib/api";
import { estimateOf, useEstimates } from "../../lib/encode/estimates";
import { useSplitting, useWorkingPart } from "../../lib/encode/queue";
import { fmtSize } from "../../lib/format";
import { useHintQueue } from "../../lib/tagging/hintStore";
import { tip } from "../../lib/tips";
import type { EncodePg } from "./useEncodePage";
import { IcCalm, IcDrive, IcFlag, IcMinus, IcParallel, IcWarn } from "../../components/icons/encode";
import { afterMark } from "./marks";
import StartAt from "./auto/StartAt";

const AFTER: DdOption<EncodeAfter>[] = [
  { value: "", label: "ไม่ทำอะไร", icon: afterMark("") },
  { value: "sleep", label: "ให้เครื่องหลับ", icon: afterMark("sleep") },
  { value: "shutdown", label: "ปิดเครื่อง", icon: afterMark("shutdown") },
];
const JOBS_MAX = 8;

export default function EncodeFoot({ pg }: { pg: EncodePg }) {
  const { set, saveSet, queue, acts, setDlg } = pg;
  const jobs = (n: number) => {
    if (n >= 1 && n <= JOBS_MAX) void saveSet({ jobs: n });
  };
  return (
    <footer className="enc-foot">
      <div className="enc-opts">
        <div className="enc-opt">
          <span>
            <IcParallel size={14} />
            ทำพร้อมกัน
            <InfoTip title="ทำพร้อมกันกี่เรื่อง" tip={tip("encode.jobs")} />
          </span>
          <span className="enc-step" data-enc-jobs={set.jobs}>
            <button
              type="button"
              aria-label="ลดจำนวนเรื่องที่ทำพร้อมกัน"
              aria-disabled={set.jobs <= 1 || undefined}
              title={set.jobs <= 1 ? "น้อยที่สุดหนึ่งเรื่อง" : "ลด"}
              onClick={() => jobs(set.jobs - 1)}
              data-enc-jobs-less
            >
              <IcMinus size={12} />
            </button>
            <b>{set.jobs}</b>
            <button
              type="button"
              aria-label="เพิ่มจำนวนเรื่องที่ทำพร้อมกัน"
              aria-disabled={set.jobs >= JOBS_MAX || undefined}
              title={set.jobs >= JOBS_MAX ? "มากที่สุดแปดเรื่อง" : "เพิ่ม"}
              onClick={() => jobs(set.jobs + 1)}
              data-enc-jobs-more
            >
              <IcPlus size={12} />
            </button>
          </span>
        </div>
        <div className="enc-opt">
          <span>
            <IcCalm size={14} />
            ให้โปรแกรมอื่นก่อน
            <InfoTip title="ให้โปรแกรมอื่นใช้เครื่องก่อน" tip={tip("encode.priority")} />
          </span>
          <span data-enc-priority={set.priority}>
            <Switch
              on={set.priority === "idle"}
              label="ให้โปรแกรมอื่นใช้เครื่องก่อน"
              onChange={(on) => void saveSet({ priority: on ? "idle" : "normal" })}
            />
          </span>
        </div>
        <div className="enc-opt">
          <span>
            <IcFlag size={14} />
            เสร็จแล้ว
            <InfoTip title="เสร็จแล้วทำอะไร" tip={tip("encode.after")} />
          </span>
          <span data-enc-after={queue?.after ?? ""}>
            <Dropdown
              icon={afterMark(queue?.after ?? "")}
              label="เสร็จแล้วทำอะไร"
              value={queue?.after ?? ""}
              options={AFTER}
              onChange={(kind) => (kind === "shutdown" ? setDlg({ kind: "shutdown" }) : void acts.after(kind))}
            />
          </span>
        </div>
      </div>
      {/* เหตุที่เริ่มเองไม่ได้ยาว และสำคัญกว่ายอดรวม ใช้ที่เดียวกัน */}
      {queue?.missed && !queue.running ? <div className="enc-total" /> : <Total pg={pg} />}
      <Buttons pg={pg} />
      {queue?.running && <Overall pg={pg} />}
    </footer>
  );
}

/** ขนาดรวมที่คาดกับที่ว่าง หรือเหตุที่เริ่มไม่ได้ */
function Total({ pg }: { pg: EncodePg }) {
  const { waiting, items, drive, block, acts, queue, select } = pg,
    { got } = useEstimates(),
    // ใครเริ่มก่อนทำจนเสร็จก่อน (แผนแท็กฉากข้อ 1.76 BUGS ข้อ 1231)
    ai = !!useHintQueue().now?.jobs.some((j) => j.state === "work");
  const refused = acts.refused?.problem;
  if (!queue?.running && refused)
    return (
      <div className="enc-total bad" role="alert" data-enc-why-not>
        <b>
          <IcWarn size={14} />
          {refused.title}
        </b>
        <span>{refused.detail[0]}</span>
      </div>
    );
  if (!queue?.running && block)
    return (
      <div className={"enc-total" + (block.go ? " bad" : "")} data-enc-why-not>
        {block.go ? (
          <button
            type="button"
            className="enc-link bad"
            title={block.full ?? "ไปที่เรื่องนี้"}
            onClick={() => select.only(block.go!)}
          >
            <IcWarn size={14} />
            {block.text}
          </button>
        ) : (
          <span>
            <IcInfo size={13} />
            {block.text}
          </span>
        )}
      </div>
    );
  if (queue?.running && ai && !items.some((x) => x.state === "work"))
    return (
      <div
        className="enc-total"
        role="status"
        title="คิว AI ในหน้าติดแท็กเริ่มก่อน จบแล้วเริ่มแปลงให้เอง อยากแปลงเลยพักคิว AI ที่หน้านั้น"
        data-enc-ai
      >
        <b>
          <IcClock size={13} />
          รอคิว AI ก่อน
        </b>
        <span>จบแล้วเริ่มให้เอง</span>
      </div>
    );
  if (queue?.pausing)
    return (
      <div className="enc-total" role="status" data-enc-pausing>
        <b>
          <IbPause size={13} />
          จะพักหลังจบเรื่องที่ทำอยู่
        </b>
        <span>เรื่องที่เหลือรออยู่ในคิว</span>
      </div>
    );
  const left = [...waiting, ...items.filter((x) => x.state === "work")],
    known = left.flatMap((x) => estimateOf(x, got) ?? []),
    bytes = known.reduce((n, e) => n + e.bytes, 0),
    tight = !!drive && known.length === left.length && bytes > drive.free,
    from = known.length && known.length < left.length ? `จาก ${known.length} ใน ${left.length} เรื่อง ` : "",
    free = drive ? `ไดรฟ์ ${drive.root.replace(/[:\\]+$/, "")} ว่าง ${fmtSize(drive.free)}` : "";
  return (
    <div className={"enc-total" + (tight ? " bad" : "")} data-enc-total>
      <b>
        {known.length
          ? `คาดรวมราว ${fmtSize(bytes)}`
          : `ต้นฉบับรวม ${fmtSize(left.reduce((n, x) => n + (x.source?.size ?? 0), 0))}`}
      </b>
      <span title={from + free}>
        {from}
        {drive && <IcDrive size={12} />}
        {free}
      </span>
    </div>
  );
}

function Buttons({ pg }: { pg: EncodePg }) {
  const { queue, acts, block, waiting } = pg,
    split = useSplitting(pg.items.filter((x) => x.state === "work").map((x) => x.id));
  if (queue?.running)
    return (
      <div className="enc-go">
        <button
          type="button"
          className={"btn btn-sm " + (queue.pausing ? "btn-ok" : "btn-ghost")}
          aria-pressed={queue.pausing}
          title={queue.pausing ? "ยกเลิกการพัก แล้วทำเรื่องถัดไปต่อ" : "ทำเรื่องที่ทำอยู่ให้จบ แล้วไม่เริ่มเรื่องถัดไป"}
          onClick={() => void acts.pause(!queue.pausing)}
          data-enc-pause
          data-on={queue.pausing ? "" : undefined}
        >
          <Keep icon={queue.pausing ? <IbPlay size={14} /> : <IbPause size={14} />} all={["พักหลังจบเรื่องนี้", "ทำต่อ"]}>
            {queue.pausing ? "ทำต่อ" : "พักหลังจบเรื่องนี้"}
          </Keep>
        </button>
        <button
          type="button"
          className="btn btn-sm btn-bad"
          aria-disabled={queue.stopping || undefined}
          title={
            split
              ? "หยุดทันที เรื่องที่แบ่งท่อนเก็บท่อนที่เสร็จแล้วไว้ทำต่อ เรื่องอื่นต้องเริ่มใหม่ตั้งแต่ต้น"
              : "หยุดทันที ไฟล์ที่ทำค้างถูกลบ เรื่องที่ทำอยู่ต้องเริ่มใหม่ตั้งแต่ต้น"
          }
          onClick={() => {
            if (!queue.stopping) void acts.stop();
          }}
          data-enc-stop
        >
          <Keep icon={<IbStop size={13} />} all={["กำลังหยุด…", "หยุด"]}>
            {queue.stopping ? "กำลังหยุด…" : "หยุด"}
          </Keep>
        </button>
      </div>
    );
  const wait = acts.busy === "start",
    why = block?.full ?? block?.text ?? (wait ? "กำลังเช็กที่ว่างกับค่าที่ตั้ง" : undefined);
  return (
    <div className="enc-go">
      {wait && (
        <button type="button" className="btn btn-bad" onClick={() => void acts.cancelStart()} data-enc-stop>
          <IbStop size={13} />
          หยุด
        </button>
      )}
      {!wait && <StartAt pg={pg} />}
      <button
        type="button"
        className={"btn enc-start " + (why ? "btn-wait" : "btn-main")}
        aria-disabled={!!why || undefined}
        title={why}
        onClick={() => {
          if (!why) void pg.start();
        }}
        data-enc-start
      >
        <Keep icon={<IbPlay size={15} />} all={["เริ่ม 000 เรื่อง", "กำลังเตรียม…"]}>
          {wait ? "กำลังเตรียม…" : waiting.length ? `เริ่ม ${waiting.length} เรื่อง` : "เริ่ม"}
        </Keep>
      </button>
    </div>
  );
}

/** เส้นบาง ๆ บนแถบล่าง ความคืบหน้าของทั้งคิว */
function Overall({ pg }: { pg: EncodePg }) {
  const live = pg.items.filter((x) => x.state === "work").map((x) => x.id),
    part = useWorkingPart(live),
    done = pg.items.filter((x) => x.state === "done").length;
  return (
    <progress
      className="enc-overall"
      max={live.length + done + pg.waiting.length}
      value={done + part}
      aria-label="ความคืบหน้าของทั้งคิว"
      data-enc-overall
    />
  );
}

/* ข้อมูลข้างในของไฟล์ที่แปลง ก่อนกับหลัง ค่าที่ใช้ คำสั่ง ผล และที่อยู่ไฟล์ (BUGS ข้อ 1105 · รายงานข้อ 7.16)
   ยังไม่ได้คำตอบ ชื่อบรรทัดขึ้นก่อนแล้วค่าเป็นโครงจาง แผงจึงไม่กระโดด */
import {
  IbRows,
  IbShiftTime,
  IcBitrate,
  IcCalendar,
  IcCheck,
  IcClock,
  IcFile,
  IcFolder,
  IcRefresh,
} from "../../../components/icons";
import { IcDouble, IcDrive, IcOut, IcRam, IcSun } from "../../../components/icons/encode";
import { IcCodec } from "../../../components/icons/guide";
import InfoTip from "../../../components/InfoTip";
import { CardIcon, Phr, Skel } from "../../../components/ui";
import type { EncodedItem, EncodedMore } from "../../../lib/api";
import { longText } from "../../../lib/encode/describe";
import { FACT_NAMES, factRows, type FactField } from "../../../lib/encode/shelfFacts";
import { awayWhy, fileAway, sourceAway } from "../../../lib/encode/shelf";
import { fmtDateTime, fmtSize } from "../../../lib/format";
import { tip } from "../../../lib/tips";
import MadeScore from "../lab/MadeScore";
import { MadeAimed } from "../score/Aimed";
import { fieldMark } from "../marks";
import { problemOf } from "../problem";
import { ARROW } from "../QueueRow";
import Sec from "../Sec";
import FileCard from "./FileCard";
import MadeCommand from "./MadeCommand";
import MadeProof from "./MadeProof";
import MadeUsed from "./MadeUsed";

const MARK: Record<FactField, React.ReactNode> = {
  container: fieldMark("container"),
  codec: fieldMark("video"),
  frame: fieldMark("size"),
  bits: fieldMark("bits"),
  hdr: <IcSun size={14} />,
  fps: <IbShiftTime size={14} />,
  kbps: <IcBitrate size={14} />,
  audio: fieldMark("audio"),
  size: <IcDrive size={14} />,
};

export default function MadeInside({ it, more }: { it: EncodedItem; more: EncodedMore | null }) {
  return (
    <div className="enc-secs">
      <Facts more={more} />
      <MadeProof more={more} />
      <MadeUsed it={it} more={more} />
      <MadeCommand commands={more?.commands ?? null} />
      <Outcome it={it} more={more} />
      <Sec icon={<IcFolder size={15} />} title="ที่อยู่ไฟล์">
        <div className="es-files">
          <FileCard
            icon={<IcOut size={13} />}
            label="ไฟล์ที่แปลง"
            path={it.path}
            size={it.size}
            note={awayWhy(fileAway(it), it.path)}
          />
          <FileCard
            icon={<IcFile size={13} />}
            label="ต้นฉบับ"
            path={it.src}
            size={it.srcSize}
            note={it.trashed && !it.srcHere ? "ส่งลงถังขยะไปแล้ว" : awayWhy(sourceAway(it), it.src, "ต้นฉบับ")}
          />
        </div>
      </Sec>
    </div>
  );
}

function Facts({ more }: { more: EncodedMore | null }) {
  const rows = more && factRows(more.before, more.after);
  return (
    <Sec icon={<IbRows size={15} />} title="ก่อนกับหลังแปลง">
      <dl className="enc-out es-facts">
        {FACT_NAMES.map(({ field, name }, i) => {
          const r = rows?.[i];
          return (
            <div
              key={field}
              className="enc-outrow"
              data-es-row={field}
              data-same={r && r.old === r.now ? "" : undefined}
            >
              <dt>
                {MARK[field]}
                {name}
                {field === "kbps" && <InfoTip title="บิตเรต" tip={tip("encode.shelf.kbps")} />}
              </dt>
              <dd>
                <span className="enc-old" data-es-old>
                  {r ? r.old : <Skel w={64} h={11} />}
                </span>
                {ARROW}
                <b data-es-new>{r ? r.now : <Skel w={72} h={11} />}</b>
              </dd>
            </div>
          );
        })}
      </dl>
    </Sec>
  );
}

function Outcome({ it, more }: { it: EncodedItem; more: EncodedMore | null }) {
  const line = (mark: string, icon: React.ReactNode, name: React.ReactNode, value: React.ReactNode) => (
    <div className="enc-outrow" data-es-out={mark}>
      <dt>
        {icon}
        {name}
      </dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <Sec icon={<IcCheck size={15} />} title="ผลการแปลง">
      <dl className="enc-out es-out">
        {line("at", <IcCalendar size={14} />, "แปลงเมื่อ", fmtDateTime(it.at / 1000))}
        {line("took", <IcClock size={14} />, "ใช้เวลา", longText(it.took))}
        {line("speed", <IcDouble size={14} />, "ความเร็ว", it.fps ? `${+it.fps.toFixed(1)} เฟรมต่อวินาที` : "—")}
        {line(
          "encoder",
          <IcCodec size={14} />,
          "ตัวเข้ารหัส",
          more ? <span className="brk">{more.encoder || "—"}</span> : <Skel w={110} h={11} />,
        )}
        {(!more || more.ram > 0) &&
          line(
            "ram",
            <IcRam size={14} />,
            <>
              แรมสูงสุด
              <InfoTip title="แรมสูงสุด" tip={tip("encode.shelf.ram")} />
            </>,
            more ? fmtSize(more.ram) : <Skel w={64} h={11} />,
          )}
        {line(
          "check",
          <IcCheck size={14} />,
          "ผลตรวจ",
          <b className={it.damaged ? "grew" : "saved"}>{it.damaged ? "เสร็จ แต่ต้นฉบับมีจุดเสีย" : "ตรวจผ่าน"}</b>,
        )}
        {more?.found && <MadeAimed found={more.found} encoder={more.spec.video.encoder} />}
        <MadeScore it={it} more={more} />
      </dl>
      {more?.notes.map((note) => (
        <p key={note} className="enc-note" data-es-note>
          <Phr>{note}</Phr>
        </p>
      ))}
    </Sec>
  );
}

/** อ่านรายละเอียดไม่ได้ ต่างจากไม่มีข้อมูล */
export function MoreFailed({ error, retry }: { error: unknown; retry: () => void }) {
  const p = problemOf(error, "อ่านรายละเอียดไม่ได้");
  return (
    <div className="stat bad" role="alert" data-es-morefail>
      <CardIcon kind="bad" />
      <div>
        <b>{p.title}</b>
        <Phr>{p.detail.join("  ")}</Phr>
        <button type="button" className="enc-link bad" onClick={retry}>
          <IcRefresh size={13} />
          ลองอ่านใหม่
        </button>
      </div>
    </div>
  );
}

/* ไฟล์จะออกมาเป็นอะไร เทียบของเดิมกับของใหม่ทีละเรื่อง เปลี่ยนตามค่าที่ตั้งทันที (BUGS ข้อ 1069)
   กล่องไฟล์กับของที่เก็บหรือไม่เก็บปรับได้ตรงนี้ บิตกับขนาดภาพปรับในชั้นถัดไป */
import { Fragment } from "react";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { Phr, Seg, Switch } from "../../components/ui";
import type { EncodeItem, EncodeTable, VideoEncodeSpec } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { NONE, boxIn, codecIn, outRows, type OutField, type OutRow } from "../../lib/encode/describe";
import { hasDynamic } from "../../lib/encode/dynamic";
import { tip } from "../../lib/tips";
import DynamicLines from "./dynamic/DynamicLines";
import { ARROW } from "./QueueRow";
import { SplitRow, ViewRow } from "./OutExtra";
import Sec from "./Sec";
import type { EncodePg } from "./useEncodePage";
import { IcNothing, IcOut, IcSun } from "../../components/icons/encode";
import { IbSwap } from "../../components/icons";
import { boxMark, fieldMark, marked } from "./marks";

const NAME: Record<OutField, string> = {
  container: "กล่องไฟล์",
  video: "ภาพ",
  bits: "บิตและสี",
  size: "ขนาดภาพ",
  audio: "เสียง",
  subs: "ซับ",
  chapters: "บท",
  fonts: "ฟอนต์",
  cover: "ปก",
};
type Keep = "subs" | "chapters" | "fonts" | "cover";
const isKeep = (f: OutField): f is Keep => f === "subs" || f === "chapters" || f === "fonts" || f === "cover";
const TIPS: Partial<Record<OutField, Tip>> = {
  container: tip("encode.container"),
  bits: tip("encode.bits"),
  size: tip("encode.size"),
};

/** กล่องที่ชนิดภาพนี้ใส่ไม่ได้ยังเห็น บอกเหตุตอนชี้ */
function boxOptions(table: EncodeTable | null, spec: VideoEncodeSpec) {
  const codec = codecIn(table, spec.video.encoder);
  return (table?.containers ?? []).map((c) => {
    const raw = c.id === "raw",
      fits = !codec || (raw ? !!codec.rawExt : codec.containers.includes(c.id));
    return {
      value: c.id,
      icon: boxMark(c.id),
      label: raw && codec?.rawExt ? `${c.label} .${codec.rawExt}` : c.label,
      off: fits ? undefined : raw ? codec?.rawWhy || "ชนิดภาพนี้แยกเป็นวิดีโอล้วนไม่ได้" : `ใส่ภาพ ${codec?.format} ไม่ได้`,
    };
  });
}

export default function OutSec({ pg, it }: { pg: EncodePg; it: EncodeItem | null }) {
  const { target, table, setSpec, keepSubs } = pg,
    { spec } = target.chosen,
    rows = outRows(spec, table, it, it ? pg.dynamic(it) : undefined),
    hdr = target.items.some((x) => x.source?.video.hdr),
    box = boxIn(table, spec.container);
  /** กล่องนี้เก็บของชนิดนี้ไม่ได้เลย สวิตช์เปิดไว้ก็ไม่มีผล */
  const cannot = (f: Keep) =>
    spec.container === "raw" || (!!box && (f === "subs" ? !box.textSubs && !box.imageSubs.length : !box[f]));
  const set = (f: Keep, on: boolean) => {
    if (f === "subs") keepSubs(on);
    else setSpec((s) => ({ ...s, [f]: on }));
  };
  return (
    <Sec icon={<IcOut size={15} />} title="ไฟล์จะออกมาเป็น">
      <dl className="enc-out">
        {rows
          .filter((r) => !isKeep(r.field))
          .map((r) => (
            <Fragment key={r.field}>
              <div className="enc-outrow" data-enc-out={r.field}>
                <dt>
                  {fieldMark(r.field)}
                  {NAME[r.field]}
                  {TIPS[r.field] && <InfoTip title={NAME[r.field]} tip={TIPS[r.field]!} />}
                </dt>
                <dd>
                  <OutOld r={r} shown={!!it} />
                  {r.field === "container" ? (
                    <span className="enc-box" data-enc-container data-enc-new>
                      <Dropdown
                        stretch
                        portal
                        label="กล่องไฟล์"
                        icon={boxMark(spec.container)}
                        value={spec.container}
                        options={boxOptions(table, spec)}
                        display={(o) => o?.label ?? r.now}
                        onChange={(container) => setSpec((s) => ({ ...s, container }))}
                      />
                    </span>
                  ) : (
                    <b data-elip title={r.now} data-enc-new>
                      {r.field === "audio" ? <Phr>{r.now}</Phr> : r.now}
                    </b>
                  )}
                </dd>
                {r.why && <dd className="enc-why">{r.why}</dd>}
              </div>
              {r.field === "container" && <SplitRow pg={pg} />}
              {r.field === "bits" && hdr && <HdrRow pg={pg} />}
              {r.field === "size" && <ViewRow pg={pg} />}
            </Fragment>
          ))}
      </dl>
      <div className="enc-keeps">
        {rows.map((r) => {
          if (!isKeep(r.field)) return null;
          const f = r.field,
            no = cannot(f),
            // เลือกเรื่องเดียวแล้วเรื่องนั้นไม่มีของนี้ ค่าของชุดยังอยู่ครบ แค่ไม่มีอะไรให้เก็บ
            lacks = !!it?.source && r.old === NONE;
          return (
            <div
              key={f}
              className={"enc-keep" + (r.none ? " none" : "")}
              data-enc-out={f}
              title={no ? `${box?.label ?? "กล่องไฟล์นี้"} เก็บ${NAME[f]}ไม่ได้` : lacks ? `ต้นฉบับไม่มี${NAME[f]}` : undefined}
            >
              <span className="enc-keep-k">
                {fieldMark(f)}
                {NAME[f]}
              </span>
              <span data-elip data-enc-new>
                {no ? "เก็บไม่ได้" : r.now}
              </span>
              <span hidden data-enc-old>
                {r.old}
              </span>
              <span data-enc-keep={f}>
                <Switch
                  on={!no && !lacks && (f === "subs" && it?.source ? !r.none : spec[f])}
                  disabled={no || lacks}
                  label={`เก็บ${NAME[f]}`}
                  onChange={(on) => set(f, on)}
                />
              </span>
            </div>
          );
        })}
      </div>
    </Sec>
  );
}

/** ขึ้นเมื่อมีเรื่องที่ต้นฉบับเป็น HDR ชุด 8 บิตเริ่มไม่ได้จนกว่าจะเลือกแปลงตรงนี้ (รายงานข้อ 18.6.1) */
function HdrRow({ pg }: { pg: EncodePg }) {
  const { hdr } = pg.target.chosen.spec.video,
    // มีข้อมูลรายฉากให้เอาออก หรือเลือกไว้แล้ว
    three = hdr === "hdr10" || pg.target.items.some(hasDynamic);
  return (
    <div className="enc-outrow" data-enc-hdr={hdr} data-wide={three || undefined}>
      <dt>
        <IcSun size={14} />
        HDR
        <InfoTip title="HDR" tip={tip("encode.hdr")} />
      </dt>
      <dd>
        <Seg
          small
          label="สีของไฟล์ใหม่เมื่อต้นฉบับเป็น HDR"
          value={hdr}
          onChange={(v) => pg.setSpec((s) => ({ ...s, video: { ...s.video, hdr: v } }))}
          options={[
            { value: "keep", label: marked(<IcSun size={12} />, "คงสี HDR") },
            ...(three ? [{ value: "hdr10" as const, label: marked(<IcNothing size={12} />, "เหลือ HDR10") }] : []),
            { value: "sdr", label: marked(<IbSwap size={12} />, "แปลงเป็นภาพธรรมดา") },
          ]}
        />
      </dd>
      <DynamicLines pg={pg} />
    </div>
  );
}

/** ของเดิม เลือกหลายเรื่องไม่มีของเดิมให้เทียบ */
const OutOld = ({ r, shown }: { r: OutRow; shown: boolean }) =>
  shown ? (
    <>
      <span className="enc-old" data-elip title={r.old} data-enc-old>
        {r.old}
      </span>
      {ARROW}
    </>
  ) : null;

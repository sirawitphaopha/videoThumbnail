/* ไฟล์จะออกมาเป็นอะไร เทียบของเดิมกับของใหม่ทีละเรื่อง เปลี่ยนตามค่าที่ตั้งทันที (BUGS ข้อ 1069)
   กล่องไฟล์กับของที่เก็บหรือไม่เก็บปรับได้ตรงนี้ บิตกับขนาดภาพปรับในชั้นถัดไป */
import { Fragment } from "react";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { Seg, Switch } from "../../components/ui";
import type { EncodeItem, EncodeTable, VideoEncodeSpec } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { boxIn, codecIn, outRows, type OutField, type OutRow } from "../../lib/encode/describe";
import { tip } from "../../lib/tips";
import { ARROW } from "./QueueRow";
import Sec from "./Sec";
import type { EncodePg } from "./useEncodePage";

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
      label: raw && codec?.rawExt ? `${c.label} .${codec.rawExt}` : c.label,
      off: fits ? undefined : raw ? codec?.rawWhy || "ชนิดภาพนี้แยกเป็นวิดีโอล้วนไม่ได้" : `ใส่ภาพ ${codec?.format} ไม่ได้`,
    };
  });
}

export default function OutSec({ pg, it }: { pg: EncodePg; it: EncodeItem | null }) {
  const { target, table, setSpec, keepSubs } = pg,
    { spec } = target.chosen,
    rows = outRows(spec, table, it),
    hdr = target.items.some((x) => x.source?.video.hdr),
    box = boxIn(table, spec.container);
  /** กล่องนี้เก็บของชนิดนี้ไม่ได้เลย สวิตช์เปิดไว้ก็ไม่มีผล */
  const cannot = (f: Keep) =>
    spec.container === "raw" || (!!box && (f === "subs" ? !box.textSubs && !box.imageSubs.length : !box[f]));
  const set = (f: Keep, on: boolean) => {
    if (cannot(f)) return;
    if (f === "subs") keepSubs(on);
    else setSpec((s) => ({ ...s, [f]: on }));
  };
  return (
    <Sec title="ไฟล์จะออกมาเป็น">
      <dl className="enc-out">
        {rows
          .filter((r) => !isKeep(r.field))
          .map((r) => (
            <Fragment key={r.field}>
              <div className="enc-outrow" data-enc-out={r.field}>
                <dt>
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
                        value={spec.container}
                        options={boxOptions(table, spec)}
                        display={(o) => o?.label ?? r.now}
                        onChange={(container) => setSpec((s) => ({ ...s, container }))}
                      />
                    </span>
                  ) : (
                    <b data-elip title={r.now} data-enc-new>
                      {r.now}
                    </b>
                  )}
                </dd>
                {r.why && <dd className="enc-why">{r.why}</dd>}
              </div>
              {r.field === "bits" && hdr && <HdrRow pg={pg} />}
            </Fragment>
          ))}
      </dl>
      <div className="enc-keeps">
        {rows.map((r) => {
          if (!isKeep(r.field)) return null;
          const f = r.field,
            no = cannot(f);
          return (
            <div
              key={f}
              className={"enc-keep" + (r.none ? " none" : "")}
              data-enc-out={f}
              title={no ? `${box?.label ?? "กล่องไฟล์นี้"} เก็บ${NAME[f]}ไม่ได้` : undefined}
            >
              <span className="enc-keep-k">{NAME[f]}</span>
              <span data-elip data-enc-new>
                {no ? "เก็บไม่ได้" : r.now}
              </span>
              <span hidden data-enc-old>
                {r.old}
              </span>
              <span data-enc-keep={f}>
                <Switch
                  on={!no && (f === "subs" && it?.source ? !r.none : spec[f])}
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
  const { hdr } = pg.target.chosen.spec.video;
  return (
    <div className="enc-outrow" data-enc-hdr={hdr}>
      <dt>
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
            { value: "keep", label: "คงสี HDR" },
            { value: "sdr", label: "แปลงเป็นภาพธรรมดา" },
          ]}
        />
      </dd>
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

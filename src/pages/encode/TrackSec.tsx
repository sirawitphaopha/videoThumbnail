/* แทร็กของเรื่องเดียว เสียงเลือก คัดลอก แปลง เอาออก · ซับเปิดปิดทีละแทร็ก (BUGS ข้อ 1069 · รายงานข้อ 18.2.5 18.3.1) */
import { FtChip, ftName } from "../../lib/ftypes";
import { Skel, Switch } from "../../components/ui";
import type { AudioRule, EncodeItem, SourceAudio, SourceSub, TrackPick } from "../../lib/api";
import { audioRuleOf, channelText, pickNow, pickOf, subKept, withPick } from "../../lib/encode/describe";
import { langName } from "../../lib/langs";
import { tip } from "../../lib/tips";
import { AudioSeg, SoundBtn } from "./AudioMode";
import Sec from "./Sec";
import { DelayBtn, DelayRow, ForcedMark, useDelayOpen } from "./TrackMore";
import type { EncodePg } from "./useEncodePage";
import { IbRows, IcGraph, IcSubtitle } from "../../components/icons";

export default function TrackSec({ pg, it }: { pg: EncodePg; it: EncodeItem }) {
  const s = it.source;
  return (
    <Sec icon={<IbRows size={15} />} title="แทร็ก" tip={tip("encode.tracks")} data-enc-tracks="" data-kind="one">
      {!s ? (
        <div className="enc-tracks">
          <Skel w="100%" h={40} />
          <Skel w="100%" h={40} />
        </div>
      ) : (
        <div className="enc-tracks">
          {s.audio.map((a) => (
            <AudioRow key={a.stream} pg={pg} it={it} a={a} />
          ))}
          {s.subs.map((x) => (
            <SubRow key={x.stream} pg={pg} it={it} s={x} />
          ))}
          {!s.audio.length && !s.subs.length && <p className="enc-note">ไฟล์นี้มีแต่ภาพ ไม่มีเสียงและซับ</p>}
        </div>
      )}
    </Sec>
  );
}

/** ชื่อแทร็กที่ซ้ำกับภาษาไม่ต้องบอกสองครั้ง */
function TrackName({ icon, lang, title }: { icon: React.ReactNode; lang: string; title: string }) {
  const known = langName(lang || "und");
  return (
    <span className="enc-trname" data-elip title={title || undefined}>
      {icon}
      <b>{known}</b> {title !== known ? title : ""}
    </span>
  );
}

const audioDetail = (a: SourceAudio) =>
  [
    channelText(a.channels),
    a.bitrate ? `${Math.round(a.bitrate / 1000).toLocaleString("en-US")} kbps` : "",
    a.bits ? `${a.bits} บิต` : "",
    // เสียงในหนังเกือบทุกไฟล์เป็น 48 kHz บอกเฉพาะที่ต่างไป
    a.rate === 48000 ? "" : `${+(a.rate / 1000).toFixed(1)} kHz`,
  ]
    .filter(Boolean)
    .join(" ");

function AudioRow({ pg, it, a }: { pg: EncodePg; it: EncodeItem; a: SourceAudio }) {
  const rule = audioRuleOf(it, a.stream),
    base = it.job.spec.audio;
  const pick = pickNow(it, a.stream, rule.mode !== "none"),
    delay = pick.delay ?? 0,
    [open, toggle] = useDelayOpen(delay),
    name = `เสียง ${langName(a.lang || "und")} ${a.title}`.trim();
  const set = (p: Partial<TrackPick>) => pg.setTracks(it, withPick(it.job.tracks, { ...pick, ...p }));
  const put = (keep: boolean, audio: AudioRule | null) => set({ keep, audio });
  const panel = () =>
    pg.setDlg({
      kind: "sound",
      ask: { stream: a.stream, convert: rule.spec, pair: rule.mode === "convert" && rule.alsoCopy },
    });
  return (
    <div
      className={"enc-track" + (rule.mode === "none" ? " gone" : "")}
      data-enc-audio={a.stream}
      data-mode={rule.mode}
    >
      <div className="enc-trkind">
        <FtChip name={ftName("audio", a.codec, a.profile)} />
        {rule.mode !== "none" && <DelayBtn value={delay} label={name} open={open} onOpen={toggle} />}
      </div>
      <div className="enc-trmain">
        <TrackName icon={<IcGraph size={13} />} lang={a.lang} title={a.title} />
        <span className="enc-trsub">{audioDetail(a)}</span>
      </div>
      <div data-enc-amode>
        <AudioSeg
          rule={rule}
          label={name}
          onMode={(m) =>
            put(m === "copy", m === "none" || base.mode === "copy" ? null : { ...base, mode: "copy", alsoCopy: false })
          }
          onPanel={panel}
        />
      </div>
      <SoundBtn rule={rule} onPanel={panel} mark="data-enc-aset" />
      {open && rule.mode !== "none" && <DelayRow value={delay} label={name} onChange={(ms) => set({ delay: ms })} />}
    </div>
  );
}

function SubRow({ pg, it, s }: { pg: EncodePg; it: EncodeItem; s: SourceSub }) {
  const on = subKept(it, s.stream),
    pick = pickNow(it, s.stream, on),
    delay = pick.delay ?? 0,
    [open, toggle] = useDelayOpen(delay),
    name = `ซับ ${langName(s.lang || "und")} ${s.title}`.trim();
  const set = (p: Partial<TrackPick>) => pg.setTracks(it, withPick(it.job.tracks, { ...pick, ...p }));
  return (
    <div className={"enc-track sub" + (on ? "" : " gone")} data-enc-sub={s.stream}>
      <FtChip name={ftName("subtitle", s.codec)} />
      <div className="enc-trmain">
        <TrackName icon={<IcSubtitle size={13} />} lang={s.lang} title={s.title} />
      </div>
      {on && (
        <ForcedMark
          s={s}
          value={pickOf(it.job.tracks, s.stream)?.forced ?? s.forced}
          onChange={(forced) => set({ forced })}
        />
      )}
      {on && <DelayBtn value={delay} label={name} open={open} onOpen={toggle} />}
      <Switch on={on} label={`เก็บ${name}`} onChange={(keep) => set({ keep })} />
      {open && on && <DelayRow value={delay} label={name} onChange={(ms) => set({ delay: ms })} />}
    </div>
  );
}

/* แทร็กของหลายเรื่องหรือทั้งคิว ตั้งเป็นกฎ เสียงทุกแทร็กทำอย่างไร และเก็บเฉพาะภาษาไหน (BUGS ข้อ 1069 · รายงานข้อ 18.2.5)
   ใครไม่มีภาษาที่เลือก Rust เก็บเสียงแทร็กแรกไว้ให้ ไม่ปล่อยไฟล์เงียบ แล้วบอกชื่อเรื่องกลับมา */
import { useState } from "react";
import InfoTip from "../../components/InfoTip";
import { Phr } from "../../components/ui";
import type { EncodeItem, SourceAudio, SourceSub } from "../../lib/api";
import { langName, langOf } from "../../lib/langs";
import { tip } from "../../lib/tips";
import { AudioSeg, SoundBtn } from "./AudioMode";
import Sec from "./Sec";
import type { EncodePg } from "./useEncodePage";
import { IbRows, IbTick, IbTranslate, IcGraph, IcPlus, IcSubtitle } from "../../components/icons";

/** ภาษาเดียวกันเขียนรหัสได้หลายแบบ (ja jpn) รวมเป็นป้ายเดียว ส่งรหัสตามที่ไฟล์เขียนไว้ทุกแบบ */
type Lang = { id: string; codes: string[]; n: number };
function langsOf(items: EncodeItem[], tracks: (it: EncodeItem) => (SourceAudio | SourceSub)[]): Lang[] {
  const all = new Map<string, Lang>();
  for (const it of items) {
    const seen = new Set<string>();
    for (const t of tracks(it)) {
      const id = langOf(t.lang || "und")[2],
        l = all.get(id) ?? { id, codes: [], n: 0 };
      if (!l.codes.includes(t.lang)) l.codes.push(t.lang);
      if (!seen.has(id)) l.n++;
      seen.add(id);
      all.set(id, l);
    }
  }
  return [...all.values()].sort((a, b) => b.n - a.n);
}

export default function RuleSec({ pg }: { pg: EncodePg }) {
  const { target, setAudioRule, setDlg } = pg,
    rule = target.chosen.spec.audio;
  const panel = () =>
    setDlg({
      kind: "sound",
      ask: { stream: null, convert: rule.spec, pair: rule.mode === "convert" && rule.alsoCopy },
    });
  return (
    <Sec icon={<IbRows size={15} />} title="แทร็ก" tip={tip("encode.tracks")} data-enc-tracks="" data-kind="rule">
      {!target.mixed && (
        <div className="enc-qrow" data-enc-arule data-mode={rule.mode}>
          <span className="enc-qlabel">
            <IcGraph size={14} />
            เสียงทุกแทร็ก
          </span>
          <SoundBtn rule={rule} onPanel={panel} mark="data-enc-aruleset" />
          <AudioSeg
            rule={rule}
            label="เสียงทุกแทร็ก"
            onMode={(mode) => setAudioRule({ ...rule, mode, alsoCopy: false })}
            onPanel={panel}
          />
        </div>
      )}
      {target.items.some((x) => x.source) && (
        // เปลี่ยนกลุ่มที่เลือกแล้วเริ่มเลือกภาษาใหม่ ของกลุ่มก่อนไม่ติดมา
        <LangRule key={target.items.map((x) => x.id).join()} pg={pg} />
      )}
    </Sec>
  );
}

function LangRule({ pg }: { pg: EncodePg }) {
  const { items } = pg.target,
    audio = langsOf(items, (x) => x.source?.audio ?? []),
    subs = langsOf(items, (x) => x.source?.subs ?? []);
  const [pick, setPick] = useState<{ audio: string[]; subs: string[] }>({ audio: [], subs: [] });
  /** เรื่องที่ไม่มีเสียงภาษาที่เลือก null คือยังไม่ได้กดใช้ */
  const [kept, setKept] = useState<string[] | null>(null);
  const toggle = (kind: "audio" | "subs", id: string) => {
    setKept(null);
    setPick((p) => ({
      ...p,
      [kind]: !id ? [] : p[kind].includes(id) ? p[kind].filter((x) => x !== id) : [...p[kind], id],
    }));
  };
  const codes = (list: Lang[], ids: string[]) => list.filter((l) => ids.includes(l.id)).flatMap((l) => l.codes);
  const use = async () => setKept(await pg.acts.langs(items, codes(audio, pick.audio), codes(subs, pick.subs)));
  return (
    <div className="enc-langs">
      <Chips
        icon={<IcGraph size={14} />}
        title="เก็บเสียงภาษา"
        mark="data-enc-alang"
        list={audio}
        on={pick.audio}
        onPick={(id) => toggle("audio", id)}
      />
      {subs.length > 0 && (
        <Chips
          icon={<IcSubtitle size={14} />}
          title="เก็บซับภาษา"
          mark="data-enc-slang"
          list={subs}
          on={pick.subs}
          onPick={(id) => toggle("subs", id)}
        />
      )}
      <div className="enc-langfoot">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-disabled={pg.acts.busy === "langs" || undefined}
          onClick={() => void use()}
          data-enc-langs
        >
          <IbTick size={14} />
          ใช้กฎภาษากับ {items.length} เรื่อง
        </button>
        <InfoTip title="กฎภาษา" tip={tip("encode.langs")} />
        {kept && (
          <span className="enc-langout" role="status" data-enc-langs-out>
            {kept.length ? (
              <Phr>{`ไม่มีเสียงภาษาที่เลือก จึงเก็บเสียงแทร็กแรกไว้ ${kept.length} เรื่อง  ${kept.join(", ")}`}</Phr>
            ) : (
              "ใช้กฎภาษาแล้วทุกเรื่อง"
            )}
          </span>
        )}
      </div>
    </div>
  );
}

function Chips(p: {
  icon: React.ReactNode;
  title: string;
  mark: "data-enc-alang" | "data-enc-slang";
  list: Lang[];
  on: string[];
  onPick: (id: string) => void;
}) {
  const chip = (id: string, text: string, on: boolean, n?: number) => (
    <button
      key={id || "all"}
      type="button"
      className={"enc-chip" + (on ? " on" : "")}
      aria-pressed={on}
      title={n ? `มีใน ${n} เรื่อง` : undefined}
      onClick={() => p.onPick(id)}
      data-on={on ? "" : undefined}
      {...{ [p.mark]: id }}
    >
      {!id ? <IbTranslate size={12} /> : on ? <IbTick size={12} /> : <IcPlus size={12} />}
      {text}
      {n ? <small>{n}</small> : null}
    </button>
  );
  return (
    <div className="enc-chips" role="group" aria-label={p.title}>
      <span className="enc-qlabel">
        {p.icon}
        {p.title}
      </span>
      {chip("", "ทุกภาษา", !p.on.length)}
      {p.list.map((l) => chip(l.id, langName(l.id), p.on.includes(l.id), l.n))}
    </div>
  );
}

/* ส่วนบนของห้องลองค่า ค่าที่จะลอง แบบวัดคะแนน และฉากที่ใช้ลอง (แผน encode ชั้น 4.2) */
import { useEffect, useSyncExternalStore } from "react";
import Dropdown from "../../../components/Dropdown";
import { IbFilm, IbTick, IcInfo, IcRefresh } from "../../../components/icons";
import { IcGauge, IcScene } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import ThaiInput from "../../../components/ThaiInput";
import { CardIcon, Phr } from "../../../components/ui";
import type { LabScene } from "../../../lib/api/lab";
import { middleOf, sceneOf, type SceneSlot } from "../../../lib/encode/labScenes";
import { SCORE_KINDS, SCORES } from "../../../lib/encode/labScore";
import { choicesOf, isNumber, labName, MOST_VALUES, mostOf, wrongOf } from "../../../lib/encode/labValues";
import { picLane } from "../../../lib/scene/pics";
import { tip } from "../../../lib/tips";
import { clock } from "../../framegrab/grabCalc";
import AdvNum from "../adv/AdvNum";
import { IcLab, kindMark, SCENES } from "./labMarks";
import type { Lab } from "./useLab";

export default function LabSetup({ lab }: { lab: Lab }) {
  return (
    <div className="lab-setup">
      <div className="lab-asks">
        <div className="lab-line">
          <span className="lab-k">
            <IcLab size={14} />
            ค่าที่จะลอง
          </span>
          <Values lab={lab} />
        </div>
        <div className="lab-line">
          <span className="lab-k">
            <IcGauge size={14} />
            คะแนน
            <InfoTip title="คะแนนภาพ" tip={tip("encode.lab.kinds")} />
          </span>
          <Kinds lab={lab} />
        </div>
        <p className="lab-hint">
          <IcInfo size={13} />
          <span>
            <Phr>คะแนนบอกว่าภาพเหมือนต้นฉบับแค่ไหน ไม่ได้บอกว่าภาพสวย</Phr>
          </span>
        </p>
        <Notes lab={lab} />
      </div>
      <Scenes lab={lab} />
    </div>
  );
}

/* ---------- ค่า ---------- */
function Values({ lab }: { lab: Lab }) {
  const { what, values, setValues } = lab,
    choices = choicesOf(what),
    most = mostOf(what);
  if (choices)
    return (
      <span className="lab-values" data-lab-values>
        {choices.map(({ value, label }) => {
          const on = values.includes(value),
            full = !on && values.length >= most && `ลองได้ครั้งละ ${most} ค่า เอาค่าอื่นออกก่อน`;
          return (
            <button
              key={value}
              type="button"
              className={"adv-word" + (on ? " on" : "") + (full ? " off" : "")}
              aria-pressed={on}
              aria-disabled={!!full || undefined}
              title={full || undefined}
              // ลำดับตามรายการของตัวเข้ารหัส ตารางจึงไล่จากเบาไปหนัก
              onClick={() =>
                !full && setValues(choices.map((c) => c.value).filter((v) => (v === value ? !on : values.includes(v))))
              }
              data-lab-value={value}
            >
              <IbTick size={11} />
              {label}
            </button>
          );
        })}
      </span>
    );
  const field = what.kind === "field" ? what.field : null,
    put = (at: number, v: string) =>
      setValues(Array.from({ length: MOST_VALUES }, (_, i) => (i === at ? v : (values[i] ?? ""))));
  return (
    <span className="lab-values" data-lab-values>
      {Array.from({ length: MOST_VALUES }, (_, i) => {
        const text = values[i] ?? "",
          box = {
            text,
            label: `${labName(what)} ค่าที่ ${i + 1}`,
            bad: !!wrongOf(what, text),
            onType: (v: string) => put(i, v),
          };
        return isNumber(what) ? (
          <AdvNum key={i} {...box} used="" min={field?.min} max={field?.max} step={field?.step} />
        ) : (
          <ThaiInput
            key={i}
            className="lab-text"
            fontSize={13}
            value={text}
            onChange={box.onType}
            label={box.label}
            err={box.bad}
            selectOnFocus
          />
        );
      })}
      {field?.range && (
        <small data-elip title={field.range}>
          รับ {field.range}
        </small>
      )}
    </span>
  );
}

/* ---------- แบบวัด ---------- */
function Kinds({ lab: { kinds, toggleKind } }: { lab: Lab }) {
  return (
    <span className="lab-values">
      {SCORE_KINDS.map((kind) => {
        const { name, lowerBetter } = SCORES[kind],
          on = kinds.includes(kind);
        return (
          <button
            key={kind}
            type="button"
            className={"adv-word" + (on ? " on" : "")}
            aria-pressed={on}
            title={`${on ? "เลิกวัด" : "วัด"} ${name}${lowerBetter ? " แบบนี้เลขน้อยดีกว่า" : ""}`}
            onClick={() => toggleKind(kind)}
            data-lab-kind={kind}
          >
            {kindMark(kind, 13)}
            {name}
          </button>
        );
      })}
    </span>
  );
}

/* ---------- ฉาก ---------- */
/** ภาพของต้นฉบับกลางฉาก */
const lane = picLane("lab", { height: 180, slots: 1, batch: 3, keep: 24 });
const picKey = (at: number) => Math.round(at * 1000);
function useScenePics(path: string, scenes: LabScene[], fps: number) {
  useSyncExternalStore(lane.subscribe, lane.version);
  const times = scenes.map((s) => middleOf(s, fps)).join(" ");
  useEffect(() => {
    if (!times) return;
    lane.open(path);
    lane.want(times.split(" ").map((t) => ({ frame: picKey(Number(t)), t: Number(t) })));
  }, [path, times]);
  return (s: LabScene) => lane.at(picKey(middleOf(s, fps)));
}

/** เวลาสั้น ไม่มีเศษวินาที */
const when = (at: number) => clock(at * 1000, false);

function Scenes({ lab }: { lab: Lab }) {
  const { slots, failed, again } = lab.scenes,
    used = slots?.map((s) => sceneOf(s, lab.fps)) ?? [],
    picOf = useScenePics(lab.job.src, used, lab.fps);
  if (failed)
    return (
      <div className="stat bad lab-noscene" role="alert" data-lab-why>
        <CardIcon kind="bad" />
        <div>
          <b>{failed.title}</b>
          <Phr>{failed.detail.join(" ")}</Phr>
          <button type="button" className="enc-link bad" onClick={again}>
            <IcRefresh size={13} />
            หาฉากอีกครั้ง
          </button>
        </div>
      </div>
    );
  return (
    <div className="lab-scenes">
      {slots
        ? slots.map((slot, i) => <Scene key={i} lab={lab} slot={slot} at={i} scene={used[i]!} pic={picOf(used[i]!)} />)
        : [0, 1, 2].map((i) => (
            <span key={i} className="lab-scene" aria-hidden="true">
              <span className="lab-pic skel" />
              <span className="lab-scenek">
                <span className="skel lab-skel-k" />
              </span>
            </span>
          ))}
    </div>
  );
}

type SceneProps = { lab: Lab; slot: SceneSlot; at: number; scene: LabScene; pic: string | null };
function Scene({ lab, slot, at, scene, pic }: SceneProps) {
  const { saved, slots, swap } = lab.scenes,
    { name, Mark } = SCENES[scene.why],
    own = SCENES[slot.given.why],
    text = scene.name || name;
  return (
    <span className="lab-scene" title={`${text} ${when(scene.from)} ถึง ${when(scene.to)}`} data-lab-scene={scene.why}>
      <span className="lab-pic">{pic ? <img src={pic} alt="" draggable={false} /> : <Mark size={22} />}</span>
      {saved.length ? (
        <span className="lab-swap" data-lab-swap>
          <Dropdown
            stretch
            portal
            label={`ฉากที่ ${at + 1}`}
            value={slot.saved?.id ?? ""}
            icon={<Mark size={14} />}
            display={() => `${text} ${when(scene.from)}`}
            options={[
              {
                value: "",
                label: own.name,
                note: `โปรแกรมเลือกให้ ${when(slot.given.from)}`,
                icon: <own.Mark size={14} />,
              },
              ...saved.map((s) => ({
                value: s.id,
                label: s.name || SCENES.saved.name,
                note: when(s.from),
                group: "ฉากที่จำไว้ของเรื่องนี้",
                icon: <IcScene size={14} />,
                off: slots?.some((x, i) => i !== at && x.saved?.id === s.id) ? "ใช้ในช่องอื่นแล้ว" : undefined,
              })),
            ]}
            onChange={(id) => swap(at, id)}
          />
        </span>
      ) : (
        <span className="lab-scenek">
          <Mark size={14} />
          <b>{text}</b>
          {when(scene.from)}
        </span>
      )}
    </span>
  );
}

/** เรื่องที่ควรรู้ของฉากที่เลือกให้ เช่น เรื่องนี้ไม่มีฉากมืด */
function Notes({ lab: { scenes, fps } }: { lab: Lab }) {
  const said = scenes.slots?.map((s) => sceneOf(s, fps).note).filter(Boolean) ?? [];
  return said.map((note) => (
    <p key={note} className="lab-hint">
      <IbFilm size={13} />
      <span>
        <Phr>{note}</Phr>
      </span>
    </p>
  ));
}

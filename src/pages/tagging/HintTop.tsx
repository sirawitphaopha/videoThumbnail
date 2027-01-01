/* ปุ่ม AI บนแถบชื่อของเรื่องที่เปิดอยู่ กับแผงที่กางลงมา (BUGS ข้อ 1231 · แผนใหญ่ข้อ 1.77)
   ยังไม่เคยดูเลือกแบบแล้วสั่ง · กำลังดูบอกว่าถึงไหน · ดูแล้วไล่ช่วงที่แนะนำ กดแล้วไปที่ช่วงนั้น */
import { useRef, useState } from "react";
import { IbPlay, IcClose, IcRefresh, IcUnknown } from "../../components/icons";
import { IcRobot } from "../../components/icons/encode";
import { PoseIcon } from "../../components/icons/poses";
import { IcAct } from "../../components/icons/scene";
import type { HintJob } from "../../lib/api";
import { useHintSet } from "../../lib/tagging/hintPrefs";
import { GRADE, gradeOf } from "../../lib/tagging/hints";
import { hintQueue, useHintModels, useHintQueue } from "../../lib/tagging/hintStore";
import { jobText, setText } from "../../lib/tagging/hintText";
import { stamp } from "../../lib/tagging/mapCalc";
import { poseColor } from "../../lib/tagging/poseColors";
import WordMenu from "../scene/WordMenu";
import HintSetup, { setWhy } from "./HintSetup";
import type { Ai } from "./useAi";
import type { OpenFilm } from "./useDock";
import { useHintSay } from "./useHintSay";

type TopProps = { film: OpenFilm; ai: Ai; onGo: (sec: number) => void };
export default function HintTop({ film, ai, onGo }: TopProps) {
  const box = useRef<HTMLSpanElement>(null),
    [open, setOpen] = useState(false),
    { jobs, running } = useHintQueue().now ?? { jobs: [], running: false },
    waiting = jobs.filter((j) => j.state === "wait" || j.state === "work"),
    job = waiting.find((j) => j.path === film.path),
    n = ai.list.length;
  return (
    <span ref={box}>
      <button
        type="button"
        className={"btn btn-sm btn-ghost" + (open ? " tg-done" : "")}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="ให้ AI ดูหนังเรื่องนี้แล้วแนะนำช่วง ทำในเครื่องทั้งหมด"
        onClick={() => setOpen(!open)}
        data-tg-ai={job ? job.state : ai.hints ? "seen" : "none"}
      >
        <IcRobot size={15} />
        {job && running ? `AI ${Math.floor(job.share * 100)}%` : n ? `AI แนะนำ ${n} ช่วง` : "AI แนะนำช่วง"}
      </button>
      {open && (
        <WordMenu from={box} label="AI แนะนำช่วง" width={400} onClose={() => setOpen(false)}>
          <div className="tg-ai" data-tg-aipanel>
            {job ? (
              <Working job={job} nth={waiting.indexOf(job) + 1} running={running} />
            ) : (
              <Ready
                film={film}
                ai={ai}
                onGo={(sec) => {
                  setOpen(false);
                  onGo(sec);
                }}
              />
            )}
          </div>
        </WordMenu>
      )}
    </span>
  );
}

function Working({ job, nth, running }: { job: HintJob; nth: number; running: boolean }) {
  const say = useHintSay(),
    waits = useHintQueue().now?.waits;
  return (
    <>
      <b>{jobText(job, nth, running)}</b>
      <span className="tg-aibar">
        <i style={{ width: `${job.share * 100}%` }} />
      </span>
      <p>{waits ?? `${setText(job.set)} ทำงานอื่นในโปรแกรมต่อได้`}</p>
      <div className="tg-airow end">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => void say(hintQueue.drop([job.id]), "เอาออกจากคิวไม่ได้")}
          data-tg-aido="drop"
        >
          <IcClose size={14} />
          เอาออกจากคิว
        </button>
        {!running && (
          <button
            type="button"
            className="btn btn-main btn-sm"
            onClick={() => void say(hintQueue.run(true), "เริ่มคิวไม่ได้")}
            data-tg-aido="run"
          >
            <IbPlay size={14} />
            เริ่มคิว
          </button>
        )}
      </div>
    </>
  );
}

function Ready({ film, ai, onGo }: TopProps) {
  const [again, setAgain] = useState(false),
    seen = !!ai.hints && !again && !ai.broken;
  if (!ai.asked) return <span className="spinner" />;
  return seen ? <Found ai={ai} onGo={onGo} onAgain={() => setAgain(true)} /> : <Ask film={film} ai={ai} />;
}

function Ask({ film, ai }: { film: OpenFilm; ai: Ai }) {
  const say = useHintSay(),
    choice = useHintSet(),
    models = useHintModels(),
    off = models.failed ? `ถามเรื่องโมเดลไม่ได้ ${String(models.failed)}` : setWhy(choice.set, models.now);
  const start = async () => {
    await hintQueue.add([{ path: film.path, movie: film.movie }], choice.set);
    await hintQueue.run(true);
  };
  return (
    <>
      {ai.broken && (
        <p className="tg-aiwarn">
          <IcUnknown size={15} />
          อ่านคำแนะนำที่เคยทำไว้ไม่ได้ ให้ดูใหม่ได้เลย ไฟล์เดิมไม่ถูกทับ
        </p>
      )}
      <p>AI ดูหนังทั้งเรื่องแล้วบอกว่าช่วงไหนน่าจะเป็นท่าอะไร เป็นแค่คำแนะนำ ไม่ลงแท็กจนกว่าจะกดรับ</p>
      <HintSetup choice={choice} paths={[film.path]} />
      <div className="tg-airow end">
        <button
          type="button"
          className={"btn btn-sm " + (off ? "btn-ghost sp-off" : "btn-main")}
          aria-disabled={!!off || undefined}
          title={off ?? "ใส่คิวแล้วเริ่มเลย"}
          onClick={() => !off && void say(start(), "ส่งให้ AI ดูไม่ได้")}
          data-tg-aido="start"
        >
          <IcRobot size={15} />
          ให้ AI ดูเรื่องนี้
        </button>
      </div>
    </>
  );
}

function Found({ ai, onGo, onAgain }: { ai: Ai; onGo: (sec: number) => void; onAgain: () => void }) {
  const { hints, list, marks } = ai,
    sounds = hints?.sounds ?? [];
  return (
    <>
      <div className="tg-airow">
        <b>{list.length ? `แนะนำ ${list.length} ช่วง` : "ไม่มีช่วงที่รอให้กดแล้ว"}</b>
        <span className="sp-fill" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAgain} data-tg-aido="again">
          <IcRefresh size={14} />
          ให้ดูใหม่
        </button>
      </div>
      {hints && <p>{setText(hints.set)}</p>}
      {hints?.cut && (
        <p className="tg-aiwarn" data-tg-aicut>
          <IcUnknown size={15} />
          ดูได้ถึง {stamp(hints.cut[0])} จาก {stamp(hints.cut[1])} ไฟล์อาจเสียตรงนี้ ช่วงหลังจากนั้นยังไม่มีคำแนะนำ
        </p>
      )}
      {!!list.length && (
        <div className="tg-ailist">
          {list.map((h) => (
            <button
              key={h.id}
              type="button"
              style={{ "--c": h.kind === "pose" ? poseColor(h.name) : "var(--accent)" } as object}
              title="เปิดจอเล่นที่ต้นช่วงนี้"
              onClick={() => onGo(h.from)}
              data-tg-aigo={h.id}
            >
              <i>{h.kind === "pose" ? <PoseIcon pose={h.name} size={12} /> : <IcAct size={12} />}</i>
              <span>{h.name}</span>
              <small>{GRADE[gradeOf(h)]}</small>
              <time>
                {stamp(h.from)} ถึง {stamp(h.to)}
              </time>
            </button>
          ))}
        </div>
      )}
      {!!marks.length && <p>ได้ยินคำว่าใส่ ปล่อย หรืออิคุ {marks.length} จุด อยู่บนแถวฉากเสร็จใต้จอเล่น</p>}
      {!!sounds.length && (
        <div className="tg-aisounds">
          {sounds.map((s) => (
            <button
              key={s.name}
              type="button"
              className="tg-badge"
              title={`ได้ยิน ${s.spans.length} ช่วง กดแล้วไปช่วงแรก`}
              onClick={() => s.spans[0] && onGo(s.spans[0][0])}
              data-tg-aisound={s.name}
            >
              {s.name} {s.spans.length}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

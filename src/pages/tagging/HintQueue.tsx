/* แท็บคิว AI ในหน้าติดแท็ก ส่งหลายเรื่องจากชั้นแล้วปล่อยให้ทำไปเรื่อย ๆ (BUGS ข้อ 1231 · แผนใหญ่ข้อ 1.69 1.76 1.82)
   ปิดโปรแกรมแล้วเปิดใหม่ กดเริ่มทำต่อจากที่ค้าง */
import { useState } from "react";
import { IbPause, IbPlay, IbTick, IbTrash, IcClose, IcShelf, IcUnknown } from "../../components/icons";
import { IcRobot } from "../../components/icons/encode";
import { CodeText } from "../../components/JavCode";
import { Keep } from "../../components/ui";
import { filmHintApi, thumbUrl, type HintJob, type HintModel } from "../../lib/api";
import { fmtSize } from "../../lib/format";
import { useLibrary } from "../../lib/library";
import { useHintSet } from "../../lib/tagging/hintPrefs";
import { hintQueue, reloadHints, useHintModels, useHintQueue } from "../../lib/tagging/hintStore";
import { jobText, MODEL_NAME, setText } from "../../lib/tagging/hintText";
import HintSetup from "./HintSetup";
import { Face } from "./States";
import type { OpenFilm } from "./useDock";
import { useHintSay } from "./useHintSay";

const over = ({ state }: HintJob) => state === "done" || state === "failed";
type QueueProps = { onPick: (f: OpenFilm) => void; onShelf: () => void };
export default function HintQueue({ onPick, onShelf }: QueueProps) {
  const { now, failed } = useHintQueue(),
    choice = useHintSet(),
    say = useHintSay();
  if (!now)
    return failed ? (
      <Face
        id="aifail"
        icon={<IcUnknown size={34} />}
        head="เปิดคิว AI ไม่ได้"
        acts={
          <button type="button" className="btn btn-main" onClick={() => void reloadHints()}>
            ลองใหม่
          </button>
        }
      >
        {String(failed)}
      </Face>
    ) : (
      <div className="tg-none">
        <span className="spinner" />
      </div>
    );
  const { jobs, running, waits } = now,
    todo = jobs.filter((j) => !over(j)),
    ended = jobs.filter(over);
  return (
    <div className="tg-list tg-queue" data-tg-queue={jobs.length}>
      <section className="tg-qset">
        <b>แบบที่ใช้กับเรื่องที่ใส่คิวต่อจากนี้</b>
        <HintSetup choice={choice} paths={[]} />
        <Kept />
      </section>
      <section className="tg-qjobs">
        <div className="tg-airow">
          <b>{todo.length ? `รออยู่ ${todo.length} เรื่อง` : jobs.length ? "ทำครบทุกเรื่องแล้ว" : "คิวว่าง"}</b>
          {waits && <span className="tg-aiwait">{waits}</span>}
          <span className="sp-fill" />
          {!!ended.length && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              title="เอาเรื่องที่จบแล้วออกจากรายการ คำแนะนำที่ได้ยังอยู่"
              onClick={() => void say(hintQueue.drop(ended.map((j) => j.id)), "เอาออกจากคิวไม่ได้")}
              data-tg-qdo="clear"
            >
              <IbTick size={14} />
              เอาที่จบแล้วออก
            </button>
          )}
          {!!todo.length && (
            <button
              type="button"
              className={"btn btn-sm " + (running ? "btn-ghost" : "btn-main")}
              title={running ? "พักไว้ เริ่มใหม่ทำต่อจากเดิม" : "ทำทีละเรื่องจนหมดคิว ใช้โปรแกรมต่อได้"}
              onClick={() => void say(hintQueue.run(!running), running ? "พักคิวไม่ได้" : "เริ่มคิวไม่ได้")}
              data-tg-qdo={running ? "pause" : "run"}
            >
              <Keep all={["เริ่มคิว", "พักคิว"]} icon={running ? <IbPause size={14} /> : <IbPlay size={14} />}>
                {running ? "พักคิว" : "เริ่มคิว"}
              </Keep>
            </button>
          )}
        </div>
        {jobs.map((j) => (
          <Row key={j.id} j={j} nth={todo.indexOf(j) + 1} running={running} onPick={onPick} />
        ))}
        {!jobs.length && (
          <div className="tg-qempty" data-tg-qempty>
            <IcRobot size={30} />
            <p>เลือกหนังบนชั้นของคลังหนังผู้ใหญ่ กด Ctrl ค้างไว้เพื่อเลือกหลายเรื่อง แล้วคลิกขวาเลือก ให้ AI แนะนำช่วง</p>
            <button type="button" className="btn btn-main btn-sm" onClick={onShelf}>
              <IcShelf size={15} />
              ไปคลังหนังผู้ใหญ่
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

type RowProps = { j: HintJob; nth: number; running: boolean; onPick: (f: OpenFilm) => void };
function Row({ j, nth, running, onPick }: RowProps) {
  const say = useHintSay(),
    { movies } = useLibrary(),
    m = movies.find((x) => x.id === j.movie),
    cover = m?.linked?.[0]?.thumb ?? m?.thumb;
  return (
    <div className="tg-card tg-job" data-tg-job={j.id} data-state={j.state}>
      <button
        type="button"
        className="tg-jobopen"
        title="เปิดเรื่องนี้ในหน้าติดแท็ก"
        onClick={() => onPick({ path: j.path, movie: j.movie, title: j.title })}
      >
        <span className="tg-cover">{cover && <img src={thumbUrl(cover) ?? ""} alt="" loading="lazy" />}</span>
        <span className="tg-words">
          <b>
            <CodeText text={j.title} />
          </b>
          <small title={j.why ?? undefined}>{jobText(j, nth, running)}</small>
          {j.state === "work" || j.share > 0 ? (
            <span className="tg-aibar">
              <i style={{ width: `${(j.state === "done" ? 1 : j.share) * 100}%` }} />
            </span>
          ) : (
            <small>{setText(j.set)}</small>
          )}
        </span>
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="เอาออกจากคิว"
        title={over(j) ? "เอาออกจากรายการ คำแนะนำที่ได้ยังอยู่" : "เอาออกจากคิว"}
        onClick={() => void say(hintQueue.drop([j.id]), "เอาออกจากคิวไม่ได้")}
        data-tg-qdrop
      >
        <IcClose size={14} />
      </button>
    </div>
  );
}

/** โมเดลที่โหลดมาแล้ว ลบคืนที่ว่างได้ กดสองครั้ง */
function Kept() {
  const models = useHintModels().now?.models ?? [],
    have = models.filter((m) => m.state === "have"),
    [ask, setAsk] = useState<HintModel["id"] | null>(null),
    say = useHintSay();
  if (!have.length) return null;
  return (
    <div className="tg-aineed" data-tg-kept>
      <b>โมเดลที่โหลดไว้แล้ว {fmtSize(have.reduce((n, m) => n + m.size, 0))}</b>
      <ul>
        {have.map((m) => (
          <li key={m.id}>
            <span>{MODEL_NAME[m.id].name}</span>
            <small>{MODEL_NAME[m.id].does}</small>
            <em>{fmtSize(m.size)}</em>
            <button
              type="button"
              className={ask === m.id ? "btn btn-sm btn-danger" : "icon-btn"}
              aria-label={ask === m.id ? undefined : `ลบ ${MODEL_NAME[m.id].name}`}
              title={ask === m.id ? "กดอีกครั้งเพื่อลบ ใช้อีกต้องโหลดใหม่" : "ลบไฟล์โมเดลนี้ออกจากเครื่อง"}
              onBlur={() => setAsk(null)}
              onClick={() => {
                if (ask !== m.id) return setAsk(m.id);
                setAsk(null);
                void say(filmHintApi.forget(m.id), "ลบโมเดลไม่ได้");
              }}
              data-tg-forget={m.id}
            >
              <IbTrash size={14} />
              {ask === m.id && "ยืนยันลบ"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

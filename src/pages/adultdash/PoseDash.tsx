/* แท็บท่าของแดชบอร์ด แต่ละท่ากี่ครั้ง กี่นาที เปิดเรื่องกับปิดเรื่องกี่เรื่อง และท่าไหนตามหลังท่าไหน
   (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.9 1.18 1.32 1.66 1.68) · กดเลขครั้งแล้วไปคลังภาพที่กรองท่านั้น */
import { useMemo, useState, type ReactNode } from "react";
import { IbEye, IcDash, IcRefresh, IcUnknown } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { TAG_SET_DEFAULT, type Movie } from "../../lib/api";
import { showScenesOf } from "../../lib/galleryTag";
import { bestFace } from "../../lib/poses/bestFace";
import { usePoseBook } from "../../lib/poses/poseBook";
import type { PoseStats, PoseSum } from "../../lib/poses/poseStats";
import { usePoseStats } from "../../lib/poses/usePoseStats";
import { useSettings } from "../../lib/settings";
import { tip } from "../../lib/tips";
import PoseBar from "../poses/PoseBar";
import PoseFace from "../poses/PoseFace";
import { longWords } from "../poses/posesCalc";
import "../../styles/app/adult-dash.css";
import "../../styles/poses/dash.css";

type DashProps = {
  movies: Movie[];
  /** ปุ่มสลับแท็บของหน้านี้ */
  tabs: ReactNode;
};
const n2 = (n: number) => n.toLocaleString("en-US");

export default function PoseDash({ movies, tabs }: DashProps) {
  const { stats, failed, partial, reload } = usePoseStats(),
    { label } = usePoseBook(),
    [open, setOpen] = useState<string | null>(null),
    cur = stats?.poses.find((p) => p.main === open) ?? stats?.poses[0] ?? null;
  return (
    <div className="adash" data-pose-dash data-state={failed ? "failed" : stats ? "ready" : "loading"}>
      <div className="adash-bar">
        <span className="adash-ttl">
          <IcDash size={19} />
          แดชบอร์ด
        </span>
        {tabs}
        <span className="small">
          {partial ? "อ่านฉากที่จำเองไม่ได้ นับเฉพาะที่ติดในหน้าติดแท็ก" : "นับเฉพาะที่ติดเองหรือกดรับ กดเลขครั้งเพื่อดูฉากทั้งหมด"}
        </span>
        <InfoTip title="แท็บท่า" tip={tip("poses.DASH")} />
      </div>
      {failed ? (
        <div className="pd-blank" role="alert">
          <IcUnknown size={34} />
          <b>อ่านแท็กที่ติดไว้ไม่ได้</b>
          <code>{String(failed)}</code>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void reload()}>
            <IcRefresh />
            อ่านใหม่
          </button>
        </div>
      ) : !stats ? (
        <div className="pd-cols">
          <div className="adash-box skel pd-wait" />
          <div className="adash-box skel pd-wait" />
        </div>
      ) : !stats.poses.length ? (
        <div className="pd-blank" data-pd-empty>
          <IcDash size={34} />
          <b>ยังไม่มีเรื่องไหนติดท่าไว้</b>
          <span>ติดท่าได้ในหน้าติดแท็ก หรือตอนจำฉากในหน้าดูหนัง แล้วตัวเลขจะขึ้นเอง</span>
        </div>
      ) : (
        <>
          <Kpis stats={stats} all={movies.length} label={label} />
          <div className="pd-cols">
            <Table stats={stats} cur={cur?.main ?? null} onOpen={setOpen} />
            {cur && <After key={cur.main} sum={cur} stats={stats} onOpen={setOpen} />}
          </div>
        </>
      )}
    </div>
  );
}

function Kpis({ stats, all, label }: { stats: PoseStats; all: number; label: (p: string) => string }) {
  const { tagged, done, times, seconds, perFilm, poses } = stats,
    share = Math.round((tagged / Math.max(1, all, tagged)) * 100);
  return (
    <div className="adash-kpis pd-kpis" data-pd-kpis>
      <div className="adash-kpi lead">
        <span>ติดไปแล้ว</span>
        <b data-pd="tagged">
          {n2(tagged)}
          <small>เรื่อง</small>
        </b>
        <div className="adash-meter" aria-hidden>
          <i style={{ "--w": `${share}%` } as object} />
        </div>
        <em>จาก {n2(Math.max(all, tagged))} เรื่องในคลัง</em>
      </div>
      <div className="adash-kpi">
        <span>ติดครบทั้งเรื่อง</span>
        <b data-pd="done">
          {n2(done)}
          <small>เรื่อง</small>
        </b>
        <em>{done ? "ใช้คิดค่าเฉลี่ย" : "กดติดครบแล้วในหน้าติดแท็ก"}</em>
      </div>
      <div className="adash-kpi">
        <span>ทุกท่ารวมกัน</span>
        <b data-pd="times">
          {n2(times)}
          <small>ครั้ง</small>
        </b>
        <em>{longWords(seconds)}</em>
      </div>
      <div className="adash-kpi">
        <span>เฉลี่ยต่อเรื่อง</span>
        <b data-pd="per">
          {perFilm === null ? "–" : perFilm.toFixed(1)}
          <small>ครั้ง</small>
        </b>
        <em>{done ? `จาก ${n2(done)} เรื่องที่ติดครบ` : "ยังไม่มีเรื่องที่ติดครบ"}</em>
      </div>
      <div className="adash-kpi">
        <span>เจอบ่อยที่สุด</span>
        <b className="trio" title={label(poses[0]!.main)} data-elip>
          {label(poses[0]!.main)}
        </b>
        <em>{n2(poses[0]!.times)} ครั้ง</em>
      </div>
    </div>
  );
}

type TableProps = {
  stats: PoseStats;
  cur: string | null;
  onOpen: (pose: string) => void;
};
function Table({ stats, cur, onOpen }: TableProps) {
  const book = usePoseBook(),
    { settings } = useSettings(),
    art = settings?.filmTag?.art ?? TAG_SET_DEFAULT.art,
    most = stats.poses[0]!.times;
  return (
    <section className="adash-box pd-table">
      <table data-pd-table>
        <thead>
          <tr>
            <th colSpan={2}>ท่า</th>
            <th>ครั้ง</th>
            <th className="num">เวลารวม</th>
            <th className="num">เรื่อง</th>
            <th className="num" title="เป็นท่าแรกของกี่เรื่อง คิดจากเรื่องที่ติดครบ">
              เปิดเรื่อง
            </th>
            <th className="num" title="เป็นท่าสุดท้ายของกี่เรื่อง คิดจากเรื่องที่ติดครบ">
              ปิดเรื่อง
            </th>
          </tr>
        </thead>
        <tbody>
          {stats.poses.map((p) => (
            <tr key={p.main} className={p.main === cur ? "on" : ""} onClick={() => onOpen(p.main)} data-pd-row={p.main}>
              <td className="pd-pic">
                <PoseFace pose={p.main} art={book.art[p.main]} mode={art} face={bestFace(p)} icon={22} />
              </td>
              <td>
                <button type="button" className="pd-name" aria-pressed={p.main === cur} onClick={() => onOpen(p.main)}>
                  {book.label(p.main)}
                </button>
              </td>
              <td className="pd-bar">
                <button
                  type="button"
                  title={`ดูทุกฉากของ ${book.label(p.main)}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    showScenesOf(p.main);
                  }}
                  data-pd-go={p.main}
                >
                  <PoseBar pose={p.main} times={p.times} most={most} />
                  <b>{n2(p.times)}</b>
                </button>
              </td>
              <td className="num">{longWords(p.seconds)}</td>
              <td className="num">{n2(p.films)}</td>
              <td className="num">{stats.done ? n2(p.opens) : "–"}</td>
              <td className="num">{stats.done ? n2(p.closes) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

type AfterProps = { sum: PoseSum; stats: PoseStats; onOpen: (pose: string) => void };
/** ของท่าที่เลือก แบบย่อยแยกทุกช่วง ท่าที่ตามมา และท่าที่มาก่อน */
function After({ sum, stats, onOpen }: AfterProps) {
  const { label } = usePoseBook(),
    { after, before } = useMemo(
      () => ({
        after: stats.next.filter((x) => x.from === sum.main).map((x) => ({ pose: x.to, times: x.times })),
        before: stats.next.filter((x) => x.to === sum.main).map((x) => ({ pose: x.from, times: x.times })),
      }),
      [stats, sum],
    ),
    forms = sum.forms.map((f) => ({ pose: f.name, times: f.times }));
  const list = (title: string, key: string, rows: { pose: string; times: number }[], none: string, go: boolean) => (
    <section data-pd-list={key}>
      <h3>{title}</h3>
      {rows.length ? (
        <ul>
          {rows.slice(0, 8).map((x) => (
            <li key={x.pose}>
              {go ? (
                <button type="button" className="pd-name" onClick={() => onOpen(x.pose)}>
                  {label(x.pose)}
                </button>
              ) : (
                <span>{x.pose === sum.main ? "ไม่ได้ระบุแบบย่อย" : label(x.pose)}</span>
              )}
              <PoseBar pose={x.pose} times={x.times} most={rows[0]!.times} />
              <b>{n2(x.times)}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p>{none}</p>
      )}
    </section>
  );
  return (
    <div className="adash-box pd-after" data-pd-after={sum.main}>
      <h2>
        <IbEye size={16} />
        {label(sum.main)}
      </h2>
      {list("ท่าที่ตามมา", "after", after, "ยังไม่มีท่าไหนตามหลังท่านี้", true)}
      {list("ท่าที่มาก่อน", "before", before, "ยังไม่มีท่าไหนมาก่อนท่านี้", true)}
      {list("แบบย่อย นับทุกช่วง", "forms", forms, "", false)}
    </div>
  );
}

/* แถบภาพของไฟล์ที่จะได้ ตั้งแต่จุดที่ไฟล์เริ่มจริงถึงจุดที่จบจริง (BUGS ข้อ 1112)
   แบ่งเป็นสามส่วน เกินก่อนฉาก ฉาก เกินหลังฉาก แต่ละส่วนมีภาพของตัวเอง ส่วนที่เป็นฉากจึงไม่มีเฟรมอื่นปน
   เข้ารหัสใหม่แล้วส่วนที่เกินไม่อยู่ในไฟล์ กรอบหดมาเหลือแค่ฉาก */
import { useEffect, useState } from "react";
import { sceneApi, thumbUrl } from "../../../lib/api";
import { framesIn, lateBy } from "../../../lib/scene/joinCalc";
import { clock1 } from "../../../lib/scene/scale";
import type { CutPg } from "./useCut";

const CELLS = 6,
  HEIGHT = 60;
/** ฉากเฟรมเดียวหลังส่วนเกินหลายวินาทียังเห็นว่าอยู่ตรงไหน และกลับกัน */
const LEAST = 0.08;

type Part = {
  kind: "early" | "take" | "late";
  from: number;
  frames: number;
  share: number;
  cells: number;
};
function partsOf({ s, plan }: Pick<CutPg, "s" | "plan">): Part[] {
  const late = plan?.ok ? lateBy(s, plan) : 0,
    take = framesIn(s),
    early = plan?.ok ? plan.frames - take - late : 0,
    all = early + take + late,
    list = [
      { kind: "early" as const, from: plan?.start ?? s.from, frames: early },
      { kind: "take" as const, from: s.from, frames: take },
      { kind: "late" as const, from: s.to, frames: late },
    ].filter((p) => p.frames > 0),
    wide = list.map((p) => Math.max(LEAST, p.frames / all)),
    sum = wide.reduce((a, b) => a + b, 0);
  return list.map((p, i) => {
    const share = wide[i]! / sum;
    return { ...p, share, cells: Math.max(1, Math.round(share * CELLS)) };
  });
}

/** ภาพของแต่ละช่อง เวลาเป็นต้นเฟรมเสมอ · ยังไม่มาได้ null */
function useCells({ s }: CutPg, parts: Part[]) {
  const step = (s.to - s.from) / framesIn(s),
    times = parts.flatMap((p) =>
      Array.from({ length: p.cells }, (_, i) => p.from + Math.floor((i * p.frames) / p.cells) * step),
    ),
    key = `${s.file.path}|${times.join()}`,
    [got, setGot] = useState<{ key: string; urls: (string | null)[] } | null>(null);
  useEffect(() => {
    let live = true;
    sceneApi.strip(s.file.path, times, HEIGHT * 2, "cut-film").then(
      (urls) => live && setGot({ key, urls }),
      () => live && setGot({ key, urls: [] }),
    );
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return got?.key === key ? got.urls : null;
}

export default function CutFilm({ pg }: { pg: CutPg }) {
  const { s, copy, plan } = pg,
    parts = partsOf(pg),
    urls = useCells(pg, parts),
    shareOf = (kind: Part["kind"]) => (parts.find((p) => p.kind === kind)?.share ?? 0) * 100,
    early = shareOf("early"),
    /** ภาพของช่องที่ i ในส่วนที่ n */
    picOf = (n: number, i: number) => urls?.[parts.slice(0, n).reduce((sum, p) => sum + p.cells, i)] ?? null;
  return (
    <div
      className={"sm-film" + (copy ? "" : " exact")}
      style={
        {
          "--early": `${early}%`,
          "--late": `${shareOf("late")}%`,
          "--at": early ? `clamp(124px, ${early}%, calc(100% - 196px))` : "0px",
        } as React.CSSProperties
      }
    >
      <div className="sm-cells" aria-hidden="true">
        {parts.map((p, n) => (
          <span key={p.kind} className={"sm-part " + p.kind} style={{ width: `${p.share * 100}%` }}>
            {Array.from({ length: p.cells }, (_, i) => {
              const url = thumbUrl(picOf(n, i));
              return url ? (
                <img key={i} src={url} alt="" draggable={false} />
              ) : (
                <span key={i} className={urls ? "" : "skel"} />
              );
            })}
          </span>
        ))}
        <i className="sm-take" />
      </div>
      <div className="sm-times">
        {early > 0 && (
          <span className={copy ? "" : "gone"}>
            คีย์เฟรม <b>{clock1((plan?.start ?? 0) * 1000)}</b>
          </span>
        )}
        <span className="at">
          เริ่มฉาก <b>{clock1(s.from * 1000)}</b>
        </span>
        <span className="end">
          จบฉาก <b>{clock1(s.to * 1000)}</b>
        </span>
      </div>
    </div>
  );
}

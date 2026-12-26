/* ปุ่มกรองท่า การกระทำ และฉากเสร็จของชั้นหนังผู้ใหญ่ เลือกได้หลายคำ (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.7 1.10 1.30)
   คำที่ขึ้นคือคำที่มีอยู่ในเรื่องบนชั้นจริง พร้อมจำนวนเรื่อง */
import { useMemo, useRef, useState } from "react";
import { IbTick, IcChevronDown } from "../../components/icons";
import { IcTag } from "../../components/icons/guide";
import { IcPose } from "../../components/icons/scene";
import { Seg } from "../../components/ui";
import type { Movie } from "../../lib/api";
import { useFilmWords, wordCounts, type WordPick } from "../../lib/poses/filmWords";
import { usePoseBook } from "../../lib/poses/poseBook";
import WordMenu from "../scene/WordMenu";
import "../../styles/scene/words.css";
import "../../styles/poses/filter.css";

type PickProps = { movies: Movie[]; value: WordPick; onChange: (v: WordPick) => void };
export default function PoseFilter({ movies, value, onChange }: PickProps) {
  const at = useRef<HTMLButtonElement>(null),
    [open, setOpen] = useState(false),
    { label } = usePoseBook(),
    { words } = value,
    text = !words.length ? "ท่าทั้งหมด" : words.length === 1 ? label(words[0]!) : `${words.length} อย่าง`;
  return (
    <>
      <button
        ref={at}
        type="button"
        className={"dd pf-btn" + (words.length ? " on" : "")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`กรองท่าและการกระทำ ${text}`}
        title={words.length ? words.map(label).join(value.all ? " และ " : " หรือ ") : "กรองตามท่าและการกระทำที่ติดไว้"}
        onClick={() => setOpen(!open)}
        data-jav-poses
      >
        <IcPose size={15} />
        <span data-elip>{text}</span>
        <IcChevronDown />
      </button>
      {open && (
        <WordMenu from={at} label="ท่าและการกระทำที่กรองได้" width={440} fromLeft onClose={() => setOpen(false)}>
          <Words movies={movies} value={value} onChange={onChange} />
        </WordMenu>
      )}
    </>
  );
}

function Words({ movies, value, onChange }: PickProps) {
  const { words: all, failed } = useFilmWords(true),
    { label } = usePoseBook(),
    counts = useMemo(() => all && wordCounts(all, movies), [all, movies]),
    flip = (w: string) =>
      onChange({
        ...value,
        words: value.words.includes(w) ? value.words.filter((x) => x !== w) : [...value.words, w],
      });
  if (failed) return <p className="pf-note">อ่านแท็กที่ติดไว้ไม่ได้ {String(failed)}</p>;
  if (!counts) return <p className="pf-note">กำลังอ่านแท็กที่ติดไว้</p>;
  if (!counts.poses.length && !counts.tags.length)
    return <p className="pf-note">ยังไม่มีเรื่องไหนติดท่าหรือการกระทำไว้ ติดได้ในหน้าติดแท็ก</p>;
  const group = (title: React.ReactNode, list: typeof counts.poses) =>
    !!list.length && (
      <section className="pf-group">
        <h4>{title}</h4>
        <div>
          {list.map((x) => {
            const on = value.words.includes(x.word);
            return (
              <button
                key={x.word}
                type="button"
                role="option"
                aria-selected={on}
                className={"pf-word" + (on ? " on" : "")}
                onClick={() => flip(x.word)}
                data-jav-word={x.word}
              >
                {on && <IbTick size={12} />}
                {x.kind === "pose" ? label(x.word) : x.word}
                <em>{x.films.toLocaleString("en-US")}</em>
              </button>
            );
          })}
        </div>
      </section>
    );
  return (
    <div className="pf-body">
      <div className="pf-mode">
        <span>เลือกหลายอย่าง</span>
        <Seg
          small
          label="เลือกหลายอย่างแล้วกรองแบบไหน"
          value={value.all ? "all" : "any"}
          onChange={(v) => onChange({ ...value, all: v === "all" })}
          options={[
            { value: "all", label: "ต้องมีครบ" },
            { value: "any", label: "มีสักอย่าง" },
          ]}
        />
      </div>
      {group(
        <>
          <IcPose size={14} />
          ท่า
        </>,
        counts.poses,
      )}
      {group(
        <>
          <IcTag size={14} />
          การกระทำและฉากเสร็จ
        </>,
        counts.tags,
      )}
    </div>
  );
}

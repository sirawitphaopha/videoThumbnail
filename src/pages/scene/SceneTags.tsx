/* แท็กกับท่าของฉาก (BUGS ข้อ 1112) · คำที่ใช้บ่อยขึ้นก่อน แล้วตามด้วยรายการตั้งต้นของคลังหนังผู้ใหญ่
   สองคลังไม่ปนกัน หนังทั่วไปเห็นเฉพาะคำที่เคยใช้กับหนังทั่วไป · ท่า การกระทำ และเสร็จใช้เมนูกลาง (BUGS ข้อ 1473) */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { IcClose, IcPlus } from "../../components/icons";
import { IcTag } from "../../components/icons/guide";
import { IcPose } from "../../components/icons/scene";
import ThaiInput from "../../components/ThaiInput";
import { sceneApi, type SavedScene, type SceneWord } from "../../lib/api";
import TagMenu from "../../components/tagmenu/TagMenu";
import { ACTIONS, mainPose } from "../../lib/scene/adultTags";
import { clock1 } from "../../lib/scene/scale";
import { pinName } from "../../lib/tagging/pins";
import { firstMs } from "../../lib/watchJob";
import type { ScenePg } from "./useScenePage";
import WordMenu from "./WordMenu";

type Words = { tags: SceneWord[]; poses: SceneWord[] };
const same = (x: string, y: string) => x.toLowerCase() === y.toLowerCase();

export default function SceneTags({ pg, s }: { pg: ScenePg; s: SavedScene }) {
  const { set } = pg,
    [open, setOpen] = useState<"tag" | null>(null),
    [words, setWords] = useState<Words>({ tags: [], poses: [] }),
    // เมนูกว้างเท่าทั้งแถว ช่องพิมพ์เหลือแคบได้เมื่อมีแท็กหลายคำ
    tags = useRef<HTMLDivElement>(null);
  // ถามใหม่ทุกครั้งที่กาง จำนวนที่ใช้เปลี่ยนตามแท็กที่เพิ่งใส่
  useEffect(() => {
    if (!open) return;
    let live = true;
    sceneApi.tags(s.adult).then(
      (w) => live && setWords(w),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [open, s.adult]);
  const put = (tag: string) => {
    const t = tag.trim();
    if (t && !s.tags.some((x) => same(x, t))) void set.change(s, { tags: [...s.tags, t] }, "เพิ่มแท็ก");
  };
  return (
    <>
      <div className="sp-tags" ref={tags}>
        {s.tags.map((t) => (
          <Chip
            key={t}
            text={t}
            mark={{ "data-sp-tag": t }}
            onDrop={() => void set.change(s, { tags: s.tags.filter((x) => x !== t) }, "เอาแท็กออก")}
          />
        ))}
        <TagAdd
          from={tags}
          adult={s.adult}
          used={words.tags}
          have={s.tags}
          open={open === "tag"}
          onOpen={(v) => setOpen(v ? "tag" : null)}
          onPut={put}
        />
      </div>
      <Labels pg={pg} s={s} />
    </>
  );
}

/** ท่า การกระทำ และเสร็จของฉากนี้ ชุดเดียวกับที่เก็บจากหน้าดูหนังและหน้าติดแท็ก (BUGS ข้อ 1472) */
function Labels({ pg, s }: { pg: ScenePg; s: SavedScene }) {
  const { set, labels: film } = pg,
    [open, setOpen] = useState(false),
    from = useRef<HTMLDivElement>(null),
    has = film.labelsOf(s),
    on = film.menuFor(s, (p) => void pg.tag(p)),
    none = !has.pose && !has.acts.length && !has.pins.length && !s.poses.length,
    ms = (sec: number) => clock1(firstMs(pg.stage.w.table, sec));
  return (
    <div className="sp-tags" ref={from} data-sp-labels>
      {has.pose && (
        <Chip
          text={film.label(has.pose.name)}
          pose
          mark={{ "data-sp-pose": has.pose.name }}
          onDrop={() => on.pose(mainPose(has.pose!.name))}
        />
      )}
      {has.acts.map((a) => (
        <Chip key={a.id} text={a.name} pose mark={{ "data-sp-act": a.name }} onDrop={() => on.act(a.name)} />
      ))}
      {has.pins.map((p) => (
        <Chip key={p.id} text={pinName(p)} pose mark={{ "data-sp-pin": p.id }} onDrop={() => on.pin(p.who, p.how)} />
      ))}
      {s.poses.map((p) => (
        <Chip
          key={p}
          text={film.label(p)}
          pose
          mark={{ "data-sp-pose": p }}
          onDrop={() => void set.change(s, { poses: s.poses.filter((x) => x !== p) }, "เอาท่าออก")}
        />
      ))}
      <button
        type="button"
        className={"sp-more" + (none ? "" : " tiny")}
        aria-label="เลือกท่า การกระทำ และเสร็จ"
        title="เลือกท่า การกระทำ และเสร็จของฉากนี้"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        data-sp-pose-add
      >
        <IcPose size={14} />
        {/* ติดแล้วเหลือไอคอน แถวจะได้ไม่ตกบรรทัด */}
        {none && "ท่า การกระทำ เสร็จ"}
      </button>
      {open && (
        <TagMenu
          from={from}
          head={`ของฉาก ${ms(s.from)} ถึง ${ms(s.to)}`}
          has={has}
          why={film.why}
          on={on}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

type ChipProps = { text: string; pose?: boolean; mark: Record<string, string>; onDrop: () => void };
function Chip({ text, pose, mark, onDrop }: ChipProps) {
  return (
    <span className={"sp-chip" + (pose ? " pose" : "")} {...mark}>
      {pose ? <IcPose size={12} /> : <IcTag size={12} />}
      {text}
      <button type="button" aria-label={`เอา ${text} ออก`} title={`เอา ${text} ออก`} onClick={onDrop}>
        <IcClose size={11} />
      </button>
    </span>
  );
}

type AddProps = {
  from: RefObject<HTMLElement | null>;
  adult: boolean;
  used: SceneWord[];
  have: string[];
  open: boolean;
  onOpen: (v: boolean) => void;
  onPut: (tag: string) => void;
};
function TagAdd({ from, adult, used, have, open, onOpen, onPut }: AddProps) {
  const [text, setText] = useState(""),
    [hi, setHi] = useState(-1);
  const groups = useMemo(() => {
    const q = text.trim().toLowerCase(),
      fits = (t: string) => t.toLowerCase().includes(q) && !have.some((x) => same(x, t)),
      often = used.filter((w) => w.used > 0),
      base = adult ? ACTIONS : [];
    return [
      { group: "ใช้บ่อย", tags: often.map((w) => w.name) },
      ...base.map((g) => ({ ...g, tags: g.tags.filter((t) => !often.some((w) => same(w.name, t))) })),
    ]
      .map((g) => ({ ...g, tags: g.tags.filter(fits) }))
      .filter((g) => g.tags.length);
  }, [text, used, have, adult]);
  const flat = groups.flatMap((g) => g.tags),
    count = new Map(used.map((w) => [w.name, w.used]));
  const put = (tag: string) => {
    onPut(tag);
    setText("");
    setHi(-1);
  };
  return (
    <div className="sp-add">
      <ThaiInput
        className="sp-slim"
        value={text}
        onChange={(v) => {
          setText(v);
          setHi(-1);
          onOpen(true);
        }}
        onFocus={() => onOpen(true)}
        onBlur={() => onOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter") put(flat[hi] ?? text);
          else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const by = e.key === "ArrowDown" ? 1 : -1;
            setHi((h) => Math.min(Math.max(h + by, -1), flat.length - 1));
          }
        }}
        placeholder="เพิ่มแท็ก"
        label="เพิ่มแท็ก"
        fontSize={13}
        inputProps={{ "data-sp-tag-add": true }}
      />
      <button
        type="button"
        className={"btn btn-sm btn-icon " + (text.trim() ? "btn-ghost" : "btn-ghost sp-off")}
        aria-label="เพิ่มแท็กที่พิมพ์"
        aria-disabled={!text.trim() || undefined}
        title={text.trim() ? "เพิ่มแท็กที่พิมพ์ (Enter)" : "พิมพ์แท็กก่อน"}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => put(text)}
        data-sp-tag-put
      >
        <IcPlus size={14} />
      </button>
      {open && !!groups.length && (
        <WordMenu from={from} label="แท็กที่เลือกได้" onClose={() => onOpen(false)}>
          {groups.map((g) => (
            <div key={g.group}>
              <div className="sp-mhead">{g.group}</div>
              <div className="sp-mwords">
                {g.tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="option"
                    aria-selected={flat[hi] === t}
                    className={"sp-word" + (flat[hi] === t ? " hi" : "")}
                    onClick={() => put(t)}
                    data-sp-option={t}
                  >
                    {t}
                    {!!count.get(t) && <small>{count.get(t)}</small>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </WordMenu>
      )}
    </div>
  );
}

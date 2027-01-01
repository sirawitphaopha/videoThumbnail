/* แผงเล่นตามแท็ก กดแท็กแล้วเล่นทุกฉากของแท็กนั้นต่อกันข้ามเรื่อง ไม่สร้างไฟล์ (BUGS ข้อ 1112 แผน encode ชั้น 2.6 · รายงานข้อ 14.17.3)
   มีเฉพาะแท็ก ท่า และหัวใจของคลังเดียวกับเรื่องที่เปิดอยู่ */
import { memo, useMemo, useState } from "react";
import { IbPlay, IbStop, IcLike, LIKE_PINK } from "../../../components/icons";
import { IcTag } from "../../../components/icons/guide";
import { IcPose } from "../../../components/icons/scene";
import { useLoss } from "../../../components/useLoss";
import { useTaggedFilms } from "../../../lib/filmTags";
import { withTagged } from "../../../lib/poses/asScene";
import { useSavedScenes } from "../../../lib/savedScenes";
import { filmsIn, tagGroups, type SceneTagGroup } from "../../../lib/scene/tagCalc";
import { framesIn } from "../../../lib/scene/joinCalc";
import { longText } from "../../../lib/scene/scale";
import SceneCover from "../SceneCover";
import { RowSkeleton } from "../SceneSkeleton";
import { Trouble } from "../ScenePanel";
import { useSame } from "../useSame";
import type { Side } from "../useSide";
import type { ScenePg } from "../useScenePage";
import { IcShuffle } from "./findMarks";

const WHOLE = {};
/** loved เหลือเฉพาะฉากที่กดหัวใจ */
function useGroups(side: Side, loved: boolean) {
  const { items, ...asked } = useSavedScenes(WHOLE),
    // ช่วงท่ากับฉากเสร็จจากหน้าติดแท็กเล่นต่อกันได้เหมือนฉากที่จำเอง (BUGS ข้อ 1232) อ่านไม่ได้ก็ยังเล่นฉากที่จำเองได้
    { films, lost } = useTaggedFilms(),
    groups = useMemo(() => {
      const mine = items && side.sure ? side.mine(withTagged(items, films ?? [])) : null;
      return mine && tagGroups(loved ? mine.filter((s) => s.liked) : mine);
    }, [items, films, side, loved]);
  useLoss("อ่านแท็กได้ไม่ครบทุกเรื่อง", lost, "tag-lost");
  return { groups, ...asked };
}

export default function TagsPanel({ pg }: { pg: ScenePg }) {
  const { tags } = pg,
    [loved, setLoved] = useState(false),
    { groups, broken, failed, reload } = useGroups(pg.side, loved),
    of = tags.run?.of,
    press = useSame((g: SceneTagGroup) => {
      if (of?.kind === g.kind && of.name === g.name) tags.stop();
      else tags.start(g);
    }),
    rows = (list: SceneTagGroup[]) =>
      list.map((g) => <TagRow key={g.name} g={g} on={of?.kind === g.kind && of.name === g.name} onPress={press} />);
  if (broken || failed) return <Trouble broken={broken} failed={failed} onAgain={() => void reload()} />;
  return (
    <div className="sf-body" data-sf-tags>
      <div className="sf-tools sf-switches">
        <Toggle on={tags.shuffle} title="สุ่มลำดับฉากที่ยังไม่ได้เล่น" onChange={tags.setShuffle} mark="data-sf-shuffle">
          <IcShuffle size={14} />
          สุ่มลำดับ
        </Toggle>
        <Toggle on={loved} title="นับและเล่นเฉพาะฉากที่กดหัวใจไว้" onChange={setLoved} mark="data-sf-loved">
          <IcLike size={14} fill={loved} stroke={loved ? LIKE_PINK : "currentColor"} />
          เฉพาะหัวใจ
        </Toggle>
      </div>
      {!groups ? (
        <RowSkeleton />
      ) : (
        <div className="sf-scroll">
          {rows([groups.heart])}
          <h4 className="sf-group">
            <IcTag size={14} />
            แท็ก
          </h4>
          {groups.tags.length ? (
            rows(groups.tags)
          ) : (
            <p className="sf-bare">
              <IcTag size={14} />
              <span>
                {loved ? "ฉากที่กดหัวใจยังไม่มีแท็ก" : "ยังไม่มีฉากที่ติดแท็ก"}
                <small>ติดแท็กได้ในรายละเอียดของฉาก แล้วแท็กมาอยู่ที่นี่</small>
              </span>
            </p>
          )}
          {!!groups.poses.length && (
            <>
              <h4 className="sf-group">
                <IcPose size={14} />
                ท่า
              </h4>
              {rows(groups.poses)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

type ToggleProps = {
  on: boolean;
  title: string;
  onChange: (v: boolean) => void;
  mark: string;
  children: React.ReactNode;
};
const Toggle = ({ on, title, onChange, mark, children }: ToggleProps) => (
  <button
    type="button"
    className={"btn btn-ghost btn-sm" + (on ? " on" : "")}
    aria-pressed={on}
    title={title}
    onClick={() => onChange(!on)}
    {...{ [mark]: "" }}
  >
    {children}
  </button>
);

type RowProps = { g: SceneTagGroup; on: boolean; onPress: (g: SceneTagGroup) => void };
const TagRow = memo(function TagRow({ g, on, onPress }: RowProps) {
  const { kind, name, scenes } = g,
    here = scenes.filter((s) => s.here),
    heart = kind === "heart",
    why = !scenes.length ? "ยังไม่มีฉากที่กดหัวใจ กดหัวใจในรายละเอียดของฉากก่อน" : here.length ? null : "หาไฟล์หนังของทุกฉากไม่เจอ",
    frames = here.reduce((n, s) => n + framesIn(s), 0),
    ms = here.reduce((n, s) => n + (s.to - s.from) * 1000, 0),
    label = heart ? "หัวใจ" : name,
    films = filmsIn(scenes);
  return (
    <button
      type="button"
      className={"sf-tag" + (on ? " on" : "") + (why ? " off" : "")}
      aria-current={on || undefined}
      aria-disabled={!!why || undefined}
      title={why ?? (on ? "กำลังเล่นอยู่ กดเพื่อหยุดและกลับที่เดิม" : `เล่นทุกฉากของ ${label} ต่อกัน`)}
      onClick={() => !why && onPress(g)}
      data-sf-play={name}
    >
      <span className="sf-face">
        {scenes[0] ? <SceneCover s={scenes[0]} /> : <span className="sp-cover lost" />}
        <i>{on ? <IbStop size={12} /> : <IbPlay size={14} />}</i>
      </span>
      <span className="sp-words">
        <b>
          {heart && <IcLike size={13} fill={!why} stroke={why ? "currentColor" : LIKE_PINK} />}
          <span data-elip>{label}</span>
        </b>
        <small>
          {scenes.length.toLocaleString("en-US")}&nbsp;ฉาก
          {films > 1 && ` จาก ${films.toLocaleString("en-US")}\u00a0เรื่อง`}
        </small>
      </span>
      <small className="sf-long">{!!here.length && longText(frames, ms)}</small>
    </button>
  );
});

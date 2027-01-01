/* รายละเอียดของฉากที่เลือก ชื่อ หัวใจ หน้าปก แท็ก ท่า โน้ต กับงานที่ทำกับฉาก (BUGS ข้อ 1112)
   พิมพ์แล้วบันทึกเอง ไม่มีปุ่มบันทึก */
import { IbTrash, IbWand, IcFrames, IcGallery, IcLike, LIKE_PINK } from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import { IcCoverHere, IcNote } from "../../components/icons/scene";
import ThaiInput from "../../components/ThaiInput";
import type { SavedScene } from "../../lib/api";
import { NOT_YET, SCENE_READY } from "../../lib/scene/ready";
import { clock1 } from "../../lib/scene/scale";
import { fileSec } from "../../lib/watchJob";
import { MAX_SPAN_MS } from "../framegrab/grabCalc";
import SceneCover from "./SceneCover";
import SceneTags from "./SceneTags";
import { framesOf, has, spanMsOf } from "./sceneCalc";
import { useTyped } from "./useTyped";
import type { ScenePg } from "./useScenePage";

export default function SceneDetail({ pg, s }: { pg: ScenePg; s: SavedScene }) {
  const { set } = pg,
    name = useTyped(s.name, (v) => void set.change(s, { name: v }, "แก้ชื่อฉาก")),
    note = useTyped(s.note, (v) => void set.change(s, { note: v }, "แก้โน้ต"));
  return (
    <div className="sp-detail" data-sp-detail={s.id}>
      <div className="sp-face">
        <SceneCover s={s} />
        <div>
          <div className="sp-line">
            <ThaiInput
              className="sp-slim"
              value={name.text}
              onChange={name.type}
              onBlur={name.save}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              placeholder="ตั้งชื่อฉาก"
              label="ชื่อฉาก"
              fontSize={13.5}
              inputProps={{ "data-sp-name": true }}
            />
            <button
              type="button"
              className={"icon-btn sp-like" + (s.liked ? " on" : "")}
              aria-pressed={s.liked}
              aria-label="ชอบฉากนี้"
              title={s.liked ? "ชอบฉากนี้อยู่ กดเพื่อเอาหัวใจออก" : "ชอบฉากนี้"}
              onClick={() => void set.change(s, { liked: !s.liked }, s.liked ? "เอาหัวใจออก" : "ใส่หัวใจ")}
              data-sp-like
            >
              <IcLike size={18} fill={s.liked} stroke={s.liked ? LIKE_PINK : "currentColor"} />
            </button>
          </div>
          <CoverBtns pg={pg} s={s} />
        </div>
      </div>
      {!!s.unsure?.length && <WhichFilm s={s} paths={s.unsure} onPick={(path) => void set.chooseFilm(s, path)} />}
      <SceneTags pg={pg} s={s} />
      <label className="sp-note">
        <IcNote size={14} />
        <textarea
          value={note.text}
          onChange={(e) => note.type(e.target.value)}
          onBlur={note.save}
          rows={1}
          spellCheck={false}
          placeholder="โน้ต"
          aria-label="โน้ตของฉาก"
          data-sp-note
        />
      </label>
      <Acts pg={pg} s={s} />
    </div>
  );
}

/** หนังของฉากถูกย้ายและมีสำเนาหน้าตาเดียวกันหลายไฟล์ โปรแกรมไม่เดา ให้เลือกเอง */
function WhichFilm({ s, paths, onPick }: { s: SavedScene; paths: string[]; onPick: (path: string) => void }) {
  return (
    <div className="sp-which" data-sp-which={s.id}>
      <b>{`เจอหนังเรื่องนี้ ${paths.length} ไฟล์ ชื่อและขนาดเท่ากัน เลือกไฟล์ที่จะใช้กับฉากนี้`}</b>
      {paths.map((path) => (
        <button key={path} type="button" className="btn btn-ghost btn-sm" title={path} onClick={() => onPick(path)}>
          <span>{path}</span>
        </button>
      ))}
    </div>
  );
}

function CoverBtns({ pg, s }: { pg: ScenePg; s: SavedScene }) {
  const { stage, set, ready } = pg,
    { frame, fr, w } = stage,
    why = !ready ? "ใช้ได้เมื่อเปิดหนังได้" : has(framesOf(s), frame) ? null : "เลื่อนเส้นตำแหน่งมาอยู่ในฉากนี้ก่อน",
    auto = !!s.cover?.auto;
  return (
    <div className="sp-line">
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-ghost sp-off" : "btn-ghost") + (s.cover && !auto ? " on" : "")}
        aria-disabled={!!why || undefined}
        title={why ?? "ใช้เฟรมที่ดูอยู่เป็นหน้าปก"}
        onClick={() => !why && fr && void set.change(s, { coverAt: fileSec(w.table, fr.timeAt(frame)) }, "เปลี่ยนหน้าปก")}
        data-sp-cover
      >
        <IcCoverHere size={14} />
        ใช้เฟรมนี้
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (pg.gone ? "btn-ghost sp-off" : "btn-ghost") + (auto ? " on" : "")}
        aria-pressed={auto}
        aria-disabled={pg.gone || undefined}
        title={pg.gone ? "ใช้ได้เมื่อเปิดหนังได้" : "ให้โปรแกรมเลือกภาพที่คมและไม่มืดเป็นหน้าปก"}
        onClick={() => !pg.gone && void set.change(s, { coverAt: null }, "เปลี่ยนหน้าปก")}
        data-sp-cover-auto
      >
        <IbWand size={14} />
        เลือกให้
      </button>
    </div>
  );
}

function Acts({ pg, s }: { pg: ScenePg; s: SavedScene }) {
  const { fr } = pg.stage,
    ms = fr ? spanMsOf(framesOf(s), fr) : (s.to - s.from) * 1000,
    long = ms > MAX_SPAN_MS,
    noSplit = !pg.ready
      ? "ใช้ได้เมื่อเปิดหนังได้"
      : long
        ? `ฉากนี้ยาว ${clock1(ms)} แตกได้ครั้งละไม่เกิน ${MAX_SPAN_MS / 1000} วินาที`
        : null;
  const acts = [
    {
      mark: { "data-sp-split": "" },
      label: "แตกเฟรม",
      icon: <IcFrames size={14} />,
      why: noSplit,
      title: "แตกทุกเฟรมของฉากนี้แล้วไปหน้าเฟรม",
      run: () => pg.split(s),
    },
    {
      mark: { "data-sp-anim": "" },
      label: "ทำ GIF",
      icon: <IcGallery size={14} />,
      why: !SCENE_READY.anim ? NOT_YET : pg.gone ? "ใช้ได้เมื่อเปิดหนังได้" : null,
      title: "ทำฉากนี้เป็นไฟล์ GIF WebP หรือ AVIF",
      run: () => pg.openAnim(s),
    },
    {
      mark: { "data-sp-cut": "" },
      label: "ตัดเป็นไฟล์",
      icon: <IcScene size={14} />,
      why: !SCENE_READY.cut ? NOT_YET : pg.gone ? "ใช้ได้เมื่อเปิดหนังได้" : null,
      title: "ได้ไฟล์ใหม่จากช่วงของฉากนี้ หนังต้นฉบับไม่ถูกแตะ",
      run: () => pg.openCut(s),
    },
    {
      mark: { "data-sp-remove": "" },
      bad: true,
      label: "ลบ",
      icon: <IbTrash size={14} />,
      why: null,
      title: "เอาฉากนี้ออกจากรายการ หนังต้นฉบับไม่ถูกแตะ และเลิกทำได้",
      // ฉากที่ตัดเป็นไฟล์แล้วถามก่อนว่าไฟล์เอาไว้ไหม
      run: () => (s.files?.length ? pg.askRemove(s) : void pg.drop(s)),
    },
  ];
  return (
    <div className="sp-acts">
      {acts.map((a) => (
        <button
          key={a.label}
          type="button"
          className={"btn btn-sm " + (a.why ? "btn-ghost sp-off" : a.bad ? "btn-bad" : "btn-ghost")}
          aria-disabled={!!a.why || undefined}
          title={a.why ?? a.title}
          onClick={() => !a.why && a.run?.()}
          {...a.mark}
        >
          {a.icon}
          {a.label}
        </button>
      ))}
    </div>
  );
}

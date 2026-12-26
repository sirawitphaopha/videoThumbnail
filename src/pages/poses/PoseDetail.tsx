/* แผงของท่าที่กดเลือก แบบย่อย วิธีดูท่า นักแสดงที่เจอบ่อย และการแต่งการ์ด (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.86) */
import { useMemo, useState } from "react";
import {
  IbEye,
  IbPencil,
  IbPlayLine,
  IbTick,
  IbTrash,
  IcClose,
  IcGallery,
  IcLike,
  IcPoster,
  LIKE_PINK,
} from "../../components/icons";
import ThaiInput from "../../components/ThaiInput";
import { useToast } from "../../components/Toasts";
import type { SavedScene } from "../../lib/api";
import { useTaggedFilms } from "../../lib/filmTags";
import { showScenesOf } from "../../lib/galleryTag";
import { scenesOfFilm } from "../../lib/poses/asScene";
import { bestFace } from "../../lib/poses/bestFace";
import { editPoses, type usePoseBook } from "../../lib/poses/poseBook";
import { useActressPoses } from "../../lib/poses/useActressPoses";
import { usePoseStats } from "../../lib/poses/usePoseStats";
import { useSavedScenes } from "../../lib/savedScenes";
import { mainPose } from "../../lib/scene/adultTags";
import type { SceneTagGroup } from "../../lib/scene/tagCalc";
import { CAMERA_NOTE, GUIDE } from "../../lib/tagging/poseGuide";
import { pickPoseArt } from "./pickPoseArt";
import PoseFace from "./PoseFace";
import { countText, longWords, type PoseItem } from "./posesCalc";

/** เล่นทุกฉากต่อกันข้ามเรื่องในหน้าฉาก */
export type PlayAll = (group: SceneTagGroup) => void;
type DetailProps = {
  x: PoseItem;
  book: ReturnType<typeof usePoseBook>;
  mode: "video" | "drawing";
  onPlay: PlayAll;
  onOpen: (pose: string | null) => void;
  onClose: () => void;
};

const EVERY = {};
/** ทุกฉากของท่านี้ ทั้งที่จำเองและที่ติดในหน้าติดแท็ก */
function useScenesOf(pose: string): SavedScene[] {
  const { films } = useTaggedFilms(),
    { items } = useSavedScenes(EVERY);
  return useMemo(
    () =>
      [...(items ?? []), ...(films ?? []).flatMap(scenesOfFilm)].filter(
        (s) => s.adult && s.poses.some((p) => mainPose(p) === pose),
      ),
    [films, items, pose],
  );
}

export default function PoseDetail({ x, book, mode, onPlay, onOpen, onClose }: DetailProps) {
  const { sum } = x,
    label = book.label(x.name),
    scenes = useScenesOf(x.name),
    here = scenes.filter((s) => s.here).length,
    who = useActressPoses(usePoseStats().stats),
    often = useMemo(
      () =>
        [...who.values()]
          .map((w) => ({ name: w.name, times: w.poses.find((p) => p.main === x.name)?.times ?? 0 }))
          .filter((w) => w.times)
          .sort((a, b) => b.times - a.times)
          .slice(0, 6),
      [who, x.name],
    ),
    looks = GUIDE.flatMap((g) =>
      g.look.filter((l) => l.pose === x.name).map((l) => ({ ...l, how: g.how, camera: g.camera })),
    ),
    face = useMemo(() => bestFace(sum), [sum]),
    none = !scenes.length ? "ยังไม่มีฉากของท่านี้ ติดได้ในหน้าติดแท็ก" : null,
    lost = none ?? (here ? null : "หาไฟล์หนังของทุกฉากไม่เจอ");
  return (
    <aside className="ps-side" aria-label={label} data-ps-detail={x.name}>
      <div className="ps-big">
        <PoseFace pose={x.name} art={book.art[x.name]} mode={mode} face={face} icon={72} />
        <button type="button" className="icon-btn ps-close" aria-label="ปิดแผงนี้" title="ปิดแผงนี้" onClick={onClose}>
          <IcClose size={14} />
        </button>
      </div>
      <Name x={x} label={label} />
      {x.means && <p className="ps-means">{x.means}</p>}
      <dl className="ps-facts">
        <div>
          <dt>เจอ</dt>
          <dd>{countText(sum)}</dd>
        </div>
        {sum && (
          <>
            <div>
              <dt>รวมเวลา</dt>
              <dd>{longWords(sum.seconds)}</dd>
            </div>
            <div>
              <dt>หัวใจ</dt>
              <dd>
                <IcLike size={13} fill={!!sum.liked} stroke={sum.liked ? LIKE_PINK : "currentColor"} />
                {sum.liked.toLocaleString("en-US")} ฉาก
              </dd>
            </div>
          </>
        )}
      </dl>
      <div className="ps-acts">
        <button
          type="button"
          className={"btn btn-sm " + (none ? "btn-wait" : "btn-main")}
          aria-disabled={!!none || undefined}
          title={none ?? "ไปคลังภาพที่กรองท่านี้ไว้แล้ว"}
          onClick={() => !none && showScenesOf(x.name)}
          data-ps-scenes
        >
          <IcGallery size={15} />
          ดูทุกฉาก
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (lost ? "btn-wait" : "btn-ghost")}
          aria-disabled={!!lost || undefined}
          title={lost ?? "เล่นทุกฉากของท่านี้ต่อกันข้ามเรื่อง"}
          onClick={() => !lost && onPlay({ kind: "pose", name: x.name, scenes })}
          data-ps-play
        >
          <IbPlayLine size={15} />
          เล่นต่อกัน
        </button>
      </div>
      {!!x.forms?.length && (
        <section>
          <h3>แบบย่อย</h3>
          <ul className="ps-forms">
            {x.forms.map((f) => (
              <li key={f.name}>
                <b>{f.name}</b>
                <small>{f.means}</small>
                <em>{formTimes(x, f.name).toLocaleString("en-US")} ครั้ง</em>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!looks.length && (
        <section>
          <h3>
            <IbEye size={14} />
            ดูยังไงว่าใช่ท่านี้
          </h3>
          {looks.map((l) => (
            <p key={l.how + l.see}>
              ผู้หญิง{l.how} แล้ว{l.see}
              {l.camera && <small>{CAMERA_NOTE}</small>}
            </p>
          ))}
        </section>
      )}
      {!!often.length && (
        <section data-ps-who>
          <h3>นักแสดงที่เจอบ่อย</h3>
          <ul className="ps-who">
            {often.map((w) => (
              <li key={w.name}>
                {w.name}
                <em>{w.times.toLocaleString("en-US")} ครั้ง</em>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Dress x={x} has={!!book.art[x.name]} mode={mode} onGone={() => onOpen(null)} />
    </aside>
  );
}

/** นับทุกช่วงของแบบย่อยนี้ รวมที่มีชนิดต่อท้าย */
const formTimes = ({ sum }: PoseItem, form: string) =>
  (sum?.forms ?? []).filter((f) => f.name.split("/").includes(form)).reduce((n, f) => n + f.times, 0);

/** แก้แล้วบอกผลเมื่อไม่สำเร็จ สำเร็จเห็นบนจอเลย */
function useEdit() {
  const toast = useToast(),
    [busy, setBusy] = useState(false);
  const edit = async (what: Parameters<typeof editPoses>[0], failed: string) => {
    setBusy(true);
    try {
      await editPoses(what);
      return true;
    } catch (e) {
      toast({ kind: "bad", title: failed, detail: String(e).replace(/^Error: /, ""), key: "pose-edit" });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, edit };
}

function Name({ x, label }: { x: PoseItem; label: string }) {
  const [text, setText] = useState<string | null>(null),
    { busy, edit } = useEdit(),
    save = async () => {
      if (text === null || busy) return;
      if (await edit({ kind: "name", pose: x.name, name: text }, "เปลี่ยนชื่อไม่สำเร็จ")) setText(null);
    };
  if (text === null)
    return (
      <h2 className="ps-name">
        {label}
        {label !== x.name && <small>ชื่อเดิม {x.name}</small>}
        <button
          type="button"
          className="icon-btn"
          aria-label="แก้ชื่อที่แสดง"
          title="แก้ชื่อที่แสดง แท็กที่ติดไว้แล้วไม่เปลี่ยน"
          onClick={() => setText(label)}
          data-ps-rename
        >
          <IbPencil size={14} />
        </button>
      </h2>
    );
  return (
    <div className="ps-rename">
      <ThaiInput
        value={text}
        onChange={setText}
        label="ชื่อที่แสดง"
        placeholder={x.name}
        inputProps={{ "data-ps-name-input": "" }}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter") void save();
          if (e.key === "Escape") {
            e.stopPropagation();
            setText(null);
          }
        }}
      />
      <button type="button" className="btn btn-main btn-sm" onClick={() => void save()} data-ps-rename-ok>
        {busy ? <span className="spinner" /> : <IbTick size={14} />}
        ใช้ชื่อนี้
      </button>
    </div>
  );
}

type DressProps = { x: PoseItem; has: boolean; mode: "video" | "drawing"; onGone: () => void };
/** ใส่ภาพวาด และเอาท่าที่เพิ่มเองออก */
function Dress({ x, has, mode, onGone }: DressProps) {
  const { busy, edit } = useEdit();
  const pick = async () => {
    const file = await pickPoseArt();
    if (file) await edit({ kind: "art", pose: x.name, file }, "ใส่ภาพไม่สำเร็จ");
  };
  return (
    <div className="ps-dress">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        title="เลือกภาพวาดของท่านี้จากเครื่อง โปรแกรมคัดลอกเก็บไว้ ไฟล์เดิมไม่ถูกแตะ"
        onClick={() => !busy && void pick()}
        data-ps-art
      >
        {busy ? <span className="spinner" /> : <IcPoster size={15} />}
        {has ? "เปลี่ยนภาพวาด" : "ใส่ภาพวาด"}
      </button>
      {has && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="เอาภาพวาดของท่านี้ออก"
          onClick={() => !busy && void edit({ kind: "art", pose: x.name, file: null }, "เอาภาพออกไม่สำเร็จ")}
          data-ps-art-off
        >
          <IcClose size={13} />
          เอาภาพออก
        </button>
      )}
      {x.mine && (
        <button
          type="button"
          className={"btn btn-sm " + (x.sum ? "btn-wait" : "btn-ghost")}
          aria-disabled={!!x.sum || undefined}
          title={x.sum ? "มีฉากที่ติดท่านี้อยู่ เปลี่ยนท่าของฉากเหล่านั้นก่อนจึงเอาออกได้" : "เอาท่าที่เพิ่มเองนี้ออกจากเมนู"}
          onClick={async () => {
            if (!x.sum && (await edit({ kind: "remove", name: x.name }, "เอาท่าออกไม่สำเร็จ"))) onGone();
          }}
          data-ps-remove
        >
          <IbTrash size={14} />
          เอาท่านี้ออก
        </button>
      )}
      {has && mode === "video" && <small>ภาพวาดขึ้นเมื่อเลือก ภาพวาด ที่แถบบน</small>}
    </div>
  );
}

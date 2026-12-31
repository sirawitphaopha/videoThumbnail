/* เก็บช่วงที่ตั้งไว้เป็นฉาก ท่า หรือเสร็จ แล้วเลือกกลับมาดู ในแถบล่างของหน้าดูหนัง (BUGS ข้อ 1458 1463)
   อ่านจากซ้ายไปขวาตามลำดับใช้ ตั้งจุด เก็บเป็น เลือกฉาก · กดครบทั้งเริ่มและจบเก็บเป็นฉากให้เลย (ข้อ 1471) · ทั้งสามแบบใช้จุดเริ่มอย่างเดียวได้ อีกปลายคือภาพที่เห็น
   เก็บแล้วหรือกดจากรายการแล้ว ช่วงนั้นเลือกค้างไว้ เก็บเป็นอย่างอื่นต่อได้จนกดกากบาทหรือตั้งจุดใหม่ (ข้อ 1467)
   กดปุ่มที่ยังใช้ไม่ได้ บอกในแถวเดียวกันว่าต้องกดอะไรก่อน · เสร็จหยุดหนังให้เลือก แล้วเล่นต่อ */
import { useRef, useState, type RefObject } from "react";
import { IbTrash, IcClose } from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import { IcPose } from "../../components/icons/scene";
import { IcByList, IcFinish } from "../../components/icons/tagging";
import { IcSceneKeep } from "../../components/icons/watch";
import type { SavedScene } from "../../lib/api";
import type { Where } from "../../lib/tagging/labels";
import { pinName } from "../../lib/tagging/pins";
import { poseColor } from "../../lib/tagging/poseColors";
import { keyLabel } from "../../lib/keymap";
import { firstMs } from "../../lib/watchJob";
import { clock } from "../framegrab/grabCalc";
import WordMenu from "../scene/WordMenu";
import PinMenu from "../../components/tagmenu/PinMenu";
import TagMenu from "../../components/tagmenu/TagMenu";
import type { Group, Spot } from "./quickCalc";
import { keepWhy, lengthText, spanText } from "./sceneMarkCalc";
import { pickMs } from "./useFilmSpots";
import { useQuickTags } from "./useQuickTags";
import type { SceneKeep } from "./useSceneKeep";
import type { WatchCtx } from "./useWatch";

type QuickProps = { pg: WatchCtx; scenes: SavedScene[] | null; scene: SceneKeep; noTable?: string };
/** ที่ปุ่มจำไว้ตอนกาง หนังเล่นต่อแล้วช่วงกับเฟรมไม่ขยับตาม */
type Open =
  { menu: "list" } | { menu: "pose"; r: Where } | { menu: "pin"; at: number; r: Where | null; resume: boolean };

const withKey = (name: string, id: string) => (keyLabel(id) ? `${name} (${keyLabel(id)})` : name);
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

export default function QuickTags({ pg, scenes, scene, noTable }: QuickProps) {
  const q = useQuickTags(pg, scenes, scene),
    [open, setOpen] = useState<Open | null>(null),
    list = useRef<HTMLButtonElement>(null),
    pose = useRef<HTMLButtonElement>(null),
    pin = useRef<HTMLButtonElement>(null);
  const { w, fr, frame } = pg;
  const locked = noTable ?? q.why,
    onLine = (sec: number) => firstMs(w.table, sec),
    at = (n: number) => clock(fr?.timeAt(n) ?? 0),
    ready = !locked && !!q.range;
  const close = () => {
    if (open?.menu === "pin" && open.resume && !w.playing) pg.toggle();
    setOpen(null);
  };
  /** กดปุ่มเดิมซ้ำคือปิด */
  const flip = (next: Open) => (open?.menu === next.menu ? close() : (close(), setOpen(next)));
  const openPin = () => {
    // หยุดช้ากว่าที่กดไปสองสามเฟรมเสมอ จึงกลับไปเฟรมที่กด
    if (w.playing && open?.menu !== "pin") {
      pg.pause();
      pg.seekFrame(frame);
    }
    flip({ menu: "pin", at: frame, r: q.range, resume: w.playing });
  };
  const btn = (ref: RefObject<HTMLButtonElement | null> | null, menu: Open["menu"] | "keep", b: Btn) => (
    <button
      ref={ref}
      type="button"
      className={"btn btn-ghost btn-sm wsc-btn wqk-btn" + (b.on ? " on" : "")}
      aria-haspopup={ref ? "listbox" : undefined}
      aria-expanded={ref ? open?.menu === menu : undefined}
      aria-disabled={!!b.why || undefined}
      aria-label={b.name ?? b.word}
      title={b.why ?? b.title}
      onMouseDown={keepFocus}
      onClick={() => (b.why ? scene.say({ kind: "info", text: b.why }) : b.act())}
      data-wqk={menu}
      data-ws-keep={menu === "keep" ? "" : undefined}
    >
      {b.icon}
      <span className="wsc-word">{b.word}</span>
      {menu === "list" && q.groups.length > 0 && <span className="wqk-n">{q.groups.length}</span>}
    </button>
  );
  const span = open && open.menu !== "list" ? open.r : null;
  return (
    <>
      <div className={"wgrp wqk" + (ready ? " ready" : "")} data-wqk-group>
        <span className="wqk-as wsc-word">เก็บเป็น</span>
        {btn(null, "keep", {
          why: noTable ?? (q.saved ? "ช่วงนี้เก็บเป็นฉากไว้แล้ว" : ready ? null : keepWhy(w, frame)),
          title: `${withKey("จำฉาก", "watch.scene-keep")} เก็บช่วงที่ชอบไว้กลับมาดู หรือตัดเป็นคลิปในหน้าฉาก`,
          name: "จำฉาก",
          word: "ฉาก",
          icon: <IcSceneKeep />,
          act: scene.keep,
        })}
        {btn(pose, "pose", {
          why: q.range && !locked ? null : q.keepWhy,
          on: !!q.has && !!(q.has.pose || q.has.acts.length),
          title: "เลือกท่ากับการกระทำของช่วงนี้",
          word: "ท่า",
          icon: <IcPose size={15} />,
          act: () => q.range && flip({ menu: "pose", r: q.range }),
        })}
        {btn(pin, "pin", {
          why: locked,
          on: q.near.length > 0,
          title: q.range ? "เก็บช่วงนี้เป็นฉากเสร็จ" : "ปักจุดสุดยอดที่ภาพนี้ เลือกแล้วหนังเล่นต่อ",
          word: "เสร็จ",
          icon: <IcFinish size={15} />,
          act: openPin,
        })}
      </div>
      <div className="wgrp">
        {btn(list, "list", {
          why: null,
          title: "ดูทุกอย่างที่เก็บไว้ของเรื่องนี้ กดแล้วไปดูตรงนั้น",
          word: "เลือกฉาก",
          icon: <IcByList size={15} />,
          act: () => flip({ menu: "list" }),
        })}
      </div>
      {open?.menu === "list" && (
        <WordMenu from={list} label="ฉากของเรื่องนี้" width={340} onClose={close}>
          <SpotList
            groups={q.groups}
            now={q.now}
            onLine={onLine}
            onGo={(g) => {
              close();
              pickMs(fr, onLine(g.from), onLine(g.to));
              pg.seekMs(onLine(g.from));
            }}
            edit={locked ? null : q}
          />
        </WordMenu>
      )}
      {open?.menu === "pose" && (
        <TagMenu
          from={pose}
          head={`ของช่วง ${at(open.r.frames[0])} ถึง ${at(open.r.frames[1] + 1)}`}
          has={q.labelsOf(open.r)}
          why={locked}
          noPins
          on={q.menu(open.r)}
          onClose={close}
        />
      )}
      {open?.menu === "pin" && (
        <PinMenu
          from={pin}
          head={span ? `เสร็จในช่วง ${at(span.frames[0])} ถึง ${at(span.frames[1] + 1)}` : `เสร็จตรงนี้ ${at(open.at)}`}
          have={q.near.map(pinName)}
          onPick={(who, how) => {
            close();
            q.finish(who, how, open.at, open.r);
          }}
          onClose={close}
        />
      )}
    </>
  );
}
type Btn = {
  /** กดไม่ได้เพราะอะไร */
  why: string | null;
  on?: boolean;
  title: string;
  /** ชื่อเต็มให้โปรแกรมอ่านจอ */
  name?: string;
  word: string;
  icon: React.ReactNode;
  act: () => void;
};

type ListProps = {
  groups: Group[];
  /** วินาทีในไฟล์ของภาพที่เห็น */
  now: number;
  /** วินาทีในไฟล์เป็นเวลาบนเส้น */
  onLine: (sec: number) => number;
  onGo: (g: Group) => void;
  /** ลบไม่ได้เป็น null */
  edit: Pick<ReturnType<typeof useQuickTags>, "drop" | "dropOne" | "dropPose"> | null;
};

/** ช่วงละแถว บอกเวลา มีป้ายว่าติดอะไรไว้บ้าง เอาออกทีละอย่างได้ ถังขยะลบทั้งช่วง (BUGS ข้อ 1469 1472) */
function SpotList({ groups, now, onLine, onGo, edit }: ListProps) {
  if (!groups.length)
    return (
      <div className="wqk-none" data-wqk-none>
        <b>เรื่องนี้ยังไม่ได้เก็บฉากไว้</b>
        <span>กดเริ่มฉากตอนฉากเริ่ม แล้วกดจบฉากตอนฉากจบ จะมาอยู่ที่นี่เอง</span>
      </div>
    );
  return groups.map((g) => {
    const [from, to] = [onLine(g.from), onLine(g.to)],
      span = to > from ? spanText(from, to) : clock(from, false),
      on = now >= g.from && now < g.to,
      scene = g.items.find((s) => s.kind === "scene"),
      name = scene?.name || span;
    return (
      <div key={g.id} className={"wqk-row" + (on ? " on" : "")} data-wqk-row={g.items[0]!.kind}>
        <button type="button" role="option" aria-selected={on} title="ไปดูตรงนี้" onClick={() => onGo(g)}>
          <SpotIcon s={g.items[0]!} />
          <span>
            <b>{name}</b>
            <small>
              {name === span ? "" : `${span} `}
              {to > from ? `ยาว ${lengthText(to - from)}` : "เวลาเดียว"}
            </small>
          </span>
        </button>
        {edit && (
          <button
            type="button"
            className="wqk-drop"
            aria-label={`ลบ ${name}`}
            title="ลบช่วงนี้กับทุกอย่างที่ติดไว้ ไม่แตะไฟล์หนัง"
            onClick={() => edit.drop(g)}
            data-wqk-drop
          >
            <IbTrash size={14} />
          </button>
        )}
        <div className="wqk-items">
          {g.items.map((s) =>
            s.kind === "scene" ? (
              s.scene.poses.map((p) => <Tag key={p} text={p} onDrop={edit && (() => edit.dropPose(s.scene, p))} />)
            ) : (
              <Tag key={s.id} text={s.name} onDrop={edit && (() => edit.dropOne(s))} />
            ),
          )}
        </div>
      </div>
    );
  });
}

function Tag({ text, onDrop }: { text: string; onDrop: (() => void) | null }) {
  return (
    <span className="wqk-item">
      {text}
      {onDrop && (
        <button
          type="button"
          aria-label={`เอา ${text} ออก`}
          title={`เอา ${text} ออกจากช่วงนี้`}
          onClick={onDrop}
          data-wqk-off
        >
          <IcClose size={11} />
        </button>
      )}
    </span>
  );
}

function SpotIcon({ s }: { s: Spot }) {
  const color = s.kind === "pose" ? ({ "--spot": poseColor(s.span.name) } as React.CSSProperties) : undefined;
  return (
    <i className={`wqk-ic ${s.kind}`} style={color} aria-hidden="true">
      {s.kind === "pin" ? <IcFinish size={14} /> : s.kind === "pose" ? <IcPose size={14} /> : <IcScene size={14} />}
    </i>
  );
}

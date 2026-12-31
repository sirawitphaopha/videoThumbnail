/* เมนูคลิกขวาบนภาพของหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3 · ทะเบียน lib/ctxMenus.ts เมนู watch)
   หมวดฉาก (BUGS ข้อ 1112) แตกเฟรม งานกับภาพ บทกับความเร็ว เสียงกับซับ ไปหน้าอื่น ดูในโปรแกรมข้างนอก เปลี่ยนชื่อหนัง (BUGS ข้อ 170.5 ①)
   ตัวเมนูกลางปิดเมนูให้ก่อนเรียก run ทุกข้อ
   เมนูเปิดแล้วภาพของ mpv ซ่อน ขึ้นภาพนิ่งแทน (mpvView.ts) ปิดเมนูแล้วกลับมาแสดง */
import { playerNames } from "../../lib/playerNames";
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { saveMenuItems, type SaveFormat } from "../../components/saveMenu";
// คัดลอก หัวใจ ตัวกลาง ชื่อเดียวกันทุกหน้า (BUGS ข้อ 203.53)
import { copyItem, coverItem, likeItem } from "../../components/menuItems";
import {
  IbPencil,
  IbPlay,
  IcClose,
  IcExpand,
  IcFile,
  IcFrames,
  IcInfo,
  IcMix,
  IcRefresh,
} from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import {
  IcChapter,
  IcGoto,
  IcMarkIn,
  IcMarkOut,
  IcSceneKeep,
  IcSkipSong,
  IcSpeaker,
  IcSpeed,
  IcSubBox,
} from "../../components/icons/watch";
import type { FrameImg, PlayerInfo, WatchTrack } from "../../lib/api";
import type { ScenesView } from "../../lib/savedScenes";
import { likeWhy } from "../framegrab/grabActions";
import { pairLead, pickTrack, trackDetail, trackName } from "./tracks";
import { clock } from "../framegrab/grabCalc";
import { setSpeed, SPEEDS, speedLabel } from "./speed";
import { L } from "../../lib/ctxLabels";
import { lengthText, spanText } from "./sceneMarkCalc";

export { IcChapter, IcGoto, IcMarkIn, IcMarkOut, IcSpeaker, IcSpeed, IcSubBox } from "../../components/icons/watch";

export type WatchAct =
  | "markIn"
  | "markOut"
  | "clearMarks"
  | "grab"
  | "grabScene"
  | "save"
  | "copy"
  | "like"
  | "rename"
  | "exitFull"
  | "infoPage"
  | "infoPop"
  | "av"
  | "subPage"
  | "cover"
  | "subFile"
  | "openOther"
  | "closeMovie"
  | "keepScene"
  | "songOp"
  | "songEd"
  | "songAgain";

type Scenes = {
  /** ฉากที่จำไว้ของเรื่องนี้ */
  list: ScenesView;
  /** เวลาบนเส้นของวินาทีที่ศูนย์ในไฟล์ (มิลลิวินาที) */
  startMs: number;
  /** ตั้งจุดเริ่มหรือจุดจบไว้แล้ว มีข้อล้างจุดให้กด */
  marked: boolean;
  keepWhy: string | null;
  grabWhy: string | null;
};
/** ข้อความท้ายข้อของแต่ละเพลง กับเหตุที่ยังแก้หรือหาใหม่ไม่ได้ */
export type SongRows = { op: string; ed: string; editWhy: string | null; againWhy: string | null };
type MenuProps = {
  x: number;
  y: number;
  title: string;
  id: string | null;
  onShelf: boolean;
  liked: boolean;
  ready: boolean;
  players: PlayerInfo[] | null;
  full: boolean;
  tracks: WatchTrack[];
  bounds?: { left: number; top: number; right: number; bottom: number } | null;
  /** บทของหนัง เวลาเริ่มนับจากเฟรมแรก (มิลลิวินาที) กับเวลาที่ภาพอยู่ ความเร็วที่เล่นอยู่ (BUGS ข้อ 177.8) */
  chapters: { ms: number; title: string }[];
  /** ตัวอย่างในหน้าตั้งค่าไม่ส่ง */
  scene?: Scenes;
  songs?: SongRows;
  posMs: number;
  /** หนังกำลังเล่น บันทึกเฟรมกดไม่ได้ (BUGS ข้อ 177.11 "ตอนหนังเล่นอยู่ ให้บันทึกเฟรมไม่ได้") */
  playing: boolean;
  speed: number;
  /** ไปเวลาเริ่มของบทหรือฉากที่เลือก */
  onChapter: (ms: number) => void;
  /** ข้อบันทึกภาพตัวกลาง เลือกชนิดไฟล์ได้ (components/saveMenu.tsx BUGS ข้อ 203.49) */
  saveFi: FrameImg;
  onSaveAs: (format: SaveFormat, q?: number) => void;
  onAct: (a: WatchAct) => void;
  onPlayer: (pl: PlayerInfo | null) => void;
  onClose: () => void;
};
/** ข้อหนึ่งของเมนู กดแล้วปิดเมนูก่อนทำงาน */
type Make = (id: WatchAct, label: string, icon?: React.ReactNode, why?: string | null) => CtxItem;

export default function WatchMenu(p: MenuProps) {
  const it: Make = (id, label, icon, why) => ({ id, label, icon, why, run: () => p.onAct(id) });
  const groups: CtxItem[][] = [
    // เต็มจออยู่ ข้อแรกของเมนูคือออกจากเต็มจอ (BUGS ข้อ 175.53 "คลิกขวาก็ต้องออกจากฟูลสกรีนด้วยสิ")
    ...(p.full ? [[it("exitFull", L("exitFull"), <IcExpand size={15} />)]] : []),
    sceneItems(p, it),
    [
      it("grab", L("grab2"), <IcFrames size={15} />, p.scene?.grabWhy),
      it("grabScene", L("grabScene"), <IcFrames size={15} />),
    ],
    frameItems(p),
    [...playItems(p), ...songItems(p, it)],
    trackItems(p),
    // เปิดหนังเรื่องนี้ในหน้าอื่นของโปรแกรม รายละเอียดไฟล์เลือกได้ว่าไปหน้านั้นหรือเปิดเป็นหน้าต่างซ้อนบนหน้านี้ (BUGS ข้อ 177.8 "อยากให้เลือกได้ว่าจะไปหน้านั้นเลยไหม หรือจะขึ้น popup")
    [
      {
        id: "goto",
        label: L("goto"),
        icon: <IcGoto />,
        sub: [
          it("infoPage", L("infoPage"), <IcInfo size={15} />),
          it("infoPop", L("infoPop"), <IcInfo size={15} />),
          it("av", L("av2"), <IcMix size={15} />),
          it("subPage", L("subPage"), <IcSubBox />),
        ],
      },
      // อยู่กลุ่มเดียวกัน เมนูจึงสั้นพอดีหน้าต่าง 1280 × 800 ไม่ต้องเลื่อน (BUGS ข้อ 1185)
      outsideItem(p),
      it("rename", L("rename2"), <IbPencil size={15} />, p.onShelf ? null : "ไฟล์นี้ไม่อยู่บนชั้นวาง จึงเปลี่ยนชื่อในโปรแกรมไม่ได้"),
    ],
    // ปุ่มบนแถบชื่อ เปิดไฟล์อื่น ปิดหนัง อยู่ท้ายเมนูด้วย (BUGS ข้อ 276 พี่กันสั่ง "เปิดไฟล์อื่น กับปิดหนังเอาใส่คลิกขวาด้วย")
    [it("openOther", L("openOther"), <IcFile size={15} />), it("closeMovie", L("closeMovie"), <IcClose size={15} />)],
  ];
  return (
    <CtxMenu
      menu="watch"
      title={p.title}
      x={p.x}
      y={p.y}
      groups={groups}
      onClose={p.onClose}
      attrs={{ "data-watchmenu": "1" }}
      bounds={p.bounds}
      center
    />
  );
}

/** หมวดฉาก ตั้งจุด จำ และรายชื่อฉากที่จำไว้ของเรื่องนี้ (BUGS ข้อ 1112) · จุดเดียวกับคีย์ I กับ O */
function sceneItems({ scene, posMs, onChapter }: MenuProps, it: Make): CtxItem[] {
  const list = scene?.list.items ?? [],
    broken = scene && (scene.list.broken ?? (scene.list.failed ? String(scene.list.failed) : null)),
    empty = scene && !list.length ? "ยังไม่ได้จำฉากของเรื่องนี้ไว้" : null;
  return [
    // ไอคอนวงเล็บเปิดกับวงเล็บปิดตรงขีดเฟรม บอกจุดเริ่มกับจุดจบของช่วง (BUGS ข้อ 175.92 "ไหน icon")
    it("markIn", L("markIn"), <IcMarkIn />),
    it("markOut", L("markOut"), <IcMarkOut />),
    ...(scene?.marked ? [it("clearMarks", L("clearMarks"), <IcClose size={15} />)] : []),
    it("keepScene", L("keepScene"), <IcSceneKeep />, scene?.keepWhy),
    {
      id: "scenes",
      label: L("scenes"),
      icon: <IcScene />,
      why: broken ? `อ่านรายการฉากไม่ได้ ${broken}` : empty,
      sub: list.map((s) => {
        const at = (sec: number) => Math.round(sec * 1000 + (scene?.startMs ?? 0)),
          [from, to] = [at(s.from), at(s.to)];
        return {
          id: `scene:${s.id}`,
          label: s.name ? `${s.name}  ${clock(from, false)}` : spanText(from, to),
          hint: lengthText(to - from),
          on: posMs >= from && posMs < to,
          run: () => onChapter(from),
        };
      }),
    },
  ];
}

/** แก้ช่วงเพลงเปิดเพลงปิดเอง หรือให้หาใหม่ (BUGS ข้อ 1185) */
function songItems({ songs }: MenuProps, it: Make): CtxItem[] {
  return [
    {
      id: "songs",
      label: L("songs"),
      icon: <IcSkipSong size={15} />,
      sub: [
        { ...it("songOp", L("songOp"), <IcMarkIn />, songs?.editWhy), hint: songs?.op },
        { ...it("songEd", L("songEd"), <IcMarkOut />, songs?.editWhy), hint: songs?.ed },
        it("songAgain", L("songAgain"), <IcRefresh size={15} />, songs?.againWhy),
      ],
    },
  ];
}

/** งานกับภาพของเฟรมที่คลิก · กดได้เฉพาะตอนหยุดเล่น */
function frameItems(p: MenuProps): CtxItem[] {
  const wait = p.ready ? null : "กำลังเปิดหนัง รอสักครู่";
  const stopFirst = (what: string) => wait ?? (p.playing ? `หนังกำลังเล่นอยู่ หยุดหนังก่อนจึงจะ${what}ได้` : null);
  return [
    ...saveMenuItems({
      fi: p.saveFi,
      label: L("save"),
      why: stopFirst("บันทึกเฟรม"),
      onSave: (f, q) => p.onSaveAs(f, q),
    }),
    copyItem({ why: stopFirst("คัดลอกภาพ"), run: () => p.onAct("copy") }),
    // ส่งไปเป็นปก หัวใจ คัดลอก กดได้เฉพาะตอนหยุดเล่น แบบบันทึกเฟรม (BUGS ข้อ 267 267.1 พี่กันสั่ง "เพิ่มส่งไปปกที เเต่จะส่งได้ต้องกดหยุดก่อน" · "กดหัวใจกับคัดลอกภาพต้องกดหยุดก่อนถึงทำได้")
    coverItem({ why: stopFirst("ส่งไปเป็นปก"), run: () => p.onAct("cover") }),
    likeItem({
      liked: p.liked,
      why: likeWhy(p.id) ?? (p.playing ? stopFirst("กดหัวใจ") : null),
      run: () => p.onAct("like"),
    }),
  ];
}

/** ไปบทกับความเร็วการเล่น (BUGS ข้อ 177.8 พี่กันเลือก "เอา") · หนังไม่มีบท ข้อไปบทกดไม่ได้พร้อมเหตุผล */
function playItems(p: MenuProps): CtxItem[] {
  // บทที่กำลังดู บทสุดท้ายที่เริ่มไม่เกินเวลาที่ภาพอยู่
  const now = p.chapters.filter((c) => c.ms <= p.posMs + 1).length - 1;
  return [
    {
      id: "chapter",
      label: L("chapter"),
      icon: <IcChapter />,
      why: p.chapters.length ? null : "หนังเรื่องนี้ไม่มีบท",
      sub: p.chapters.map((c, i) => ({
        id: `chapter:${i}`,
        label: `${c.title || `บทที่ ${i + 1}`}  ${clock(c.ms, false)}`,
        on: i === now,
        run: () => p.onChapter(c.ms),
      })),
    },
    {
      id: "speed",
      label: L("speed"),
      icon: <IcSpeed />,
      sub: SPEEDS.map((v) => ({
        id: `speed:${v}`,
        label: speedLabel(v),
        on: v === p.speed,
        run: () => setSpeed(v),
      })),
    },
  ];
}

/** เลือกแทร็กเสียงกับซับจากเมนูได้เลย ไม่ต้องลงไปที่แถบล่าง กางรายการออกด้านขวา เครื่องหมายถูกตรงแทร็กที่เลือกอยู่ (BUGS ข้อ 175.83 "เลือกเสียง เลือกซับตรงนี้ได้ด้วยสิ") */
function trackItems(p: MenuProps): CtxItem[] {
  const pick = (kind: "audio" | "sub"): { off: boolean; list: CtxItem[] } => {
    const mine = p.tracks.filter((x) => x.kind === kind);
    return {
      off: !mine.some((x) => x.selected),
      list: mine.map((x, i) => ({
        id: `${kind}:${x.id}`,
        label: `${trackName(x, i)}  ${trackDetail(x)}`,
        lead: pairLead(x),
        on: x.selected,
        run: () => pickTrack(kind, String(x.id)),
      })),
    };
  };
  const audio = pick("audio"),
    subs = pick("sub");
  const items: CtxItem[] = [
    {
      id: "audio",
      label: L("audio2"),
      icon: <IcSpeaker />,
      sub: [{ id: "audio:0", label: L("audioOff"), on: audio.off, run: () => pickTrack("audio", "0") }, ...audio.list],
    },
    // ข้อซับมีเสมอ ไม่มีซับในไฟล์ก็เปิดไฟล์ซับจากเครื่องได้ (BUGS ข้อ 269 พี่กันถาม "ทำไมไม่มีเมนูเปิดซับ")
    {
      id: "sub",
      label: L("sub2"),
      icon: <IcSubBox />,
      sub: [
        { id: "sub:0", label: L("sub_0"), on: subs.off, run: () => pickTrack("sub", "0") },
        ...subs.list,
        {
          id: "subFile",
          label: L("subFile"),
          icon: <IcSubBox />,
          why: p.ready ? null : "กำลังเปิดหนัง รอสักครู่",
          run: () => p.onAct("subFile"),
        },
      ],
    },
  ];
  return audio.list.length ? items : items.slice(1);
}

/** ดูด้วยโปรแกรมเล่นตัวอื่นในเครื่อง */
function outsideItem(p: MenuProps): CtxItem {
  const others = (p.players ?? []).filter((x) => x.exists);
  return {
    id: "outside",
    label: L("outside"),
    icon: <IbPlay size={15} />,
    sub: [
      {
        id: "outside:default",
        label: L("outside_default"),
        icon: <IbPlay size={15} />,
        run: () => p.onPlayer(null),
      },
      ...playerNames(others).map(({ player: pl, id, label }) => ({
        id: id.replace("with:", "outside:"),
        label,
        icon: pl.icon ? <img className="plicon" src={pl.icon} alt="" width={15} height={15} /> : <IbPlay size={15} />,
        run: () => p.onPlayer(pl),
      })),
    ],
  };
}

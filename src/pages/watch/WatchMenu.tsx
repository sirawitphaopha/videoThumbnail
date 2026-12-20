/* เมนูคลิกขวาบนภาพของหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3 · ทะเบียน lib/ctxMenus.ts เมนู watch)
   ตั้งจุดเริ่ม ตั้งจุดจบ แตกเฟรมช่วงนี้ แตกเฟรมทั้งฉากนี้ บันทึก คัดลอก กดหัวใจ ดูในโปรแกรมข้างนอก เปลี่ยนชื่อหนัง (BUGS ข้อ 170.5 ①)
   เมนูเปิดแล้วภาพของ mpv ซ่อน ขึ้นภาพนิ่งแทน (mpvView.ts) ปิดเมนูแล้วกลับมาแสดง */
import { playerNames } from "../../lib/playerNames";
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { saveMenuItems, type SaveFormat } from "../../components/saveMenu";
// คัดลอก หัวใจ ตัวกลาง ชื่อเดียวกันทุกหน้า (BUGS ข้อ 203.53)
import { copyItem, coverItem, likeItem } from "../../components/menuItems";
import { IbPencil, IbPlay, IcClose, IcExpand, IcFile, IcFrames, IcInfo, IcMix } from "../../components/icons";
import type { FrameImg, PlayerInfo } from "../../lib/api";
import { likeWhy } from "../framegrab/grabActions";

import type { WatchTrack } from "../../lib/api";
import { pairLead, pickTrack, trackDetail, trackName } from "./tracks";
import { clock } from "../framegrab/grabCalc";
import { setSpeed, SPEEDS, speedLabel } from "./speed";
import { L } from "../../lib/ctxLabels";

export type WatchAct =
  | "markIn"
  | "markOut"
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
  | "closeMovie";

export default function WatchMenu(p: {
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
  posMs: number;
  /** หนังกำลังเล่น บันทึกเฟรมกดไม่ได้ (BUGS ข้อ 177.11 "ตอนหนังเล่นอยู่ ให้บันทึกเฟรมไม่ได้") */
  playing: boolean;
  speed: number;
  onChapter: (ms: number) => void;
  /** ข้อบันทึกภาพตัวกลาง เลือกชนิดไฟล์ได้ (components/saveMenu.tsx BUGS ข้อ 203.49) */
  saveFi: FrameImg;
  onSaveAs: (format: SaveFormat, q?: number) => void;
  onAct: (a: WatchAct) => void;
  onPlayer: (pl: PlayerInfo | null) => void;
  onClose: () => void;
}) {
  const run = (a: WatchAct) => () => {
    p.onClose();
    p.onAct(a);
  };
  const it = (id: WatchAct, label: string, icon?: React.ReactNode, why?: string | null): CtxItem => ({
    id,
    label,
    icon,
    why,
    run: run(id),
  });
  const wait = p.ready ? null : "กำลังเปิดหนัง รอสักครู่";
  const stopFirst = (what: string) => (p.playing ? `หนังกำลังเล่นอยู่ หยุดหนังก่อนจึงจะ${what}ได้` : null);
  const others = (p.players ?? []).filter((x) => x.exists);
  const auds = p.tracks.filter((x) => x.kind === "audio"),
    subs = p.tracks.filter((x) => x.kind === "sub");
  // บทที่กำลังดู บทสุดท้ายที่เริ่มไม่เกินเวลาที่ภาพอยู่
  let curCh = -1;
  p.chapters.forEach((c, i) => {
    if (c.ms <= p.posMs + 1) curCh = i;
  });
  const groups: CtxItem[][] = [
    // เต็มจออยู่ ข้อแรกของเมนูคือออกจากเต็มจอ (BUGS ข้อ 175.53 "คลิกขวาก็ต้องออกจากฟูลสกรีนด้วยสิ")
    ...(p.full ? [[it("exitFull", L("exitFull"), <IcExpand size={15} />)]] : []),
    // ไอคอนวงเล็บเปิดกับวงเล็บปิดตรงขีดเฟรม บอกจุดเริ่มกับจุดจบของช่วง (BUGS ข้อ 175.92 "ไหน icon")
    [it("markIn", L("markIn"), <IcMarkIn />), it("markOut", L("markOut"), <IcMarkOut />)],
    [it("grab", L("grab2"), <IcFrames size={15} />), it("grabScene", L("grabScene"), <IcFrames size={15} />)],
    [
      ...saveMenuItems({
        fi: p.saveFi,
        label: L("save"),
        why: wait ?? (p.playing ? "หนังกำลังเล่นอยู่ หยุดหนังก่อนจึงจะบันทึกเฟรมได้" : null),
        onSave: (f, q) => {
          p.onClose();
          p.onSaveAs(f, q);
        },
      }),
      copyItem({ why: wait ?? stopFirst("คัดลอกภาพ"), run: run("copy") }),
      // ส่งไปเป็นปก หัวใจ คัดลอก กดได้เฉพาะตอนหยุดเล่น แบบบันทึกเฟรม (BUGS ข้อ 267 267.1 พี่กันสั่ง "เพิ่มส่งไปปกที เเต่จะส่งได้ต้องกดหยุดก่อน" · "กดหัวใจกับคัดลอกภาพต้องกดหยุดก่อนถึงทำได้")
      coverItem({ why: wait ?? stopFirst("ส่งไปเป็นปก"), run: run("cover") }),
      likeItem({ liked: p.liked, why: likeWhy(p.id) ?? stopFirst("กดหัวใจ"), run: run("like") }),
    ],
    // ไปบทกับความเร็วการเล่น (BUGS ข้อ 177.8 พี่กันเลือก "เอา") · หนังไม่มีบท ข้อไปบทกดไม่ได้พร้อมเหตุผล
    [
      {
        id: "chapter",
        label: L("chapter"),
        icon: <IcChapter />,
        why: p.chapters.length ? null : "หนังเรื่องนี้ไม่มีบท",
        sub: p.chapters.map((c, i) => ({
          id: `chapter:${i}`,
          label: `${c.title || `บทที่ ${i + 1}`}  ${clock(c.ms, false)}`,
          on: i === curCh,
          run: () => {
            p.onClose();
            p.onChapter(c.ms);
          },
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
          run: () => {
            p.onClose();
            setSpeed(v);
          },
        })),
      },
    ],
    // เลือกแทร็กเสียงกับซับจากเมนูได้เลย ไม่ต้องลงไปที่แถบล่าง กางรายการออกด้านขวา เครื่องหมายถูกตรงแทร็กที่เลือกอยู่ (BUGS ข้อ 175.83 "เลือกเสียง เลือกซับตรงนี้ได้ด้วยสิ")
    [
      ...(auds.length
        ? [
            {
              id: "audio",
              label: L("audio2"),
              icon: <IcSpeaker />,
              sub: [
                {
                  id: "audio:0",
                  label: L("audioOff"),
                  on: !auds.some((x) => x.selected),
                  run: () => {
                    p.onClose();
                    pickTrack("audio", "0");
                  },
                },
                ...auds.map((x, i) => ({
                  id: `audio:${x.id}`,
                  label: `${trackName(x, i)}  ${trackDetail(x)}`,
                  lead: pairLead(x),
                  on: x.selected,
                  run: () => {
                    p.onClose();
                    pickTrack("audio", String(x.id));
                  },
                })),
              ],
            },
          ]
        : []),
      // ข้อซับมีเสมอ ไม่มีซับในไฟล์ก็เปิดไฟล์ซับจากเครื่องได้ (BUGS ข้อ 269 พี่กันถาม "ทำไมไม่มีเมนูเปิดซับ")
      {
        id: "sub",
        label: L("sub2"),
        icon: <IcSubBox />,
        sub: [
          {
            id: "sub:0",
            label: L("sub_0"),
            on: !subs.some((x) => x.selected),
            run: () => {
              p.onClose();
              pickTrack("sub", "0");
            },
          },
          ...subs.map((x, i) => ({
            id: `sub:${x.id}`,
            label: `${trackName(x, i)}  ${trackDetail(x)}`,
            lead: pairLead(x),
            on: x.selected,
            run: () => {
              p.onClose();
              pickTrack("sub", String(x.id));
            },
          })),
          { id: "subFile", label: L("subFile"), icon: <IcSubBox />, why: wait, run: run("subFile") },
        ],
      },
    ],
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
    ],
    [
      {
        id: "outside",
        label: L("outside"),
        icon: <IbPlay size={15} />,
        sub: [
          {
            id: "outside:default",
            label: L("outside_default"),
            icon: <IbPlay size={15} />,
            run: () => {
              p.onClose();
              p.onPlayer(null);
            },
          },
          ...playerNames(others).map(({ player: pl, id, label }) => ({
            id: id.replace("with:", "outside:"),
            label,
            icon: pl.icon ? (
              <img className="plicon" src={pl.icon} alt="" width={15} height={15} />
            ) : (
              <IbPlay size={15} />
            ),
            run: () => {
              p.onClose();
              p.onPlayer(pl);
            },
          })),
        ],
      },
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

const svg = (d: React.ReactNode) => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);
/** ลำโพง แบบไอคอนแถบความดัง */
export const IcSpeaker = () =>
  svg(
    <>
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    </>,
  );
/** กล่องซับ */
export const IcSubBox = () =>
  svg(
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 15h4M13 15h4M7 11h10" />
    </>,
  );
/** บทของหนัง ขีดตั้งบนเส้นเวลา */
export const IcChapter = () =>
  svg(
    <>
      <path d="M3 12h18" />
      <path d="M7 7v10M14 7v10" />
    </>,
  );
/** ความเร็ว หน้าปัด */
export const IcSpeed = () =>
  svg(
    <>
      <path d="M4 16a8 8 0 1 1 16 0" />
      <path d="m12 16 4-5" />
    </>,
  );
/** ไปหน้าอื่น ลูกศรออกจากกล่อง */
export const IcGoto = () =>
  svg(
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </>,
  );
/** ตั้งจุดเริ่ม วงเล็บเปิดกับขีดเฟรม */
export const IcMarkIn = () =>
  svg(
    <>
      <path d="M10 5H6v14h4" />
      <path d="M14 8v8" />
    </>,
  );
/** ตั้งจุดจบ ขีดเฟรมกับวงเล็บปิด */
export const IcMarkOut = () =>
  svg(
    <>
      <path d="M14 5h4v14h-4" />
      <path d="M10 8v8" />
    </>,
  );

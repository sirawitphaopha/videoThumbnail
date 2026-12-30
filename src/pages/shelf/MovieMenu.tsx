/* เมนูคลิกขวาที่หนังบนชั้นวาง ทั้งแบบปกและแบบตาราง (BUGS ข้อ 163.7 · ข้อ 164.5 · ROADMAP ข้อ 39)
   พี่กันแทรก 10 พ.ย. 2569 "คลิกขวาที่หนั มันก็จุะเลือกวิธีได้ทุกอย่างเลย" แล้วชี้ "เพราะจถุดพวกนี้ มันคลิกควาดูได้"
   เรียงเป็นพวก มีเส้นคั่น ดูหนังกับภาพจากหนัง · ปก · ข้อมูลไฟล์ · ข้อมูลจากเว็บ · ชื่อกับที่อยู่ไฟล์ (BUGS ข้อ 891) ข้อใหม่ใส่ในพวกของมัน ลำดับในทะเบียน ctxMenuList.ts ต้องตรงกัน
   เปิดเล่นด้วยโปรแกรมอื่นเป็นเมนูย่อย (BUGS ข้อ 164.5) · เลือกหลายเรื่องแล้วได้เมนูของหลายเรื่อง
   หน้าตาและการกดอยู่ตัวกลาง components/CtxMenu.tsx ข้อที่ซ่อนในหน้าตั้งค่าไม่ขึ้น */
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { watchItem } from "./watchItems";
import type { Movie, PlayerInfo } from "../../lib/api";
import {
  IbCrop,
  IbPencil,
  IbPlay,
  IbSave,
  IbTable,
  IbTrash,
  IcBitrate,
  IcCheck,
  IcCopy,
  IcFolder,
  IcGraph,
  IcInfo,
  IcLink,
  IcMix,
  IcPoster,
  IcFrames,
  IcDownload,
  IcSearch,
  IcCompare,
} from "../../components/icons";
import { IcEncode, IcRobot } from "../../components/icons/encode";
import { IcTag } from "../../components/icons/guide";
import { L } from "../../lib/ctxLabels";
import { actressLabel, useJavMeta } from "../../lib/javMeta";
import { pageReady } from "../../lib/pageReady";
import { playerNames } from "../../lib/playerNames";
import { useSettings } from "../../lib/settings";

export type MenuAct =
  | "watch"
  | "watchStart"
  | "grab"
  | "play"
  | "rename"
  | "poster"
  | "check"
  | "info"
  | "reveal"
  | "link"
  | "graph"
  | "av"
  | "encode"
  | "tagging"
  | "aiHint"
  | "compare"
  | "bitrate"
  | "copyPath"
  | "copyName"
  | "coverPick"
  | "recrop"
  | "rechange"
  | "unlink"
  | "javBatch"
  | "javRename"
  | "javDownloadCover"
  | "toAdult"
  | "javExportPng"
  | "toRegular"
  | "javWeb"
  | "javSites"
  | "oldCover"
  | "sheet"
  | "actress"
  | `actress:${string}`;

/** รายการในเมนูของหนังเรื่องนี้ · why คือเหตุผลที่กดไม่ได้ (null = กดได้) */
export function menuItems(
  m: Movie,
  scanning: boolean,
  act: (a: MenuAct) => void,
  players: PlayerInfo[] | null,
  playWith: (p: PlayerInfo) => void,
  rate: (n: number) => void,
  noSource = false,
  adult = false,
  hasJavCover = false,
  oldCovers: number | null = null,
  actressNames: string[] = [],
  hasJavCode = false,
): CtxItem[][] {
  const gone = m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : null;
  const it = (a: MenuAct, label: string, icon: React.ReactNode, why: string | null = null): CtxItem => ({
    id: a,
    label,
    icon,
    why,
    run: () => act(a),
  });
  const others = (players ?? []).filter((p) => p.exists && !p.isDefault);
  /** ไฟล์รูปปกของคลังหนังผู้ใหญ่ อยู่ท้ายพวกปก */
  const javCover: CtxItem[] = [
    it(
      "javDownloadCover",
      L("javDownloadCover"),
      <IbSave size={15} />,
      hasJavCover ? null : "ยังไม่มีลิงก์รูปปก (ดึงข้อมูลจากรหัสก่อน)",
    ),
    // ครอปปกตั้งเป็นไฟล์จริง PNG ความละเอียดเต็มข้างไฟล์หนัง (BUGS ข้อ 370.11 พี่กัน "ถ้าอยากครอบจริงๆก็สามารุคลิปขวากดได้ ก็จะได้ PNG")
    it("javExportPng", L("javExportPng"), <IbSave size={15} />, hasJavCover ? null : "ยังไม่มีปก (ดึงข้อมูลจากรหัสก่อน)"),
  ];
  const look: CtxItem[] = [
    // ดูในชั้นหนัง กับแยกเฟรม (BUGS ข้อ 170 · ROADMAP 28.25.1 28.27.3)
    watchItem(m.path, gone, (fromStart) => act(fromStart ? "watchStart" : "watch")),
    it("play", L("play"), <IbPlay size={15} />, gone),
    {
      id: "playWith",
      label: L("playWith"),
      icon: <IbPlay size={15} />,
      why:
        gone ??
        (players == null
          ? "กำลังหาโปรแกรมเล่นในเครื่อง"
          : others.length === 0
            ? "ไม่เจอโปรแกรมเล่นอื่นในเครื่อง เพิ่มได้ในหน้าตั้งค่าหัวข้อเปิดเล่นหนัง"
            : null),
      // ไอคอนของแต่ละโปรแกรมแบบหน้าตั้งค่า (BUGS ข้อ 175.62)
      sub: playerNames(others).map(({ player: p, id, label }) => ({
        id,
        label,
        icon: p.icon ? <img className="plicon" src={p.icon} alt="" width={15} height={15} /> : <IbPlay size={15} />,
        run: () => playWith(p),
      })),
    },
    it("grab", L("grab"), <IcFrames size={15} />, gone),
    // ภาพสรุปทั้งเรื่องแบบ MPC-HC เปิดหน้าต่างปรับแต่งก่อนส่งออก (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10)
    it("sheet", L("sheet"), <IcFrames size={15} />, gone ?? (m.duration ? null : "ไม่รู้ความยาวของหนัง ทำภาพสรุปไม่ได้")),
  ];
  const cover: CtxItem[] = [
    it("poster", L("poster"), <IcPoster size={15} />, gone),
    // ปกเดิมที่เก็บไว้ตอนเปลี่ยนปกใน MKV (AUDIT-2026-12-12 ข้อ 77 · BUGS ข้อ 482.2) · ไม่มีรูปเก็บไว้จางพร้อมเหตุผล
    ...(m.path.toLowerCase().endsWith(".mkv")
      ? [
          it(
            "oldCover",
            oldCovers ? L("oldCoverN", { n: oldCovers }) : L("oldCover"),
            <IcPoster size={15} />,
            gone ??
              (oldCovers == null
                ? "กำลังดูว่ามีปกเดิมเก็บไว้ไหม"
                : oldCovers === 0
                  ? "ยังไม่มีปกเดิมที่เก็บไว้ ปกจะถูกเก็บตอนเปลี่ยนโปสเตอร์ครั้งถัดไป"
                  : null),
          ),
        ]
      : []),
    // แผงขวามีปุ่มจับคู่รูปปกเฉพาะเรื่องที่ยังไม่มีปกจับคู่ เมนูใช้กติกาเดียวกัน
    ...(m.linked?.length
      ? [
          // ปกจับคู่ ครอปใหม่ เปลี่ยนรูป เอาปกออก (ROADMAP ข้อ 39.2 · BUGS ข้อ 164.7) ปุ่มชุดเดียวกับการ์ดปกจับคู่ในแผงขวา กติกาจางเดียวกัน
          it("recrop", L("recrop"), <IbCrop size={15} />, noSource ? "หารูปต้นฉบับไม่เจอ ครอปใหม่ไม่ได้ กดเปลี่ยนรูปแทน" : null),
          it("rechange", L("rechange"), <IcPoster size={15} />),
          it("unlink", L("unlink"), <IbTrash size={15} />),
        ]
      : [it("link", L("link"), <IcLink size={15} />, gone)]),
    // สลับปกที่แสดง เฉพาะเรื่องที่มีทั้งปกในไฟล์และปกจับคู่ (ปุ่มเดียวกับ ปกที่แสดง ในการ์ดปกจับคู่ของแผงขวา)
    ...(m.fileCover && m.linked?.length
      ? [it("coverPick", m.coverPick === "file" ? L("coverPickLinked") : L("coverPickFile"), <IcPoster size={15} />)]
      : []),
    ...(adult ? javCover : []),
  ];
  const file: CtxItem[] = [
    it("check", L("check"), <IcCheck size={15} />),
    it("info", L("info"), <IcInfo size={15} />, gone),
    it("graph", L("graph"), <IcGraph size={15} />, gone ?? (m.audio.length === 0 ? "ไฟล์นี้ไม่มีแทร็กเสียง" : null)),
    it("bitrate", L("bitrate"), <IcBitrate size={15} />, gone),
    it("av", L("av"), <IcMix size={15} />, gone),
    ...(pageReady("encode") ? [it("encode", L("encode"), <IcEncode size={15} />, gone)] : []),
    ...(adult && pageReady("tagging")
      ? [it("tagging", L("tagging"), <IcTag size={15} />, gone), it("aiHint", L("aiHint"), <IcRobot size={15} />, gone)]
      : []),
    it("compare", L("compareFrames"), <IcCompare size={15} />, gone),
  ];
  const web: CtxItem[] = [
    ...(actressNames.length === 1
      ? [it("actress", L("actressPage"), <IcSearch size={15} />)]
      : actressNames.length > 1
        ? [
            {
              id: "actress",
              label: L("actressPage"),
              icon: <IcSearch size={15} />,
              sub: actressNames.map((nm) => ({
                id: `actress:${nm}`,
                label: nm,
                icon: <IcSearch size={15} />,
                run: () => act(`actress:${nm}` as MenuAct),
              })),
            },
          ]
        : []),
    it("javBatch", L("javBatch"), <IcDownload size={15} />),
    // เปิดหน้าต่างเว็บหาข้อมูล JavBus JavLibrary แบบปุ่มในการ์ดข้อมูล (BUGS ข้อ 394.4 พี่กัน "และ คลิกขวาเปิดได้ไหม")
    it("javWeb", L("javWeb"), <IcLink size={15} />),
    it("javSites", L("javSites"), <IbTable size={15} />, hasJavCode ? null : "ยังไม่มีรหัส ดึงข้อมูลจากรหัสก่อน"),
  ];
  const place: CtxItem[] = [
    { id: "rate", label: L("rate"), stars: { value: m.rating ?? 0, onRate: rate } },
    it("rename", L("rename"), <IbPencil size={15} />, gone ?? (scanning ? "กำลังอ่านโฟลเดอร์อยู่ รอให้เสร็จก่อน" : null)),
    ...(adult ? [it("javRename", L("javRename"), <IbPencil size={15} />)] : []),
    it("copyName", L("copyName"), <IcCopy size={15} />),
    it("copyPath", L("copyPath"), <IcCopy size={15} />),
    it("reveal", L("reveal"), <IcFolder size={15} />),
    // ย้ายเรื่องที่อยู่ผิดคลัง ติดป้าย ไม่ย้ายไฟล์ (BUGS ข้อ 365.5 พี่กันสั่ง "เราสามารถคลิกขวาย้ายไปที่คลังหนังผู้ใหญ่ได้ เเละกลับกัน")
    adult
      ? it("toRegular", L("toRegular"), <IcFolder size={15} />)
      : it("toAdult", L("toAdult"), <IcFolder size={15} />),
  ];
  return adult ? [look, cover, file, web, place] : [look, cover, file, place];
}

export default function MovieMenu({
  m,
  x,
  y,
  scanning,
  players,
  noSource,
  adult,
  hasJavCover,
  oldCovers,
  onAct,
  onPlayWith,
  onRate,
  onClose,
}: {
  m: Movie;
  x: number;
  y: number;
  scanning: boolean;
  players: PlayerInfo[] | null;
  noSource: boolean;
  adult?: boolean;
  oldCovers?: number | null;
  hasJavCover?: boolean;
  onAct: (a: MenuAct) => void;
  onPlayWith: (p: PlayerInfo) => void;
  onRate: (n: number) => void;
  onClose: () => void;
}) {
  // คลังหนังผู้ใหญ่ หัวเมนูเป็นรหัสเรื่อง ชื่อไฟล์ยาวโดนตัดจนอ่านไม่ออก (BUGS ข้อ 583.6)
  const jav = useJavMeta();
  const { settings } = useSettings();
  const mode = settings?.javNameMode ?? "romaji";
  const actressNames = adult ? (jav.map[m.id]?.actresses ?? []).map((a) => actressLabel(a, mode)).filter(Boolean) : [];
  const code = adult ? jav.map[m.id]?.code : undefined;
  return (
    <CtxMenu
      menu="shelf"
      title={code || m.name}
      x={x}
      y={y}
      groups={menuItems(
        m,
        scanning,
        onAct,
        players,
        onPlayWith,
        onRate,
        noSource,
        adult,
        hasJavCover,
        oldCovers ?? null,
        actressNames,
        !!code,
      )}
      onClose={onClose}
      attrs={{ "data-moviemenu": m.name }}
    />
  );
}

export type MultiAct =
  "check" | "checkFull" | "encode" | "javBatch" | "aiHint" | "compare" | "copyPath" | "copyName" | "clear";
/** เมนูของหนังหลายเรื่องที่เลือกไว้ (กด Ctrl ค้างแล้วคลิก) */
export function MultiMenu({
  list,
  adult,
  x,
  y,
  onAct,
  onRate,
  onClose,
}: {
  list: Movie[];
  /** คลังหนังผู้ใหญ่ */
  adult?: boolean;
  x: number;
  y: number;
  onAct: (a: MultiAct) => void;
  onRate: (n: number) => void;
  onClose: () => void;
}) {
  const it = (a: MultiAct, label: string, icon: React.ReactNode): CtxItem => ({
    id: a,
    label,
    icon,
    run: () => onAct(a),
  });
  const groups: CtxItem[][] = [
    [
      it("check", L("checkN", { n: list.length }), <IcCheck size={15} />),
      it("checkFull", L("checkFullN", { n: list.length }), <IcCheck size={15} />),
      ...(pageReady("encode") ? [it("encode", L("encodeN", { n: list.length }), <IcEncode size={15} />)] : []),
      ...(adult ? [it("javBatch", L("javBatchN", { n: list.length }), <IcDownload size={15} />)] : []),
      ...(adult && pageReady("tagging") ? [it("aiHint", L("aiHintN", { n: list.length }), <IcRobot size={15} />)] : []),
      // เรื่องเดียวกันจากคนละเจ้า เลือกบนชั้นแล้วเทียบได้เลย
      ...(list.length <= 4 ? [it("compare", L("compareFramesN", { n: list.length }), <IcCompare size={15} />)] : []),
    ],
    [
      { id: "rate", label: L("rate2"), stars: { value: 0, onRate } },
      it("copyPath", L("copyPath4"), <IcCopy size={15} />),
      it("copyName", L("copyName2"), <IcCopy size={15} />),
    ],
    [it("clear", L("clear"), null)],
  ];
  return (
    <CtxMenu
      menu="shelfMulti"
      title={`เลือกไว้ ${list.length} เรื่อง`}
      x={x}
      y={y}
      groups={groups}
      onClose={onClose}
      attrs={{ "data-multimenu": String(list.length) }}
    />
  );
}

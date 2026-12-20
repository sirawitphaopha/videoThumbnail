/* ส่วนของแผงขวาชั้นวางจากระบบเฟรม (BUGS ข้อ 170 ขั้น 6 · ROADMAP 28.24.7 28.27.2 28.27.3)
   ปุ่มเล่น ดูใน Medikammer หรือเลือกโปรแกรมข้างนอก (ไม่ใช้ดับเบิลคลิก) · การ์ดเฟรมที่ชอบของเรื่อง แท็บเดียวกับหน้าเฟรม */
import { useEffect, useState } from "react";
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { IbPlay, IcChevronDown, IcFrames, IcGallery, IcWatch } from "../../components/icons";
// เมนูคลิกขวาชุดเดียวกับหน้าคลังภาพ เพิ่มข้อเปิดในคลังภาพ (BUGS ข้อ 203.57)
import { galleryMenuGroups, galMenuSub } from "../gallery/galleryMenu";
import { useGalleryActs } from "../gallery/useGalleryActs";
import { itemsOf, type GalItem } from "../gallery/galleryCalc";
import GalInfoDialog from "../gallery/GalInfoDialog";
import { requestGalleryJump } from "../../lib/galleryJump";
import { watchOpen } from "../../lib/watchJob";
import type { Page } from "../../components/Sidebar";
import { posterStartOf, type PosterStart } from "../poster/PosterPage";
import { api, grabApi, playerApi, type Movie, type PlayerInfo, type SavedOut } from "../../lib/api";
import { watchItem } from "./watchItems";
import { useToast } from "../../components/Toasts";
import { requestGrab } from "../../lib/grabJob";
import LikesTab, { likeItems, type LikeItem } from "../framegrab/LikesTab";
import FullView from "../../components/FullView";
import { thumbUrl } from "../../lib/api";
import { playerNames } from "../../lib/playerNames";
import { clock } from "../framegrab/grabCalc";
import { L } from "../../lib/ctxLabels";

export function PlayButtons({
  m,
  onWatch,
  onGrab,
  onPlay,
}: {
  m: Movie;
  onWatch: (fromStart?: boolean) => void;
  onGrab: () => void;
  onPlay: () => void;
}) {
  const toast = useToast();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [players, setPlayers] = useState<PlayerInfo[] | null>(null);
  const gone = m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : undefined;
  const open = (e: React.MouseEvent) => {
    if (gone) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenu({ x: r.left, y: r.bottom + 4 });
    if (!players)
      playerApi.list().then(
        (l) => setPlayers(l.players),
        () => setPlayers([]),
      );
  };
  const items: CtxItem[][] = [
    [
      watchItem(m.path, null, (fs) => {
        setMenu(null);
        onWatch(fs);
      }),
      {
        id: "play",
        label: L("play3"),
        icon: <IbPlay size={15} />,
        run: () => {
          setMenu(null);
          onPlay();
        },
      },
    ],
    playerNames((players ?? []).filter((x) => x.exists)).map(({ player: x, id, label }) => ({
      id,
      label,
      icon: <IbPlay size={15} />,
      run: () => {
        setMenu(null);
        api
          .playMovieWith(m.path, x.path)
          .catch((e) => toast({ kind: "bad", title: `เปิดด้วย ${label} ไม่ได้`, detail: String(e) }));
      },
    })),
  ];
  return (
    <>
      <button
        type="button"
        className={"btn " + (gone ? "btn-wait" : "btn-main")}
        aria-disabled={!!gone || undefined}
        title={gone ?? "ดูหนังในโปรแกรม เดินทีละเฟรมได้ แล้วเลือกช่วงไปแตกเฟรม"}
        onClick={() => {
          if (!gone) onWatch();
        }}
        data-detail-watch
      >
        <IcWatch size={15} />
        ดูหนัง
      </button>
      <button
        type="button"
        className={"btn " + (gone ? "btn-wait" : "btn-ghost")}
        aria-disabled={!!gone || undefined}
        aria-haspopup="menu"
        title={gone ?? "เลือกว่าจะเล่นด้วยโปรแกรมไหน"}
        onClick={open}
        data-detail-playwith
      >
        <IbPlay size={15} />
        เล่นด้วย
        <IcChevronDown size={14} />
      </button>
      <button
        type="button"
        className={"btn " + (gone ? "btn-wait" : "btn-ghost")}
        aria-disabled={!!gone || undefined}
        title={gone ?? "เลือกช่วงเวลาแล้วแตกทุกเฟรมให้ดูทีละภาพ"}
        onClick={() => {
          if (!gone) onGrab();
        }}
        data-detail-grab
      >
        <IcFrames size={15} />
        แยกเฟรม
      </button>
      {menu && (
        <CtxMenu
          menu="shelf"
          title="เล่นด้วย"
          x={menu.x}
          y={menu.y}
          groups={items}
          onClose={() => setMenu(null)}
          attrs={{ "data-playwith-menu": "1" }}
        />
      )}
    </>
  );
}

/** การ์ดเฟรมที่ชอบกับเฟรมที่บันทึกแล้วของเรื่อง · กดภาพดูเต็มจอ · คลิกขวาได้เมนูแบบหน้าคลังภาพ */
export function FramesCard({
  m,
  onPage,
  onMerge,
}: {
  m: Movie;
  onPage: (pg: Page) => void;
  onMerge: (path: string, image: PosterStart) => void;
}) {
  const [saved, setSaved] = useState<SavedOut[]>([]);
  const reload = () => {
    grabApi.saved(m.path, m.id).then(setSaved, () => setSaved([]));
  };
  useEffect(reload, [m.path, m.id, m.framesSaved?.length]);
  // งานบนภาพตัวเดียวกับหน้าคลังภาพ แคชภาพเต็มแยกรอบ detail ไม่ชนกับหน้าคลังภาพ
  const acts = useGalleryActs(
    {
      onWatch: (movie, id, ms) => {
        watchOpen(movie, id, ms);
        onPage("watch");
      },
      onGrab: (r) => {
        requestGrab(r);
        onPage("framegrab");
      },
      onCover: (movie, image) => onMerge(movie, posterStartOf(image)),
      refresh: reload,
    },
    "detail",
  );
  const [info, setInfo] = useState<GalItem | null>(null);
  // กดภาพแล้วเปิดตัวดูรูปเต็มจอ ไม่ไปหน้าเฟรม ไม่แตกเฟรม · แตกเฟรมรอบภาพย้ายไปเมนูคลิกขวา
  // (BUGS ข้อ 190 เดิมกดแล้วไปหน้าเฟรมและแตกให้ 5 วินาทีทั้งที่ไม่ได้สั่ง พี่กันตอบ "ได้" กับข้อเสนอนี้)
  const [big, setBig] = useState<{ i: number; rect: DOMRect | null; imgs: Record<number, string> } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; it: LikeItem; imgs: Record<number, string> } | null>(null);
  if (!m.likes?.length && !saved.length) return null;
  const items = likeItems(m, saved);
  const go = (n: number, ms: number) => {
    requestGrab({ movie: m.path, id: m.id, range: null, ask: false, aroundMs: ms >= 0 ? ms : undefined, view: n });
    onPage("framegrab");
  };
  const galOf = (it: LikeItem) => itemsOf(m, saved).find((x) => x.n === it.n) ?? null;
  const mi = menu ? galOf(menu.it) : null;
  /** ภาพที่บันทึกไว้ใช้ไฟล์ที่บันทึก ยังไม่บันทึกใช้ภาพที่การ์ดถอดไว้ */
  const srcOf = (it: LikeItem, imgs: Record<number, string>) =>
    (it.saved?.exists ? thumbUrl(it.saved.path) : null) ?? imgs[it.n] ?? "";
  const open = (it: LikeItem, imgs: Record<number, string>, rect: DOMRect | null) => {
    const i = items.findIndex((x) => x.n === it.n);
    if (i >= 0 && srcOf(it, imgs)) setBig({ i, rect, imgs });
  };
  const cur = big ? items[big.i] : null;
  return (
    <div className="card dframes" data-glikes-host data-detail-frames>
      <div className="small" style={{ fontWeight: 600, color: "var(--txt2)" }}>
        เฟรมที่ชอบ
      </div>
      <LikesTab
        key={m.path}
        movie={m.path}
        rec={m}
        table={null}
        saved={saved}
        aspect={16 / 9}
        compact
        onOpen={(it, imgs, rect) => open(it, imgs, rect)}
        onMenu={(e, it, imgs) => setMenu({ x: e.clientX, y: e.clientY, it, imgs })}
        onSaveAll={() => onPage("framegrab")}
      />
      {menu && mi && (
        <CtxMenu
          menu="detailFrames"
          title={m.name}
          sub={galMenuSub(mi)}
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          attrs={{ "data-detailframemenu": "1" }}
          groups={galleryMenuGroups(mi, acts, {
            close: () => setMenu(null),
            info: () => setInfo(mi),
            open: {
              why: srcOf(menu.it, menu.imgs) ? null : "ภาพยังโหลดไม่เสร็จ",
              run: () => open(menu.it, menu.imgs, null),
            },
            // เปิดหน้าคลังภาพแล้วเลื่อนไปหาภาพนี้ กะพริบบอก ไม่เปิดภาพใหญ่ (พี่กันสั่ง "พอกดเเล้วมันจะเปิดแกลเลอรี่ เเล้วก็เลื่อนหาภาพนั้นเเล้วกนะพริบบอก เเต่มันจะไม่เปิดรูปใหญ่จึ้นมานะ")
            extra: [
              {
                id: "inGallery",
                label: L("inGallery"),
                icon: <IcGallery size={15} />,
                run: () => {
                  setMenu(null);
                  requestGalleryJump(mi.key);
                  onPage("gallery");
                },
              },
            ],
          })}
        />
      )}
      {info && <GalInfoDialog it={info} onClose={() => setInfo(null)} />}
      {big && cur && (
        <FullView
          src={srcOf(cur, big.imgs)}
          thumb={big.imgs[cur.n]}
          originRect={big.rect ?? undefined}
          onClose={() => setBig(null)}
          info={{ name: `${m.name} ${cur.ms >= 0 ? clock(cur.ms) : ""} เฟรม ${cur.n.toLocaleString("en-US")}` }}
          hasPrev={big.i > 0}
          hasNext={big.i < items.length - 1}
          onPrev={() => setBig((b) => (b && b.i > 0 ? { ...b, i: b.i - 1, rect: null } : b))}
          onNext={() => setBig((b) => (b && b.i < items.length - 1 ? { ...b, i: b.i + 1, rect: null } : b))}
          menuActions={[
            {
              label: L("grab3"),
              onClick: () => {
                setBig(null);
                go(cur.n, cur.ms);
              },
            },
          ]}
        />
      )}
    </div>
  );
}

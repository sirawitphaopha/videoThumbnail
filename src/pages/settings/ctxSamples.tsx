/* เมนูคลิกขวาตัวอย่างของหน้าตั้งค่า วางชิ้นเมนูจริงของแต่ละหน้าทั้งชิ้น ไม่ได้สร้างรายการใหม่ (BUGS ข้อ 286.3 พี่กันสั่ง "บอกเเล้ว หน้าตั้งค่า คือร่างโคลนจากขของจริงทุกแบบ" · "คือยกมาหมด" · "ก็ทำไป")
   ครอบด้วย CtxDemo ตัวเมนูกลางเข้าโหมดตัวอย่างเอง ชี้แล้วกางเมนูย่อยได้จริง กดแล้วไม่ทำงาน
   ข้อมูลใช้หนังบนชั้นวางของผู้ใช้ เรื่องแรก (เมนูภาพใช้เรื่องที่มีหัวใจถ้ามี) ส่วนที่ไม่มีข้อมูลจริงในหน้านี้ (แทร็ก บท คิวแปลง แถวจับคู่) ใส่ค่าตัวอย่าง
   แก้เมนูจริงเมื่อไหร่ ตัวอย่างเปลี่ยนตามเอง เพราะเป็นชิ้นเดียวกัน */
import { useEffect, useState, type ReactNode } from "react";
import CtxMenu, { CtxDemo, type CtxItem } from "../../components/CtxMenu";
import { useFrameSave } from "../../components/saveMenu";
import {
  playerApi,
  type EncodedItem,
  type LinkRow,
  type Movie,
  type PlayerInfo,
  type SavedScene,
  type WatchTrack,
} from "../../lib/api";
import { useLibrary } from "../../lib/library";
import { Framerate } from "../../lib/vidFrames";
import type { QItem } from "../../lib/convertJob";
import MovieMenu, { MultiMenu as ShelfMulti } from "../shelf/MovieMenu";
import { CheckRowMenu } from "../check/checkMenu";
import { QueueMenu, RecentMenu } from "../graph/graphMenus";
import { LinkRowMenu } from "../link/linkMenu";
import { actsOf } from "../encode/shelf/shelfActs";
import WatchMenu from "../watch/WatchMenu";
import { FrameMenu, MultiMenu as GrabMulti } from "../framegrab/GrabParts";
import type { GrabActs } from "../framegrab/useGrabActs";
import { rangePeekGroups } from "../framegrab/rangePeekMenu";
import { saveMenuItems } from "../../components/saveMenu";
import { galleryMenuGroups, galMenuSub } from "../gallery/galleryMenu";
import { useGalleryActs } from "../gallery/useGalleryActs";
import { itemsOf as galItemsOf, type GalShot } from "../gallery/galleryCalc";

const noop = () => {};
const base = (p: string) => p.split(/[\\/]/).pop() ?? p;

/** เมนูไหนมีตัวอย่างจากชิ้นจริง */
export const SAMPLE_MENUS = new Set([
  "shelf",
  "shelfMulti",
  "encShelf",
  "recent",
  "queue",
  "checkRow",
  "linkRow",
  "watch",
  "grabFrame",
  "rangePeek",
  "grabMulti",
  "detailFrames",
  "gallery",
  "likes",
]);

function usePlayers() {
  const [p, setP] = useState<PlayerInfo[] | null>(null);
  useEffect(() => {
    playerApi.list().then(
      (l) => setP(l.players),
      () => setP([]),
    );
  }, []);
  return p;
}

/** แทร็กตัวอย่างของหน้าดูหนัง เสียงในไฟล์ เสียงไฟล์แยก ซับไฟล์แยก */
const TRACKS: WatchTrack[] = [
  {
    id: 1,
    kind: "audio",
    title: "2.0ch",
    lang: "jpn",
    codec: "flac",
    external: false,
    selected: true,
    image: false,
    channels: 2,
    samplerate: 48000,
  },
  {
    id: 2,
    kind: "audio",
    title: "5.1ch",
    lang: "jpn",
    codec: "flac",
    external: true,
    ext: "mka",
    selected: false,
    image: false,
    channels: 6,
    samplerate: 48000,
  },
  {
    id: 3,
    kind: "sub",
    title: "JPSC.ass",
    lang: "",
    codec: "ass",
    external: true,
    ext: "ass",
    selected: true,
    image: false,
  },
];

/** ฉากที่จำไว้ตัวอย่าง ให้เมนูย่อยรายชื่อฉากมีของให้ดู */
const SCENES = [
  ["เปิดเรื่อง", 12, 41],
  ["", 95, 118],
].map(([name, from, to], i): SavedScene => {
  const [a, b] = [Number(from), Number(to)];
  return {
    id: `sample-${i}`,
    made: 0,
    movie: null,
    adult: false,
    title: "",
    file: { path: "", size: 0, duration: 0 },
    here: true,
    from: a,
    to: b,
    frames: [a * 24, b * 24 - 1],
    name: String(name),
    note: "",
    tags: [],
    poses: [],
    liked: false,
    cover: null,
  };
});

/** ตัวทำงานของหน้าเฟรมแบบตัวอย่าง ข้อในเมนูคิดเหตุผลจากค่านี้ กดแล้วไม่ทำงาน */
function useDemoGrabActs(likes: number[]): GrabActs {
  const { fi } = useFrameSave();
  return {
    fi,
    color: null,
    likedSet: new Set(likes),
    likeWhy: null,
    renameWhy: null,
    fmtWhy: () => null,
    coverWhy: () => null,
    save: async () => {},
    copy: async () => {},
    cover: noop,
    like: noop,
    toggleLike: noop,
    watch: noop,
    reveal: async () => {},
    rename: noop,
    clearSel: noop,
  } as unknown as GrabActs;
}

/** ไฟล์ที่แปลงแล้วตัวอย่าง ต้นฉบับกับไฟล์ใหม่ยังอยู่ ยังไม่ขึ้นชั้น */
const madeOf = (m: Movie): EncodedItem => ({
  id: "demo",
  at: 0,
  title: m.name,
  adult: false,
  src: m.path,
  srcSize: 0,
  srcHere: true,
  srcAway: "",
  movie: m.id,
  movieHere: true,
  path: m.path,
  size: 0,
  here: true,
  away: "",
  cover: null,
  coverAspect: null,
  times: 1,
  onShelf: false,
  preset: "",
  presetName: "",
  line: "",
  duration: 0,
  took: 0,
  fps: 0,
  damaged: false,
  cut: false,
  trashed: false,
});

/** เรื่องที่ยังไม่มีภาพ ใช้ภาพนิ่งที่กดหัวใจไว้แทน */
const DEMO_SHOT = (m: Movie): GalShot => ({
  key: "demo",
  kind: "still",
  m,
  n: 1200,
  ms: 50050,
  liked: true,
  saved: null,
  at: null,
});
function GalSample({ menu, m }: { menu: "gallery" | "detailFrames"; m: Movie }) {
  const acts = useGalleryActs({ onWatch: noop, onGrab: noop, onCover: noop, refresh: noop }, "ctx-demo");
  const it = galItemsOf(m, [])[0] ?? DEMO_SHOT(m);
  return (
    <CtxMenu
      menu={menu}
      title={m.name}
      sub={galMenuSub(it)}
      x={0}
      y={0}
      onClose={noop}
      groups={galleryMenuGroups(it, acts, { close: noop, info: noop, open: { why: null, run: noop } })}
    />
  );
}

function GrabSample({ menu, m }: { menu: "grabFrame" | "likes" | "grabMulti" | "rangePeek"; m: Movie }) {
  const likes = (m.likes ?? []).map((l) => l.n);
  const acts = useDemoGrabActs(likes);
  const fr = Framerate.fps(24000 / 1001, 40000);
  const n = likes[0] ?? 1200;
  if (!fr) return null;
  if (menu === "grabMulti") return <GrabMulti x={0} y={0} ns={[n, n + 1, n + 2]} acts={acts} onClose={noop} />;
  if (menu === "rangePeek")
    return (
      <CtxMenu
        menu="rangePeek"
        title={`ภาพที่ 0:50.050`}
        x={0}
        y={0}
        onClose={noop}
        groups={rangePeekGroups({
          view: false,
          size: "1920 × 1080",
          imgReady: true,
          saveItems: saveMenuItems({ fi: acts.fi, hint: "1920 × 1080", onSave: noop }),
          liked: likes.length > 0,
          likeWhy: null,
          cover: true,
          coverBusy: false,
          onOpen: noop,
          onCopy: noop,
          onLike: noop,
          onCover: noop,
          onReveal: noop,
        })}
      />
    );
  return (
    <FrameMenu
      menu={menu}
      x={0}
      y={0}
      n={n}
      fr={fr}
      acts={acts}
      viewing={false}
      withSub={false}
      onOpen={noop}
      onClose={noop}
    />
  );
}

function Sample({ id, m, m2 }: { id: string; m: Movie; m2: Movie }) {
  const players = usePlayers();
  const { fi } = useFrameSave();
  switch (id) {
    case "shelf":
      return (
        <MovieMenu
          m={m}
          x={0}
          y={0}
          scanning={false}
          players={players}
          noSource={false}
          onAct={noop}
          onPlayWith={noop}
          onRate={noop}
          onClose={noop}
        />
      );
    case "shelfMulti":
      return <ShelfMulti list={[m, m2]} x={0} y={0} onAct={noop} onRate={noop} onClose={noop} />;
    case "encShelf":
      return (
        <CtxMenu
          menu="encShelf"
          title={m.name}
          x={0}
          y={0}
          onClose={noop}
          groups={actsOf(madeOf(m)).map((g) =>
            g.map(({ id, label, icon, why }) => ({ id, label, icon, why, run: noop })),
          )}
        />
      );
    case "checkRow":
      return (
        <CheckRowMenu m={m} x={0} y={0} running={false} onClose={noop} start={noop} onGraph={noop} onInfo={noop} />
      );
    case "recent":
      return (
        <RecentMenu
          r={{ path: m.path, name: base(m.path) }}
          lost={false}
          x={0}
          y={0}
          onClose={noop}
          open={noop}
          bitrate={noop}
          convert={noop}
          forget={noop}
          toast={noop}
        />
      );
    case "queue": {
      const it = {
        id: "demo",
        path: m.path,
        track: 0,
        file: null,
        bad: null,
        spec: {},
        state: "done",
        picked: false,
        progress: null,
        result: { out: m.path },
        problem: null,
      } as unknown as QItem;
      return (
        <QueueMenu it={it} x={0} y={0} onClose={noop} openGraph={noop} compare={noop} toast={noop} remove={noop} />
      );
    }
    case "linkRow": {
      const r = {
        id: "demo",
        movie: m.path,
        title: m.name,
        hasCover: false,
        status: "ready",
        reason: "",
        via: "auto",
        tall: { path: m.path },
        wide: null,
        derivedTall: false,
        candidates: [],
        score: 1,
        ticked: true,
        error: null,
        prev: null,
        conflict: null,
        storeOverride: null,
      } as unknown as LinkRow;
      return (
        <LinkRowMenu
          r={r}
          x={0}
          y={0}
          busyWhy={null}
          onClose={noop}
          confirm={noop}
          crop={noop}
          change={noop}
          skip={noop}
        />
      );
    }
    // เต็มจอ ข้อออกจากเต็มจอขึ้นด้วย ครบทุกข้อของเมนู
    case "watch":
      return (
        <WatchMenu
          x={0}
          y={0}
          title={m.name}
          id={m.id}
          onShelf
          liked={false}
          ready
          players={players}
          full
          tracks={TRACKS}
          bounds={null}
          chapters={[
            { ms: 0, title: "Opening" },
            { ms: 90000, title: "Part A" },
            { ms: 720000, title: "Part B" },
          ]}
          posMs={100000}
          playing={false}
          speed={1}
          scene={{
            list: { items: SCENES, broken: null, aged: null, failed: null },
            startMs: 0,
            marked: true,
            keepWhy: null,
            grabWhy: null,
          }}
          songs={{ op: "1:02 ถึง 2:32", ed: "21:30 ถึง 23:00", editWhy: null, againWhy: null }}
          onChapter={noop}
          saveFi={fi}
          onSaveAs={noop}
          onAct={noop}
          onPlayer={noop}
          onClose={noop}
        />
      );
    case "gallery":
    case "detailFrames":
      return <GalSample menu={id} m={m} />;
    case "grabFrame":
    case "likes":
    case "grabMulti":
    case "rangePeek":
      return <GrabSample menu={id} m={m} />;
  }
  return null;
}

/** เมนูตัวอย่างจากชิ้นจริง · ชั้นวางยังว่างคืน null หน้าตั้งค่าใช้รายการทะเบียนแทน */
export function CtxSample({
  id,
  fallback,
  report,
}: {
  id: string;
  fallback: ReactNode;
  report?: (g: CtxItem[][]) => void;
}) {
  const { movies } = useLibrary(),
    [first, second] = movies;
  if (!SAMPLE_MENUS.has(id) || !first) return <CtxDemo.Provider value={{ report }}>{fallback}</CtxDemo.Provider>;
  const liked = movies.find((x) => x.likes?.length) ?? first;
  const m =
    id === "gallery" ||
    id === "detailFrames" ||
    id === "grabFrame" ||
    id === "likes" ||
    id === "rangePeek" ||
    id === "grabMulti"
      ? liked
      : first;
  return (
    <CtxDemo.Provider value={{ report }}>
      <Sample id={id} m={m} m2={second ?? m} />
    </CtxDemo.Provider>
  );
}

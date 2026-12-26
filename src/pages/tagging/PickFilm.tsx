/* เลือกหนังมาติดแท็ก รายชื่อทั้งคลังหนังผู้ใหญ่ (BUGS ข้อ 1229 · แผนใหญ่ข้อ 1.22) · โปรแกรมไม่เปิดเรื่องให้เอง ต้องกดเลือก
   คลังใหญ่เกือบพันเรื่อง วาดเฉพาะแถวใกล้จอ (lib/nearRows.ts) */
import { memo, useMemo, useRef } from "react";
import { IbTick, IcRefresh, IcShelf, IcUnknown } from "../../components/icons";
import { IcRobot } from "../../components/icons/encode";
import { IcTag } from "../../components/icons/guide";
import { IcAllDone, IcMapGrid } from "../../components/icons/scene";
import { CodeText } from "../../components/JavCode";
import InfoTip from "../../components/InfoTip";
import SearchBox from "../../components/SearchBox";
import { Seg } from "../../components/ui";
import { scopeOf, type ScopeRules } from "../../lib/adultScope";
import { thumbUrl, type JavMeta, type Movie, type TaggedFilm } from "../../lib/api";
import { useTaggedFilms } from "../../lib/filmTags";
import { useHome } from "../../lib/homeOf";
import { useJavMeta } from "../../lib/javMeta";
import { useLibrary } from "../../lib/library";
import { useNearRows } from "../../lib/nearRows";
import { minutes } from "../../lib/tagging/mapCalc";
import { useHintQueue } from "../../lib/tagging/hintStore";
import { countOf, pickItems, pickShown, type PickItem, type PickShow } from "../../lib/tagging/pickList";
import { tip } from "../../lib/tips";
import { useSize } from "../scene/useStripBox";
import HintQueue from "./HintQueue";
import { Face } from "./States";
import type { OpenFilm } from "./useDock";

/** การ์ดแคบสุดเท่านี้ ชื่อเรื่องยังอ่านได้ */
const CARD = 340,
  CARD_GAP = 10;
export type PickSt = { tab: "films" | "queue"; query: string; show: PickShow };

const useItems = (movies: Movie[], rules: ScopeRules, meta: Record<string, JavMeta>, films: TaggedFilm[] | null) =>
  useMemo(
    () =>
      pickItems(
        movies.filter((m) => scopeOf(m, rules) === "adult"),
        meta,
        films,
      ),
    [movies, rules, meta, films],
  );

type PickProps = {
  st: PickSt;
  onSt: (st: PickSt) => void;
  onPick: (f: OpenFilm) => void;
  onShelf: () => void;
};
export default function PickFilm({ st, onSt, onPick, onShelf }: PickProps) {
  const { movies, rules } = useHome(),
    { loaded } = useLibrary(),
    { map: meta } = useJavMeta(),
    { films, failed, reload } = useTaggedFilms(),
    items = useItems(movies, rules, meta, films),
    n = useMemo(() => countOf(items), [items]),
    found = useMemo(() => pickShown(items, st.show, st.query), [items, st]);
  if (st.tab === "queue")
    return (
      <div className="tg-page" data-tagpage data-state="queue">
        <div className="tg-bar" data-tg-pickbar>
          <Tabs st={st} onSt={onSt} />
          <InfoTip title="คิว AI" tip={tip("tagging.AI_QUEUE")} />
        </div>
        <HintQueue onPick={onPick} onShelf={onShelf} />
      </div>
    );
  if (loaded && !items.length)
    return (
      <div className="tg-page" data-tagpage data-state="empty">
        <Face
          id="empty"
          icon={<IcTag size={34} />}
          head="ยังไม่มีหนังให้ติดแท็ก"
          acts={
            <button type="button" className="btn btn-main" onClick={onShelf} data-tg-shelf>
              <IcShelf />
              ไปคลังหนังผู้ใหญ่
            </button>
          }
        >
          เพิ่มโฟลเดอร์หนังผู้ใหญ่ในหน้าตั้งค่า แล้วหนังทุกเรื่องในนั้นจะมาอยู่ในหน้านี้
        </Face>
      </div>
    );
  const kinds: { value: PickShow; icon: React.ReactNode; name: string }[] = [
    { value: "all", icon: <IcMapGrid size={14} />, name: "ทั้งหมด" },
    { value: "none", icon: <IcTag size={14} />, name: "ยังไม่ได้ติด" },
    { value: "part", icon: <IbTick size={14} />, name: "ติดค้างไว้" },
    { value: "done", icon: <IcAllDone size={14} />, name: "ติดครบแล้ว" },
  ];
  return (
    <div className="tg-page" data-tagpage data-state={loaded ? "pick" : "loading"}>
      <div className="tg-bar" data-tg-pickbar>
        <Tabs st={st} onSt={onSt} />
        <SearchBox
          value={st.query}
          onChange={(query) => onSt({ ...st, query })}
          placeholder="ค้นรหัสหรือชื่อเรื่อง"
          label="ค้นหนังที่จะติดแท็ก"
          swapLabel={found.swapped ? found.used : undefined}
          width={280}
        />
        <Seg
          small
          label="แสดงเรื่องไหนบ้าง"
          value={st.show}
          onChange={(show) => onSt({ ...st, show })}
          options={kinds.map(({ value, icon, name }) => ({
            value,
            label: (
              <>
                {icon} {name} <em>{films || value === "all" ? n[value].toLocaleString("en-US") : "–"}</em>
              </>
            ),
          }))}
        />
      </div>
      {!!failed && (
        <div className="tg-broken" role="alert" data-tg-allfail>
          <IcUnknown size={18} />
          <span>
            <b>อ่านรายการแท็กไม่ได้</b> จึงยังไม่รู้ว่าเรื่องไหนติดไปแล้วบ้าง เลือกเรื่องได้ตามปกติ
          </span>
          <code title={String(failed)}>{String(failed)}</code>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void reload()}>
            <IcRefresh />
            อ่านใหม่
          </button>
        </div>
      )}
      {!loaded ? (
        <Ghosts />
      ) : found.items.length ? (
        <Cards items={found.items} onPick={onPick} />
      ) : (
        <div className="tg-none" data-tg-none>
          <IcUnknown size={18} />
          {st.query ? `ไม่มีเรื่องที่ตรงกับ ${st.query}` : "ไม่มีเรื่องในกลุ่มนี้"}
        </div>
      )}
    </div>
  );
}

function Tabs({ st, onSt }: Pick<PickProps, "st" | "onSt">) {
  const jobs = useHintQueue().now?.jobs ?? [],
    todo = jobs.filter((j) => j.state === "wait" || j.state === "work").length;
  return (
    <Seg
      small
      label="เลือกหนังหรือดูคิว AI"
      value={st.tab}
      onChange={(tab) => onSt({ ...st, tab })}
      options={[
        {
          value: "films",
          label: (
            <>
              <IcTag size={14} /> เลือกหนัง
            </>
          ),
        },
        {
          value: "queue",
          label: (
            <>
              <IcRobot size={15} /> คิว AI <em>{todo || ""}</em>
            </>
          ),
        },
      ]}
    />
  );
}

const rowsIn = (r: HTMLElement) => r.children;
function Cards({ items, onPick }: { items: PickItem[]; onPick: (f: OpenFilm) => void }) {
  const root = useRef<HTMLDivElement>(null),
    { width } = useSize(root),
    per = Math.max(1, Math.floor((width + CARD_GAP) / (CARD + CARD_GAP))),
    rows = Math.ceil(items.length / per),
    [a, b] = useNearRows(root, rows, 14, rowsIn, per);
  return (
    <div className="tg-list">
      <div ref={root} style={{ "--tg-per": per } as object}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="tg-cards">
            {i >= a &&
              i < b &&
              items.slice(i * per, (i + 1) * per).map((x) => <Card key={x.m.id} x={x} onPick={onPick} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

const Card = memo(function Card({ x, onPick }: { x: PickItem; onPick: (f: OpenFilm) => void }) {
  const { m, name, title, stage, tags } = x,
    cover = m.linked?.[0]?.thumb ?? m.thumb;
  return (
    <button
      type="button"
      className={"tg-card" + (m.missing ? " gone" : "")}
      title={m.missing ? `${name} หาไฟล์หนังไม่เจอ` : name}
      onClick={() => onPick({ path: m.path, movie: m.id, title: name })}
      data-tg-film={m.id}
      data-stage={stage}
    >
      <span className="tg-cover">{cover && <img src={thumbUrl(cover) ?? ""} alt="" loading="lazy" />}</span>
      <span className="tg-words">
        <b>
          <CodeText text={name} />
        </b>
        {title && <small>{title}</small>}
        <small>{m.missing ? "หาไฟล์หนังไม่เจอ" : m.duration ? `ยาว ${minutes(m.duration)}` : "ยังไม่รู้ความยาว"}</small>
      </span>
      {stage === "done" ? (
        <span className="tg-badge done">
          <IcAllDone size={13} />
          ติดครบแล้ว
        </span>
      ) : (
        stage === "part" && (
          <span className="tg-badge">
            <IcTag size={13} />
            ติดแล้ว {tags} ช่วง
          </span>
        )
      )}
    </button>
  );
});

const GHOSTS = Array.from({ length: 60 }, (_, i) => i);
const Ghosts = () => (
  <div className="tg-list" aria-label="กำลังอ่านคลังหนัง">
    <div className="tg-cards ghosts">
      {GHOSTS.map((i) => (
        <span key={i} className="tg-card">
          <span className="tg-cover skel" />
          <span className="tg-words">
            <span className="skel" />
            <span className="skel" />
          </span>
        </span>
      ))}
    </div>
  </div>
);

/* รายการช่องของแท็บที่เปิดอยู่ (BUGS ข้อ 1075) · VVenC มีสามร้อยกว่าค่า วาดของในแถวเฉพาะแถวใกล้จอ (lib/nearRows.ts)
   แถวไกลเป็นกล่องเปล่าสูงเท่ากันพอดี จึงพาไปถึงแถวไหนก็ตรงตั้งแต่ครั้งแรก */
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { IbTick, IcInfo, IcRefresh, IcSettings } from "../../../components/icons";
import { scrollQuiet } from "../../../components/ovbar/ovCalc";
import { CardIcon, Phr, Skel } from "../../../components/ui";
import { boxIn } from "../../../lib/encode/describe";
import { ENCODE_DEVICES } from "../../../lib/encode/fields";
import { gpuWhy, tryGpu, useGpu } from "../../../lib/encode/gpu";
import { nearMoved, scrollerOf, useNearRows } from "../../../lib/nearRows";
import type { AdvActs } from "./AdvInput";
import AdvLine, { rowClass, rowMark } from "./AdvLine";
import { groupMark, TAB } from "./advMarks";
import type { RowState } from "./advRowState";
import AdvZones from "./AdvZones";
import type { Adv } from "./useAdv";
import { TABS } from "./useAdvFind";

/** แถวที่เห็นพร้อมกันที่ 1280 × 800 ใช้ตอนวาดรอบแรกก่อนรู้ขนาดจริง */
const FIRST = 14;
const ZONES = "แยกช่วงเวลา";
const NO_FILM = "เพิ่มไฟล์เข้าคิวก่อน จึงลองค่าได้";
const JUST_PICKED_MS = 1500;

export default function AdvList({ adv }: { adv: Adv }) {
  const { find, codec, ready, failed, retry } = adv;
  return (
    <div className="adv-pane">
      <div className="adv-cols" aria-hidden="true">
        <span>ค่า</span>
        <span>ที่ตั้งไว้</span>
        <span />
        <span>ถ้าไม่ตั้งใช้</span>
        <span>ความหมาย</span>
        <span />
      </div>
      {/* กล่องเลื่อนคนละใบต่อแท็บ เปลี่ยนแท็บแล้วเริ่มบนสุดเสมอ */}
      <div className="adv-list" key={`${codec.id} ${find.tab} ${find.only}`} data-adv-list>
        {failed ? (
          <div className="stat bad" data-adv-failed>
            <CardIcon kind="bad" />
            <div>
              โหลดรายการค่าของ {codec.label} ไม่สำเร็จ
              <button type="button" className="enc-link" onClick={retry}>
                <IcRefresh size={13} />
                ลองใหม่
              </button>
            </div>
          </div>
        ) : ready ? (
          <Rows adv={adv} />
        ) : (
          <Waiting />
        )}
      </div>
    </div>
  );
}

function Rows({ adv }: { adv: Adv }) {
  const { find, states, codec, data } = adv,
    { tab, only, lit } = find,
    root = useRef<HTMLDivElement>(null);
  const list = useMemo(() => states.filter((s) => s.field.tab === tab && (!only || s.changed)), [states, tab, only]),
    [from, to] = useNearRows(root, list.length, FIRST, (r) => r.querySelectorAll(":scope > .adv-row"));

  // คำสั่งของแถวเป็นชิ้นเดิมตลอด แถวที่ค่าไม่เปลี่ยนจึงไม่วาดใหม่ตอนพิมพ์แถวอื่น
  const now = useRef(adv);
  useLayoutEffect(() => {
    now.current = adv;
  });
  const act = useMemo<AdvActs>(
    () => ({
      type: (f, text) => now.current.type(f, text),
      unset: (f) => now.current.unset(f),
      reset: (f) => now.current.reset(f),
      grid: (f) => now.current.setOver({ kind: "matrix", name: f.name }),
      goto: (name) => now.current.find.goto(name),
      swap: (f) => now.current.swapFor(f),
      lab: (f) => now.current.setOver({ kind: "lab", field: f }),
    }),
    [],
  );

  // พาไปถึงแถว แล้ววาดแถวแถวนั้นก่อนจอขึ้นภาพ
  const aim = lit && `[data-adv-f="${CSS.escape(lit.name)}"], [data-adv-own="${CSS.escape(lit.name)}"]`;
  useLayoutEffect(() => {
    const el = aim && root.current?.querySelector<HTMLElement>(aim),
      box = el && scrollerOf(el);
    if (!box) return;
    const r = el.getBoundingClientRect(),
      b = box.getBoundingClientRect();
    if (r.top < b.top + 36 || r.bottom > b.bottom - 12)
      scrollQuiet(box, box.scrollTop + r.top - b.top - (b.height - r.height) / 2);
    nearMoved(box, true);
  }, [aim, lit?.n]);
  useEffect(() => {
    if (!aim || !lit?.focus) return;
    const go = requestAnimationFrame(() =>
      root.current
        ?.querySelector(aim)
        ?.querySelector<HTMLElement>("[data-adv-in] input, [data-adv-in] button")
        ?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(go);
  }, [aim, lit?.n, lit?.focus]);

  const heads = new Set(list.filter((s, i) => s.field.group !== list[i - 1]?.field.group)),
    lastZone = list.filter((s) => s.field.group === ZONES).at(-1),
    zones = tab === "rate" && !!data && (!only || adv.zones.length > 0);
  return (
    <div className="adv-rows" ref={root}>
      {tab === "main" && <Notes adv={adv} />}
      {!list.length && !zones && <Empty adv={adv} />}
      {list.map((s, i) => (
        <Fragment key={s.field.name}>
          {heads.has(s) && <Head group={s.field.group} />}
          {i >= from && i < to ? (
            <AdvLine
              s={s}
              act={act}
              book={codec.id}
              lit={lit?.name === s.field.name}
              speed={s.field.name === codec.speedParam && s.field.use === "yes"}
              noLab={adv.job ? null : NO_FILM}
            />
          ) : (
            <div
              className={rowClass(s.field)}
              data-far=""
              data-changed={s.changed ? "" : undefined}
              {...rowMark(s.field)}
            />
          )}
          {s.field.name === "device" && <Device adv={adv} s={s} />}
          {zones && s === lastZone && <AdvZones adv={adv} />}
        </Fragment>
      ))}
      {zones && !lastZone && (
        <>
          <Head group={ZONES} />
          <AdvZones adv={adv} />
        </>
      )}
    </div>
  );
}

const Head = ({ group }: { group: string }) => (
  <h5 className="adv-group" data-adv-group={group}>
    {groupMark(group)}
    {group}
  </h5>
);

/** เรื่องของทั้งตัวเข้ารหัส ไม่ใช่ของช่องไหน */
function Notes({ adv }: { adv: Adv }) {
  const { codec, spec, mine, pg, about } = adv,
    gpu = useGpu(),
    why = codec.hardware ? gpuWhy(gpu.list, codec.id) : null,
    was = mine?.spec.container ?? pg.target.chosen.spec.container,
    label = (id: string) => (id === "raw" ? "วิดีโอล้วน" : (boxIn(pg.table, id)?.label ?? id.toUpperCase()));
  const other = about("encoder"),
    exeBad = about("exe")[0];
  return (
    <>
      {why && (
        <div className="stat warn" data-adv-gpu-why>
          <CardIcon kind="warn" />
          <div>
            <Phr>{why}</Phr>
            <button
              type="button"
              className="enc-link"
              aria-disabled={gpu.busy || undefined}
              onClick={() => void tryGpu(true)}
            >
              <IcRefresh size={13} />
              {gpu.busy ? "กำลังลอง…" : "ลองใหม่"}
            </button>
          </div>
        </div>
      )}
      {spec.container !== was && (
        <div className="stat info" data-adv-box>
          <CardIcon kind="info" />
          <div>
            <Phr>{`${label(was)} ใส่ภาพ ${codec.format} ไม่ได้ จึงเปลี่ยนกล่องไฟล์เป็น ${label(spec.container)} ให้`}</Phr>
          </div>
        </div>
      )}
      {exeBad && (
        <div className="stat bad" data-adv-exe-bad>
          <CardIcon kind="bad" />
          <div>
            <Phr>{exeBad.text}</Phr>
            <button type="button" className="enc-link" onClick={adv.toSettings} data-adv-exe-settings>
              <IcSettings size={13} />
              ไปหน้าตั้งค่า
            </button>
          </div>
        </div>
      )}
      {other.map((p) => (
        <div className="stat bad" key={p.text}>
          <CardIcon kind="bad" />
          <div>
            <Phr>{p.text}</Phr>
          </div>
        </div>
      ))}
    </>
  );
}

/** ใต้ช่องเครื่องเล่นปลายทาง บอกว่าเครื่องนั้นรับอะไร และค่าไหนเกิน */
function Device({ adv, s }: { adv: Adv; s: RowState }) {
  const d = ENCODE_DEVICES.find((x) => x.id === s.text),
    over = adv.about("device"),
    box = useRef<HTMLDivElement>(null),
    seen = useRef(s.text),
    picked = useRef(-Infinity);
  // เพิ่งเลือกเครื่อง คำเตือนมาช้ากว่าเล็กน้อยและอยู่ใต้ช่อง เลื่อนให้เห็นเอง · แก้ช่องอื่นทีหลังไม่เลื่อนหนีมือ
  useLayoutEffect(() => {
    if (seen.current !== s.text) picked.current = performance.now();
    seen.current = s.text;
    const el = box.current,
      list = el && scrollerOf(el);
    if (!list || performance.now() - picked.current > JUST_PICKED_MS) return;
    const under = el.getBoundingClientRect().bottom + 8 - list.getBoundingClientRect().bottom;
    if (under > 0) scrollQuiet(list, list.scrollTop + under);
  }, [s.text, over.length]);
  if (!d) return null;
  return (
    <div className="adv-device" ref={box} data-adv-device={d.id}>
      {d.note && (
        <p>
          <Phr>{d.note}</Phr>
        </p>
      )}
      {over.length ? (
        <ul className="enc-problems">
          {over.map((p) => (
            <li key={p.text} className={p.block ? "bad" : "warn"} data-adv-over>
              <CardIcon kind={p.block ? "bad" : "warn"} />
              <span>
                <Phr>{p.text}</Phr>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        adv.it && (
          <p className="ok" data-adv-fits>
            <IbTick size={14} />
            ไม่เกินที่ผู้ผลิตบอกไว้
          </p>
        )
      )}
    </div>
  );
}

function Empty({ adv }: { adv: Adv }) {
  const { find, changed, codec, rows } = adv,
    none = !rows.some((r) => r.field.tab === find.tab),
    other = TABS.find((t) => (find.full || t === "main") && changed(t) > 0),
    There = TAB[other ?? "main"].Mark;
  return (
    <div className="adv-empty" data-adv-empty>
      <IcInfo size={18} />
      {!rows.length ? (
        <p>{codec.label} ไม่มีค่าให้ปรับ</p>
      ) : none ? (
        <p>
          {codec.label} ไม่มีค่าในแท็บ {TAB[find.tab].name}
        </p>
      ) : other ? (
        <p>
          แท็บนี้ยังไม่ได้แก้ค่าไหน
          <button type="button" className="enc-link" onClick={() => find.setTab(other)}>
            <There size={13} />
            ไปที่ {TAB[other].name}
          </button>
        </p>
      ) : (
        <p>ทุกค่ายังตรงกับชุดที่เลือก</p>
      )}
    </div>
  );
}

/** โครงจางระหว่างโหลดข้อมูลช่อง รูปร่างเท่าแถวจริง */
const WIDE = [96, 58, 74, 112, 66, 88, 52, 104];
const Waiting = () => (
  <div className="adv-rows" aria-hidden="true" data-adv-waiting>
    {WIDE.map((w, i) => (
      <div className="adv-row" key={w}>
        <span className="adv-name">
          <i className="adv-dot" />
          <Skel w={w} h={13} />
        </span>
        <Skel w={i % 3 ? 96 : 240} h={30} r={8} />
        <span />
        <Skel w={48} h={12} />
        <Skel w={`${50 + ((w * 7) % 40)}%`} h={12} />
      </div>
    ))}
  </div>
);

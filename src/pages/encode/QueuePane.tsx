/* ฝั่งซ้ายของหน้า encode หัวคิวกับรายการ (BUGS ข้อ 1069) · สภาพละหน้า กำลังอ่าน อ่านไม่ได้ ว่าง และมีเรื่อง */
import {
  IbCross,
  IbPlay,
  IbRows,
  IbTick,
  IbTrash,
  IbUncheck,
  IcClock,
  IcFile,
  IcPlus,
  IcRefresh,
} from "../../components/icons";
import { IcWarn } from "../../components/icons/encode";
import { SelectAllBtn } from "../../components/ClearAllBtn";
import { CardIcon, Phr, Skel, dropClick } from "../../components/ui";
import type { EncodeItem } from "../../lib/api";
import { MOVIE_EXT } from "../../lib/api";
import { reload } from "../../lib/encode/queue";
import { keptOf } from "../../lib/encode/segments";
import { pickVideos } from "./pick";
import QueueList from "./QueueList";
import type { EncodePg } from "./useEncodePage";
import { stateMark } from "./marks";

const countOf = (items: EncodeItem[]) => {
  const n = (s: EncodeItem["state"]) => items.filter((x) => x.state === s && !x.bad).length;
  return [
    ["work", "กำลังทำ", n("work")],
    ["wait", "รอ", n("wait")],
    ["done", "เสร็จ", n("done")],
    ["stop", "หยุด", n("stop")],
    ["fail", "ไม่สำเร็จ", n("fail") + items.filter((x) => x.bad).length],
  ] as const;
};

export default function QueuePane({ pg }: { pg: EncodePg }) {
  return (
    <section className={"enc-queue" + (pg.over && pg.view === "list" ? " over" : "")} aria-label="คิวแปลงวิดีโอ">
      {pg.view === "list" && <QueueHead pg={pg} />}
      {pg.queue?.unwritten && <Unwritten pg={pg} why={pg.queue.unwritten} />}
      {pg.resume && pg.waiting.length > 0 && <Resume pg={pg} />}
      {pg.view === "loading" && <Loading />}
      {(pg.view === "broken" || pg.view === "failed") && <Unreadable pg={pg} />}
      {pg.view === "empty" && <Empty pg={pg} />}
      {pg.view === "list" && <QueueList pg={pg} />}
    </section>
  );
}

function QueueHead({ pg }: { pg: EncodePg }) {
  const { items, select, acts } = pg,
    { picked } = select,
    many = picked.length > 1,
    ready = picked.filter((x) => x.state === "wait" && !x.bad),
    free = picked.filter((x) => x.state !== "work"),
    done = items.some((x) => x.state === "done");
  return (
    <header className="enc-qhead">
      <span className="enc-count" data-enc-count>
        {many ? (
          <b>
            <IbTick size={14} />
            เลือก {picked.length} เรื่อง
          </b>
        ) : (
          <>
            <b>
              <IbRows size={14} />
              คิว {items.length} เรื่อง
            </b>
            {countOf(items)
              .filter(([, , n]) => n)
              .map(([state, label, n]) => (
                <span key={state}>
                  {stateMark(state)}
                  {label} {n}
                </span>
              ))}
          </>
        )}
      </span>
      {many && ready.length > 0 && (
        <button
          type="button"
          className="enc-link"
          onClick={() => void pg.start(ready.map((x) => x.id))}
          data-enc-startsel
        >
          <IbPlay size={13} />
          เริ่มเฉพาะที่เลือก
        </button>
      )}
      {many && free.length > 0 && (
        <button
          type="button"
          className="enc-link bad"
          title="ไฟล์ในเครื่องไม่ถูกแตะ"
          onClick={() => void acts.remove(free.map((x) => x.id))}
          data-enc-removesel
        >
          <IbCross size={13} />
          เอาที่เลือกออก
        </button>
      )}
      {!many && done && (
        <button
          type="button"
          className="enc-link"
          title="ไฟล์ในเครื่องไม่ถูกแตะ"
          onClick={() => void acts.clearDone()}
          data-enc-clear
        >
          <IbTrash size={13} />
          เอาเรื่องที่เสร็จออก
        </button>
      )}
      {picked.length > 0 ? (
        <button type="button" className="enc-link" onClick={select.clear} data-enc-selnone>
          <IbUncheck size={13} />
          เลิกเลือก
        </button>
      ) : (
        items.length > 1 && <SelectAllBtn className="enc-link" onClick={select.all} data-enc-selall />
      )}
    </header>
  );
}

/** เปิดโปรแกรมมาแล้วมีเรื่องค้าง ไม่เริ่มเอง รอให้กด */
function Resume({ pg }: { pg: EncodePg }) {
  const why = pg.block?.text,
    kept = pg.waiting.some(keptOf);
  return (
    <div className="enc-resume" role="status" data-enc-resume>
      <IcClock size={16} />
      <span>
        <b>มีคิวค้างจากครั้งก่อน {pg.waiting.length} เรื่อง</b>{" "}
        {kept ? "เรื่องที่แบ่งท่อนไว้ทำต่อจากท่อนที่เหลือ" : "เรื่องที่ทำค้างอยู่จะเริ่มใหม่ตั้งแต่ต้น"}
      </span>
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-main")}
        aria-disabled={!!why || undefined}
        title={why}
        onClick={() => {
          if (!why) void pg.start();
        }}
        data-enc-resume-go
      >
        <IbPlay size={14} />
        ทำต่อ
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="ปิดแถบนี้"
        title="ปิดแถบนี้ คิวยังอยู่"
        onClick={pg.hideResume}
        data-enc-resume-x
      >
        <IbCross size={14} />
      </button>
    </div>
  );
}

/** เรื่องที่เสร็จแล้วอยู่ในหน้าจอแต่ยังไม่ลงไฟล์ เช่นไดรฟ์เต็ม · เขียนได้เมื่อไหร่แถบนี้หายเอง */
function Unwritten({ pg, why }: { pg: EncodePg; why: string }) {
  return (
    <div className="enc-resume" role="alert" data-enc-unwritten>
      <IcWarn size={16} />
      <span title={why}>
        <b>จดคิวลงไฟล์ไม่ได้</b> <Phr>ปิดโปรแกรมตอนนี้ เรื่องที่เพิ่งเสร็จจะกลับเป็นรอ เพิ่มที่ว่างในไดรฟ์ที่เก็บข้อมูลของโปรแกรมแล้วจดใหม่</Phr>
      </span>
      <button type="button" className="btn btn-main btn-sm" onClick={() => void pg.acts.writeAgain()} data-enc-write>
        <IcRefresh size={14} />
        จดใหม่
      </button>
    </div>
  );
}

function Empty({ pg }: { pg: EncodePg }) {
  const pick = async () => pg.acts.add((await pickVideos()).map((path) => ({ path })));
  return (
    <div
      className={"drop enc-drop" + (pg.over ? " over" : "")}
      onClick={dropClick(() => void pick())}
      data-enc-drop
      data-over={pg.over ? "" : undefined}
    >
      <b>{pg.over ? "ปล่อยเพื่อเพิ่มเข้าคิว" : "ลากไฟล์หนังหรือโฟลเดอร์มาวางตรงนี้"}</b>
      <span>ไฟล์ต้นฉบับอ่านอย่างเดียว ไฟล์ใหม่แยกเก็บอีกที่</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void pick()}>
        <IcFile size={15} />
        เลือกไฟล์จากเครื่อง
      </button>
      <span className="small">รับ {MOVIE_EXT.map((x) => x.toUpperCase()).join(" ")}</span>
    </div>
  );
}

/** โครงจางรูปร่างเดียวกับแถวจริง */
function Loading() {
  return (
    <div className="enc-list" aria-hidden="true">
      {[62, 48, 71, 55].map((w) => (
        <div key={w} className="encrow skelrow">
          <span className="enc-grip" />
          <span className="encthumb">
            <Skel w={40} h={60} r={0} />
          </span>
          <div className="encrow-main">
            <Skel w={`${w}%`} h={14} />
            <Skel w="78%" h={11} />
            <Skel w="40%" h={11} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** อ่านคิวไม่ได้ ห้ามหน้าตาเหมือนคิวว่าง โปรแกรมไม่เขียนทับไฟล์เดิมจนกว่าจะอ่านได้ */
function Unreadable({ pg }: { pg: EncodePg }) {
  return (
    <div className="enc-unread" role="alert" data-enc-broken>
      <div className="stat bad">
        <CardIcon kind="bad" />
        <div>
          <b>อ่านคิวที่จำไว้ไม่ได้</b>
          <p>
            <Phr>{pg.broken ?? pg.failed ?? ""}</Phr>
          </p>
          {pg.broken && <p>โปรแกรมไม่เขียนทับไฟล์เดิม คิวเก่ายังอยู่ในไฟล์นั้น และยังเพิ่มเรื่องใหม่ไม่ได้จนกว่าจะอ่านได้หรือเริ่มคิวใหม่</p>}
        </div>
      </div>
      <div className="enc-unread-acts">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={async () => {
            if (pg.broken) await pg.acts.reopen(false);
            await reload();
          }}
          data-enc-reload
        >
          <IcRefresh size={14} />
          อ่านใหม่
        </button>
        {pg.broken && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="ไฟล์คิวเดิมถูกเปลี่ยนชื่อไว้ในโฟลเดอร์ข้อมูลของโปรแกรม ไม่ถูกลบ"
            onClick={() => void pg.acts.reopen(true)}
            data-enc-fresh
          >
            <IcPlus size={14} />
            เก็บไฟล์เดิมไว้ แล้วเริ่มคิวใหม่
          </button>
        )}
      </div>
    </div>
  );
}

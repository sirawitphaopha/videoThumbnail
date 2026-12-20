/* ตัวดูซับรูป ภาพทีละหน้า แถบเวลา ความคืบหน้าตอนถอดครั้งแรก (แยกจาก SubViewer.tsx BUGS ข้อ 161 ชุด 6) */
import { isImgCancelled, subApi } from "../../lib/api";
import { CardIcon, Phr, Skel } from "../ui";
import { SimgProgress, SimgSeek } from "./SimgBars";
import SimgBig from "./SimgBig";
import SimgGrid from "./SimgGrid";
import { short } from "./svShared";
import { useSimgPages, type ImageViewProps } from "./useSimgPages";

export function ImageView(p: ImageViewProps) {
  const v = useSimgPages(p);
  const { big, d, data, err, go, list, per, pick, prog, restart, start, times, total } = v;
  // ปุ่มปิดต่อท้ายแถวปุ่มเปลี่ยนหน้า ไม่มีแถบปุ่มท้ายหน้าต่างอีกชั้น (BUGS ข้อ 141 พี่กันสั่ง 16 พ.ย. 2569 "เอามาส่ตรนี้สิ จะเพิ่มอีกชั้นมาทำไม")
  const close = p.onClose && (
    <>
      <span className="sv-sep" aria-hidden />
      <button type="button" className="btn btn-ghost btn-sm sv-close" onClick={p.onClose} data-sv-close>
        ปิด
      </button>
    </>
  );
  if (err && isImgCancelled(err))
    return (
      <>
        <div className="stat info" data-simg-cancelled>
          <CardIcon kind="info" />
          <div>
            <b>ยกเลิกการเปิดซับรูปแล้ว</b>
            <Phr>{"ภาพที่อ่านไปแล้วไม่ได้เก็บไว้ เปิดใหม่ต้องอ่านจากต้นไฟล์"}</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={restart} data-simg-retry>
                เปิดใหม่
              </button>
            </div>
          </div>
        </div>
        {close && (
          <div className="simgbar" style={{ marginTop: "auto", justifyContent: "flex-end" }}>
            {close}
          </div>
        )}
      </>
    );
  if (err)
    return (
      <>
        <div className="stat bad">
          <CardIcon kind="bad" />
          <div>
            <b>ถอดซับรูปไม่ได้</b>
            <Phr>{err}</Phr>
          </div>
        </div>
        {close && (
          <div className="simgbar" style={{ marginTop: "auto", justifyContent: "flex-end" }}>
            {close}
          </div>
        )}
      </>
    );
  return (
    <div className="simgwrap">
      {/* แถบเวลาแบบแถบเลื่อนวิดีโอ บอกว่าดูอยู่ที่เวลาเท่าไหร่ กดหรือลากไปภาพตรงเวลานั้น (BUGS ข้อ 141 พี่กันขอ 16 พ.ย. 2569 "ใส่บาร์ข้างบนตรงนี้ เพื่อบ่งบอกว่าตอนนี้เวลาเท่าไหร่") */}
      {data ? (
        <SimgSeek
          times={times}
          d={d}
          at={big ? big.n : start + 1}
          upto={big ? big.n : Math.min(total, start + per)}
          onSeek={(x) => go(x)}
        />
      ) : (
        <SimgProgress pct={prog.pct} since={prog.since} onCancel={() => void subApi.cancelImages(p.path, p.ff)} />
      )}
      <div className="simgview" data-simgview>
        {/* เวลาของทุกภาพ กดแล้วไปหน้าที่มีภาพนั้น (พี่กันขอ 15 พ.ย. 2569 "ขอฝั่งซ้าย มีเวลาให้กดได้") */}
        <div className="simglist" ref={list} data-simg-list>
          {times == null
            ? Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="simglist-row">
                  <Skel w="90%" h={12} />
                </div>
              ))
            : times.map((x) => {
                const on = big ? big.n === x.n : x.n > start && x.n <= start + per;
                return (
                  <button
                    type="button"
                    key={x.n}
                    className={"simglist-row" + (on ? " on" : "") + (pick === x.n ? " pick" : "")}
                    onClick={() => go(x)}
                    data-simg-at={x.n}
                  >
                    <span>ภาพ {x.n}</span>
                    <span>{short(x.start + d)}</span>
                  </button>
                );
              })}
        </div>
        <div className="simgmain">
          {big ? <SimgBig v={v} big={big} movie={p.movie} close={close} /> : <SimgGrid v={v} close={close} />}
        </div>
      </div>
    </div>
  );
}

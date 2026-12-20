/* แผงซ้ายของหน้าบิตเรตแบบใหม่ ค่าบิตเรต จำนวนเฟรม ข้อมูลของแทร็ก
   แยกจาก BrPlot.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 844) เนื้อโค้ดเดิม */
import { IcGraph } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import type { BrOpenCtx } from "./brCtx";
import { AudioInfo, VideoInfo } from "./BrTrackInfo";
import { NA, TIP_CEIL, clock, rate } from "./common";

/** ค่าบิตเรต เฉลี่ย สูงสุด ต่ำสุด เพดาน ความแกว่ง */
function RateCard({ pg }: { pg: BrOpenCtx }) {
  const { S, audio, ceil, info, onGraph, overSec, rawKbps, setPin, st, total, track } = pg;
  const path = pg.path;
  return (
    <section className="card">
      <h3>Bitrate</h3>
      <dl className="brn-kv">
        <dt>เฉลี่ย</dt>
        <dd>
          <b>{S.n ? rate(st.avg) : NA}</b>
        </dd>
        <dt>สูงสุด</dt>
        <dd>
          {S.n ? (
            <>
              {rate(st.peak)}{" "}
              <button
                type="button"
                className="linklike brn-at"
                onClick={() => {
                  const t = (S.t0[st.pAt] + S.t1[st.pAt]) / 2;
                  setPin(t);
                }}
                title="ปักจุดตรงนี้"
              >
                ที่ {clock(S.t0[st.pAt])}
              </button>
            </>
          ) : (
            NA
          )}
        </dd>
        <dt>ต่ำสุด</dt>
        <dd>
          {S.n ? (
            <>
              {rate(st.min)}{" "}
              <button
                type="button"
                className="linklike brn-at"
                onClick={() => {
                  const t = (S.t0[st.mAt] + S.t1[st.mAt]) / 2;
                  setPin(t);
                }}
                title="ปักจุดตรงนี้"
              >
                ที่ {clock(S.t0[st.mAt])}
              </button>
            </>
          ) : (
            NA
          )}
        </dd>
        <dt className="brn-dtip">
          เพดาน
          <InfoTip title="เส้นเพดาน" tip={TIP_CEIL} />
        </dt>
        <dd data-brn-ceil={rawKbps ? "raw" : "avg"}>
          {S.n ? (
            <>
              {rate(ceil)}
              <span className="small">
                {" "}
                <span className="nw" data-brn-ceilsrc>
                  {rawKbps ? "(เสียงดิบ)" : pg.est ? "(ทั้งไฟล์ × 2)" : "(เฉลี่ย × 2)"}
                </span>
              </span>
            </>
          ) : (
            NA
          )}
        </dd>
        {rawKbps > 0 && (
          <>
            <dt>บีบเหลือ</dt>
            <dd data-brn-rawpct>
              {S.n ? (
                <>
                  {Math.round((st.avg / rawKbps) * 100)}%
                  <span className="small">
                    {" "}
                    <span className="nw">ของเสียงดิบ</span>
                  </span>
                </>
              ) : (
                NA
              )}
            </dd>
          </>
        )}
        <dt>เกินเพดาน</dt>
        <dd>
          {S.n ? (
            <>
              {overSec >= 1 ? clock(overSec) : `${overSec.toFixed(1)} วินาที`}
              <span className="small">
                {" "}
                <span className="nw">หรือ {Math.round((overSec / Math.max(0.001, total)) * 100)}% ของไฟล์</span>
              </span>
            </>
          ) : (
            NA
          )}
        </dd>
        <dt>ความแกว่ง</dt>
        <dd title="ส่วนเบี่ยงเบนมาตรฐานของบิตเรตเทียบกับค่าเฉลี่ย ยิ่งน้อยยิ่งนิ่ง">
          {S.n ? (
            <>
              ±{Math.round(st.cv * 100)}%
              <span className="small"> {st.cv < 0.15 ? "นิ่ง" : st.cv < 0.45 ? "ขึ้นลงพอควร" : "ขึ้นลงมาก"}</span>
            </>
          ) : (
            NA
          )}
        </dd>
      </dl>
      {/* ไฟล์เสียง กดไปดูกราฟเสียงของไฟล์กับแทร็กเดียวกันได้เลย (BUGS ข้อ 119 พี่กันเสริม "อยากให้สามารถกดไปดูกราฟเสียงได้เลย") */}
      {audio && onGraph && path && (
        <button
          type="button"
          className="btn btn-ghost btn-sm brn-graph"
          onClick={() => onGraph(path, Math.max(0, Number((info?.track ?? track).replace(/^a/, "")) || 0))}
          title="เปิดไฟล์นี้ในหน้ากราฟเสียง แทร็กเสียงเดียวกัน ดูรูปคลื่น ความถี่ และความดัง"
          data-brn-graph
        >
          <IcGraph size={15} />
          ดูกราฟเสียง
        </button>
      )}
    </section>
  );
}

/** จำนวนเฟรม คีย์เฟรม และสัดส่วน I P B */
function FramesCard({ pg }: { pg: BrOpenCtx }) {
  const { S, audio, dur, gopAvg, mode, r, running, st, tTotal } = pg;
  return (
    <section className="card">
      <h3>Frames</h3>
      <dl className="brn-kv">
        <dt>ทั้งหมด</dt>
        <dd>
          {r ? r.t.length.toLocaleString() : NA}
          {running ? <span className="small"> กำลังนับ</span> : null}
        </dd>
        {audio ? (
          <>
            <dt>ต่อเฟรม</dt>
            <dd>{r && r.t.length > 1 ? `${+((dur / r.t.length) * 1000).toFixed(1)} ms` : NA}</dd>
          </>
        ) : (
          <>
            <dt>คีย์เฟรม</dt>
            <dd>
              {r ? S.keys.length.toLocaleString() : NA}
              {gopAvg ? <span className="small"> มีทุก {gopAvg.toFixed(1)} วินาที</span> : null}
            </dd>
          </>
        )}
      </dl>
      {audio ? (
        <p className="small brn-hint" data-brntypes>
          เสียงไม่มีคีย์เฟรมกับชนิดเฟรม I P B
        </p>
      ) : (
        <>
          {/* แถว I P B อยู่ครบเสมอ ยังไม่ได้นับขึ้น – · บอกวิธีดูไว้ใต้แถว */}
          <div className="brn-types" data-brntypes>
            <div className="brn-tbar">
              {(["I", "P", "B"] as const).map((k) => (
                <i
                  key={k}
                  className={"t" + k}
                  style={{ flex: (mode === "frm" && tTotal > 0 ? st.types[k] : 0) || 0.0001 }}
                  title={`${k} ${st.types[k]} เฟรม`}
                />
              ))}
            </div>
            {/* I P B บรรทัดเดียว ขนาดเฉลี่ยอยู่ตอนชี้ · ประหยัดที่ให้ข้อมูลวิดีโอ */}
            <div className="brn-tline">
              {(["I", "P", "B"] as const).map((k) => {
                const on = mode === "frm" && tTotal > 0;
                return (
                  <span
                    key={k}
                    className="brn-tchip"
                    title={
                      on
                        ? `${k} เฟรม มี ${st.types[k].toLocaleString()} เฟรม เฉลี่ยเฟรมละ ${st.types[k] ? Math.round(st.types[`s${k}`] / st.types[k] / 1024).toLocaleString() : 0} KB`
                        : undefined
                    }
                  >
                    <span className={"brn-ft t" + k}>{k}</span>
                    {on ? st.types[k].toLocaleString() : NA}
                  </span>
                );
              })}
            </div>
            {mode !== "frm" && <p className="small brn-hint">เลือกวิธีคิดต่อเฟรม เพื่อนับเฟรม I P B</p>}
          </div>
        </>
      )}
    </section>
  );
}

export default function BrSide({ pg }: { pg: BrOpenCtx }) {
  const { audio, info } = pg;
  return (
    <aside className="brn-side">
      <RateCard pg={pg} />
      <FramesCard pg={pg} />
      <section className="card">
        <h3>{audio ? "ข้อมูลเสียง" : "ข้อมูลวิดีโอ"}</h3>
        {audio && info ? <AudioInfo info={info} /> : <VideoInfo info={info} />}
      </section>
    </aside>
  );
}

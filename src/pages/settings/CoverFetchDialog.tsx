/* หน้าต่างดึงปกใหม่ ใช้หน้าต่างเดียวกันทั้งดึงเรื่องเดียวและหลายเรื่อง (BUGS ข้อ 762 ถึง 762.3)
   เปิดตั้งแต่เริ่ม แถวละเรื่อง บอกว่าถึงเรื่องไหน ถามเว็บไหน ใช้เวลาเท่าไหร่ · ซ่อนได้ งานทำต่อ กดปุ่มดึงเปิดกลับ
   ปกที่ได้กับการ์ดปกจากทุกเว็บอยู่ CoverFetched.tsx */
import JavCode from "../../components/JavCode";
import { useEffect, useRef } from "react";
import Dialog from "../../components/Dialog";
import { clock, ElapsedClock } from "../../components/Elapsed";
import { IcClose, IcStop } from "../../components/icons";
import { Keep } from "../../components/ui";
import AskedTip from "./AskedTip";
import CoverCast from "./CoverCast";
import { FetchBar } from "./CoverRefetchButtons";
import { Fetched, Fetching, Result, type FetchedProps } from "./CoverFetched";
import type { CoverRefetch, FetchItem } from "./useCoverRefetch";

/** เวลาที่เหลือ คิดจากเวลาเฉลี่ยของเรื่องที่จบแล้ว */
function leftText(done: number, total: number, t0: number): string {
  if (!done) return "";
  const min = Math.round((((Date.now() - t0) / done) * (total - done)) / 60000);
  return min < 1 ? " เหลือไม่ถึงนาที" : ` เหลือราว ${min} นาที`;
}

type Ways = Omit<FetchedProps, "x">;

function FetchRow({ x, i, r, ways }: { x: FetchItem; i: number; r: CoverRefetch; ways: Ways }) {
  const row = useRef<HTMLDivElement>(null);
  const run = x.state === "run";
  // เรื่องที่กำลังดึงอยู่ในจอเสมอ
  useEffect(() => {
    if (run) row.current?.scrollIntoView({ block: "nearest" });
  }, [run]);
  return (
    <div
      ref={row}
      className={"cfetch-row" + (run ? " on" : "") + (run || x.state === "ok" ? " got" : "")}
      data-cfetch={x.code}
      data-cfetch-state={x.state}
    >
      <span className="small">{i + 1}</span>
      {x.state === "ok" ? (
        <Fetched x={x} {...ways} />
      ) : run ? (
        <Fetching x={x} step={r.step} />
      ) : (
        <>
          <span className="cfetch-name">
            <b>
              <JavCode>{x.code}</JavCode>
            </b>
            <CoverCast rec={x.rec} />
          </span>
          <Result x={x} />
        </>
      )}
    </div>
  );
}

function Board({ r, ways }: { r: CoverRefetch; ways: Ways }) {
  const count = (f: (x: FetchItem) => boolean) => r.items.filter(f).length;
  const done = count((x) => x.state === "ok" || x.state === "bad");
  const sum = [
    `ได้รูปใหญ่ขึ้น ${count((x) => x.state === "ok" && x.to > x.from)} เรื่อง`,
    `เท่าเดิม ${count((x) => x.state === "ok" && x.to <= x.from)} เรื่อง`,
    `ดึงไม่ได้ ${count((x) => x.state === "bad")} เรื่อง`,
    `รอจับคู่เอง ${count((x) => x.state === "ok" && !x.rec.linked)} เรื่อง`,
  ];
  return (
    <div className="cfetch">
      <div className="cfetch-top">
        <b>
          {r.running
            ? `กำลังดึงเรื่องที่ ${Math.min(done + 1, r.items.length)} จาก ${r.items.length}`
            : `ดึงจบแล้ว ${done} จาก ${r.items.length} เรื่อง`}
        </b>
        {!r.running && <span className="small">ใช้เวลา {clock(Math.round(r.took / 1000))} นาที</span>}
        {r.running && (
          <span className="small">
            ผ่านไป <ElapsedClock t0={r.t0} /> นาที{leftText(done, r.items.length, r.t0)}
          </span>
        )}
        <AskedTip />
        <span className="cfetch-sum">
          {sum.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </span>
      </div>
      <FetchBar n={done} total={r.items.length} />
      <div className="cfetch-list" data-cfetch-list>
        {r.items.map((x, i) => (
          <FetchRow key={x.code} x={x} i={i} r={r} ways={ways} />
        ))}
      </div>
    </div>
  );
}

export default function CoverFetchDialog({ r, ...ways }: { r: CoverRefetch } & Ways) {
  if (!r.open || !r.items.length) return null;
  const close = () => r.setOpen(false);
  return (
    <Dialog
      open
      onClose={close}
      kind={r.running ? "work" : "menu"}
      // ใหญ่เกือบเต็มจอเท่ากันทั้งเรื่องเดียวและหลายเรื่อง ปกหลายแถวเห็นครบ ได้ปกแล้วหน้าต่างไม่ขยับ (BUGS ข้อ 788)
      width={2000}
      height="calc(100vh - 48px)"
      title="ดึงปกใหม่จากทุกเว็บ"
      actions={
        <>
          {r.running && (
            <button
              type="button"
              className={"btn " + (r.stopping ? "btn-wait" : "btn-ghost")}
              aria-disabled={r.stopping || undefined}
              title={r.stopping ? "รอเรื่องที่กำลังดึงจบก่อน" : "หยุดหลังเรื่องที่กำลังดึง เรื่องที่ได้แล้วบันทึกไว้ครบ"}
              onClick={() => {
                if (!r.stopping) r.halt();
              }}
              data-cfetch-stop
            >
              <Keep all={["หยุดดึง", "กำลังหยุด…"]} icon={<IcStop size={13} />}>
                {r.stopping ? "กำลังหยุด…" : "หยุดดึง"}
              </Keep>
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={close}
            title={r.running ? "ดึงต่อเบื้องหลัง กดปุ่มดึงบนหัวหน้าเปิดกลับได้" : undefined}
            data-cfetch-close
          >
            <IcClose size={13} />
            {r.running ? "ซ่อนหน้าต่าง ดึงต่อ" : "ปิด"}
          </button>
        </>
      }
    >
      <Board r={r} ways={ways} />
    </Dialog>
  );
}

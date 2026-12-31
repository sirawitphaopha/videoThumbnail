/* แถบล่างของตารางตรวจผล ความคืบหน้า จำนวนคู่ ปุ่มหยุดและยืนยัน (แยกจาก ReviewTable.tsx BUGS ข้อ 856) */
import { useState } from "react";
import { Keep } from "../../components/ui";
import { IbStop, IbTick, IcLink } from "../../components/icons";
import { linkApi } from "../../lib/api/index";
import { setLinkJob, useLinkJob } from "../../lib/linkJob";
import { COUNT } from "./linkUtil";

export default function ReviewFoot(p: {
  saved: number;
  waiting: number;
  ticked: number;
  /** แถวที่ยังไม่มีรูป */ left: number;
  busyWhy: string;
  onConfirm: (which: "ticked" | "all") => void;
}) {
  const { ticked, left, busyWhy } = p;
  const job = useLinkJob();
  const { run } = job;
  const parked = job.reply.parked ?? 0;
  const working = run.state === "working";
  const reading = job.reading && !working;
  // กดหยุดแล้วบอกว่ารับคำสั่ง ปุ่มกดซ้ำไม่ได้จนงานจบ (AUDIT ข้อ 70)
  const [stopping, setStopping] = useState(false);
  if (stopping && !working) setStopping(false);
  return (
    <div className="linkfoot" data-link-foot>
      {working ? (
        <div style={{ flex: 1, minWidth: 0 }} data-link-progress>
          <div className="small" style={{ marginBottom: 4 }}>
            กำลังยืนยัน{run.progress?.title ? ` ${run.progress.title}` : ""}
            {run.progress ? (
              <>
                {" "}
                <span className="nw">
                  ({COUNT(run.progress.done)} จาก {COUNT(run.progress.total)} คู่)
                </span>
              </>
            ) : null}
          </div>
          <div className="bar">
            <i
              style={{ width: `${run.progress ? (run.progress.done / Math.max(1, run.progress.total)) * 100 : 0}%` }}
            />
          </div>
        </div>
      ) : reading ? (
        <span className="small" style={{ flex: 1, minWidth: 0 }} data-link-reading-table>
          กำลังอ่านรูปเพื่อจับคู่ แถวในตารางแก้ได้อีกครั้งเมื่ออ่านเสร็จ
        </span>
      ) : (
        <span className="small" style={{ flex: 1, minWidth: 0 }} title="รูปต้นฉบับไม่ถูกแก้ ไฟล์หนังไม่ถูกแตะ" data-link-count>
          บันทึกแล้ว <span className="nw">{COUNT(p.saved)} คู่</span> รอยืนยัน <span className="nw">{COUNT(p.waiting)} คู่</span>{" "}
          และติ๊กไว้ <span className="nw">{COUNT(ticked)} คู่</span>{" "}
          {parked > 0 ? (
            <span className="nw" data-link-parked title="หนังของคู่พวกนี้ไม่อยู่บนชั้นตอนนี้ เรื่องกลับมาแล้วคู่กับค่าครอปกลับมาเอง">
              พักไว้ {COUNT(parked)} คู่รอหนังกลับมา
            </span>
          ) : (
            "ปิดโปรแกรมแล้วกลับมาทำต่อได้"
          )}
        </span>
      )}
      <span className="row8" style={{ flexWrap: "nowrap" }}>
        {working ? (
          <button
            type="button"
            className={"btn " + (stopping ? "btn-wait" : "btn-ghost")}
            aria-disabled={stopping || undefined}
            title={stopping ? "คู่ที่ทำอยู่ต้องทำให้จบก่อน แล้วจะหยุดเอง" : undefined}
            data-link-stop
            onClick={() => {
              if (stopping) return;
              setStopping(true);
              void linkApi.cancel();
            }}
          >
            <Keep icon={<IbStop size={15} />} all={["หยุด", "กำลังหยุดหลังคู่นี้…"]}>
              {stopping ? "กำลังหยุดหลังคู่นี้…" : "หยุด"}
            </Keep>
          </button>
        ) : (
          <>
            <button
              type="button"
              className={"btn " + (reading ? "btn-wait" : "btn-ghost")}
              aria-disabled={reading || undefined}
              title={reading ? busyWhy : undefined}
              data-link-goboard
              onClick={() => {
                if (!reading) setLinkJob({ view: "board" });
              }}
            >
              <Keep icon={<IcLink size={15} />} all={["ไปกระดาน (000 ที่เหลือ)"]}>
                ไปกระดาน ({COUNT(left)} ที่เหลือ)
              </Keep>
            </button>
            <button
              type="button"
              className={"btn " + (ticked && !reading ? "btn-ghost" : "btn-wait")}
              aria-disabled={!ticked || reading || undefined}
              title={reading ? busyWhy : !ticked ? "ยังไม่ได้ติ๊กแถวไหน ติ๊กช่องหน้าแถวที่จะยืนยันก่อน" : undefined}
              data-link-confirm-ticked
              onClick={() => {
                if (ticked && !reading) p.onConfirm("ticked");
              }}
            >
              <Keep icon={<IbTick size={15} />} all={["ยืนยัน 000 คู่ที่ติ๊กไว้"]}>
                ยืนยัน {COUNT(ticked)} คู่ที่ติ๊กไว้
              </Keep>
            </button>
            <button
              type="button"
              className={"btn " + (p.waiting && !reading ? "btn-main" : "btn-wait")}
              aria-disabled={!p.waiting || reading || undefined}
              title={reading ? busyWhy : "ไม่รวมแถวไม่แน่ใจที่ยังไม่ได้เลือกรูป กับแถวที่หาคู่ไม่เจอ"}
              data-link-confirm-all
              onClick={() => {
                if (p.waiting && !reading) p.onConfirm("all");
              }}
            >
              <Keep icon={<IbTick size={15} />} all={["ยืนยันทั้งหมด 000 คู่"]}>
                ยืนยันทั้งหมด {COUNT(p.waiting)} คู่
              </Keep>
            </button>
          </>
        )}
      </span>
    </div>
  );
}

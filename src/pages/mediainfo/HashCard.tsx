/* การ์ดค่า hash · แยกจาก FileInfoPage.tsx ตอนจัดบรรทัดแล้วยาวเกินเกณฑ์ (BUGS ข้อ 1048) เนื้อโค้ดยกมาทั้งก้อน */
import { Check as LuCheck } from "lucide-react";
import { IbStop, IcRefresh, Swap } from "../../components/icons";
import { CardIcon, Phr } from "../../components/ui";
import { infoApi, type Movie } from "../../lib/api/index";
import { fmtSize } from "../../lib/format";
import { kb } from "../../lib/popup";
import HashResult from "./HashResult";
import { ALGOS, useHash } from "./useHash";

/** ค่า hash · ติ๊กได้หลายแบบ · อ่านไฟล์รอบเดียว · หยุดได้ · เทียบค่าที่วาง · บันทึก .sha256 */
export default function HashCard({ m }: { m: Movie }) {
  const hash = useHash(m),
    { algos, setAlgos, h, prog, other, running, elsewhere, start, firstAlgo } = hash;
  return (
    <div className="card hashcard" data-hash>
      <h3>
        ค่า hash ของ {m.name}.{m.ext}
      </h3>
      <div className="algs">
        {ALGOS.map(([k, l]) => {
          const on = algos.includes(k);
          return (
            <label
              key={k}
              {...kb(() => {
                if (!running) setAlgos((a) => (on ? a.filter((x) => x !== k) : a.concat(k)));
              })}
              role="checkbox"
              aria-checked={on}
            >
              <span className={"cbx " + (on ? "on" : "off")}>
                {on && (
                  <Swap
                    L={LuCheck}
                    c={
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#fff"
                        strokeWidth="4"
                        aria-hidden="true"
                      >
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    }
                  />
                )}
              </span>
              {l}
            </label>
          );
        })}
      </div>
      {elsewhere && !running && (
        <div className="stat warn" data-hash-elsewhere>
          <CardIcon kind="warn" />
          <div>
            <b>กำลังคิดค่า hash ที่เริ่มไว้ก่อนเปลี่ยนหน้า</b>
            {other && (
              <div>
                อ่านไฟล์ไปแล้ว <span className="nw">{fmtSize(other.done)}</span> จาก{" "}
                <span className="nw">{fmtSize(other.total)}</span> หรือ{" "}
                {other.total ? Math.round((other.done / other.total) * 100) : 0}%
              </div>
            )}
            <Phr>รอให้เสร็จก่อนคำนวณใหม่ หรือกดหยุด ส่วนค่า SHA-256 ที่ได้ยังจดลงคลังตามปกติ</Phr>
            <div className="minirow">
              <button type="button" className="btn btn-bad btn-sm" onClick={() => infoApi.hashCancel()}>
                <IbStop size={15} />
                หยุดงานนั้น
              </button>
            </div>
          </div>
        </div>
      )}
      {running ? (
        <div className="workbox">
          <div>
            {firstAlgo} อ่านไฟล์ไปแล้ว <span className="nw">{fmtSize(prog!.done)}</span> จาก{" "}
            <span className="nw">{fmtSize(prog!.total)}</span> หรือ{" "}
            {prog!.total ? Math.round((prog!.done / prog!.total) * 100) : 0}%
          </div>
          <div className="bar">
            <i style={{ width: `${prog!.total ? (prog!.done / prog!.total) * 100 : 0}%` }} />
          </div>
          <button type="button" className="btn btn-bad btn-sm" onClick={() => infoApi.hashCancel()}>
            <IbStop size={15} />
            หยุด
          </button>
        </div>
      ) : h ? (
        <HashResult hash={hash} h={h} />
      ) : (
        <button
          type="button"
          className={"btn btn-sm " + (algos.length && !elsewhere ? "btn-main" : "btn-wait")}
          aria-disabled={!algos.length || elsewhere || undefined}
          title={elsewhere ? "รองานที่เริ่มไว้ก่อนเปลี่ยนหน้าเสร็จก่อน" : algos.length ? undefined : "ติ๊กอย่างน้อย 1 แบบก่อน"}
          onClick={() => {
            if (algos.length && !elsewhere) start();
          }}
          data-hash-start
        >
          <IcRefresh size={15} />
          คำนวณ
        </button>
      )}
    </div>
  );
}

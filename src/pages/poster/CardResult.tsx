/* การ์ด ③ หน้าตาที่จะได้ ปกบนชั้นวางกับชื่อไฟล์ใหม่
   แยกจาก PosterCards.tsx ตอนเพิ่มปุ่มของการ์ดรูป ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 887) */
import { Phr } from "../../components/ui";
import ThaiInput from "../../components/ThaiInput";
import { thumbUrl } from "../../lib/api/index";
import { fmtSize } from "../../lib/format";
import type { PoCtx } from "./posterCtx";

export default function CardResult({ pg }: { pg: PoCtx }) {
  const { bigBtn, choice, inLib, mode, movie, nameProblem, newAr, newExt, newName, newStem, setTyped, working } = pg;
  return (
    <div className="card" data-card="result">
      <h3>
        <span className="step">3</span>หน้าตาที่จะได้
      </h3>
      <div className="resbox">
        <div
          className={"resmain" + (mode === "cover" && inLib?.thumb && choice ? " two" : "")}
          style={{ "--sum": 2 / 3 + newAr } as React.CSSProperties}
        >
          {mode === "cover" && inLib?.thumb && choice && (
            <div style={{ textAlign: "center" }}>
              <img className="mc" src={thumbUrl(inLib.thumb) ?? undefined} alt="ปกเดิม" />
              <div className="small" style={{ marginTop: 6 }}>
                ปกเดิม
              </div>
            </div>
          )}
          <div style={{ textAlign: "center" }}>
            {choice ? (
              <span className="pbigwrap res">
                <img
                  className="mc"
                  style={{ "--ar": newAr } as React.CSSProperties}
                  src={thumbUrl(choice.render.preview) ?? undefined}
                  alt="ปกใหม่"
                  data-newcover
                />
                {bigBtn(thumbUrl(choice.render.preview), "หน้าตาที่จะได้")}
              </span>
            ) : (
              <div className="mc none" />
            )}
            {mode === "cover" && inLib?.thumb && choice && (
              <div className="small" style={{ marginTop: 6 }}>
                ปกใหม่
              </div>
            )}
          </div>
        </div>
        <div className="small rescap pcap" style={{ minWidth: 0 }}>
          <div>
            ตัวอย่างหน้าตาบนชั้นวางของโปรแกรมนี้
            <br />
            {movie ? (
              mode === "cover" ? (
                <>
                  ไฟล์เดิม
                  <br />
                  <b style={{ color: "var(--txt)", wordBreak: "break-word" }}>
                    <Phr>{newName}</Phr>
                  </b>
                  <br />
                  <b style={{ color: "var(--txt)" }}>
                    <Phr>ไฟล์เป็น MKV อยู่แล้ว เปลี่ยนแค่รูปแนบ ไม่ต้องห่อเป็น MKV ใหม่</Phr>
                  </b>
                </>
              ) : (
                <>
                  ไฟล์ใหม่ ตั้งชื่อได้
                  <div data-newname>
                    <ThaiInput
                      value={newStem}
                      onChange={setTyped}
                      label={"ชื่อไฟล์ใหม่ ไม่รวมนามสกุล " + newExt}
                      suffix={newExt}
                      err={!!nameProblem}
                      readOnly={working}
                      describedBy="newname-hint"
                    />
                  </div>
                  {nameProblem ? (
                    <div id="newname-hint" className="pnerr" role="alert" data-newname-err>
                      <Phr>{nameProblem.title}</Phr>
                    </div>
                  ) : (
                    <div id="newname-hint">
                      ขนาดราว <span className="nw">{fmtSize(movie.size + (choice?.render.bytes ?? 0))}</span> เท่าเดิม
                    </div>
                  )}
                </>
              )
            ) : choice ? (
              "ใส่ไฟล์หนังก่อนจึงจะเห็นตัวอย่าง"
            ) : (
              "ใส่ไฟล์หนังกับรูปโปสเตอร์ก่อนจึงจะเห็นตัวอย่าง"
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

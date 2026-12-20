/* หน้าต่างถามก่อนทำของหน้าใส่โปสเตอร์ ทิ้งแทร็กที่ใส่ MP4 ไม่ได้ ลบไฟล์เดิม หยุดงาน · แยกจาก PosterDialogs.tsx */
import Dialog from "../../components/Dialog";
import { CardIcon, Phr } from "../../components/ui";
import { posterApi, thumbUrl } from "../../lib/api/index";
import { fmtSize } from "../../lib/format";
import { IbBack, IbNext, IbStop, IbTrash, IcClose } from "../../components/icons";
import { baseName, kindWord, trackTitle } from "./parts";
import type { PoCtx } from "./posterCtx";

/** แทร็กที่ใส่ใน MP4 ไม่ได้ · ทำต่อแล้วแทร็กที่ใส่ไม่ได้ถูกทิ้ง ซับ ASS เหลือตัวหนังสือล้วน · มาจากปุ่มเริ่มแล้วเริ่มงานต่อเลย (BUGS ข้อ 57)
    ภาพใส่ MP4 ไม่ได้ ทิ้งภาพไม่ได้ เหลือปุ่มกลับไปใช้ MKV อย่างเดียว · เดิมปุ่มทิ้งแทร็กทิ้งภาพไปด้วย ได้ MP4 ที่มีแต่เสียงแต่ขึ้นตรวจผ่าน (AUDIT 12 พ.ย. 2569 ข้อ 7) */
export function AskMp4({ pg }: { pg: PoCtx }) {
  const { ack, askMp4, choice, drop, mp4Bad, mp4VideoBad, pressStart, run } = pg;
  const { setAck, setAskMp4, setDrop, setOne } = pg;
  return (
    <Dialog
      open={!!askMp4 && mp4Bad.length > 0}
      onClose={() => setAskMp4(null)}
      width={520}
      title={mp4VideoBad ? "ไฟล์นี้ส่งออกเป็น MP4 ไม่ได้" : "บางแทร็กใส่ใน MP4 ไม่ได้เต็มที่"}
      actions={
        <>
          {!mp4VideoBad && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const nextDrop = drop.concat(
                  mp4Bad.filter((x) => x.mp4 === "no" && x.kind !== "video").map((x) => x.index),
                );
                setDrop(nextDrop);
                setAck(ack.concat(mp4Bad.filter((x) => x.mp4 === "style").map((x) => x.index)));
                const from = askMp4;
                setAskMp4(null);
                if (from === "start" && choice && run.state !== "working") pressStart(nextDrop, true);
              }}
              data-mp4-go
            >
              {mp4Bad.some((x) => x.mp4 === "no") ? "ทิ้งแทร็กที่ใส่ไม่ได้แล้วทำต่อ" : "ทำต่อด้วย MP4"}
            </button>
          )}
          <button
            type="button"
            className="btn btn-main btn-sm"
            onClick={() => {
              setDrop([]);
              setAck([]);
              setOne({ outputFormat: "mkv" });
              setAskMp4(null);
            }}
            data-mp4-mkv
          >
            <IbBack size={15} />
            กลับไปใช้ MKV
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }} data-mp4warn>
        {mp4Bad.map((x) => (
          <div key={x.index} className="stat warn">
            <CardIcon kind="warn" />
            <div>
              <b>{trackTitle(x)}</b>
              <Phr>
                {x.mp4 === "style"
                  ? (x.why ?? "")
                  : x.kind === "video"
                    ? `ภาพเป็นชนิด ${x.codec} ไฟล์ MP4 ต้องมีภาพ จึงต้องใช้ MKV แทน`
                    : `${x.why ?? ""} ถ้าทำต่อ ${kindWord(x.kind)}นี้จะหายจากไฟล์ใหม่`}
              </Phr>
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

/** ลบไฟล์เดิม ยืนยัน 2 ขั้น (ต้นแบบบรรทัด 917–930) · กดนอกหน้าต่างไม่ปิด */
export function AskDelete({ pg }: { pg: PoCtx }) {
  const { askDelete, drop, movie, setAskDelete, start, takePendingDrop } = pg;
  return (
    <>
      <Dialog
        open={askDelete === 1}
        onClose={() => setAskDelete(0)}
        title="ลบไฟล์เดิมหลังตรวจผ่าน (ขั้นที่ 1 จาก 2)"
        actions={
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskDelete(0)}>
              ยกเลิก
            </button>
            <button type="button" className="btn btn-main btn-sm" onClick={() => setAskDelete(2)}>
              <IbNext size={15} />
              ถัดไป
            </button>
          </>
        }
      >
        <div className="ask-txt">
          <Phr>เมื่อไฟล์ใหม่ตรวจผ่าน ไฟล์เดิมจะถูกย้ายไปถังขยะของ Windows</Phr>
          <br />
          <b>{movie ? baseName(movie.path) : ""}</b> ขนาด <span className="nw">{movie ? fmtSize(movie.size) : ""}</span>
          <br />
          <Phr>ถ้าไฟล์ใหม่ตรวจไม่ผ่าน ไฟล์เดิมไม่ถูกลบ</Phr>
        </div>
      </Dialog>
      <Dialog
        open={askDelete === 2}
        onClose={() => setAskDelete(1)}
        title="ยืนยันอีกครั้ง (ขั้นที่ 2 จาก 2)"
        splitActions
        actions={
          <>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setAskDelete(0);
                start(takePendingDrop() ?? drop);
              }}
            >
              ยืนยันลบ
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskDelete(1)}>
              <IbBack size={15} />
              ย้อนกลับ
            </button>
          </>
        }
      >
        <div className="ask-txt">
          ลบไฟล์เดิม <b>{movie ? baseName(movie.path) : ""}</b> <Phr>หลังตรวจไฟล์ใหม่ผ่าน</Phr>
          <br />
          <Phr>กู้คืนได้จากถังขยะของ Windows จนกว่าจะล้างถังขยะ</Phr>
        </div>
      </Dialog>
    </>
  );
}

/** ยืนยันหยุด */
export function AskStop({ pg }: { pg: PoCtx }) {
  const { askStop, movie, pct, runMode, setAskStop } = pg;
  return (
    <Dialog
      open={askStop}
      onClose={() => setAskStop(false)}
      title={runMode === "cover" ? "ยืนยันหยุดเปลี่ยนโปสเตอร์" : runMode === "mp4" ? "ยืนยันหยุดส่งออก MP4" : "ยืนยันหยุดห่อเป็น MKV"}
      actions={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskStop(false)}>
            <IbNext size={15} />
            ทำต่อ
          </button>
          <button
            type="button"
            className="btn btn-bad btn-sm"
            onClick={() => {
              setAskStop(false);
              posterApi.cancel();
            }}
          >
            <IbStop size={15} />
            หยุด
          </button>
        </>
      }
    >
      <div className="ask-txt">
        {runMode === "cover" ? (
          <>
            <Phr>ยังไม่ได้เปลี่ยนรูปแนบ หยุดตอนนี้</Phr> <Phr>{`ไฟล์เดิม ${movie ? baseName(movie.path) : ""} ไม่ถูกแตะ`}</Phr>
          </>
        ) : (
          <>
            <Phr>{`ไฟล์ใหม่ที่ทำไปได้ ${pct}% จะถูกลบทิ้ง`}</Phr>{" "}
            <Phr>{`ไฟล์เดิม ${movie ? baseName(movie.path) : ""} ไม่ถูกแตะ`}</Phr>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** เอารูปออกจากการ์ด · ไม่ลบไฟล์ ไม่ยกเลิกการจับคู่ แค่ล้างรูปที่เตรียมไว้ในหน้านี้ (BUGS ข้อ 895) */
export function AskClear({ pg }: { pg: PoCtx }) {
  const { askClear, choice, paired, poster, setAskClear, setChoice, setPoster, setPosterErr, setUserCrop } = pg;
  if (!poster || !choice) return null;
  return (
    <Dialog
      open={askClear}
      onClose={() => setAskClear(false)}
      confirm
      title="เอารูปออกจากหน้านี้"
      width={500}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => setAskClear(false)}>
            <IcClose size={13} />
            ไม่เอาออก
          </button>
          <button
            type="button"
            className="btn btn-bad"
            onClick={() => {
              setAskClear(false);
              setPoster(null);
              setChoice(null);
              setPosterErr(null);
              setUserCrop(false);
              posterApi.clear().catch(() => {});
            }}
            data-clear-ok
          >
            <IbTrash size={15} />
            เอารูปออก
          </button>
        </>
      }
    >
      <div className="unlinkbox">
        <div className="unlinkbox-pics">
          <img src={thumbUrl(choice.render.preview) ?? undefined} alt="รูปที่จะเอาออก" />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{poster.name}</div>
          <div className="small" style={{ fontSize: 13.5, color: "var(--txt2)", marginTop: 6 }}>
            <div>กรอบที่ครอปไว้ในหน้านี้จะหาย</div>
            <div>{choice === paired ? "ไฟล์รูปยังอยู่ที่เดิม และปกที่จับคู่กับหนังยังอยู่" : "ไฟล์รูปยังอยู่ที่เดิม ไม่ถูกลบ"}</div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

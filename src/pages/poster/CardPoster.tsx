/* การ์ด ② รูปโปสเตอร์ รูปที่จะแนบ ข้อมูลรูป ปุ่มครอปกับเปลี่ยนรูป และช่องลากรูป
   แยกจาก PosterCards.tsx ตอนเพิ่มปุ่มของการ์ดรูป ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 887) */
import { CardIcon, Phr, Seg, dropClick } from "../../components/ui";
import { pickFile, thumbUrl } from "../../lib/api/index";
import { fmtSize } from "../../lib/format";
import { IbCrop, IbRotR, IcClose, IcFrames, IcFile, IcFolder, IcPoster } from "../../components/icons";
import { CROP_FINE_TIP, CROP_TURN_TIP } from "../settings/coverParts";
import { BUSY, Btn } from "./parts";
import type { PoCtx } from "./posterCtx";

export default function CardPoster({ pg }: { pg: PoCtx }) {
  const {
    bigBtn,
    choice,
    inLib,
    loadPoster,
    loading,
    movie,
    moviePath,
    output,
    over,
    poster,
    posterErr,
    rechoose,
    rendering,
    setAskClear,
    setCropOpen,
    setFineOpen,
    chooseImage,
    p,
    userCrop,
    working,
  } = pg;
  /** ใต้ช่องรูป ทั้งตอนมีรูปและยังไม่มี */
  const notes = (
    <>
      {/* รูปไม่ใช่ 2:3 เลือกแบบปกบนการ์ดได้เลย (สเปกข้อ 7 · เดิมบอกแค่แบบที่เลือกไว้ ต้องเปิดหน้าต่างครอปถึงเปลี่ยนได้ ผู้ช่วยตรวจสเปกเจอ) · ตามรูปเดิม พี่กันสั่งเพิ่ม */}
      {/* ปกนอน 16 : 9 ที่ส่งมาจากปกจับคู่ ครอปไว้แล้วเหมือนครอปเอง ไม่ขึ้นการ์ดเลือกแบบ · เดิมกดตัดพอดีหรือเติมขอบแล้วรูปบีบหรือกลายเป็นปกตั้ง (AUDIT 12 พ.ย. 2569 ข้อ 8) */}
      {poster &&
        !poster.twoThree &&
        choice &&
        !userCrop &&
        choice.geo.aspect !== "wide" &&
        choice.geo.mode !== "free" && (
          <div className="stat warn" style={{ marginTop: 12, flexWrap: "wrap" }} data-not23>
            <CardIcon kind="warn" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>รูปนี้เป็น{poster.aspect.replace(/^รูป/, "")}</b>
            </div>
            <div className="not23seg">
              <Seg
                small
                label="แบบปก"
                value={choice.geo.mode}
                onChange={(v) => {
                  if (!working && !rendering) rechoose({ mode: v });
                }}
                disabledReason={working ? "รอให้งานที่ทำอยู่เสร็จก่อน" : undefined}
                options={[
                  {
                    value: "crop",
                    label: (
                      <>
                        <IbCrop size={14} />
                        ตัดพอดี
                      </>
                    ),
                  },
                  {
                    value: "pad",
                    label: (
                      <>
                        <IcPoster size={14} />
                        เติมขอบ
                      </>
                    ),
                  },
                  {
                    value: "original",
                    label: (
                      <>
                        <IcFile size={14} />
                        ตามรูปเดิม
                      </>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        )}
      {/* รูปที่แนบใน MKV ตรง ๆ ไม่ได้ (สเปกข้อ 7 ส่วนแปลงชนิดรูป) · แจ้งสั้น ๆ ชื่อรูปกับนามสกุลที่จะได้ เหตุผลกับปุ่มเลือก JPG PNG อยู่ในหน้าครอปที่เลือกไปแล้ว
                เดิมมีปุ่มเลือกซ้ำในการ์ดนี้ (BUGS ข้อ 55 พี่กันสั่ง 12 พ.ย. 2569 "เราเลือกการแปลงเเเล้วเราจะมาให้กดอีกรอบทำไม" · "ถ้าจะเเจ้งที่หน้าหลัก ก็สั้นๆ") */}
      {poster && !poster.attachable && choice && (
        <div className="stat warn" style={{ marginTop: 12 }} data-convert>
          <CardIcon kind="warn" />
          <div style={{ minWidth: 0 }}>
            <b style={{ wordBreak: "break-all" }}>{poster.name} ต้องแปลงก่อนแนบ</b>
            <div>
              นามสกุลเดิม{" "}
              <span className="extag extcv">
                .{poster.ext} → .{choice.format}
              </span>
            </div>
          </div>
        </div>
      )}
      <div className="small pcap">
        <div>
          JPG และ PNG แนบได้เลย
          <br />
          ส่วน WebP BMP TIFF และ HEIC จะแปลงให้ก่อนแนบ
        </div>
      </div>
    </>
  );
  return (
    <div className="card" data-card="poster">
      <h3>
        <span className="step">2</span>รูปโปสเตอร์
      </h3>
      {poster && choice && !posterErr && over !== "poster" ? (
        <div className="pprev" data-drop="poster">
          <div className="pbigwrap">
            <img className="pp" src={thumbUrl(choice.render.preview) ?? undefined} alt="รูปโปสเตอร์ที่จะแนบ" data-pp />
            {bigBtn(thumbUrl(choice.render.preview), poster.name)}
          </div>
          <div className="cbelow">
            <div className="ppinfo">
              <div className="small" style={{ minWidth: 0 }}>
                <span style={{ wordBreak: "break-all" }}>{poster.name}</span>
                <br />
                {poster.attachable ? (
                  <>
                    <span className="extag ok">.{poster.ext}</span> แนบได้เลย
                  </>
                ) : (
                  <>
                    <span className="extag extcv">
                      .{poster.ext}→.{choice.format}
                    </span>{" "}
                    แปลงให้ก่อนแนบ
                  </>
                )}
                <br />
                <span className="nw">
                  {choice.render.width} × {choice.render.height} px
                </span>{" "}
                ขนาด <span className="nw">{fmtSize(choice.render.bytes)}</span>
                <br />
                <span className="ppmode">
                  {choice.geo.mode === "free"
                    ? "ครอปละเอียด ตามสัดส่วนที่ลากไว้"
                    : choice.geo.aspect === "wide"
                      ? "ครอปเป็นปกนอน 16 : 9 แล้ว"
                      : poster.twoThree
                        ? "สัดส่วน 2 : 3 พอดีปก"
                        : choice.geo.mode === "pad"
                          ? "เติมขอบให้เต็มปก"
                          : choice.geo.mode === "original"
                            ? "ใช้ตามรูปเดิม ไม่ตัด"
                            : "ครอปให้พอดีปกแล้ว"}
                  <br />
                </span>
                {/* กติกาเดียวกับ poster.rs กว้างมากกว่าสูงเป็นปกนอน นอกนั้นปกตั้ง · MP4 ไม่มีชื่อไฟล์แนบ ฝังเป็นรูปปกของไฟล์ */}
                <span data-attach-name>
                  <b style={{ color: "var(--txt)" }}>{choice.render.width > choice.render.height ? "ปกนอน" : "ปกตั้ง"}</b>{" "}
                  {output === "mp4" ? (
                    "ฝังเป็นรูปปกของ MP4"
                  ) : (
                    <>
                      แนบเป็น{" "}
                      <span className="nw">
                        {choice.render.width > choice.render.height ? "cover_land" : "cover"}.{choice.format}
                      </span>
                    </>
                  )}
                </span>
              </div>
              <span className="ppbtns">
                {/* ครอปสองปุ่มแถวเดียวกัน แล้วแถวหารูปใหม่กับเอาออก (BUGS ข้อ 887.3 887.4) · เดิมสามปุ่มชุดเดียวกับช่องปกของหน้าเสียงและซับ (BUGS ข้อ 59 พี่กันสั่ง 12 พ.ย. 2569 "เอาสามอัน เปลี่ยนรูป ครอบ/แปลงภาพ เเละ เอาออก เเละใส่ icon ด้วย" · ข้อ 59 ต่อ "เราเอาคำเดียว จะเอารูป หรือ ภาพ" ใช้ รูป) */}
                <Btn off={working && BUSY} tip={CROP_FINE_TIP} onClick={() => setFineOpen(true)}>
                  <IbCrop size={15} />
                  ครอปละเอียด
                </Btn>
                <Btn off={working && BUSY} tip={CROP_TURN_TIP} onClick={() => setCropOpen(true)}>
                  <IbRotR size={15} />
                  ครอป/แปลงรูป
                </Btn>
                <Btn
                  off={working && BUSY}
                  tip="เลือกจากรูปในโฟลเดอร์ของหนัง ไม่มีรูปในนั้นเปิดหน้าต่างเลือกไฟล์ให้เลย"
                  onClick={() => void chooseImage()}
                >
                  <IcPoster size={15} />
                  เปลี่ยนรูป
                </Btn>
                <Btn
                  off={working ? BUSY : !moviePath && "ใส่ไฟล์หนังก่อน"}
                  tip="เลือกเฟรมจากหนังเรื่องนี้มาเป็นปก"
                  onClick={() => p.onFrames(moviePath!, inLib?.id ?? null)}
                >
                  <IcFrames size={15} />
                  ไปหน้าเฟรม
                </Btn>
                <Btn off={working && BUSY} onClick={() => setAskClear(true)}>
                  <IcClose size={15} />
                  เอารูปออก
                </Btn>
              </span>
            </div>
            {notes}
          </div>
        </div>
      ) : (
        <>
          <div
            className={"drop" + (over === "poster" ? " over" : posterErr ? " bad" : "")}
            data-drop="poster"
            onClick={dropClick(async () => {
              if (working) return;
              const f = await pickFile("image");
              if (f) loadPoster(f);
            })}
          >
            {over === "poster" ? (
              <b>ปล่อยเมาส์เพื่อใส่รูปนี้</b>
            ) : posterErr ? (
              <>
                <b>{posterErr.split(/ · |  /)[0]}</b>
                <div>
                  <Phr>รับรูป JPG PNG WebP BMP TIFF และ HEIC</Phr>
                </div>
              </>
            ) : loading === "poster" ? (
              "กำลังอ่านรูป…"
            ) : (
              <>
                {movie && !poster && <b data-moviefirst>ไฟล์หนังใส่ให้แล้ว เหลือรูปโปสเตอร์</b>}ลากรูปโปสเตอร์มาวางตรงนี้
                <br />
                JPG PNG WebP BMP TIFF และ HEIC
              </>
            )}
            {/* ใส่หนังแล้วมีสองปุ่ม ปุ่มแรกใช้คำสั้น ระยะขอบในปุ่ม 6 จุด (app.css) ให้อยู่แถวเดียวที่หน้าต่าง 1280 */}
            <span style={{ display: "flex", gap: 6, justifyContent: "center", flexWrap: "wrap" }} data-pickrow>
              <Btn
                off={working && BUSY}
                onClick={async () => {
                  const f = await pickFile("image");
                  if (f) loadPoster(f);
                }}
              >
                <IcPoster size={15} />
                {moviePath ? "เลือกจากเครื่อง" : "เลือกรูปจากเครื่อง"}
              </Btn>
              {moviePath && (
                <Btn off={working && BUSY} onClick={() => void chooseImage(true)}>
                  <IcFolder size={15} />
                  รูปในโฟลเดอร์หนัง
                </Btn>
              )}
            </span>
          </div>
          <div className="cbelow">{notes}</div>
        </>
      )}
    </div>
  );
}

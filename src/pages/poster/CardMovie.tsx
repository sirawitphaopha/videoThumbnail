/* การ์ด ① ไฟล์หนัง ภาพจากหนัง ข้อมูลไฟล์ และช่องลากไฟล์
   แยกจาก PosterCards.tsx ตอนเพิ่มปุ่มของการ์ดรูป ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 887) */
import { Phr, dropClick } from "../../components/ui";
import { pickFile, thumbUrl } from "../../lib/api/index";
import { fmtDuration, fmtSize } from "../../lib/format";
import { ftName } from "../../lib/ftypes";
import { IcFile } from "../../components/icons";
import { BUSY, Btn, baseName } from "./parts";
import type { PoCtx } from "./posterCtx";

const FROM_MOVIE = "เปิดมาจากหนังเรื่องนี้ ถ้าจะใส่ปกให้เรื่องอื่น กดล้างทั้งหมดก่อน";
const MOVIE_NOTE = (
  <div className="small pcap">
    <div>รองรับ MKV MP4 M4V MOV AVI WebM TS M2TS MPG MPEG VOB และ FLV</div>
  </div>
);

export default function CardMovie({ pg }: { pg: PoCtx }) {
  const { fromMovie, bigBtn, frameUrl, inLib, loadMovie, loading, movie, movieErr, over, working } = pg;
  return (
    <div className="card" data-card="movie">
      <h3>
        <span className="step">1</span>ไฟล์หนัง
      </h3>
      {movie && !movieErr && over !== "movie" ? (
        <>
          <div className="vfile" data-drop="movie">
            <div className="pbigwrap">
              {inLib?.thumb ? (
                <img className="vthumb cover" src={thumbUrl(inLib.thumb) ?? undefined} alt="" data-moviethumb />
              ) : frameUrl ? (
                <img className="vthumb" src={thumbUrl(frameUrl) ?? undefined} alt="ภาพจากหนัง" data-moviethumb />
              ) : (
                <div className="vthumb" data-moviethumb />
              )}
              {bigBtn(
                inLib?.thumb ? thumbUrl(inLib.thumb) : frameUrl ? thumbUrl(frameUrl) : null,
                movie ? baseName(movie.path) : "ไฟล์หนัง",
              )}
            </div>
            <div className="cbelow">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.5, wordBreak: "break-word" }}>
                  <Phr>{baseName(movie.path)}</Phr>
                </div>
                <div className="small">
                  <span className="nw">{fmtSize(movie.size)}</span>
                  {movie.duration ? (
                    <>
                      {" "}
                      ยาว <span className="nw">{fmtDuration(movie.duration)}</span>
                    </>
                  ) : null}
                  <br />
                  {/* ขนาดภาพกับ codec ใช้คำอังกฤษทั่วไป (BUGS ข้อ 64 พี่กันสั่ง 12 พ.ย. 2569 "ขนาดภาพ เเละ codec ขอภาษษอังกิต ที่คำทั่วไป" · ข้อ 64 ต่อ "เอา res ออก ใส่ px") */}
                  <span className="nw">
                    {movie.width} × {movie.height} px
                  </span>
                  {movie.streams.find((x) => x.kind === "video") && (
                    <>
                      , Codec{" "}
                      <span data-moviecodec>
                        {ftName("video", movie.streams.find((x) => x.kind === "video")!.codec)}
                      </span>
                    </>
                  )}
                  {movie.streams.some((x) => x.kind === "audio") && (
                    <>
                      <br />
                      เสียง{" "}
                      <span data-movieaudio>
                        {[
                          ...new Set(
                            movie.streams.filter((x) => x.kind === "audio").map((x) => ftName("audio", x.codec)),
                          ),
                        ].join(", ")}
                      </span>
                    </>
                  )}
                </div>
                {!fromMovie && <div className="small">ลากไฟล์อื่นมาวางทับเพื่อเปลี่ยนได้</div>}
              </div>
              <Btn
                off={working ? BUSY : fromMovie && FROM_MOVIE}
                faint={!working && fromMovie}
                onClick={async () => {
                  const f = await pickFile("movie");
                  if (f) loadMovie(f);
                }}
              >
                <IcFile size={15} />
                เลือกไฟล์จากเครื่อง
              </Btn>
              {MOVIE_NOTE}
            </div>
          </div>
        </>
      ) : (
        <>
          <div
            className={"drop" + (over === "movie" ? " over" : movieErr ? " bad" : "")}
            data-drop="movie"
            onClick={dropClick(async () => {
              if (working) return;
              const f = await pickFile("movie");
              if (f) loadMovie(f);
            })}
          >
            {over === "movie" ? (
              <b>ปล่อยเมาส์เพื่อใส่ไฟล์นี้</b>
            ) : movieErr ? (
              <>
                <b>{movieErr}</b>
                <div>
                  <Phr>ไฟล์หนังรองรับ MKV MP4 M4V MOV AVI WebM TS M2TS MPG MPEG VOB FLV</Phr>
                </div>
              </>
            ) : loading === "movie" ? (
              "กำลังอ่านไฟล์หนัง…"
            ) : (
              <>
                ลากไฟล์หนังมาวางตรงนี้
                <br />
                MKV MP4 และอีก 10 ชนิด
              </>
            )}
            <Btn
              off={working && BUSY}
              onClick={async () => {
                const f = await pickFile("movie");
                if (f) loadMovie(f);
              }}
            >
              <IcFile size={15} />
              เลือกไฟล์จากเครื่อง
            </Btn>
          </div>
          <div className="cbelow">{MOVIE_NOTE}</div>
        </>
      )}
    </div>
  );
}

/* แถวบนสุดของหน้ากราฟเสียง (แยกจาก graphHead.tsx BUGS ข้อ 1194) */
import {
  ArrowLeftRight as LuArrowLeftRight,
  ChevronLeft as LuChevronLeft,
  Columns2 as LuColumns2,
  Folder as LuFolder,
  Music as LuMusic,
} from "lucide-react";
import type { B1 } from "../graphCtx";
import { fmtSize } from "../../../lib/format";
import { tfmt } from "../common";
import { IcBitrate, Swap } from "../../../components/icons";
import { thumbUrl } from "../../../lib/api";
import Dropdown from "../../../components/Dropdown";
import { chText } from "../../../components/ui";
import { addFiles } from "../../../lib/convertJob";

/** ชิปชื่อไฟล์กับข้อมูลย่อ */
function FileChip({ pg, thumb }: { pg: B1; thumb: React.ReactNode }) {
  const { path, setTagFor, fileName, info, movie, error } = pg;
  return (
    <div className="fchip">
      {thumb}
      <div style={{ minWidth: 0 }}>
        <button
          type="button"
          className="nm linklike"
          onClick={() => path && setTagFor(path)}
          title="กดเพื่อดูข้อมูลเพลงกับรูปปก"
          data-graphtags
        >
          {fileName.replace(/\.[^.]+$/, "")}
          <span className="ext">{fileName.match(/\.[^.]+$/)?.[0] ?? ""}</span>
        </button>
        <div className="meta">
          {info
            ? `${info.audioOnly ? "ไฟล์เสียง " : ""}${fmtSize(info.size)} ยาว ${tfmt(info.duration)}${info.audioOnly && !movie ? " และไม่ได้อยู่บนชั้นวาง" : ""}`
            : error
              ? "อ่านข้อมูลเสียงไม่ได้"
              : "กำลังอ่านข้อมูลไฟล์"}
        </div>
      </div>
    </div>
  );
}

/** ปุ่มกลับไปหน้าเทียบ */
function BackCmp({ pg, path }: { pg: B1; path: string }) {
  const { cmpBack, setCmpBack, setCmp } = pg;
  return (
    <>
      {cmpBack && path && cmpBack.files.includes(path) && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            const c = cmpBack;
            setCmpBack(null);
            setCmp(c);
          }}
          title="กลับไปหน้าเทียบสองไฟล์"
          data-graphbackcmp
        >
          <Swap
            L={LuColumns2}
            c={
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3v18M4 7h4v10H4zM16 7h4v10h-4z" />
              </svg>
            }
          />
          กลับไปเทียบ
        </button>
      )}
    </>
  );
}

/** แถวบนสุดของหน้า ชื่อไฟล์ แทร็ก และปุ่มไปหน้าอื่น */
export function fileHead(pg: B1) {
  const { info, th, movie, goHome, track, setTrack, openOther, compareOther, setMode, onBitrate } = pg;
  const path = pg.path!;
  const thumb = info?.audioOnly ? (
    <div className="fnote" style={{ background: th.lane, color: th.rms, border: `1px solid ${th.peak}` }}>
      <Swap
        L={LuMusic}
        c={
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M9 18V5l11-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="17" cy="16" r="3" />
          </svg>
        }
      />
    </div>
  ) : movie?.thumb ? (
    <img className="fthumb" src={thumbUrl(movie.thumb) ?? ""} alt="" />
  ) : (
    <div className="fthumb none" />
  );
  const head = (
    <div className="agtop">
      {/* กลับหน้ารวมกราฟเสียง (คิว 7 · เดิมมีแค่ เปิดไฟล์อื่น ที่เปิดหน้าต่างเลือกไฟล์ กลับหน้ารวมไม่ได้) */}
      <button
        type="button"
        className="btn btn-ghost"
        onClick={goHome}
        title="กลับหน้ารวมกราฟเสียง ดูไฟล์ที่เปิดล่าสุด"
        data-graphhome
      >
        <Swap
          L={LuChevronLeft}
          c={
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          }
        />
        หน้ารวม
      </button>
      <BackCmp pg={pg} path={path} />
      <FileChip pg={pg} thumb={thumb} />
      {info && info.tracks.length > 1 && (
        <span data-graphtrack>
          <Dropdown
            label="แทร็กเสียง"
            value={String(track)}
            onChange={(v) => setTrack(Number(v))}
            options={info.tracks.map((x) => ({
              value: String(x.index),
              label: `เสียง ${x.index + 1} ${x.lang ?? "ไม่ระบุภาษา"} ${x.codec} ${chText(x.layout)}`,
            }))}
          />
        </span>
      )}
      <button type="button" className="btn btn-ghost" onClick={openOther}>
        <Swap
          L={LuFolder}
          c={
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            </svg>
          }
        />
        เปิดไฟล์อื่น
      </button>
      {/* เทียบกับไฟล์อื่นจากกราฟที่เปิดอยู่ ไม่ต้องผ่านคิวแปลง (พี่กันสั่ง 9 พ.ย. 2569 "เราเปิดกราฟอยู่แล้ว เราอยากเปิดเทียบกับไฟล์อื่นเลย") */}
      <button
        type="button"
        className="btn btn-ghost"
        onClick={compareOther}
        title="เลือกไฟล์อื่นมาเทียบกับไฟล์นี้"
        data-graphcompare
      >
        <Swap
          L={LuColumns2}
          c={
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v18M4 7h4v10H4zM16 7h4v10h-4z" />
            </svg>
          }
        />
        เทียบ
      </button>
      {/* หน้าแปลงเสียงอยู่ข้างปุ่มเปิดไฟล์อื่น (มอคอัปหัวข้อ 7) · กดจากหน้ากราฟ ไฟล์ที่ดูอยู่เข้าคิวเลย ไม่ต้องเลือกใหม่ (พี่กันบอก 9 พ.ย. 2569 "มันต้องใช้ไฟล์นั้นเลยสิ") · รอแปลงอยู่แล้วไม่เพิ่มแถว กันกดซ้ำโดยไม่ตั้งใจ */}
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => {
          if (path) addFiles([path], true, track);
          setMode("convert");
        }}
        title="แปลงไฟล์นี้ โดยใส่เข้าคิวแปลงเสียง"
        data-graphconvert
      >
        <Swap
          L={LuArrowLeftRight}
          c={
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M4 7h13l-3-3M20 17H7l3 3" />
            </svg>
          }
        />
        แปลงเสียง
      </button>
      {/* ดูบิตเรตของแทร็กเสียงที่ดูอยู่ ไปหน้าบิตเรตพร้อมไฟล์และแทร็กนี้ · ไฟล์เสียงล้วนก็กดได้ (พี่กันสั่ง 10 พ.ย. 2569 "เพิ่มดูบิตเรต จากดูกราฟเสียงได้" · "ทำไมเราดูบิตเรตของเสียงไม่ได้") */}
      {onBitrate && path && info && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onBitrate(path, `a${track}`)}
          title="ดูบิตเรตของแทร็กเสียงนี้ และสลับไปดูวิดีโอหรือแทร็กอื่นได้ในหน้าบิตเรต"
          data-graphbitrate
        >
          <IcBitrate size={16} />
          Bitrate
        </button>
      )}
    </div>
  );
  return { thumb, head };
}
export type H1 = B1 & ReturnType<typeof fileHead>;

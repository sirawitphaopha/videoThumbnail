/* หน้าต่างเครื่องมือของหน้าเสียงและซับ ตั้งค่าเสียง แก้บท ดูซับ หาดีเลย์ ครอปรูปปก
   แยกจาก AvDialogs.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import CodecPanel from "../../components/CodecPanel";
import CropDialog from "../../components/CropDialog";
import SubViewer from "../../components/SubViewer";
import { LoadPill } from "../../components/ui";
import { setAv } from "../../lib/avJob";
import ChapterDialog from "./ChapterDialog";
import DelayDialog from "./DelayDialog";
import { patch, setDelay } from "./trackOps";
import type { AvCtx } from "./avCtx";

export default function AvToolDialogs({ pg }: { pg: AvCtx }) {
  const {
    av,
    chapOpen,
    codecFor,
    codecSpeed,
    crop,
    delayFor,
    encs,
    loading,
    openCodec,
    openCover,
    refAudio,
    setChapOpen,
    setCodecFor,
    setCodecSpeed,
    setCrop,
    setDelayFor,
    setSlot,
    setSubFor,
    settings,
    subFor,
    tracks,
  } = pg;
  const movie = pg.movie!;
  return (
    <>
      {codecFor &&
        (() => {
          const ct = tracks.find((t) => t.key === codecFor);
          return ct ? (
            <CodecPanel
              track={ct}
              encoders={encs}
              speed={codecSpeed}
              onClose={() => {
                setCodecFor(null);
                setCodecSpeed(null);
              }}
              onApply={(convert, pair, convName, est) => {
                patch(ct.key, { convert, pair, convName, convEst: convert && est != null ? Math.round(est) : null });
                setCodecFor(null);
                setCodecSpeed(null);
              }}
            />
          ) : null;
        })()}
      {chapOpen && (
        <ChapterDialog
          open
          path={movie.path}
          duration={movie.duration ?? null}
          edited={av.chapters}
          onClose={() => setChapOpen(false)}
          onSave={(chapters) => setAv({ chapters })}
        />
      )}
      {subFor &&
        (() => {
          const st = tracks.find((t) => t.key === subFor);
          return st ? (
            <SubViewer
              track={st}
              movie={movie.path}
              refStream={refAudio ? (refAudio.ff ?? refAudio.tid) : null}
              refIdx={
                refAudio
                  ? tracks.filter(
                      (x) => x.inMovie && x.kind === "audio" && (x.ff ?? x.tid) < (refAudio.ff ?? refAudio.tid),
                    ).length
                  : null
              }
              onClose={() => setSubFor(null)}
            />
          ) : null;
        })()}
      {delayFor &&
        refAudio &&
        (() => {
          const dt = tracks.find((t) => t.key === delayFor);
          return dt ? (
            <DelayDialog
              movie={{ path: movie.path, duration: movie.duration ?? null }}
              refTrack={refAudio}
              track={dt}
              onClose={() => setDelayFor(null)}
              onApply={(d) => {
                setDelay(dt.key, d);
                setDelayFor(null);
              }}
              onSpeed={(pair, d) => {
                setDelay(dt.key, d);
                setDelayFor(null);
                setCodecSpeed(pair.join(">"));
                openCodec(dt.key);
              }}
            />
          ) : null;
        })()}
      {loading === "cover" && <LoadPill text="กำลังอ่านรูป…" />}
      {crop && (
        <CropDialog
          key={crop.slot + crop.info.path}
          info={crop.info}
          movie={movie.path}
          start={crop.start}
          target={crop.slot}
          defaultFormat={(settings?.posterFormat ?? "jpg") as "jpg" | "png"}
          defaultQuality={settings?.jpgQuality ?? 90}
          onCancel={() => setCrop(null)}
          onUse={(c) => {
            setSlot(crop.slot, { mode: "new", neu: { info: crop.info, choice: c } });
            setCrop(null);
          }}
          onPickImage={(f) => openCover(f, crop.slot)}
        />
      )}
    </>
  );
}

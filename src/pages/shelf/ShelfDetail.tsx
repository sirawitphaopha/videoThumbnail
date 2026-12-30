/* แผงรายละเอียดของเรื่องที่เลือก ต่อสายปุ่มกับหน้าชั้นวาง · แยกจาก ShelfPage.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import type { Movie } from "../../lib/api";
import { Detail } from "./Detail";
import { NO_JAV_FILTER } from "./JavFilterBar";
import type { ShelfProps, ShelfState } from "./useShelfPage";

export default function ShelfDetail({ p, sh, selected }: { p: ShelfProps; sh: ShelfState; selected: Movie }) {
  const {
    adult = false,
    onPage,
    onPoster,
    onMerge,
    onInfo,
    onCheck,
    onGraph,
    onBitrate,
    onAv,
    onWatch,
    onGrab,
    setSel,
  } = p;
  const { settings, scanning, javFilter, setJavFilter, setBatchMovies, setRenameMovies, reminder, play, reveal, mm } =
    sh;
  return (
    <Detail
      m={selected}
      adult={adult}
      // กดชื่อเดิมซ้ำเลิกกรอง (BUGS ข้อ 584.36 พี่กัน "กดอีกรอบมันต้องยอกลเลิกกรอง")
      onFilterActress={
        adult ? (name) => setJavFilter((f) => ({ ...f, actress: f.actress === name ? "" : name })) : undefined
      }
      onFilterStudio={
        adult ? (name) => setJavFilter((f) => ({ ...f, studio: f.studio === name ? "" : name })) : undefined
      }
      onFilterLabel={adult ? (name) => setJavFilter((f) => ({ ...f, label: f.label === name ? "" : name })) : undefined}
      onFilterSeries={
        adult ? (name) => setJavFilter((f) => ({ ...f, series: f.series === name ? "" : name })) : undefined
      }
      onFilterTag={adult ? (tag) => setJavFilter((f) => ({ ...f, tag: f.tag === tag ? "" : tag })) : undefined}
      javActive={adult ? javFilter : undefined}
      onOpenBatch={adult ? () => setBatchMovies({ list: [selected], picked: true }) : undefined}
      onOpenRename={adult ? () => setRenameMovies([selected]) : undefined}
      showFrames={settings?.showFrames ?? false}
      scanning={scanning}
      reminder={reminder}
      onPage={onPage}
      onCheck={onCheck}
      onGraph={onGraph}
      onBitrate={onBitrate}
      onAv={onAv}
      onPoster={onPoster}
      onMerge={onMerge}
      onInfo={() => onInfo(selected.id)}
      onClose={() => {
        setSel(null);
        if (adult) setJavFilter(NO_JAV_FILTER);
      }}
      renameAsk={mm.renameFor === selected.id}
      onRenameAsked={mm.renameDone}
      unlinkAsk={mm.unlinkFor === selected.id}
      onUnlinkAsked={mm.unlinkDone}
      onPlay={() => play(selected)}
      onWatch={(fs) => onWatch(selected.path, selected.id, fs)}
      onGrab={() => onGrab(selected.path, selected.id)}
      onReveal={() => reveal(selected)}
    />
  );
}

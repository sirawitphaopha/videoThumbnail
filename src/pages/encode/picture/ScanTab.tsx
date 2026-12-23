/* หมวดภาพสลับเส้น ผลที่หาให้ กับวิธีแก้ (BUGS ข้อ 1074 · รายงานข้อ 7.4.4 ถึง 7.4.6 8.2.1) */
import { IbSelVisible, IbTick, IbTools } from "../../../components/icons";
import { IcDouble, IcFound, IcInterlace } from "../../../components/icons/encode";
import { originOf } from "../../../lib/encode/presets";
import { scanFix } from "../../../lib/encode/filters";
import { fpsText, outFps } from "../../../lib/encode/fps";
import { tip } from "../../../lib/tips";
import Sec from "../Sec";
import { NoLook, Said } from "./CropTab";
import { FlagFld, PickFld } from "./Fld";
import { DEINTS, SCANS } from "./picMarks";
import type { Pic } from "./usePicture";

export default function ScanTab({ pic }: { pic: Pic }) {
  const { draft, setFilter, src } = pic,
    f = draft.filters,
    notDeint = f.scan !== "deint" && "ใช้กับวิธีแก้สลับเส้นเท่านั้น";
  return (
    <>
      <Sec icon={<IcFound size={15} />} title="ที่โปรแกรมหาให้" tip={tip("encode.pic.found")}>
        <FoundScan pic={pic} />
      </Sec>
      <Sec icon={<IcInterlace size={15} />} title="แก้ภาพสลับเส้น" tip={tip("encode.pic.scan")}>
        <PickFld
          f="scan"
          icon={<IcInterlace size={14} />}
          label="วิธี"
          value={f.scan}
          options={SCANS}
          onChange={(scan) => setFilter({ scan })}
        />
        {f.scan && src && (
          <p className="enc-note">
            เฟรมเรต {fpsText(src.video.fps)} → {fpsText(outFps({ ...f, fps: { mode: "", value: "" } }, src.video))}
          </p>
        )}
        <PickFld
          f="deint"
          icon={<IbTools size={14} />}
          label="ตัวกรอง"
          tip={tip("encode.pic.deint")}
          off={notDeint}
          value={f.deint}
          options={DEINTS}
          onChange={(deint) => setFilter({ deint })}
        />
        <FlagFld
          f="double"
          icon={<IcDouble size={14} />}
          label="เฟรมเรตสองเท่า"
          tip={tip("encode.pic.double")}
          off={notDeint}
          on={f.double}
          onChange={(double) => setFilter({ double })}
        />
        <FlagFld
          f="onlyMarked"
          icon={<IbSelVisible size={14} />}
          label="เฉพาะเฟรมที่เป็น"
          tip={tip("encode.pic.marked")}
          off={notDeint}
          on={f.onlyMarked}
          onChange={(onlyMarked) => setFilter({ onlyMarked })}
        />
      </Sec>
    </>
  );
}

function FoundScan({ pic }: { pic: Pic }) {
  const { found, pg, draft, setFilter } = pic,
    fix = scanFix(found.look, originOf(pg.target.chosen, pg.mine)?.group === "Anime");
  if (!found.look) return <NoLook pic={pic} />;
  const { scan } = found.look;
  if (!fix) return <Said kind={scan.kind === "unknown" ? "warn" : "done"} text={scan.text} />;
  const used = draft.filters.scan === fix.scan && draft.filters.onlyMarked === fix.onlyMarked;
  return (
    <div className="pic-found">
      <span>
        <b>{scan.text}</b>
        <small>เจอเส้นสลับ {Math.round(scan.share * 100)}% ของเฟรมที่ดู</small>
      </span>
      <button
        type="button"
        className={"btn btn-sm " + (used ? "btn-ghost" : "btn-main")}
        aria-disabled={used || undefined}
        title={used ? "ใช้ค่านี้อยู่แล้ว" : undefined}
        onClick={() => {
          if (!used) setFilter({ scan: fix.scan, onlyMarked: fix.onlyMarked });
        }}
        data-pic-use="scan"
      >
        <IbTick size={14} />
        {used ? "ใช้อยู่" : fix.label}
      </button>
    </div>
  );
}

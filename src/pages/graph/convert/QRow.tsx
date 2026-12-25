/* แถวของคิวแปลงเสียง (แยกจาก ConvertPane.tsx BUGS ข้อ 1194) */
import { Check as LuCheck, Music as LuMusic, X as LuX } from "lucide-react";
import type { Tip } from "../../../lib/codecAdv";
import { tip } from "../../../lib/tips";
import { IbPlay, IcGraph, IcMix, IcRefresh, IcSettings, Swap } from "../../../components/icons";
import { CardIcon, Phr, Skel } from "../../../components/ui";
import { type QItem, removeItem, retry, setItemSpec, setPicked, startQueue } from "../../../lib/convertJob";
import { baseName, detailOf, etaTxt, specLabel } from "./convText";
import { fmtSize } from "../../../lib/format";
import type { ConvPg } from "./useConvPane";
import Dropdown from "../../../components/Dropdown";
import InfoTip from "../../../components/InfoTip";

/** ติ๊กเขียวหลังแปลงแบบไม่เสียคุณภาพ (BUGS ข้อ 121) */
const SAME_TIP: Tip = tip("ConvertPane.SAME_TIP");
const NOTE = (
  <Swap
    L={LuMusic}
    c={
      <svg
        width="18"
        height="18"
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
);
/** ช่องติ๊ก · some คือติ๊กบางแถว (หัวตาราง) */
export function Tick({
  on,
  some,
  off,
  label,
  onChange,
  data,
}: {
  on: boolean;
  some?: boolean;
  off?: boolean;
  label: string;
  onChange: (v: boolean) => void;
  data: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      className={"cqtick" + (on ? " on" : "") + (some ? " some" : "")}
      aria-checked={some ? "mixed" : on}
      aria-label={label}
      aria-disabled={off || undefined}
      title={off ? "ติ๊กได้เฉพาะไฟล์ที่รอแปลง" : label}
      onClick={() => {
        if (!off) onChange(!on);
      }}
      {...{ [data]: "" }}
    >
      {on && !some && (
        <Swap
          L={LuCheck}
          c={
            <svg
              width="11"
              height="11"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12.5l4.5 4.5L19 7" />
            </svg>
          }
        />
      )}
      {some && <i aria-hidden="true" />}
    </button>
  );
}
const X = (
  <Swap
    L={LuX}
    c={
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    }
  />
);

export function Cover({ thumb, size = 40 }: { thumb: string | null | undefined; size?: number }) {
  if (thumb === undefined) return <Skel w={size} h={size} r={6} />;
  if (thumb)
    return <img className="cqcov" src={thumb} alt="" style={{ width: size, height: size }} draggable={false} />;
  return (
    <span className="cqcov none" style={{ width: size, height: size }} aria-hidden="true">
      {NOTE}
    </span>
  );
}

function Status({ it }: { it: QItem }) {
  if (it.state === "work") {
    const pct = Math.round(it.progress?.percent ?? 0);
    return (
      <div data-qwork>
        <div className="bar">
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="small" style={{ marginTop: 3 }}>
          {`${pct}%`}
          {it.progress?.eta != null ? ` ${etaTxt(it.progress.eta)}` : it.progress?.phase ? ` ${it.progress.phase}` : ""}
        </div>
      </div>
    );
  }
  if (it.state === "done" && it.result) {
    const r = it.result,
      d = r.srcSize ? Math.round((1 - r.size / r.srcSize) * 100) : 0;
    return (
      <div data-qdone>
        <span className="tpill ok">เสร็จ {fmtSize(r.size)}</span>
        {/* ชื่อไฟล์ยาวตัดเฉพาะชื่อ · เล็กลงหรือใหญ่ขึ้นกี่เปอร์เซ็นต์ต้องเห็นครบ (8 พ.ย. 2569 เดิมตัดทั้งบรรทัดเหลือ "ใหญ่ขึ...") */}
        <div
          className="small"
          style={{ marginTop: 3, display: "flex", minWidth: 0, whiteSpace: "nowrap" }}
          title={r.out}
        >
          <span data-elip style={{ overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
            {baseName(r.out)}
          </span>
          <span style={{ flex: "none" }}>&nbsp;{d >= 0 ? `เล็กลง ${d}%` : `ใหญ่ขึ้น ${-d}%`}</span>
        </div>
      </div>
    );
  }
  if (it.state === "fail")
    return (
      <div data-qfail>
        <span className="tpill off">{it.bad ? "อ่านไฟล์ไม่ได้" : "ไม่สำเร็จ"}</span>
        {it.bad ? (
          <div className="small" style={{ marginTop: 3 }}>
            ไม่มีแทร็กเสียง หรือไฟล์เสีย
          </div>
        ) : (
          <div className="small" style={{ marginTop: 3 }}>
            เหตุอยู่ใต้แถว
          </div>
        )}
      </div>
    );
  if (it.state === "stop")
    return (
      <div data-qstopped>
        <span className="tpill warn">หยุดแล้ว</span>
        <div className="small" style={{ marginTop: 3 }}>
          ไฟล์ที่ทำค้างถูกลบ
        </div>
      </div>
    );
  return (
    <span className="small" data-qwait>
      {it.file ? "รอคิว" : "กำลังอ่านไฟล์"}
    </span>
  );
}

/** ช่องเลือกปลายทางของแถว */
function QRowTo({ pg, it, locked }: { pg: ConvPg; it: QItem; locked: boolean }) {
  const { presetOf, presets, specOf, openPanel } = pg;
  return (
    <>
      {locked ? (
        <span className="dd locked" style={{ flex: 1 }}>
          <span style={{ whiteSpace: "nowrap", minWidth: 0 }}>{specLabel(it.spec)}</span>
        </span>
      ) : (
        <span style={{ display: "flex", gap: 4, minWidth: 0 }}>
          <Dropdown
            stretch
            search
            portal
            hint="พิมพ์ค้น เช่น alac 5.1 320"
            label={"ปลายทาง " + baseName(it.path)}
            value={presetOf(it.spec)}
            options={presets}
            display={(o) => o?.label ?? specLabel(it.spec)}
            onChange={(v) => {
              const sp = specOf(v);
              if (sp) setItemSpec(it.id, sp);
            }}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: 34, padding: 0, flex: "none" }}
            title="ตั้งละเอียดในแผงตั้งค่าเสียง"
            aria-label="ตั้งละเอียดในแผงตั้งค่าเสียง"
            onClick={() => openPanel(it.id)}
            data-qto
          >
            <IcSettings size={15} />
          </button>
        </span>
      )}
    </>
  );
}

/** ปุ่มท้ายแถว เล่น แปลง เทียบ ลองใหม่ เอาออก */
function QRowBtns({ pg, it }: { pg: ConvPg; it: QItem }) {
  const { playFile, q } = pg;
  return (
    <div className="cqbtns">
      {!it.bad && (
        <button
          type="button"
          className="ib"
          onClick={() => playFile(it.state === "done" && it.result ? it.result.out : it.path)}
          aria-label={`เปิดเล่น ${baseName(it.state === "done" && it.result ? it.result.out : it.path)}`}
          title={
            it.state === "done" && it.result
              ? `เปิดเล่นไฟล์ที่แปลงแล้ว ${baseName(it.result.out)}`
              : `เปิดเล่นไฟล์เดิม ${baseName(it.path)}`
          }
          data-qplay
        >
          <IbPlay size={15} />
        </button>
      )}
      {it.state === "wait" && !it.bad && (
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          aria-disabled={q.runIds.includes(it.id) || undefined}
          title={
            q.runIds.includes(it.id) ? "ไฟล์นี้อยู่ในรอบที่กำลังแปลงแล้ว" : q.running ? "ต่อท้ายรอบที่กำลังแปลง" : "แปลงเฉพาะไฟล์นี้"
          }
          onClick={() => {
            if (!q.runIds.includes(it.id)) startQueue([it.id]);
          }}
          data-qone
        >
          <IcMix size={15} />
          แปลง
        </button>
      )}
      {it.state === "done" && it.result && (
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() =>
            pg.onCompare(it.path, it.result!.out, `แปลงเป็น ${specLabel(it.spec)}\nด้วย ${it.result!.tool}`, it.track)
          }
          data-qcmp
        >
          <IcGraph size={15} />
          เทียบความถี่
        </button>
      )}
      {(it.state === "fail" || it.state === "stop") && !it.bad && !q.running && (
        <button type="button" className="btn btn-ghost btn-xs" onClick={() => retry(it.id)} data-qretry>
          <IcRefresh size={15} />
          ลองใหม่
        </button>
      )}
      <button
        type="button"
        className="ib bad"
        onClick={() => it.state !== "work" && removeItem(it.id)}
        aria-disabled={it.state === "work" || undefined}
        aria-label={`เอา ${baseName(it.path)} ออกจากคิว`}
        title={it.state === "work" ? "กำลังแปลง กดหยุดทั้งคิวก่อน" : "เอาออกจากคิว ไฟล์ในเครื่องไม่ถูกแตะ"}
        data-qremove
      >
        {X}
      </button>
    </div>
  );
}

/** ผลของแถวที่แปลงเสร็จ */
function QRowDone({ it }: { it: QItem }) {
  return (
    <>
      {it.state === "done" && it.result && (
        <div className="cqmore" data-qresult>
          <Phr>{`${it.result.tags ? `ข้อมูลเพลง ${it.result.tags} ช่องติดไปด้วย${it.result.cover ? "พร้อมรูปปก" : " แต่ไม่มีรูปปก"}` : it.result.cover ? "ไม่มีข้อมูลเพลง แต่รูปปกติดไปด้วย" : "ไม่มีข้อมูลเพลงและไม่มีรูปปก"}  แปลงด้วย ${it.result.tool} ใช้เวลา ${it.result.secs < 60 ? `${it.result.secs.toFixed(1)} วินาที` : `${Math.round(it.result.secs / 60)} นาที`}`}</Phr>
          {it.result.notes.map((x) => (
            <div key={x} className="warnline">
              <CardIcon kind="warn" />
              <Phr>{x}</Phr>
            </div>
          ))}
          {/* เสียงเหมือนต้นฉบับทุกบิตไหม เทียบ MD5 ของเสียงล้วนสองไฟล์ (BUGS ข้อ 121) · ไม่ตรงเป็นสีแดงค้างไว้ · ไม่ได้เทียบบอกเหตุผล */}
          {it.result.same === true && (
            <div className="okline" title={it.result.sameNote} data-qsame="yes">
              <CardIcon kind="ok" />
              <Phr>เสียงเหมือนต้นฉบับทุกบิต</Phr>
              <InfoTip title="เสียงเหมือนต้นฉบับทุกบิต" tip={SAME_TIP} />
            </div>
          )}
          {it.result.same === false && (
            <div className="warnline badline" role="alert" title={it.result.sameNote} data-qsame="no">
              <CardIcon kind="bad" />
              <Phr>เสียงไฟล์ใหม่ไม่ตรงกับต้นฉบับ ควรแปลงใหม่หรือเก็บไฟล์เดิมไว้</Phr>
            </div>
          )}
          {it.result.same == null && it.result.sameNote && (
            <div className="small" data-qsame="skip">
              <Phr>{it.result.sameNote}</Phr>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** หนึ่งแถวของคิวแปลง */
export function QRow({ pg, it }: { pg: ConvPg; it: QItem }) {
  const { qm } = pg;
  const locked = it.state === "work" || it.state === "done" || !!it.bad;
  return (
    <div
      key={it.id}
      className={"cqrow " + it.state}
      data-qrow={baseName(it.path)}
      data-qstate={it.state}
      onContextMenu={(e) => qm.open(e, it)}
    >
      <Tick
        on={it.state === "wait" && !it.bad && it.picked}
        off={it.state !== "wait" || !!it.bad}
        label={`เลือก ${baseName(it.path)}`}
        onChange={(v) => setPicked(it.id, v)}
        data="data-qtick"
      />
      <Cover thumb={it.bad ? null : it.thumb} />
      <div style={{ minWidth: 0 }}>
        <button
          type="button"
          className="nm linklike"
          onClick={() => pg.onTags(it.path)}
          title={`${it.path}\nกดเพื่อดูข้อมูลเพลงกับรูปปก`}
          data-qname
        >
          {baseName(it.path)}
        </button>
        <div className="dt">{it.file ? detailOf(it.file) : it.bad ? it.bad : <Skel w={180} h={12} />}</div>
      </div>
      <span style={{ color: "var(--txt3)" }} aria-hidden="true">
        →
      </span>
      <QRowTo pg={pg} it={it} locked={locked} />
      <Status it={it} />
      <QRowBtns pg={pg} it={it} />
      <QRowDone it={it} />
      {it.state === "fail" && it.problem && (
        <div className="cqmore bad" data-qproblem>
          <b>{it.problem.title}</b> <Phr>{it.problem.detail.join(" ")}</Phr>
        </div>
      )}
    </div>
  );
}

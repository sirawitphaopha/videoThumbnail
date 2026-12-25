/* หัวหน้า ชิปไฟล์ และแถบแท็บ ของหน้าเทียบ (แยกจาก useCmpView.tsx BUGS ข้อ 1194) */
import { ChevronLeft as LuChevronLeft, Music as LuMusic, X as LuX } from "lucide-react";
import type { K3 } from "./useCmpTools";
import { FILE_C, FILE_INK, MAX_FILES, TH_FILE } from "../compareParts";
import { IcClose, IcExpand, IcPlus, Swap } from "../../../components/icons";
import { LABELS, Who } from "../cmpLabels";
import { fmtSize } from "../../../lib/format";
import { CMP_VIEWS, tfmt, VIEW_ICON } from "../common";
import { graphApi } from "../../../lib/api";

/** ชิปของแต่ละไฟล์ */
export function cmpChip(pg: K3) {
  const { files, S, nameOf, onSingle, note, T, n, onFiles } = pg;

  const chip = (i: number) => {
    const p = files[i],
      s = S[i],
      nm = nameOf(p),
      k = "abcd"[i];
    return (
      <div
        key={p}
        className="fchip cmpchip"
        role="button"
        tabIndex={0}
        title="ดูกราฟเดี่ยวของไฟล์นี้"
        onClick={() => onSingle(p)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onSingle(p);
          }
        }}
        style={{ boxShadow: `inset 4px 0 0 ${FILE_C[i]}` }}
        data-cmpfile={k}
      >
        <div
          className="fnote"
          style={{ background: TH_FILE[i].lane, color: FILE_INK[i], border: `1px solid ${TH_FILE[i].peak}` }}
        >
          <Swap
            L={LuMusic}
            c={
              <svg
                width="20"
                height="20"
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
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="nm">
            <span className="nmtx">{nm.replace(/\.[^.]+$/, "")}</span>
            {/\.[^.]+$/.test(nm) && (
              <span className="extcard" style={{ background: FILE_INK[i] }} data-cmpext={k}>
                {nm.match(/\.([^.]+)$/)?.[1].toUpperCase()}
              </span>
            )}
            <Who i={i} />
          </div>
          <div className="meta">
            {s.info
              ? `${s.info.audioOnly ? "ไฟล์เสียง" : "ไฟล์หนัง"} ${fmtSize(s.info.size)} ยาว ${tfmt(s.info.duration)}${i === 1 && note ? " แปลงเมื่อสักครู่" : ""}${s.info.tracks.length > 1 && T[i] ? ` เสียง ${T[i]!.index + 1}${T[i]!.lang ? " " + T[i]!.lang : ""}` : ""}`
              : s.err
                ? "อ่านไม่ได้"
                : "กำลังอ่านข้อมูลไฟล์"}
          </div>
        </div>
        {n > 2 && (
          <button
            type="button"
            className="rmx"
            aria-label={`เอา ${nm} ออกจากการเทียบ`}
            title="เอาออกจากการเทียบ ไฟล์ในเครื่องไม่ถูกแตะ"
            onClick={(e) => {
              e.stopPropagation();
              onFiles(
                files.filter((x) => x !== p),
                true,
              );
            }}
            data-cmpremove={k}
          >
            <Swap
              L={LuX}
              c={
                <svg
                  width="12"
                  height="12"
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
          </button>
        )}
      </div>
    );
  };
  return { chip };
}
export type K3b = K3 & ReturnType<typeof cmpChip>;

/** หัวหน้ากับแถบแท็บ */
export function cmpHead(pg: K3b) {
  const { ready, onBack, free, files, chip, n, addFile, onClose, tab, switchTab, common, allTxt, wide, setWide } = pg;
  const head = (
    <div className="agtop">
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => {
          if (!ready) void graphApi.cancel();
          onBack();
        }}
        data-cmpback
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
              aria-hidden="true"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          }
        />
        {free ? "กลับกราฟ" : "คิวแปลง"}
      </button>
      {files.map((_, i) => chip(i))}
      {n < MAX_FILES && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={addFile}
          title={`เพิ่มไฟล์มาเทียบ ได้สูงสุด ${MAX_FILES} ไฟล์`}
          data-cmpadd
        >
          <IcPlus />
          เพิ่มไฟล์
        </button>
      )}
      {!free && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onClose}
          title="เปิดต้นฉบับในหน้ากราฟเสียงแบบไฟล์เดียว"
          data-cmpclose
        >
          <IcClose size={15} />
          ปิดการเทียบ
        </button>
      )}
    </div>
  );
  const fileLg = (
    <>
      {files.map((p, i) => (
        <span key={p}>
          <span className="ln" style={{ background: FILE_C[i] }} />
          {LABELS[i]}
        </span>
      ))}
    </>
  );
  const ctl = (
    <div className="agctl">
      <div className="seg agviews">
        {CMP_VIEWS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={tab === k ? "on" : ""}
            onClick={() => switchTab(k)}
            data-cmptab={k}
            disabled={k === "cmp" && !common.length}
            title={k === "cmp" && !common.length ? `${allTxt}ไม่มีช่องเสียงที่ตรงกัน` : undefined}
          >
            {VIEW_ICON[k]}
            {l}
          </button>
        ))}
      </div>
      <div className="lg" style={{ marginLeft: "auto" }}>
        {fileLg}
      </div>
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (wide ? " pressed" : "")}
        style={{ width: 32, padding: 0, flex: "none" }}
        aria-pressed={wide}
        title={wide ? "แสดงแผงลำโพง" : "ขยายเต็มจอ"}
        aria-label={wide ? "แสดงแผงลำโพง" : "ขยายเต็มจอ"}
        onClick={() => setWide(!wide)}
        data-graphwide
      >
        <IcExpand size={14} />
      </button>
    </div>
  );
  return { head, ctl };
}
export type K4 = K3b & ReturnType<typeof cmpHead>;

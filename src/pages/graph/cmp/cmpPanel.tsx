/* แผงซ้ายของหน้าเทียบ (แยกจาก useCmpView.tsx BUGS ข้อ 1194) */
import type { K4 } from "./cmpHead";
import type { DiffResult } from "../../../lib/graphDiff";
import { CONV, LABELS } from "../cmpLabels";
import { CardIcon, chText, Phr } from "../../../components/ui";
import { FILE_INK, Fragment3, FragmentInfo, khz, TH_A } from "../compareParts";
import type { GInfo, GTrack } from "../../../lib/api";
import { fmtSize } from "../../../lib/format";
import { tfmt } from "../common";
import { Speakers } from "../lanes/Speakers";

/** การ์ดผลต่างเป็นเปอร์เซ็นต์ */
function DiffCard({
  pg,
  diffRows,
  others0,
  sizeTxt,
}: {
  pg: K4;
  diffRows: [string, string, (d: DiffResult) => number, string[]][];
  others0: number[];
  sizeTxt: (i: number, long: boolean) => string;
}) {
  const { diffs, n, tab } = pg;
  return (
    <>
      {diffs && (
        <div className="card gdiff" data-cmpdiff>
          {n === 2 ? (
            <>
              <h3>
                <span>ต่างกันกี่ %</span>
                <b data-cmpdiffall title="ค่าเฉลี่ยของทุกกราฟ">
                  {diffs[0].overall.toFixed(1)}%
                </b>
              </h3>
              {diffRows.map(([k, l, get, on]) => {
                const v = get(diffs[0]);
                return (
                  <div key={k} className={"row" + (on.includes(tab) ? " on" : "")} data-cmpdiffrow={k}>
                    <span>{l}</span>
                    <i>
                      <u style={{ width: Math.max(0, Math.min(100, v)) + "%" }} />
                    </i>
                    <em>{v.toFixed(1)}%</em>
                  </div>
                );
              })}
              <div
                className="sizerow"
                data-cmpdiffsize
                title={`ขนาด${LABELS[1]}เทียบกับ${LABELS[0]} ไม่นับรวมในเปอร์เซ็นต์ด้านบน`}
              >
                <span>ขนาดไฟล์</span>
                <em>
                  <Phr>{sizeTxt(1, true)}</Phr>
                </em>
              </div>
            </>
          ) : (
            <>
              <h3>
                <span>ต่างจาก{LABELS[0]}กี่ %</span>
              </h3>
              <div className="gdiffgrid" style={{ gridTemplateColumns: `minmax(0, 1fr) repeat(${n - 1}, auto)` }}>
                <span />
                {diffs.map((_, k) => (
                  <span key={k} className="h" style={{ color: FILE_INK[k + 1] }}>
                    {LABELS[k + 1]}
                  </span>
                ))}
                <span className="all">รวม</span>
                {diffs.map((d, k) => (
                  <b key={k} data-cmpdiffall={k}>
                    {d.overall.toFixed(1)}%
                  </b>
                ))}
                {diffRows.map(([k, l, get, on]) => {
                  const cls = on.includes(tab) ? "on" : "";
                  return <Fragment3 key={k} cls={cls} k={k} l={l} vals={diffs.map((d) => get(d).toFixed(1) + "%")} />;
                })}
                <Fragment3 cls="" k="size" l="ขนาดไฟล์" vals={others0.map((i) => sizeTxt(i, false))} />
              </div>
            </>
          )}
          <div
            className="gdiffnote"
            title={`ผลต่าง 60 dB คิดเป็น 100% และ 0% ไม่ได้แปลว่าเหมือนทุกบิต เพราะคิดจากข้อมูลภาพรวม${diffs.some((d) => d.lenDiff) ? " ไฟล์ยาวไม่เท่ากัน จึงเทียบเท่าช่วงที่มีทั้งคู่" : ""}`}
          >
            <Phr>{"ผลต่าง 60 dB คิดเป็น 100%\nและ 0% ไม่ได้แปลว่าเหมือนทุกบิต"}</Phr>
          </div>
        </div>
      )}
    </>
  );
}

/** แผงซ้าย ลำโพง ผลต่าง และข้อมูลเสียง */
export function cmpPanel(pg: K4) {
  const { S, T, files, union, NM, hidden, toggleCh, n, allTxt, note, lenDiff, lens } = pg;
  const infoRow = (t: GTrack | undefined, info: GInfo | null) =>
    t && info
      ? [
          t.codec,
          chText(t.layout),
          `${khz(t.rate)} kHz`,
          t.bits ? `${t.bits}-bit` : "—",
          t.bitrate ? `${Math.round(t.bitrate / 1000).toLocaleString("en-US")} kb/s` : "—",
          fmtSize(info.size),
          tfmt(info.duration),
        ]
      : null;
  const infos = S.map((s, i) => infoRow(T[i], s.info));
  const diffRows: [string, string, (d: DiffResult) => number, string[]][] = [
    ["wave", "รูปคลื่น", (d) => d.wave, ["wave"]],
    ["spec", "ความถี่", (d) => d.spec, ["spec", "spek"]],
    ["loud", "ความดัง", (d) => d.loud, ["loud"]],
    ["cmp", "ซ้อนเทียบ", (d) => d.cmp, ["cmp"]],
    ["psd", "ความถี่เฉลี่ย", (d) => d.psd, ["psd"]],
  ];
  const others0 = files.map((_, i) => i).slice(1);
  const sizeTxt = (i: number, long: boolean) => {
    const a = S[0].info?.size ?? 0,
      b = S[i].info?.size ?? 0;
    if (!a || !b) return "—";
    if (a === b) return "เท่ากัน";
    const pct = (Math.abs(b - a) / a) * 100,
      p = pct < 0.1 ? "ไม่ถึง 0.1%" : pct.toFixed(1) + "%";
    return long ? `${b < a ? "เล็กกว่า" : "ใหญ่กว่า"} ${p} หรือ ${fmtSize(Math.abs(b - a))}` : (b < a ? "−" : "+") + p;
  };
  const panel = (
    <div className="apanel">
      <div className="card">
        <h3>
          <span>ช่องเสียง {chText(T[0]?.layout)}</span>
          <span className="small" style={{ color: "var(--txt3)" }}>
            {union.length} ช่อง
          </span>
        </h3>
        {NM[0].length > 0 && (
          <Speakers names={union} th={TH_A} levels={union.map(() => 0.3)} hidden={hidden} onToggle={toggleCh} />
        )}
        <div className="small" style={{ textAlign: "center", marginTop: 4 }}>
          {union.length > 1 ? (
            <Phr>{`กดลำโพงเพื่อปิดหรือเปิดช่องนั้นของ${n === 2 ? "ทั้งสองไฟล์" : allTxt}พร้อมกัน`}</Phr>
          ) : (
            "ไฟล์นี้มีเสียงช่องเดียว"
          )}
        </div>
        {T.every(Boolean) && NM.some((x) => x.join() !== NM[0].join()) && (
          <div className="small" style={{ marginTop: 4 }}>
            ช่องเสียงไม่เท่ากัน {T.map((t, i) => `${LABELS[i]} ${t!.layout}`).join(" ")}
          </div>
        )}
      </div>
      <DiffCard pg={pg} diffRows={diffRows} others0={others0} sizeTxt={sizeTxt} />
      <div className="card">
        <h3>ข้อมูลเสียง</h3>
        <div className="ginfo" style={{ gridTemplateColumns: `auto repeat(${n}, auto)` }} data-cmpinfo>
          <span />
          {files.map((p, i) => (
            <span key={p} className="h" style={{ color: FILE_INK[i] }}>
              {LABELS[i]}
            </span>
          ))}
          {["รหัสเสียง", "ช่องเสียง", "อัตราสุ่ม", "ความละเอียด", "บิตเรต", "ขนาด", "ความยาว"].map((k, r) => (
            <FragmentInfo key={k} k={k} vals={infos.map((x) => x?.[r] ?? "…")} />
          ))}
        </div>
        {note && (
          <div className="small" style={{ marginTop: 8 }}>
            <Phr>{note}</Phr>
          </div>
        )}
      </div>
      {lenDiff && (
        <div className="stat warn" data-cmplen>
          <CardIcon kind="warn" />
          <div>
            <b>{`${allTxt}ยาวไม่เท่ากัน ${lens.map(tfmt).join(" กับ ")}`}</b>
            <Phr>
              {CONV
                ? "น่าจะตั้งความเร็วเสียงตอนแปลง จึงเทียบรูปคลื่น ความดัง และซ้อนเทียบตามเวลาตรง ๆ ไม่ได้ ให้ดูความถี่เฉลี่ยกับกราฟความถี่แทน"
                : "กราฟเรียงจากต้นไฟล์ตามเวลา ไฟล์ที่สั้นกว่าจึงจบก่อน"}
            </Phr>
          </div>
        </div>
      )}
    </div>
  );
  return { panel };
}

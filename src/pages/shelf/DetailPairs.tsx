/* แผงรายละเอียด การ์ดเสียงกับซับที่จับคู่ไว้กับหนัง · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import { useEffect, useState } from "react";
import { AudioLines as LuAudioLines, Captions as LuCaptions } from "lucide-react";
import { IbPlay, IbTrash, IcLink, IcSearch, Swap } from "../../components/icons";
import { CardIcon, Phr, Skel } from "../../components/ui";
import { pairApi, pickAddFiles, type Movie, type Pair, type PairPlay } from "../../lib/api";
import { langName } from "../../lib/langs";
import { usePageActive } from "../../lib/pageActive";

type PlayRes = { ok?: PairPlay; err?: string } | null;

/** ชื่อของไฟล์ที่จับคู่ ภาษา ชื่อแทร็ก ดีเลย์ */
const label = (x: Pair) =>
  [
    x.kind === "audio" ? `เสียง${x.lang ? " " + langName(x.lang) : ""}` : `ซับ${x.lang ? langName(x.lang) : ""}`,
    x.name,
    x.delay ? `ดีเลย์ ${x.delay > 0 ? "+" : "−"}${Math.abs(x.delay).toLocaleString("en-US")} ms` : "",
  ]
    .filter(Boolean)
    .join(", ");

function KindIcon({ kind }: { kind: Pair["kind"] }) {
  return (
    <span className={"kind " + (kind === "audio" ? "a" : "s")} aria-hidden="true">
      {kind === "audio" ? (
        <Swap
          L={LuAudioLines}
          c={
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4" />
            </svg>
          }
        />
      ) : (
        <Swap
          L={LuCaptions}
          c={
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="M7 14h4M13 14h4M7 10h10" />
            </svg>
          }
        />
      )}
    </span>
  );
}

/** ผลของปุ่มเปิดเล่น ส่งไฟล์ให้โปรแกรมไหนกี่ไฟล์ หรือเปิดไม่ได้เพราะอะไร */
function PlayResult({ res }: { res: PlayRes }) {
  return (
    <>
      {res?.ok && (
        <div className="small" data-pair-res data-cmd={res.ok.cmd}>
          <Phr>
            {res.ok.opened
              ? `เปิดด้วย ${res.ok.player || "โปรแกรมหลักของ Windows"} และส่งไฟล์ที่จับคู่ ${res.ok.sent} ไฟล์`
              : `รุ่นทดสอบไม่เปิดโปรแกรมเล่น ถ้าเปิดจริงจะส่งไฟล์ที่จับคู่ ${res.ok.sent} ไฟล์ให้ ${res.ok.player || "โปรแกรมหลักของ Windows"}`}
          </Phr>
        </div>
      )}
      {/* ไฟล์ที่หาไม่เจอการ์ดบอกอยู่แล้วข้างบน ไม่บอกซ้ำ */}
      {res?.ok?.notes
        .filter((n) => !n.includes("ที่จับคู่ไม่เจอ"))
        .map((n, i) => (
          <div key={i} className="stat warn" data-pair-note>
            <CardIcon kind="warn" />
            <div>
              <Phr>{n}</Phr>
            </div>
          </div>
        ))}
      {res?.err && (
        <div className="stat bad">
          <CardIcon kind="bad" />
          <div>
            <b>เปิดเล่นไม่ได้</b>
            <Phr>{res.err}</Phr>
          </div>
        </div>
      )}
    </>
  );
}

/** เสียงกับซับที่จับคู่ไว้ ไม่รวม (มอคอัปหัวข้อ 5) · บอกว่าเจอไฟล์ไหม · เปิดเล่นพร้อมไฟล์ที่จับคู่ · ไฟล์หาไม่เจอ หาไฟล์ใหม่หรือเอาออกจากคู่ */
export function PairCard({ m, onEdit }: { m: Movie; onEdit: () => void }) {
  const pairs = m.pairs ?? [];
  const [res, setRes] = useState<PlayRes>(null);
  const key = pairs.map((x) => x.path).join("|");
  /** ผลเช็กคู่กับชุดไฟล์ที่เช็ก ชุดเปลี่ยนแล้วผลเก่าไม่ใช้ */
  const [checked, setChecked] = useState<{ key: string; list: boolean[] } | null>(null);
  const found = checked?.key === key ? checked.list : null;
  // เช็กใหม่ทุกครั้งที่กลับมาหน้าชั้นวาง และตอนกลับมาที่หน้าต่างโปรแกรม · ชุด 2 เก็บหน้าไว้ไม่ถอดทิ้ง ผลเช็กเลยค้างค่าเก่า
  // ย้ายไฟล์ที่จับคู่ออกแล้วการ์ดยังบอกเจอไฟล์ (เจอตอนรัน check-av 11 พ.ย. 2569) · ผลเดิมแสดงไว้ระหว่างเช็ก ไม่ขึ้นโครงจางซ้ำ
  const active = usePageActive();
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => {
    const f = () => setFocusTick((n) => n + 1);
    window.addEventListener("focus", f);
    return () => window.removeEventListener("focus", f);
  }, []);
  useEffect(() => {
    if (!active) return;
    let live = true;
    pairApi.check(pairs.map((x) => x.path)).then(
      (f) => {
        if (live) setChecked({ key, list: f });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [key, active, focusTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (next: Pair[]) => pairApi.set(m.path, next).catch((e) => setRes({ err: String(e) }));
  const relink = async (i: number) => {
    const [path] = await pickAddFiles();
    if (path) save(pairs.map((x, j) => (j === i ? { ...x, path } : x)));
  };
  const missing = found ? found.filter((f) => !f).length : 0;
  return (
    <div className="paircard" data-pairs>
      <b>จับคู่ไว้ {pairs.length} ไฟล์</b>
      {pairs.map((x, i) => (
        <div key={i} className="pair" data-pair={i}>
          <KindIcon kind={x.kind} />
          <div style={{ minWidth: 0 }}>
            <div>{label(x)}</div>
            <div className="p">{x.path}</div>
            {found && !found[i] && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => relink(i)}>
                  <IcSearch size={15} />
                  หาไฟล์ใหม่
                </button>
                <button
                  type="button"
                  className="btn btn-bad btn-sm"
                  onClick={() => save(pairs.filter((_, j) => j !== i))}
                  data-pair-drop
                >
                  <IbTrash size={15} />
                  เอาออกจากคู่
                </button>
              </div>
            )}
          </div>
          {found ? (
            <span className={"tpill " + (found[i] ? "ok" : "warn")}>{found[i] ? "เจอไฟล์" : "หาไม่เจอ"}</span>
          ) : (
            <Skel w={56} h={18} r={9} />
          )}
        </div>
      ))}
      {missing > 0 && (
        <div className="stat warn" data-pair-missing>
          <CardIcon kind="warn" />
          <div>
            <b>{`หาไฟล์ที่จับคู่ไม่เจอ ${missing} ไฟล์`}</b>
            <Phr>ไดรฟ์อาจถอดออกอยู่หรือไฟล์ถูกย้าย แต่ยังเปิดเล่นพร้อมไฟล์ที่เหลือได้</Phr>
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button
          type="button"
          className={"btn btn-sm " + (m.missing ? "btn-wait" : "btn-main")}
          aria-disabled={m.missing || undefined}
          title={m.missing ? "หาไฟล์หนังไม่เจอ" : undefined}
          onClick={() => {
            if (m.missing) return;
            setRes(null);
            pairApi.play(m.path, (window as unknown as { __pairDry?: boolean }).__pairDry).then(
              (ok) => setRes({ ok }),
              (e) => setRes({ err: String(e) }),
            );
          }}
          data-pair-play
        >
          <IbPlay size={15} />
          เปิดเล่นพร้อมเสียงและซับที่จับคู่
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onEdit}
          title="เปิดหน้าเสียงและซับ ลากไฟล์ใหม่แล้วกดจับคู่อีกครั้ง แทนชุดเดิม"
        >
          <IcLink size={15} />
          แก้การจับคู่
        </button>
      </div>
      <PlayResult res={res} />
      <div className="small">
        <Phr>ปุ่มเปิดเล่นเดิมยังเปิดเฉพาะไฟล์หนัง และจุดเล็กที่มุมปกบนชั้นบอกว่าเรื่องนี้จับคู่ไว้</Phr>
      </div>
    </div>
  );
}

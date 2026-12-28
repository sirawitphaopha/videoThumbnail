/* หน้าต่างนักแสดงเต็มจอของหน้าแดชบอร์ด (BUGS ข้อ 944 พี่กัน "กดดูที่หน้านักเเสดงได้เลย มันจะขึ้น popup ขนาดเท่าจอ")
   ประวัติที่ใช้ในแดชบอร์ดกับหุ่นเทียบค่าเฉลี่ย · ตอนย้ายเข้าโปรแกรมต่อปุ่มไปหน้านักแสดงตัวจริงได้ · กด Esc หรือปุ่มปิดเพื่อปิด */
import { IcClose } from "../../components/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import CupBadge from "../../components/CupBadge";
import ImagesViewer, { type ImagesView } from "../../components/ImagesViewer";
import { ageAt, debutAge, nameOf, ZODIAC, ZODIAC_TH, type DashActress } from "../../lib/actressStats";
import { ADULT_WIDE } from "../../lib/coverRatio";
import Mannequin3D from "./Mannequin3D";
import PopStickyBar from "./PopStickyBar";
import type { CoverMenu } from "./useDashMenu";
import { ZODIAC_PATHS } from "./zodiacIcons";

type Props = { a: DashActress; avg: DashActress; now: Date; onClose: () => void; photo?: boolean; menu?: CoverMenu };

export default function ActressPopup({ a, avg, now, onClose, photo = true, menu }: Props) {
  // ปิดแบบมีอนิเมชันหดกลับก่อน แล้วค่อยถอดออกจากหน้า (ข้อ 944.3)
  const [out, setOut] = useState(false);
  const close = useCallback(() => {
    setOut(true);
    window.setTimeout(onClose, 220);
  }, [onClose]);
  // กดปกแล้วดูเต็มจอ ซูม ลาก สลับใบได้ ใช้ตัวดูรูปกลางของโปรแกรม (BUGS ข้อ 946 พี่กัน "หกซูมได้")
  const [view, setView] = useState<ImagesView>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const viewing = useRef(false);
  useEffect(() => {
    viewing.current = !!view;
  }, [view]);
  useEffect(() => {
    // ตัวดูรูปเปิดอยู่ Esc ปิดแค่ตัวดูรูป ไม่ปิดหน้าต่างนักแสดง
    const key = (e: KeyboardEvent) => e.key === "Escape" && !viewing.current && close();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close]);
  const z = ZODIAC.indexOf(a.zodiac ?? "");
  const age = ageAt(a.birth, now);
  const debut = debutAge(a);
  // สี่ค่าเทียบค่าเฉลี่ย แถบยาวตามช่วงที่พบในคลัง จุดบนแถบคือค่าเฉลี่ย
  const measures: [string, number | undefined, number | undefined, number, number][] = [
    ["ส่วนสูง", a.height, avg.height, 140, 180],
    ["อก", a.bust, avg.bust, 70, 105],
    ["เอว", a.waist, avg.waist, 50, 75],
    ["สะโพก", a.hip, avg.hip, 75, 105],
  ];
  const pct = (v: number, lo: number, hi: number) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
  const times: [string, string][] = [
    ["อายุ", age === null ? "—" : `${age} ปี`],
    ["เดบิวต์ตอนอายุ", debut === null ? "—" : `${debut} ปี`],
    ["ช่วงที่เล่น", a.periods?.join(" · ") || "—"],
  ];
  return (
    <div
      className={"adash-pop" + (out ? " out" : "")}
      role="dialog"
      aria-modal="true"
      aria-label={a.kanji}
      data-adash-pop
      ref={popRef}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      {/* กล่องลอยพอดีเนื้อกลางจอบนพื้นหลังมืด ไม่เต็มจอ กดพื้นหลังเพื่อปิด
          (BUGS ข้อ 947 พี่กัน "ไปรีดีไศใหม่ ไม่ชอบ ไม่สวย" · "ก็บอกให้เอากรอบใหญ่ๆว่างๆโล่างๆนี่ออก") */}
      <div className="adash-pop-card">
        <PopStickyBar a={a} root={popRef} watch={nameRef} onClose={close} />
        <button type="button" className="btn btn-ghost adash-pop-close" onClick={close} data-adash-pop-close>
          <IcClose size={15} />
          ปิด
        </button>
        <aside className="adash-pop-id">
          <div className="adash-pop-photo" data-adash-photo>
            {photo && a.photo ? <img src={a.photo} alt={a.kanji} /> : <span>รูปนักแสดง</span>}
          </div>
          <h2 ref={nameRef}>{nameOf(a)}</h2>
          <p>{[a.kanji, a.kana].filter(Boolean).join(" · ")}</p>
          <ul className="adash-pop-tags">
            {z >= 0 && (
              <li>
                <svg className="adash-zodiac" viewBox="0 0 24 24" aria-hidden>
                  <path d={ZODIAC_PATHS[z]} />
                </svg>
                ราศี{ZODIAC_TH[z]}
              </li>
            )}
            {a.hometown && <li>เกิดที่ {a.hometown}</li>}
            <li>{a.movies} เรื่องในคลัง</li>
          </ul>
        </aside>
        <section className="adash-pop-spec">
          <h3>สัดส่วนเทียบค่าเฉลี่ยของคลัง</h3>
          <dl className="adash-pop-measure">
            {measures.map(([k, v, m, lo, hi]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>
                  <b>{v ?? "—"}</b>
                  {v !== undefined && <small>cm</small>}
                  {v !== undefined && m !== undefined && (
                    <em className={v > m ? "up" : v < m ? "down" : ""}>
                      {v === m ? "เท่าค่าเฉลี่ย" : `${v > m ? "+" : "−"}${Math.abs(v - m)} จากค่าเฉลี่ย ${m}`}
                    </em>
                  )}
                </dd>
                <span className="adash-pop-bar" aria-hidden>
                  {v !== undefined && <i ref={(el) => el?.style.setProperty("width", pct(v, lo, hi))} />}
                  {m !== undefined && <u ref={(el) => el?.style.setProperty("left", pct(m, lo, hi))} />}
                </span>
              </div>
            ))}
          </dl>
          <div className="adash-pop-cup">
            <span>คัพ</span>
            <b>
              <CupBadge cup={a.cup} />
            </b>
            <em>
              ค่าเฉลี่ยของคลัง <CupBadge cup={avg.cup} />
            </em>
          </div>
          <dl className="adash-pop-times">
            {times.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="adash-pop-model">
          <Mannequin3D avg={avg} pick={a} height={0} />
          <h3>เทียบกับหุ่นค่าเฉลี่ย</h3>
          <p>หุ่นซ้ายคือค่าเฉลี่ย หุ่นขวาเสื้อสีงาช้างคือ {nameOf(a)} ลากเพื่อหมุนดูรอบตัว</p>
        </div>
        {/* ปกหนังของคนนี้ในคลัง ปกนอนเต็มใบสัดส่วนเดียวกับคลังหนังผู้ใหญ่ ไม่ตัดขอบ ไม่บีบ (BUGS ข้อ 946 พี่กัน "เพิ่มพื้นที่ด้านล่าง เเล้วเอาปกหนังของคนนั้นมาเเสดง") */}
        {!!a.covers?.length && (
          <section className="adash-pop-covers" onContextMenu={menu?.onContextMenu}>
            <h3>หนังในคลัง {a.covers.length} เรื่อง</h3>
            <ul>
              {a.covers.map((c, i) => (
                <li key={c.code} data-mid={menu?.idOf(c.code)}>
                  <button
                    type="button"
                    aria-label={`ดู ${c.code} เต็มจอ`}
                    onClick={() => setView({ imgs: (a.covers ?? []).map((x) => ({ src: x.src, label: x.code })), i })}
                  >
                    <span ref={(el) => el?.style.setProperty("aspect-ratio", String(ADULT_WIDE))}>
                      {photo && <img src={c.src} alt={c.code} loading="lazy" />}
                    </span>
                  </button>
                  {/* รหัส ค่าย วันวางขาย แบบหน้าคลังหนังผู้ใหญ่ (พี่กัน "ขอเพิ่ม ค่าย เเละวันขาย") */}
                  <div className="adash-pop-cmeta">
                    <small className="jcode">{c.code}</small>
                    {c.studio && <span className="javchip studio">{c.studio}</span>}
                    {c.date && <em>วางขาย {c.date}</em>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <ImagesViewer view={view} onChange={setView} />
    </div>
  );
}

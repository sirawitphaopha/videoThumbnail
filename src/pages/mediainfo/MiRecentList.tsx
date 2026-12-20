/* รายการเปิดล่าสุดในหน้า MediaInfo ตอนยังไม่เปิดไฟล์ · ไฟล์ที่หายบอกตั้งแต่ก่อนกด
   แยกจาก MediaInfoPage.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { Film as LuFilm, Music as LuMusic, X as LuX } from "lucide-react";
import { useEffect, useState } from "react";
import { Swap } from "../../components/icons";
import { AUDIO_EXT, graphApi, inApp, thumbUrl, type Movie } from "../../lib/api/index";
import { extOf, nameOf } from "./miRecent";

const film = (
  <Swap
    L={LuFilm}
    c={
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 3v18M16 3v18M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4" />
      </svg>
    }
  />
);
const music = (
  <Swap
    L={LuMusic}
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
        <path d="M9 18V5l11-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="17" cy="16" r="3" />
      </svg>
    }
  />
);

type MiRecentProps = {
  recent: string[];
  /** เรื่องในคลังของไฟล์นี้ ไม่อยู่ในคลังเป็น null */
  libOf: (p: string) => Movie | null;
  onOpen: (p: string) => void;
  onForget: (p: string) => void;
};

export default function MiRecentList({ recent, libOf, onOpen, onForget }: MiRecentProps) {
  // รายการล่าสุดบอกไฟล์ที่หายก่อนกด แบบหน้ากราฟเสียง · ถามใหม่ทุกครั้งที่กลับมาหน้าว่างหรือกลับมาที่หน้าต่าง
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (!recent.length || !inApp) return;
    let live = true;
    const ask = () =>
      graphApi.exist(recent).then(
        (ok) => {
          if (live) setGone(new Set(recent.filter((_, i) => !ok[i])));
        },
        () => {
          /* ถามไม่ได้ ถือว่าไฟล์ยังอยู่ กดแล้วค่อยบอก */
        },
      );
    void ask();
    window.addEventListener("focus", ask);
    return () => {
      live = false;
      window.removeEventListener("focus", ask);
    };
  }, [recent]);

  return (
    <>
      <div className="small">เปิดล่าสุด กดเพื่อดูอีกครั้ง และกดปุ่มกากบาทเพื่อเอาออกจากรายการ ไฟล์ในเครื่องไม่ถูกแตะ</div>
      <div className="graph-recent" data-mi-recent>
        {recent.map((p) => {
          const nm = nameOf(p),
            mv = libOf(p),
            lost = gone.has(p),
            th = mv?.thumb ?? mv?.linked?.[0]?.thumb ?? null;
          const audio = AUDIO_EXT.includes(extOf(p));
          const e = extOf(p);
          return (
            <div key={p} className={"recentrow" + (lost ? " lost" : "")}>
              <button
                type="button"
                className="dd"
                aria-disabled={lost || undefined}
                onClick={() => {
                  if (!lost) onOpen(p);
                }}
                data-mi-recentpick={nm}
                data-lost={lost || undefined}
                title={lost ? `หาไฟล์ไม่เจอ ไฟล์อาจถูกย้ายหรือลบ หรือไดรฟ์ถอดออกอยู่\n${p}` : p}
              >
                <span
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    minWidth: 0,
                    flex: "1 1 auto",
                    overflow: "hidden",
                  }}
                >
                  <span className="rtype">
                    {audio ? (
                      <i className="rnote">{music}</i>
                    ) : th ? (
                      <img
                        src={thumbUrl(th) ?? ""}
                        alt=""
                        style={{ width: 18, height: 27, borderRadius: 3, objectFit: "cover" }}
                      />
                    ) : (
                      <i className="rnote">{film}</i>
                    )}
                    {e && <span className="rext">{e.toUpperCase()}</span>}
                  </span>
                  <span style={{ whiteSpace: "nowrap", minWidth: 0 }}>{nm.replace(/\.[^.]+$/, "")}</span>
                </span>
                {lost ? (
                  <span className="small lostmark" style={{ flex: "none" }}>
                    หาไฟล์ไม่เจอ
                  </span>
                ) : mv ? (
                  <span className="small" style={{ flex: "none" }}>
                    อยู่ในชั้นวาง
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                className="rmx"
                onClick={() => onForget(p)}
                aria-label={`เอา ${nm} ออกจากรายการที่ดูล่าสุด`}
                title="เอาออกจากรายการ ไฟล์ในเครื่องไม่ถูกแตะ"
                data-mi-forget={nm}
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
            </div>
          );
        })}
      </div>
    </>
  );
}

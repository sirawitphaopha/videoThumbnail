/* หน้าดูหนังตอนยังไม่เปิดหนัง จุดลากไฟล์ เรื่องที่เปิดล่าสุด และเรื่องบนชั้นวาง (BUGS ข้อ 170 ขั้น 3) */
import RecentGrid from "../../components/RecentGrid";
import { Swap } from "../../components/icons";
import { X as LuX } from "lucide-react";
import { thumbUrl, type Movie } from "../../lib/api";
import { dropClick } from "../../components/ui";
import { IcFile, IcWatch } from "../../components/icons";
import { forgetWatch, recentWatch } from "../../lib/watchJob";

const nameOf = (p: string) => (p.split(/[\\/]/).pop() ?? p).replace(/\.[^.]+$/, "");

export function watchStartView({
  movies,
  onOpen,
  onPick,
}: {
  movies: Movie[];
  onOpen: (path: string, id: string | null) => void;
  onPick: () => void;
}) {
  const recent = recentWatch();
  const shelf = movies.filter((m) => !m.missing).slice(0, 8);
  const thumb = (m?: Movie) => (m ? (m.thumb ?? m.linked?.[0]?.thumb ?? null) : null);
  const byPath = (p: string) => movies.find((m) => m.path.toLowerCase() === p.toLowerCase());
  return (
    <div className="wp wstart" data-watch data-watchstart>
      <div className="drop" style={{ minHeight: 180 }} onClick={dropClick(onPick)} data-wdrop>
        <IcWatch size={28} />
        <b style={{ color: "var(--txt2)" }}>ลากไฟล์หนังมาวางตรงนี้</b>
        <span>หรือ</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onPick}>
          <IcFile size={15} />
          เลือกไฟล์จากเครื่อง
        </button>
        <span className="small">ดูหนังในโปรแกรม เดินทีละเฟรมได้ แล้วเลือกช่วงไปแตกเฟรมดูทีละภาพ โดยไฟล์หนังไม่ถูกแตะ</span>
      </div>
      {recent.length > 0 && (
        <>
          <div className="small">เรื่องที่เปิดล่าสุด กดเพื่อดูต่อ ส่วนปุ่มกากบาทเอาออกจากรายการโดยไฟล์ในเครื่องไม่ถูกแตะ</div>
          <RecentGrid>
            {recent.map((p) => {
              const m = byPath(p),
                th = thumb(m);
              return (
                <div key={p} className="recentrow">
                  <button
                    type="button"
                    className="dd"
                    onClick={() => onOpen(p, m?.id ?? null)}
                    title={p}
                    data-wrecent={nameOf(p)}
                  >
                    <span className="wrow-name">
                      {th ? (
                        <img src={thumbUrl(th) ?? ""} alt="" className="wthumb" />
                      ) : (
                        <i className="rnote">
                          <IcWatch size={14} />
                        </i>
                      )}
                      <span className="recent-nm">{nameOf(p)}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="rmx"
                    onClick={() => forgetWatch(p)}
                    aria-label={`เอา ${nameOf(p)} ออกจากรายการเปิดล่าสุด`}
                    title="เอาออกจากรายการ ไฟล์ในเครื่องไม่ถูกแตะ"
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
          </RecentGrid>
        </>
      )}
      {shelf.length > 0 && (
        <>
          <div className="small">หรือเลือกจากชั้นวาง</div>
          <RecentGrid>
            {shelf.map((m) => (
              <button key={m.id} type="button" className="dd" onClick={() => onOpen(m.path, m.id)} data-wshelf={m.name}>
                <span className="wrow-name">
                  {thumb(m) ? (
                    <img src={thumbUrl(thumb(m)) ?? ""} alt="" className="wthumb" />
                  ) : (
                    <i className="rnote">
                      <IcWatch size={14} />
                    </i>
                  )}
                  <span className="recent-nm">{m.name}</span>
                </span>
                <span className="small">{m.videoShort ?? ""}</span>
              </button>
            ))}
          </RecentGrid>
        </>
      )}
    </div>
  );
}

/* ช่องชื่ออื่นของนักแสดงในแผงขวา (BUGS ข้อ 395 · 433.2 · ตัวรวมชื่อ src/lib/actressAlias.ts)
   ชื่อจากเว็บติดป้าย จากเว็บ เอาออกไม่ได้ · ชื่อที่ตั้งเองมีกากบาท · ช่องเพิ่มเสนอชื่อนักแสดงในคลังที่ยังไม่อยู่กลุ่มนี้
   แยกจาก JavActressDetail.tsx ตอนทำข้อ 395 (คอมโพเนนต์เกิน 200 บรรทัด) */
import { Swap } from "../../components/icons";
import { X as LuX } from "lucide-react";
import { useMemo, useState } from "react";
import InfoTip from "../../components/InfoTip";
import type { Tip } from "../../lib/codecAdv";
import type { JavMeta } from "../../lib/api";
import { actressLabel } from "../../lib/javMeta";
import { aliasesOf, aliasKey, withAlias, withoutAlias } from "../../lib/actressAlias";
import { useSettings } from "../../lib/settings";
import { tip } from "../../lib/tips";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../../components/ThaiInput";
import { IcPlus } from "../../components/icons";

export default function JavActressAliases(p: { name: string; javMap: Record<string, JavMeta> }) {
  const { settings, update } = useSettings();
  const mode = settings?.javNameMode ?? "romaji";
  // ชื่ออื่นของคนนี้ จากเว็บกับที่ตั้งเอง · ช่องเพิ่มเสนอชื่อนักแสดงทุกคนในคลังที่ยังไม่อยู่กลุ่มนี้ (BUGS ข้อ 395)
  const aliasTable = settings?.javActressAliases ?? {};
  const aliases = aliasesOf(p.name);
  const [aliasIn, setAliasIn] = useState("");
  const known = useMemo(() => {
    const me = aliasKey(p.name);
    const out = new Set<string>();
    for (const m of Object.values(p.javMap))
      for (const a of m.actresses ?? []) {
        const n = actressLabel(a, mode);
        if (n && aliasKey(n) !== me) out.add(n);
      }
    return [...out].sort((a, b) => a.localeCompare(b));
  }, [p.javMap, p.name, mode, aliasTable]); // eslint-disable-line react-hooks/exhaustive-deps
  const addAlias = async () => {
    const al = aliasIn.trim();
    if (!al || aliasKey(al) === aliasKey(p.name)) return;
    if (await update({ javActressAliases: withAlias(aliasTable, p.name, al) })) setAliasIn("");
  };

  return (
    <div className="javact-alias" data-jav-alias>
      <div className="javact-alias-h">
        <span>ชื่ออื่นของนักแสดงคนนี้ ({aliases.length})</span>
        <InfoTip title="ชื่ออื่นของนักแสดง" tip={ALIAS_TIP} />
      </div>
      {aliases.length > 0 && (
        <div className="javact-alias-list">
          {aliases.map((a) => (
            <span key={a.name} className="javact-alias-chip" data-alias-manual={a.manual || undefined}>
              {a.name}
              {a.manual ? (
                <button
                  type="button"
                  className="javact-alias-x"
                  title={`เอา ${a.name} ออกจากชื่ออื่น`}
                  aria-label={`เอา ${a.name} ออกจากชื่ออื่น`}
                  onClick={() => void update({ javActressAliases: withoutAlias(aliasTable, a.name) })}
                >
                  <Swap
                    L={LuX}
                    c={
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    }
                  />
                </button>
              ) : (
                <span className="javact-alias-src" title="ชื่อนี้มาจากข้อมูลบนเว็บ เอาออกไม่ได้">
                  จากเว็บ
                </span>
              )}
            </span>
          ))}
        </div>
      )}
      <div className="javact-alias-add">
        <ThaiInput
          list="javact-alias-known"
          value={aliasIn}
          placeholder="พิมพ์หรือเลือกชื่ออื่น"
          label="ชื่ออื่นของนักแสดงคนนี้"
          onChange={setAliasIn}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void addAlias();
            }
          }}
        />
        <datalist id="javact-alias-known">
          {known.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button
          type="button"
          className={"btn btn-sm btn-ghost" + (aliasIn.trim() ? "" : " javact-alias-off")}
          aria-disabled={!aliasIn.trim() || undefined}
          title={aliasIn.trim() ? undefined : "พิมพ์ชื่ออื่นก่อน"}
          onClick={() => void addAlias()}
        >
          {/* ไอคอนบวกแบบปุ่มเพิ่มของหน้าอื่น (BUGS ข้อ 584.48) */}
          <IcPlus size={13} />
          เพิ่มชื่ออื่น
        </button>
      </div>
    </div>
  );
}

const ALIAS_TIP: Tip = tip("JavActressAliases.ALIAS_TIP");

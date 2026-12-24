/* แท็บของแผงขวา ฉากในเรื่องนี้ ค้นจากบทพูด เล่นตามแท็ก (BUGS ข้อ 1112) */
import { IcScene, IcWords } from "../../../components/icons/encode";
import { IcTag } from "../../../components/icons/guide";
import InfoTip from "../../../components/InfoTip";
import { tip } from "../../../lib/tips";
import "../../../styles/scene/find.css";
import type { ScenePg } from "../useScenePage";

export type SideTab = "scenes" | "lines" | "tags";

export default function SideTabs({ pg: { tab, setTab, set, items } }: { pg: ScenePg }) {
  const count = set.items ? items.length.toLocaleString("en-US") : "",
    tabs = [
      { id: "scenes" as const, icon: <IcScene size={16} />, label: "ฉาก", title: `ฉากที่จำไว้ในเรื่องนี้ ${count}` },
      { id: "lines" as const, icon: <IcWords size={16} />, label: "บทพูด", title: "หาฉากจากคำที่พูดในหนัง" },
      { id: "tags" as const, icon: <IcTag size={16} />, label: "แท็ก", title: "เล่นทุกฉากของแท็กต่อกันข้ามเรื่อง" },
    ],
    help = {
      scenes: <InfoTip title="ฉากในเรื่องนี้" tip={tip("scene.LIST")} />,
      lines: <InfoTip title="ค้นจากบทพูด" tip={tip("scene.FIND")} />,
      tags: <InfoTip title="เล่นตามแท็ก" tip={tip("scene.TAGS")} />,
    };
  return (
    <div className="sp-phead">
      <div className="sf-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? "on" : ""}
            aria-pressed={tab === t.id}
            title={t.title}
            onClick={() => setTab(t.id)}
            data-sf-open={t.id}
          >
            {t.icon}
            {t.label}
            {t.id === "scenes" && !!count && <small data-sp-total>{count}</small>}
          </button>
        ))}
      </div>
      {help[tab]}
    </div>
  );
}

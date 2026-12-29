/* แถวปุ่มเลือกสีกล่องดีวีดี ใช้ทั้งใต้กล่องที่หยิบออกมากับในแผงการแสดงผล (BUGS ข้อ 1387) */
import { useSettings } from "../../../lib/settings";
import { CASES, caseOf } from "./caseColors";

export default function CasePick() {
  const { settings, update } = useSettings(),
    now = caseOf(settings?.dvdCase).id;
  return (
    <div className="dvd-cases" role="radiogroup" aria-label="สีกล่องดีวีดี">
      {CASES.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={c.id === now}
          aria-label={`กล่องสี${c.label}`}
          title={`กล่องสี${c.label}`}
          className={"dvd-case" + (c.solid < 1 ? " see" : "") + (c.id === now ? " on" : "")}
          style={{ "--case": c.color } as React.CSSProperties}
          data-dvdcase={c.id}
          onClick={() => void update({ dvdCase: c.id })}
        />
      ))}
    </div>
  );
}

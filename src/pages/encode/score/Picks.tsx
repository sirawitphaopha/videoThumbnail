/* แถบปุ่มเลือกหนึ่งอย่าง ปุ่มหนึ่งรู้ชื่อของตัวเลือกตัวเอง ใช้กับวิธีคุม แบบวัด และคลัง (แผน encode ชั้น 4.3) · หน้าตาเดียวกับ Seg ของโปรแกรม */
export type PickOption<T extends string> = {
  value: T;
  icon: React.ReactNode;
  text: string;
  title?: string;
  /** เลือกไม่ได้เพราะอะไร ยังเห็นปุ่มและชี้แล้วบอกเหตุ */
  off?: string | null;
};
type Props<T extends string> = {
  label: string;
  /** ชื่อป้ายของปุ่ม ค่าของป้ายคือค่าของตัวเลือก */
  mark: `data-${string}`;
  options: PickOption<T>[];
  value: T;
  onPick: (value: T) => void;
};
export default function Picks<T extends string>({ label, mark, options, value, onPick }: Props<T>) {
  return (
    <div className="seg sm" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={(o.value === value ? "on" : "") + (o.off ? " off" : "")}
          aria-pressed={o.value === value}
          aria-disabled={!!o.off || undefined}
          title={o.off ?? o.title}
          onClick={() => {
            if (!o.off && o.value !== value) onPick(o.value);
          }}
          {...{ [mark]: o.value }}
        >
          {o.icon}
          {o.text}
        </button>
      ))}
    </div>
  );
}

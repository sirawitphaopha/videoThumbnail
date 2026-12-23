/* หัวข้อหนึ่งในฝั่งตั้งค่าของหน้า encode หัวกับของทางขวาของหัว (BUGS ข้อ 1069) */
import InfoTip from "../../components/InfoTip";
import type { Tip } from "../../lib/codecAdv";

type Props = {
  title: string;
  tip?: Tip;
  right?: React.ReactNode;
  children: React.ReactNode;
} & Record<`data-${string}`, string | undefined>;

export default function Sec({ title, tip, right, children, ...marks }: Props) {
  return (
    <section className="enc-sec" {...marks}>
      <h3>
        <span>
          {title}
          {tip && <InfoTip title={title} tip={tip} />}
        </span>
        {right}
      </h3>
      {children}
    </section>
  );
}

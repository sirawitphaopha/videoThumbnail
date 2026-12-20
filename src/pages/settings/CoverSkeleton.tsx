/* โครงจางของหน้าตรวจทานปก ระหว่างอ่านรายการปก รูปร่างเดียวกับ CoverCard.tsx (BUGS ข้อ 861) */
import { Skel } from "../../components/ui";

export default function CoverSkeleton() {
  return (
    <div className="jcov-grid" role="status" aria-label="กำลังอ่านรายการปก" data-jcov-skeleton>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="jcov-card">
          <Skel w={140} h={22} />
          <div className="jcov-row jcov-result">
            <Skel w={279} h={188} />
            <Skel w={132} h={188} />
          </div>
          <div className="jcov-skel-row">
            <Skel w="100%" h={180} r={8} />
            <Skel w="100%" h={180} r={8} />
            <Skel w="100%" h={180} r={8} />
          </div>
          <Skel w="100%" h={72} r={8} />
        </div>
      ))}
    </div>
  );
}

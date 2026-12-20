/* แยกจาก RangeDialog.tsx ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 888) */
/** โครงจางของหน้าเลือกช่วงตอนยังอ่านเวลาของทุกเฟรมไม่เสร็จ ใช้กล่องและคลาสเดียวกับหน้าจริง ข้อมูลมาแล้วหน้าไม่กระโดด
    (BUGS ข้อ 184 "กำลังอ่านเฟรม มันแบบ โล่งมากกกกกก" เดิมขึ้นแค่บรรทัดกำลังอ่านบนหน้าว่าง) */
export function RangeSkel() {
  return (
    <section className="grd-page" aria-label="เลือกช่วงเวลาที่จะแตกเฟรม" aria-busy="true" data-rangeskel>
      <div className="grd-title">เลือกช่วงเวลาที่จะแตกเฟรม</div>
      <div className="grd" data-rangedlg>
        <div className="wtl-band grd-skelband">
          <span className="skel grd-skelimg" />
        </div>
        <div className="grd-cap small grd-skelcap" style={{ minHeight: 19 }}>
          <span className="skel" style={{ width: 260, height: 12 }} />
        </div>
        <div className="grd-skeltl">
          <span className="skel" />
          <span className="skel" />
        </div>
        <div className="grd-cap small grd-skelcap" style={{ minHeight: 32 }}>
          <span className="skel" style={{ width: 320, height: 12 }} />
        </div>
        <div className="grd-skeltl">
          <span className="skel" />
          <span className="skel" />
        </div>
        <div className="grd-row">
          {["เวลาเริ่ม", "เวลาจบ", "ความยาว"].map((t, i) => (
            <div key={t} className={"grd-f" + (i === 2 ? " grd-len" : "")}>
              <span>{t}</span>
              <span className="skel" style={{ height: 36 }} />
            </div>
          ))}
        </div>
        <div className="grd-foot">
          <div className="small" style={{ flex: 1 }}>
            กำลังอ่านเวลาของทุกเฟรม…
          </div>
          <span className="skel" style={{ width: 72, height: 38 }} />
          <span className="skel" style={{ width: 150, height: 38 }} />
        </div>
      </div>
    </section>
  );
}

/* แถวบนของหน้าชั้นวาง โฟลเดอร์ ค้นหา เรียง ขึ้นไปอยู่แถบชื่อโปรแกรม · แยกจาก ShelfPage.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import type { ReactNode } from "react";
import SearchBox from "../../components/SearchBox";
import { requestSettingsSec } from "../../lib/drives";
import { JAV_SORTS, SORTS } from "./common";
import FolderMenu from "./FolderMenu";
import SortMenu from "./SortMenu";
import type { ShelfProps, ShelfState } from "./useShelfPage";

/** acts งานทั้งคลังของคลังหนังผู้ใหญ่ มีเฉพาะจอใหญ่ (BUGS ข้อ 1409) */
export default function ShelfTop({ p, sh, acts }: { p: ShelfProps; sh: ShelfState; acts?: ReactNode }) {
  const { adult = false, onPage } = p;
  const { setSort, movies, query, setQuery, sort, found, star, setStar } = sh;
  return (
    <div className="topbar shelf-ttl" data-shelfttl>
      <div className="tbleft">
        <FolderMenu
          adult={adult}
          onSettings={() => {
            requestSettingsSec(adult ? "adult" : "folders");
            onPage("settings");
          }}
        />
        {acts && <div className="shelfhead-acts">{acts}</div>}
        {/* ที่ว่างให้จับลากหน้าต่าง ระหว่างปุ่มโฟลเดอร์กับช่องค้นหา (BUGS ข้อ 347 พี่กันสั่ง "ขอที่ว่างขนาดพอประมาณ เอาตรงกลางเลย") */}
        <span className="ttl-drag" data-tauri-drag-region data-shelf-drag />
      </div>
      {/* ช่องค้นหาพื้นชมพูเข้มขึ้นนิดหน่อย · ทุกดาวกับเรียงตามรวมเป็นปุ่มเดียว · อ่านโฟลเดอร์ใหม่เหลือไอคอนเดียว (BUGS ข้อ 178.4) */}
      <SearchBox
        value={query}
        onChange={setQuery}
        placeholder={adult ? "ค้นหารหัส ชื่อเรื่อง นักแสดง สตูดิโอ" : "ค้นหาชื่อหนัง"}
        label={adult ? "ค้นหาคลังหนังผู้ใหญ่" : "ค้นหาชื่อหนัง"}
        swapLabel={found.swapped ? found.used : ""}
        width="100%"
      />
      <SortMenu
        sort={sort}
        onSort={setSort}
        star={star}
        onStar={setStar}
        showStar={movies.length > 0}
        sorts={adult ? JAV_SORTS : SORTS}
        todo={adult ? { movies, jav: sh.jav.map } : undefined}
      />
    </div>
  );
}

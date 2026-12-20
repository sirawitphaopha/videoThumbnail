//! เครตเล็กของตัวแกล้งโค้ดผิด (scripts/mutants.mjs · BUGS ข้อ 840.6) รวมเฉพาะไฟล์ที่เป็นตัวคิดล้วน ไม่แตะหน้าต่างหรือคลังหนัง
//! สร้างใหม่หลังแกล้งแต่ละแบบในไม่กี่วินาที แทนการสร้างทั้งโปรแกรมแบบละราว 80 วินาที
//! ไฟล์จริงถูกคัดลอกมาวางที่เดิมใต้ src/ ไม่แก้เนื้อ ยกเว้น segments.rs ที่ตัดส่วนอ่านเอกสารซับออก
#![allow(dead_code, unused_imports, reason = "ยกมาเฉพาะบางไฟล์ ของที่ไฟล์อื่นเรียกจึงเหลือ")]
pub mod media {
    pub mod ebml;
    pub mod check {
        use std::fs::File;
        use std::io::{Read, Seek, SeekFrom};
        use std::path::Path;
        pub mod mkvcheck;
        #[cfg(test)]
        mod mkvcheck_tests;
        mod structure;
        #[cfg(test)]
        pub use structure::{Structure, structure};
        /// ข้อความบอกขนาด ของจริงอยู่ check/mod.rs เทสชุดนี้ไม่ได้ดูข้อความ
        fn human(b: u64) -> String {
            format!("{b} ไบต์")
        }
    }
}

pub mod subtitle {
    pub mod pgs {
        use std::collections::HashMap;
        /// ช่องของค่าตั้ง PGS ที่ picture.rs อ่าน ของจริงอยู่ pgs/mod.rs
        pub struct PgsOpts {
            pub colors: u32,
            pub dither: bool,
            pub vivid: u32,
            pub windows: u32,
        }
        mod picture;
        pub use picture::*;
        mod segments;
        pub use segments::*;
        mod timing;
        pub use timing::*;
    }
}

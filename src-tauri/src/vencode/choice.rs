//! ทางเลือกที่เก็บเป็นคำในไฟล์ชุดกับไฟล์คิว แต่ในโค้ดเป็นรายการปิด พิมพ์ผิดแล้วคอมไพเลอร์บอก (AUDIT encode ข้อ 70)
//! คำที่ไม่รู้จักมาจากไฟล์ที่แก้มือหรือโปรแกรมรุ่นใหม่กว่า เก็บไว้ตามเดิม ไฟล์ยังเปิดได้และเขียนกลับไม่หาย · problems.rs บอกผู้ใช้ก่อนเริ่ม

macro_rules! choice {
    ($(#[$about:meta])* $name:ident { $($(#[$note:meta])* $variant:ident = $word:literal,)+ }) => {
        $(#[$about])*
        #[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
        #[serde(from = "String", into = "String")]
        pub enum $name {
            $($(#[$note])* $variant,)+
            Unknown(String),
        }

        impl $name {
            pub fn as_str(&self) -> &str {
                match self {
                    $(Self::$variant => $word,)+
                    Self::Unknown(word) => word,
                }
            }

            /// คำที่โปรแกรมรุ่นนี้ไม่รู้จัก
            pub fn unknown(&self) -> Option<&str> {
                match self {
                    Self::Unknown(word) => Some(word),
                    _ => None,
                }
            }
        }

        impl From<&str> for $name {
            fn from(word: &str) -> Self {
                match word {
                    $($word => Self::$variant,)+
                    other => Self::Unknown(other.into()),
                }
            }
        }

        impl From<String> for $name {
            fn from(word: String) -> Self {
                word.as_str().into()
            }
        }

        /// เทสเทียบกับคำที่อยู่ในไฟล์ตรง ๆ ได้ โค้ดจริงเทียบกับรายการเท่านั้น
        #[cfg(test)]
        impl PartialEq<&str> for $name {
            fn eq(&self, word: &&str) -> bool {
                self.as_str() == *word
            }
        }

        impl From<$name> for String {
            fn from(choice: $name) -> Self {
                choice.as_str().into()
            }
        }
    };
}

choice! {
    /// ตัวเข้ารหัสคุมขนาดกับคุณภาพยังไง
    RateMode {
        /// ล็อกคุณภาพ
        #[default]
        Crf = "crf",
        /// ตั้งคะแนนแล้วโปรแกรมหา crf ให้
        Score = "score",
        Bitrate = "bitrate",
        /// ตั้งขนาดไฟล์ปลายทาง
        Size = "size",
        Lossless = "lossless",
        /// ชนิดที่ขนาดมากับ profile เช่น ProRes
        Fixed = "fixed",
    }
}

choice! {
    /// สีของหนัง HDR (รายงานข้อ 18.6.1)
    Hdr {
        #[default]
        Keep = "keep",
        /// แปลงเป็นภาพธรรมดา
        Sdr = "sdr",
        /// ทิ้งข้อมูลรายฉากของ Dolby Vision กับ HDR10+ เหลือ HDR10
        Hdr10 = "hdr10",
    }
}

choice! {
    /// กฎเสียงของชุด
    SoundMode {
        #[default]
        Copy = "copy",
        Convert = "convert",
        /// ไม่เอาเสียง
        Mute = "none",
    }
}

choice! {
    /// ทำยังไงเมื่อสัดส่วนภาพใหม่ไม่เท่าเดิม (รายงานข้อ 12.11)
    Fit {
        /// ไม่ได้เลือก คือตัดข้าง
        #[default]
        Unset = "",
        Crop = "crop",
        /// เติมขอบดำ
        Pad = "pad",
        /// เติมขอบภาพเบลอ
        Blur = "blur",
    }
}

choice! {
    /// แก้ภาพจากทีวีกับแผ่น (รายงานข้อ 8.2.1)
    Scan {
        #[default]
        Off = "",
        /// แก้สลับเส้น
        Deint = "deint",
        /// คืนฟิล์ม
        Ivtc = "ivtc",
        /// คืนฟิล์มแบบอนิเมะ
        IvtcAnime = "ivtcAnime",
    }
}

choice! {
    /// ตัวแก้ภาพสลับเส้น
    Deint {
        #[default]
        Bwdif = "bwdif",
        Yadif = "yadif",
        Nnedi = "nnedi",
    }
}

choice! {
    /// กฎเฟรมเรตของภาพ
    PaceMode {
        #[default]
        Off = "",
        /// คงที่
        Cfr = "cfr",
        /// ไม่เกินเท่านี้
        Cap = "cap",
        /// แทรกเฟรมใหม่ให้ลื่น
        Smooth = "smooth",
    }
}

choice! {
    /// คุณภาพแยกของช่วงเวลา (รายงานข้อ 8.1.1)
    ZoneMode {
        #[default]
        Unset = "",
        /// ล็อก QP ของทุกเฟรม เลขชุดเดียวกับ crf
        Qp = "qp",
        /// คูณบิตที่ควรได้
        Bitrate = "bitrate",
    }
}

#[cfg(test)]
#[path = "choice_tests.rs"]
mod tests;

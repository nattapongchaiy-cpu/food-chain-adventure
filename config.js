/**
 * การตั้งค่าการเชื่อมต่อ Google Sheets และรายชื่อนักเรียนประจำห้อง
 * ครูสามารถแก้ไขรายชื่อใน CLASS_ROSTERS เพื่อให้เด็กเลือกชื่อจากรายการแทนการพิมพ์เองได้
 */
window.GAME_CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbx_CF0XsrilfEp0-3gdhrXiXDmlcHFEUJdobb63tbeTqSUdql0X7ePcb_4xj-w2eNyR/exec",
  GAME_TITLE: "นักสำรวจโซ่อาหาร ป.5",
  MAX_HEARTS: 3,
  // ตัวอย่างรายชื่อประจำห้อง (ครูสามารถเพิ่ม/แก้ไขรายชื่อจริงได้เลย หรือแก้ผ่านหน้าตั้งค่าในเกม)
  CLASS_ROSTERS: {
    "ป.5/1": [
      { no: 1, name: "ด.ช.กิตติพงศ์ ใจดี" },
      { no: 2, name: "ด.ญ.ณัฐธิดา รักเรียน" },
      { no: 3, name: "ด.ช.ธนกฤต วิทยาดี" },
      { no: 4, name: "ด.ญ.ปภัสรา สดใส" },
      { no: 5, name: "ด.ช.ภูมิพัฒน์ เก่งกล้า" }
    ],
    "ป.5/2": [
      { no: 1, name: "ด.ช.ชานนท์ มั่นคง" },
      { no: 2, name: "ด.ญ.พิมพ์ชนก แสนดี" },
      { no: 3, name: "ด.ช.วรเมธ ฉลาดล้ำ" }
    ]
  }
};

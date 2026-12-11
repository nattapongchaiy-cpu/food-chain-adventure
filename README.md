# เกมนักสำรวจโซ่อาหาร ป.5 (Food Chain Adventure)

เว็บเกม HTML5 สำหรับนักเรียนชั้นประถมศึกษาปีที่ 5 เรื่อง **โซ่อาหาร (Food Chain)** แบ่งออกเป็น 4 ด่าน พร้อมระบบบันทึกคะแนนลง **Google Sheets**

## โครงสร้างไฟล์
- `index.html` — หน้าเว็บหลักของเกม (หน้าเริ่มต้น, ผจญภัย, เรียงลำดับโซ่อาหาร, สรุปผล)
- `styles.css` — สไตล์และการจัดวางหน้าจอรองรับทั้งคอมพิวเตอร์และแท็บเล็ต
- `levels.js` — ข้อมูลทั้ง 4 ด่าน (ทุ่งนา, ป่าโปร่ง, บึงน้ำใส, ป่าดิบชื้น)
- `game.js` — ระบบฟิสิกส์การเดิน-กระโดดเก็บของ, ระบบลากวาง/คลิกเรียงลำดับ และระบบส่งคะแนน
- `config.js` — ไฟล์กำหนด `APPS_SCRIPT_URL` สำหรับเชื่อมต่อ Google Sheets
- `google-apps-script/Code.gs` — โค้ดฝั่ง Google Apps Script สำหรับรับและดึงคะแนนจาก Google Sheets

## วิธีเชื่อมต่อ Google Sheets เพื่อบันทึกคะแนน
1. สร้าง **Google Sheet** ใหม่ใน Google Drive
2. คลิกเมนู **ส่วนขยาย (Extensions)** > **Apps Script**
3. นำโค้ดทั้งหมดจากไฟล์ `google-apps-script/Code.gs` ไปวางแทนที่โค้ดเดิม แล้วกดบันทึก
4. กดปุ่ม **Deploy** > **New deployment** > เลือกประเภท **Web app**
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
5. กด **Deploy** และคัดลอก **Web app URL** ที่ได้
6. นำ URL มาวางใน `config.js` ตรงช่อง `APPS_SCRIPT_URL` หรือกดปุ่ม **⚙️ ตั้งค่า Sheets** บนหน้าแรกของเกม

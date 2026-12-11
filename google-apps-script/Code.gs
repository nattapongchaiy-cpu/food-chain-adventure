/**
 * Google Apps Script สำหรับบันทึกคะแนนเกม "นักสำรวจโซ่อาหาร ป.5" ลง Google Sheets
 *
 * วิธีติดตั้ง:
 * 1. สร้าง Google Sheet ใหม่
 * 2. ไปที่เมนู ส่วนขยาย (Extensions) > Apps Script
 * 3. ลบโค้ดเดิมทั้งหมด แล้ววางโค้ดนี้ลงไป
 * 4. กด Deploy > New deployment > เลือกประเภท Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. คัดลอก Web App URL ไปวางในไฟล์ config.js หรือหน้าตั้งค่าในเกม
 */

const SHEET_NAME = "Scores";

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      "Timestamp",
      "ชื่อ-นามสกุล",
      "ชั้น/ห้อง",
      "เลขที่",
      "คะแนนรวม",
      "ด่านที่ผ่าน",
      "ความแม่นยำ",
      "เวลาที่ใช้ (วินาที)"
    ]);
    sheet.getRange(1, 1, 1, 8).setFontWeight("bold");
  }
  return sheet;
}

function doPost(e) {
  try {
    const raw = e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    const sheet = getOrCreateSheet();
    sheet.appendRow([
      new Date(),
      data.name || "-",
      data.classroom || "-",
      data.number || "-",
      Number(data.score || 0),
      Number(data.levelsCleared || 0),
      data.accuracy || "0%",
      Number(data.durationSec || 0)
    ]);

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, message: "Saved successfully" })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    const sheet = getOrCreateSheet();
    const rows = sheet.getDataRange().getValues();
    if (rows.length <= 1) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, scores: [] })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const scores = rows
      .slice(1)
      .map((r) => ({
        timestamp: r[0],
        name: r[1],
        classroom: r[2],
        number: r[3],
        score: Number(r[4] || 0),
        levelsCleared: Number(r[5] || 0),
        accuracy: r[6],
        durationSec: Number(r[7] || 0)
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, scores: scores })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

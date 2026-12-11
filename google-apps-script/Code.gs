/**
 * Google Apps Script (v2) สำหรับบันทึกคะแนนและวิเคราะห์ผลรายด่านเกม "นักสำรวจโซ่อาหาร ป.5"
 * - ชีต "Scores": บันทึกข้อมูลนักเรียน คะแนนรวม ก่อน-หลังเรียน และจำนวนครั้งที่พลาดแต่ละด่าน (1-5)
 * - ชีต "Dashboard": สร้างตารางสรุปคะแนนเฉลี่ย พัฒนาการก่อน-หลังเรียน และด่านที่พลาดบ่อยโดยอัตโนมัติ
 */

const SHEET_NAME = "Scores";
const DASHBOARD_NAME = "Dashboard";

const HEADERS = [
  "Timestamp",
  "ชื่อ-นามสกุล",
  "ชั้น/ห้อง",
  "เลขที่",
  "คะแนนรวม",
  "ด่านที่ผ่าน",
  "ความแม่นยำ",
  "เวลาที่ใช้ (วินาที)",
  "ก่อนเรียน (เต็ม 3)",
  "หลังเรียน (เต็ม 3)",
  "ด่าน1_ผิด",
  "ด่าน2_ผิด",
  "ด่าน3_ผิด",
  "ด่าน4_ผิด",
  "ด่าน5_ผิด",
  "รายละเอียดรายด่าน"
];

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  } else if (sheet.getLastColumn() < HEADERS.length) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold");
  }
  ensureDashboardSheet(ss);
  return sheet;
}

function ensureDashboardSheet(ss) {
  let dash = ss.getSheetByName(DASHBOARD_NAME);
  if (dash) return dash;

  dash = ss.insertSheet(DASHBOARD_NAME);
  const rows = [
    ["แดชบอร์ดสรุปผลเกมนักสำรวจโซ่อาหาร ป.5", ""],
    ["ตัวชี้วัด", "ค่าสรุป"],
    ["จำนวนครั้งที่เล่นทั้งหมด", "=COUNTA(Scores!B2:B)"],
    ["คะแนนเฉลี่ยรวม", "=IFERROR(AVERAGE(Scores!E2:E), 0)"],
    ["คะแนนสูงสุด", "=IFERROR(MAX(Scores!E2:E), 0)"],
    ["คะแนนเฉลี่ยก่อนเรียน (เต็ม 3)", "=IFERROR(AVERAGE(Scores!I2:I), 0)"],
    ["คะแนนเฉลี่ยหลังเรียน (เต็ม 3)", "=IFERROR(AVERAGE(Scores!J2:J), 0)"],
    ["", ""],
    ["สถิติการตอบผิดแยกรายด่าน", "จำนวนครั้งที่พลาดรวม"],
    ["ด่านที่ 1", "=SUM(Scores!K2:K)"],
    ["ด่านที่ 2", "=SUM(Scores!L2:L)"],
    ["ด่านที่ 3", "=SUM(Scores!M2:M)"],
    ["ด่านที่ 4", "=SUM(Scores!N2:N)"],
    ["ด่านที่ 5 (สายใยอาหาร)", "=SUM(Scores!O2:O)"]
  ];
  dash.getRange(1, 1, rows.length, 2).setValues(rows);
  dash.getRange("A1:B1").setFontWeight("bold").setFontSize(13);
  dash.getRange("A2:B2").setFontWeight("bold").setBackground("#dcfce7");
  dash.getRange("A9:B9").setFontWeight("bold").setBackground("#fef9c3");
  dash.setColumnWidth(1, 260);
  dash.setColumnWidth(2, 160);
  return dash;
}

function doPost(e) {
  try {
    const raw = e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(raw);
    const wrongs = Array.isArray(data.levelWrongs) ? data.levelWrongs : [0, 0, 0, 0, 0];

    const sheet = getOrCreateSheet();
    sheet.appendRow([
      new Date(),
      data.name || "-",
      data.classroom || "-",
      data.number || "-",
      Number(data.score || 0),
      Number(data.levelsCleared || 0),
      data.accuracy || "0%",
      Number(data.durationSec || 0),
      data.preScore !== null && data.preScore !== undefined ? Number(data.preScore) : "",
      data.postScore !== null && data.postScore !== undefined ? Number(data.postScore) : "",
      Number(wrongs[0] || 0),
      Number(wrongs[1] || 0),
      Number(wrongs[2] || 0),
      Number(wrongs[3] || 0),
      Number(wrongs[4] || 0),
      data.levelDetails || ""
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
        durationSec: Number(r[7] || 0),
        preScore: r[8] === "" || r[8] === undefined ? null : Number(r[8]),
        postScore: r[9] === "" || r[9] === undefined ? null : Number(r[9]),
        levelWrongs: [
          Number(r[10] || 0),
          Number(r[11] || 0),
          Number(r[12] || 0),
          Number(r[13] || 0),
          Number(r[14] || 0)
        ],
        levelDetails: r[15] || ""
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 100);

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, scores: scores })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

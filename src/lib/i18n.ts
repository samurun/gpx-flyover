/** Interface text in Thai and English, and the visitor's choice between them. */

export type Lang = "th" | "en";

const th = {
  nav: "หลัก",
  language: "ภาษา",
  headline: ["เปลี่ยนทริปเดินป่า", "เป็นวิดีโอ 3D"],
  intro: "ใส่ไฟล์ GPX หรือ FIT ได้คลิปแนวตั้งพร้อมลง Story ไฟล์ไม่ออกจากเครื่องคุณ",
  chooseRoute: "เลือกไฟล์เส้นทาง",
  trySample: "ลองด้วยเส้นทางตัวอย่าง",
  step: (n: number) => `ขั้นที่ ${n}`,
  routeTitle: "เส้นทางของคุณ",
  routeSub: "ไฟล์ที่บันทึกวันเดียวกันจะรวมเป็นวันเดียวให้ ปรับเองได้",
  reading: "กำลังอ่านไฟล์…",
  replace: "เลือกไฟล์ชุดใหม่",
  drop: "ลากไฟล์มาวาง หรือกดเพื่อเลือก",
  formats: "รองรับ .gpx .fit และ .zip เลือกได้หลายไฟล์",
  guideOpen: "เอาไฟล์จากไหน?",
  guideTitle: "วิธีเอาไฟล์เส้นทาง",
  close: "ปิด",
  guideNextTitle: "ได้ไฟล์แล้ว ทำต่อแบบนี้",
  guide: [
    ["Strava", [
      "เปิด Safari หรือ Chrome แล้วเข้า strava.com (ในแอป Strava ไม่มีปุ่มส่งออก)",
      "ล็อกอินด้วยบัญชีเดียวกับในแอป",
      "ถ้าเป็นมือถือหรือ iPad แล้วไม่เห็นปุ่มตามขั้นตอน ให้กดเมนูของเบราว์เซอร์แล้วเลือกขอเว็บไซต์สำหรับเดสก์ท็อป",
      "เปิดกิจกรรมเดินป่าของคุณ",
      "กดปุ่ม GPX ที่มุมขวาบนของแผนที่",
      "ถ้าไม่เห็น ให้กดปุ่ม ••• ที่แถบด้านซ้าย แล้วเลือก Export GPX",
      "ถ้าเบราว์เซอร์ถาม ให้กดดาวน์โหลด",
    ]],
    ["Garmin", [
      "เปิด Safari หรือ Chrome แล้วเข้า connect.garmin.com",
      "ล็อกอินด้วยบัญชี Garmin ของคุณ",
      "ถ้าเป็นมือถือหรือ iPad แล้วไม่เห็นปุ่มตามขั้นตอน ให้กดเมนูของเบราว์เซอร์แล้วเลือกขอเว็บไซต์สำหรับเดสก์ท็อป",
      "ไปที่หน้า Activities แล้วกดชื่อกิจกรรมที่ต้องการ",
      "กดรูปเฟืองมุมขวาบน แล้วเลือก Export to GPX",
      "ถ้าเบราว์เซอร์ถาม ให้กดดาวน์โหลด",
    ]],
    ["Apple Watch", [
      "แอปของ Apple ส่งออกทีละกิจกรรมไม่ได้ ต้องใช้แอปเสริม",
      "บน iPhone ที่จับคู่กับนาฬิกา ติดตั้งแอปส่งออก GPX จาก App Store เช่น WorkoutGPX",
      "เปิดแอป แล้วอนุญาตให้อ่านข้อมูลการออกกำลังกายและเส้นทาง",
      "เลือกกิจกรรมเดินป่า แล้วส่งออกเป็น GPX",
      "บันทึกลงแอปไฟล์ ถ้าจะทำคลิปบน iPad ให้ AirDrop ไฟล์ไปที่ iPad",
    ]],
  ] as [app: string, steps: string[]][],
  guideNext: [
    "กลับมาหน้านี้ แล้วกดช่องอัปโหลดในขั้นที่ 1",
    "เลือกไฟล์ .gpx ที่ได้มา (บน iPhone หรือ iPad มักอยู่ในแอปไฟล์ โฟลเดอร์ดาวน์โหลด) ถ้าเดินหลายวันเลือกพร้อมกันได้",
    "กด “สร้างวิดีโอ MP4” แล้วเปิดหน้านี้ค้างไว้จนเสร็จ",
    "กด “ดาวน์โหลดวิดีโอ” แล้วเอาไปลง Story ได้เลย",
  ],
  day: (n: number) => `วันที่ ${n}`,
  km: (metres: number) => `${(metres / 1000).toFixed(1)} กม.`,
  climb: (metres: number) => `ไต่ ${Math.round(metres).toLocaleString("en-US")} ม.`,
  mergePrevious: "รวมกับวันก่อนหน้า",
  moveUp: (n: number) => `เลื่อนวันที่ ${n} ขึ้น`,
  moveDown: (n: number) => `เลื่อนวันที่ ${n} ลง`,
  split: "แยกเป็นวันใหม่",
  splitFile: (name: string) => `แยก ${name} เป็นวันใหม่`,
  addFiles: "เพิ่มไฟล์",
  total: (days: number, distance: string) => `รวม ${days} วัน · ${distance}`,
  lookTitle: "หน้าตาแผนที่",
  lookSub: "เลือกภาพพื้นหลังและการจัดวาง",
  mapStyle: "สไตล์แผนที่",
  videoLayout: "เลย์เอาต์วิดีโอ",
  styles: { satellite: "ดาวเทียม", topo: "ภูมิประเทศ", dark: "มืด", light: "สว่าง" },
  frames: { full: "เต็มจอ", split: "แบ่งครึ่ง", card: "การ์ด" },
  textTitle: "ข้อความในวิดีโอ",
  textSub: "เว้นว่างได้ และลากข้อความบนพรีวิวเพื่อจัดตำแหน่ง",
  groups: {
    kicker: "ชื่อรอง",
    title: "ชื่อหลัก",
    date: "วันที่",
    heading: "หัวข้อวัน",
    highlight: "คำบรรยายวัน",
    stats: "ตัวเลขสถิติ",
    totals: "ยอดรวมทริป",
    place: "สถานที่",
    motto: "คำขวัญปิดท้าย",
  },
  placeholders: {
    kicker: "เส้นทางเดินป่าระยะไกล",
    title: "ชื่อทริปของคุณ",
    motto: "เดินป่าอย่างยั่งยืน",
    place: "อำเภอ จังหวัด",
  },
  sample: {
    kicker: "เส้นทางตัวอย่าง",
    title: "ภูกระดึง 2 วัน",
    motto: "เดินป่าอย่างยั่งยืน",
    place: "ภูกระดึง จังหวัดเลย",
  },
  dataTitle: "ข้อมูลบนหน้าจอ",
  dataSub: "เลือกว่าจะให้แสดงอะไรบ้าง",
  show: (label: string) => `แสดง${label}ในวิดีโอ`,
  resetText: "คืนตำแหน่งข้อความเดิม",
  preview: "พรีวิววิดีโอ",
  loadingMap: "กำลังโหลดแผนที่…",
  emptyPreview: "อัปโหลดไฟล์เส้นทางเพื่อดูพรีวิว",
  play: "เล่นตัวอย่าง",
  pause: "หยุด",
  position: "ตำแหน่งในวิดีโอ",
  timeOf: (now: string, total: string) => `${now} จาก ${total}`,
  fullscreen: "ดูเต็มจอ",
  closeFullscreen: "ปิดจอใหญ่ (Esc)",
  progress: "ความคืบหน้าการสร้างวิดีโอ",
  rendering: "กำลังสร้าง",
  keepOpen: "เปิดแท็บนี้ค้างไว้",
  cancel: "ยกเลิก",
  download: "ดาวน์โหลดวิดีโอ",
  create: "สร้างวิดีโอ MP4",
  createAgain: "สร้างวิดีโออีกครั้ง",
  sampleCredit: "เส้นทางตัวอย่าง ©",
  sampleNote: "(ODbL) วันที่และเวลาสมมติ ห้ามใช้นำทาง",
  madeBy: "สร้างโดย",
  errors: {
    zipEmpty: "ไม่พบไฟล์ GPX หรือ FIT ใน zip",
    zipBad: "อ่านไฟล์ zip ไม่ได้",
    zipPassword: "ไม่รองรับ zip ที่ตั้งรหัสผ่าน",
    gpxBad: "ไฟล์ GPX ไม่ถูกต้อง",
    gpxEmpty: "ไม่พบเส้นทาง (trkpt)",
    fitBad: "ไฟล์ FIT ไม่ถูกต้อง",
    fitEmpty: "ไม่พบพิกัด GPS ในไฟล์ FIT",
    sample: "โหลดเส้นทางตัวอย่างไม่สำเร็จ",
    encoder: "เบราว์เซอร์นี้สร้าง MP4 (H.264) ไม่ได้ ให้ลอง Chrome บนคอมพิวเตอร์",
  },
};

const en: typeof th = {
  nav: "Main",
  language: "Language",
  headline: ["Turn your hike", "into a 3D video"],
  intro: "Add GPX or FIT files and get a vertical clip ready for your Story. Your files never leave your device.",
  chooseRoute: "Choose route files",
  trySample: "Try the sample route",
  step: (n) => `Step ${n}`,
  routeTitle: "Your route",
  routeSub: "Files recorded on the same date become one day. You can change that.",
  reading: "Reading files…",
  replace: "Choose different files",
  drop: "Drop files here, or click to choose",
  formats: ".gpx, .fit and .zip, several at once",
  guideOpen: "Where do I get the file?",
  guideTitle: "How to get your route file",
  close: "Close",
  guideNextTitle: "Once you have the file",
  guide: [
    ["Strava", [
      "Open Safari or Chrome and go to strava.com (the Strava app has no export button).",
      "Log in with the same account as in the app.",
      "On a phone or iPad, if you cannot find the buttons below, open the browser menu and request the desktop site.",
      "Open your hike.",
      "Tap the GPX button at the top right of the map.",
      "If it is not there, tap ••• in the left sidebar and choose Export GPX.",
      "If the browser asks, choose to download.",
    ]],
    ["Garmin", [
      "Open Safari or Chrome and go to connect.garmin.com.",
      "Log in to your Garmin account.",
      "On a phone or iPad, if you cannot find the buttons below, open the browser menu and request the desktop site.",
      "Go to Activities and tap the name of your hike.",
      "Tap the gear icon at the top right and choose Export to GPX.",
      "If the browser asks, choose to download.",
    ]],
    ["Apple Watch", [
      "Apple's apps cannot export a single workout, so you need another app.",
      "On the iPhone paired with your watch, install a GPX export app from the App Store, such as WorkoutGPX.",
      "Open it and allow it to read your workouts and routes.",
      "Pick your hike and export it as GPX.",
      "Save it to Files. To make the clip on an iPad, AirDrop the file to the iPad.",
    ]],
  ],
  guideNext: [
    "Come back to this page and tap the upload box in step 1.",
    "Choose your .gpx file (on iPhone or iPad it is usually in Files, under Downloads). For a multi-day hike, choose them all at once.",
    "Tap “Create MP4 video” and keep this page open until it finishes.",
    "Tap “Download video” and post it to your Story.",
  ],
  day: (n) => `Day ${n}`,
  km: (metres) => `${(metres / 1000).toFixed(1)} km`,
  climb: (metres) => `${Math.round(metres).toLocaleString("en-US")} m climb`,
  mergePrevious: "Merge with previous day",
  moveUp: (n) => `Move day ${n} up`,
  moveDown: (n) => `Move day ${n} down`,
  split: "Split into new day",
  splitFile: (name) => `Split ${name} into a new day`,
  addFiles: "Add files",
  total: (days, distance) => `${days} ${days > 1 ? "days" : "day"} · ${distance}`,
  lookTitle: "Map look",
  lookSub: "Pick the background and the arrangement",
  mapStyle: "Map style",
  videoLayout: "Video layout",
  styles: { satellite: "Satellite", topo: "Terrain", dark: "Dark", light: "Light" },
  frames: { full: "Full screen", split: "Split", card: "Card" },
  textTitle: "Text in the video",
  textSub: "Leave any field empty. Drag text on the preview to place it.",
  groups: {
    kicker: "Subtitle",
    title: "Title",
    date: "Date",
    heading: "Day heading",
    highlight: "Day caption",
    stats: "Stats",
    totals: "Trip totals",
    place: "Place",
    motto: "Closing line",
  },
  placeholders: {
    kicker: "Long-distance trail",
    title: "Your trip name",
    motto: "Leave no trace",
    place: "District, province",
  },
  sample: {
    kicker: "Sample route",
    title: "Phu Kradueng, 2 days",
    motto: "Leave no trace",
    place: "Phu Kradueng, Loei",
  },
  dataTitle: "On-screen data",
  dataSub: "Choose what to show",
  show: (label) => `Show ${label.toLowerCase()} in the video`,
  resetText: "Reset text positions",
  preview: "Video preview",
  loadingMap: "Loading map…",
  emptyPreview: "Add route files to see a preview",
  play: "Play preview",
  pause: "Pause",
  position: "Position in video",
  timeOf: (now, total) => `${now} of ${total}`,
  fullscreen: "Full screen",
  closeFullscreen: "Exit full screen (Esc)",
  progress: "Video rendering progress",
  rendering: "Rendering",
  keepOpen: "keep this tab open",
  cancel: "Cancel",
  download: "Download video",
  create: "Create MP4 video",
  createAgain: "Create video again",
  sampleCredit: "Sample route ©",
  sampleNote: "(ODbL). Dates and times are made up. Not for navigation.",
  madeBy: "Made by",
  errors: {
    zipEmpty: "No GPX or FIT file in this zip",
    zipBad: "This zip file cannot be read",
    zipPassword: "Password-protected zip files are not supported",
    gpxBad: "Not a valid GPX file",
    gpxEmpty: "No track found (trkpt)",
    fitBad: "Not a valid FIT file",
    fitEmpty: "No GPS positions in this FIT file",
    sample: "The sample route could not be loaded",
    encoder: "This browser cannot create MP4 (H.264). Try Chrome on a computer.",
  },
};

export const TEXT = { th, en };

/** An error the visitor should read, shown in whichever language is selected. */
export class UserError extends Error {
  constructor(
    readonly key: keyof typeof th.errors,
    readonly file?: string,
  ) {
    super(key);
  }
}

export function describeError(error: Error, lang: Lang) {
  if (!(error instanceof UserError)) return error.message;
  const message = TEXT[lang].errors[error.key];
  return error.file ? `${error.file}: ${message}` : message;
}

const KEY = "gpx-flyover:lang";
let current: Lang | null = null;
const listeners = new Set<() => void>();

/** The saved choice, or else the browser's language. */
export function readLang(): Lang {
  if (current) return current;
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // storage blocked: fall back to the browser's language
  }
  current = saved === "th" || saved === "en" ? saved : navigator.language.startsWith("th") ? "th" : "en";
  return current;
}

export function writeLang(next: Lang) {
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // not remembered, still applies to this visit
  }
  listeners.forEach((notify) => notify());
}

export function subscribeLang(notify: () => void) {
  listeners.add(notify);
  return () => void listeners.delete(notify);
}

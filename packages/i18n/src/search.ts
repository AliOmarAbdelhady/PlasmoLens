import { ar } from "./ar";
import { en } from "./en";

export type Topic = keyof typeof en.copilot.guide;

export function nameFor(topic: Topic, strings: typeof en) {
  switch (topic) {
    case "analyse":
    case "demo":
    case "history":
    case "batch":
      return strings.nav[topic];
    case "settings":
      return strings.mobile.settings;
    default:
      return strings.lab[topic];
  }
}

const aliases: Record<Topic, string> = {
  analyse:
    "analyze upload photo image pick scan start single predict classify malaria infected cell تحليل حلل افحص صورة رفع ارفع خلية ابدأ اصابة",
  demo: "sample example try practice training gallery عينة تدريب مثال تجربة جرب صور امثلة",
  history:
    "results saved old previous past delete remove clear storage share report pdf export download نتائج نتيجة محفوظة سابقة حذف مسح مشاركة تقرير تصدير تحميل سجل",
  batch: "multiple many bulk group spreadsheet csv parasitemia دفعة مجمعة مجموعة عدة ملفات خلايا نسبة",
  settings:
    "dark light mode theme appearance language arabic english tips preferences switch عربي عربية انجليزي انجليزية لغة داكن فاتح ليلي مظلم مظهر اعدادات نصائح",
  studio: "features tools toolbox ادوات مزايا مميزات ميزات استوديو",
  info: "about methods limitations pipeline works performance accuracy model card دقة طريقة يعمل نموذج اداء حدود منهجية",
  microscope:
    "zoom magnify magnification lens focus mask channel layers pan split تكبير كبر عدسة تركيز طبقات مجهر قناة قناع",
  heatmap: "heat map sensitive tiles cover impact region heatmap خريطة حرارية حرارة حساسية مربعات تأثير",
  evidence: "purple spots size measurements shape regions بقع بنفسجية حجم قياسات مناطق شكل",
  trees:
    "decision votes thresholds why explain forest paths tree تفسير لماذا ليه قرار شجرة اشجار تصويت عتبات",
  replay: "rewind playback video steps stages animation شرح فيديو خطوات مراحل اعادة تشغيل",
  stress: "noise blur brightness distortion simulate test تشويش تمويه ضوضاء محاكاة سطوع",
  compare:
    "comparison different difference similar opposite changed cells قارن مقارنة اختلاف فرق مشابهة معاكسة",
  discovery: "research ablation experiments validation dashboard features تجارب بحث تجارب تحقق خصائص",
  opinion: "svm second opinion classifiers models راي ثاني نماذج مصنفات",
  audit: "quality reliable stability trust warning errors موثوق جودة استقرار تحذير اخطاء تدقيق",
  queue: "review uncertain flagged uncertain borderline notes مراجعة شك ملاحظات تحذيرات حدودية",
  passport: "verify reproducibility hash record json تحقق بصمة تكرار جواز",
  challenge: "guess quiz human solo guess challenge ai خمن تحدي انسان ذكاء اصطناعي اختبار",
  academy: "learn lessons tutorial study course school تعلم دروس درس تعليم دورة",
  live: "friends multiplayer host join room code game play lobby invite classmates منافسة اصدقاء غرفة انضم استضافة لعبة العب رمز مباشر مباشرة",
  competition: "presentation present offline showcase stage contest عرض تقديم عروض بدون انترنت مسابقة",
  booth: "qr specimen cards visitors exhibition booth print poster طباعة بطاقات معرض زوار جناح ملصق باركود",
};

// https://www.unicode.org/reports/tr15/ — canonical decomposition.
// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/normalize
// Decompose before stripping vowel marks so typed and fully vocalized Arabic match.
function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u065f]|\u0640|\u0670/g, "")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^a-z0-9\u0621-\u064a]+/g, " ")
    .trim();
}
const ignored = new Set(
  normalize(
    "how can i do to where the a is my for change what want find use on open me show please does it an you in with كيف في من الي عن ما هو هي اريد عايز عاوز ممكن افتح اغير اين فين ازاي لي او علي",
  ).split(" "),
);
function tokens(value: string) {
  return normalize(value)
    .split(" ")
    .map((v) => v.replace(/^ال(?=.{3})/, ""))
    .filter((v) => v.length >= 2 && !ignored.has(v));
}
export const topics = Object.keys(aliases) as Topic[];
const index = topics.map((topic) => ({
  topic,
  titles: [en, ar].map((strings) => normalize(nameFor(topic, strings))),
  keywords: tokens([topic, aliases[topic], nameFor(topic, en), nameFor(topic, ar)].join(" ")),
  description: tokens(en.copilot.guide[topic] + " " + ar.copilot.guide[topic]),
}));

export function findTopics(query: string): Topic[] {
  const terms = [...new Set(tokens(query))];
  const exact = normalize(query);
  return index
    .map(({ topic, titles, keywords, description }) => {
      let score = titles.includes(exact) ? 100 : 0;
      for (const term of terms) {
        if (keywords.includes(term)) score += 10;
        else if (term.length >= 3 && keywords.some((k) => k.startsWith(term))) score += 5;
        else if (description.includes(term)) score += 2;
      }
      return { topic, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ topic }) => topic);
}

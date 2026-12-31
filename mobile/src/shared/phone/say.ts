// The website's sentences that speak of a mouse, of a keyboard's keys or of files dragged in, as a phone says them.
// (Every text of a screen passes here once: ../lib/format.ts.)
const SAYS: [RegExp, string][] = [
  // Files: the button is above the line.
  [/^أو اسحب الملفات إلى هنا أو الصقها \(Ctrl\+V\)\. /, ""],
  [/^Or drop or paste \(Ctrl\+V\) files here\. /, ""],
  [/^أو اسحبها أو الصقها هنا · /, ""],
  [/^or drag or paste them here · up/, "Up"],
  [/^أو اسحبه إلى هنا أو الصقه \(Ctrl\+V\)\. /, ""],
  [/^or drop it here or paste it \(Ctrl\+V\)\. /, ""],
  [/^اسحب صورة إلى هنا، أو اخترها من جهازك$/, "اختر صورة من هاتفك"],
  [/^Drag a picture here, or choose one from your device$/, "Choose a picture from your phone"],
  [/^(موضع الصورة: اسحبها)، أو حرّكها بالأسهم.*$/, "$1"],
  [/^(Picture position: drag it), or move it with the arrow keys.*$/, "$1"],
  // Keys.
  [/^نُسخت الصورة، الصقها بـ Ctrl\+V$/, "نُسخت الصورة"],
  [/^Picture copied, paste it with Ctrl\+V$/, "Picture copied"],
  [/ \(Ctrl\+C\)$/, ""],
  [/اضغط Ctrl\+K واكتب/, "اضغط زر البحث في الأعلى واكتب"],
  [/press Ctrl\+K and type/, "press the search button at the top and type"],
  // A browser.
  [/في هذا المتصفح\.$/, "في هذا الهاتف."],
  [/in this browser\.$/, "on this phone."],
  [/^تجريبي \(بيانات في المتصفح\)$/, "تجريبي (بيانات في الهاتف)"],
  [/^Demo \(data in the browser\)$/, "Demo (data on the phone)"],
  [/^لم يسمح المتصفح /, "لم يسمح الهاتف "],
  [/^The browser didn't allow /, "The phone didn't allow "],
  [/^أضف مهمة: اكتب عنوانها ثم Enter$/, "أضف مهمة: اكتب عنوانها"],
  [/^Add a task: type its title, then Enter$/, "Add a task: type its title"],
  [/^إصدار الواجهة$/, "إصدار التطبيق"],
  [/^Front end version$/, "App version"],
  // The app has no planets (../lib/looks-here.ts).
  [/^ثيمات «المجرّة» و«سايبربنك» و«مدينة الليل» في المظهر، ومعها لونا /, "ثيما «سايبربنك» و«مدينة الليل» في المظهر، ومعهما لونا "],
  [/^The Galaxy, Cyberpunk and Noir themes in Appearance, and two colours: /, "The Cyberpunk and Noir themes in Appearance, and two colours: "],
  [/ولك ثيمات «المجرّة» و«سايبربنك» و«مدينة الليل» ولونان آخران في المظهر\.$/, "ولك ثيما «سايبربنك» و«مدينة الليل» ولونان آخران في المظهر."],
  [/and the Galaxy, Cyberpunk and Noir themes with two more colours in Appearance\.$/, "and the Cyberpunk and Noir themes with two more colours in Appearance."],
  // The timeline.
  [/^انقر للجدولة$/, "اضغط للجدولة"],
  [/^Click to schedule$/, "Press to schedule"],
  [/^انقر مهمة لفتحها بجانب الجدول · .*$/, "اضغط مهمة لفتحها."],
  [/^Click a task to open it beside the timeline · .*$/, "Press a task to open it."],
  [/^بلا مواعيد · مرّر الفأرة هنا.*$/, "بلا مواعيد"],
  [/^No dates · point here.*$/, "No dates"],
  [/^مرّر العجلة أو اسحب /, "اسحب "],
  [/^Scroll or swipe /, "Swipe "],
];

const said = new Map<string, string>();
export function onPhone(text: string): string {
  let out = said.get(text);
  if (out === undefined) {
    out = text;
    for (const [from, to] of SAYS) if (from.test(out)) out = out.replace(from, to);
    if (said.size > 4000) said.clear();
    said.set(text, out);
  }
  return out;
}

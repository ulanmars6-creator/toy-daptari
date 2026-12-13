/* 西里尔 ⇄ 阿拉伯字母 哈萨克文转写（与网页版一致） */
var PRE = { 'ٵ': 'ا', 'ٶ': 'و', 'ٷ': 'ۇ', 'ٸ': 'ى' }; // ٵ ٶ ٷ ٸ → 基字母
var KEYMAP = {
  а: 'a', ә: 'a', б: 'b', в: 'v', г: 'g', ғ: 'gh', д: 'd', е: 'e', ё: 'io', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', қ: 'q', л: 'l', м: 'm', н: 'n', ң: 'ng', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'u', ү: 'u', ф: 'f', х: 'h', һ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', і: 'y', ь: '', э: 'e', ю: 'iu', я: 'ia',
  'ا': 'a', 'أ': 'a', 'إ': 'a', 'آ': 'a', 'ب': 'b', 'ۆ': 'v', 'ۋ': 'u', 'گ': 'g', 'ع': 'gh', 'غ': 'gh', 'د': 'd', 'ە': 'e', 'ه': 'e', 'ة': 'e', 'ج': 'j', 'ز': 'z', 'ي': 'i', 'ی': 'i', 'ك': 'k', 'ک': 'k', 'ق': 'q', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ڭ': 'ng', 'و': 'o', 'ۇ': 'u', 'ۈ': 'u', 'پ': 'p', 'ر': 'r', 'س': 's', 'ت': 't', 'ف': 'f', 'ح': 'h', 'ھ': 'h', 'خ': 'h', 'چ': 'ch', 'ش': 'sh', 'ى': 'y', 'ئ': '', 'ء': '', 'ٴ': '',
  w: 'u', x: 'h', c: 'ch', ä: 'a', ö: 'o', ü: 'u', ı: 'y', ğ: 'gh', ş: 'sh', ñ: 'ng'
};
var SKIP = /[ً-ٰٟـ‌‍⁦-⁩]/;
var SEP = /[\s\-_.,·'"()]/;

function chars(s) { return Array.from ? Array.from(s) : String(s).split(''); }
function nfkc(s) { try { return s.normalize('NFKC'); } catch (e) { return s; } }

/** 搜索 / 同人识别用的“读音键”：西里尔、阿拉伯字母、拉丁写法映射到同一串 */
function nameKey(s) {
  s = nfkc(String(s || '').replace(/[ٵ-ٸ]/g, function (c) { return PRE[c]; })).toLowerCase();
  var o = '';
  chars(s).forEach(function (ch) {
    if (Object.prototype.hasOwnProperty.call(KEYMAP, ch)) o += KEYMAP[ch];
    else if (SKIP.test(ch)) return;
    else if (SEP.test(ch)) o += ' ';
    else o += ch;
  });
  return o.replace(/(.)\1+/g, '$1').replace(/\s+/g, ' ').trim();
}

var C2A = { а: 'ا', ә: 'ا', б: 'ب', в: 'ۆ', г: 'گ', ғ: 'ع', д: 'د', е: 'ە', ё: 'يو', ж: 'ج', з: 'ز', и: 'ي', й: 'ي', к: 'ك', қ: 'ق', л: 'ل', м: 'م', н: 'ن', ң: 'ڭ', о: 'و', ө: 'و', п: 'پ', р: 'ر', с: 'س', т: 'ت', у: 'ۋ', ұ: 'ۇ', ү: 'ۇ', ф: 'ف', х: 'ح', һ: 'ھ', ц: 'تس', ч: 'چ', ш: 'ش', щ: 'شش', ъ: '', ы: 'ى', і: 'ى', ь: '', э: 'ە', ю: 'يۋ', я: 'يا' };
/** 西里尔 → 阿拉伯字母（软词按规则在词首加 ٴ） */
function toArab(s) {
  return String(s).split(/(\s+|-)/).map(function (w) {
    var lw = w.toLowerCase();
    if (!/[а-яёәғқңөұүһі]/.test(lw)) return w;
    var o = '';
    chars(lw).forEach(function (ch) { o += Object.prototype.hasOwnProperty.call(C2A, ch) ? C2A[ch] : ch; });
    return (/[әөүі]/.test(lw) && !/[екгэ]/.test(lw) ? 'ٴ' : '') + o;
  }).join('');
}
var A2C = { 'ا': 'а', 'ب': 'б', 'ۆ': 'в', 'گ': 'г', 'ع': 'ғ', 'غ': 'ғ', 'د': 'д', 'ە': 'е', 'ه': 'е', 'ج': 'ж', 'ز': 'з', 'ك': 'к', 'ک': 'к', 'ق': 'қ', 'ل': 'л', 'م': 'м', 'ن': 'н', 'ڭ': 'ң', 'و': 'о', 'پ': 'п', 'ر': 'р', 'س': 'с', 'ت': 'т', 'ۋ': 'у', 'ۇ': 'ұ', 'ف': 'ф', 'ح': 'х', 'خ': 'х', 'ھ': 'һ', 'چ': 'ч', 'ش': 'ш', 'ى': 'ы', 'ی': 'и' };
var SOFT = { а: 'ә', о: 'ө', ұ: 'ү', ы: 'і' };
/** 阿拉伯字母 → 西里尔（按 ٴ / ە ك گ 判断软词；元音和谐靠推测，仅作参考） */
function toCyr(s) {
  return String(s).split(/(\s+|-)/).map(function (w) {
    if (!/[؀-ۿ]/.test(w)) return w;
    var soft = /[ٴ-ٸەكگ]/.test(w);
    w = w.replace(/[ٵ-ٸ]/g, function (c) { return PRE[c]; }).replace(/[ٴءً-ٟ]/g, '');
    var o = '', V = 'аәеиоөұүыіуэюя';
    chars(w).forEach(function (ch) {
      if (ch === 'ي') { o += o && V.indexOf(o[o.length - 1]) >= 0 ? 'й' : 'и'; return; }
      var c = A2C[ch] !== undefined ? A2C[ch] : ch;
      if (soft && SOFT[c]) c = SOFT[c];
      o += c;
    });
    return o.charAt(0).toUpperCase() + o.slice(1);
  }).join('');
}
/** “另一种文字”的写法：西里尔⇄阿拉伯 */
function altScript(s) {
  s = String(s || '');
  return /[Ѐ-ӿ]/.test(s) ? toArab(s) : /[؀-ۿ]/.test(s) ? toCyr(s) : '';
}
/** 根据第一个强方向字符判断输入框方向 */
function dirOf(s, fallback) {
  var m = String(s || '').match(/[A-Za-zÀ-ɏЀ-ӿ一-鿿]|[؀-ۿ]/);
  if (!m) return fallback || 'ltr';
  return /[؀-ۿ]/.test(m[0]) ? 'rtl' : 'ltr';
}

module.exports = { nameKey: nameKey, toArab: toArab, toCyr: toCyr, altScript: altScript, dirOf: dirOf };

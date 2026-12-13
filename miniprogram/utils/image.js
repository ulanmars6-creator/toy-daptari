/* 礼单图片：使用当前界面语言；阿拉伯字母版从右到左排版。象牙白底 + 青金石蓝 + 金丝纹 */
var C = require('./core');
var font = require('./font');

var RLI = '⁧', PDI = '⁩';

function fit(g, s, w) {
  s = String(s);
  if (g.measureText(s).width <= w) return s;
  var tail = s.charAt(s.length - 1) === PDI;
  while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1);
  return s + '…' + (tail ? PDI : '');
}

function draw(canvas, x) {
  var R = C.rtl(), t = C.t;
  var F = R ? '"Noto Naskh Arabic", "Geeza Pro", serif' : '"PingFang SC", "Noto Sans SC", sans-serif';
  var FS = R ? F : '"Noto Serif SC", "Songti SC", Georgia, serif';
  var gs = C.giftsOf(x.id), tt = C.totals(gs);
  var W = 1080, Pd = 64, RH = R ? 92 : 80, HH = 360, H = HH + 110 + gs.length * RH + 300;
  var k = Math.min(1, Math.sqrt(14e6 / (W * H))); // 长礼单自动缩小，避免超出画布上限
  canvas.width = Math.floor(W * k); canvas.height = Math.floor(H * k);
  var g = canvas.getContext('2d');
  g.scale(k, k);
  var X = function (v) { return R ? W - v : v; };
  var A = function (a) { return R ? (a === 'left' ? 'right' : a === 'right' ? 'left' : a) : a; };
  var txt = function (s, x0, y0, align, f, col) { g.font = f; g.fillStyle = col; g.textAlign = A(align); g.fillText(R ? RLI + s + PDI : s, X(x0), y0); };
  var gold = function (x0, x1) { var gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, '#a8822f'); gr.addColorStop(0.45, '#f0d88f'); gr.addColorStop(0.6, '#c9a44c'); gr.addColorStop(1, '#a8822f'); return gr; };
  g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, W, H);
  var hg = g.createRadialGradient(W / 2, 0, 40, W / 2, 0, W); hg.addColorStop(0, '#17365c'); hg.addColorStop(0.6, '#0d2340');
  g.fillStyle = hg; g.fillRect(0, 0, W, HH);
  var orn = function (y, s) {
    g.strokeStyle = gold(0, W); g.lineWidth = 1.2 * s; g.lineCap = 'round';
    for (var cx = s * 32; cx < W + 40; cx += 64 * s) {
      g.beginPath();
      g.moveTo(cx, y + 22 * s); g.lineTo(cx, y + 13 * s);
      g.bezierCurveTo(cx, y + 7 * s, cx - 6 * s, y + 4 * s, cx - 11 * s, y + 5 * s); g.bezierCurveTo(cx - 16 * s, y + 6 * s, cx - 17 * s, y + 12 * s, cx - 13 * s, y + 13 * s); g.bezierCurveTo(cx - 10 * s, y + 14 * s, cx - 9 * s, y + 10 * s, cx - 11 * s, y + 9 * s);
      g.moveTo(cx, y + 13 * s);
      g.bezierCurveTo(cx, y + 7 * s, cx + 6 * s, y + 4 * s, cx + 11 * s, y + 5 * s); g.bezierCurveTo(cx + 16 * s, y + 6 * s, cx + 17 * s, y + 12 * s, cx + 13 * s, y + 13 * s); g.bezierCurveTo(cx + 10 * s, y + 14 * s, cx + 9 * s, y + 10 * s, cx + 11 * s, y + 9 * s);
      g.moveTo(cx + 30 * s, y + 9 * s); g.lineTo(cx + 26 * s, y + 13 * s); g.lineTo(cx + 30 * s, y + 17 * s); g.lineTo(cx + 34 * s, y + 13 * s); g.closePath();
      g.stroke();
    }
    g.lineWidth = 0.8 * s; g.beginPath(); g.moveTo(0, y + 22 * s); g.lineTo(W, y + 22 * s); g.moveTo(0, y + 24 * s); g.lineTo(W, y + 24 * s); g.stroke();
  };
  orn(HH - 58, 2);
  txt(C.stripIso(t('app')), W / 2, 86, 'center', '500 30px ' + FS, '#d9ccaa');
  g.fillStyle = gold(W / 2 - 60, W / 2 + 60); g.fillRect(W / 2 - 60, 108, 120, 1.5);
  g.font = '500 64px ' + FS; txt(fit(g, C.toyName(x), W - 2 * Pd), W / 2, 196, 'center', '500 64px ' + FS, gold(200, W - 200));
  g.font = '400 32px ' + F; txt(fit(g, C.fdate(x.date) + (x.place ? ' · ' + C.iso(x.place) : ''), W - 2 * Pd), W / 2, 252, 'center', '400 32px ' + F, '#f1e6c8');
  var y = HH + 64, hf = '600 28px ' + F;
  txt(t('imgNo'), Pd, y, 'left', hf, '#8c6a1c'); txt(t('imgName'), Pd + 90, y, 'left', hf, '#8c6a1c'); txt(t('imgGift'), W - Pd, y, 'right', hf, '#8c6a1c');
  y += 22; g.fillStyle = gold(Pd, W - Pd); g.fillRect(Pd, y, W - 2 * Pd, 1.5); y += 6;
  gs.forEach(function (r, i) {
    var by = y + RH / 2 + 12;
    txt(C.ltr(String(i + 1)), Pd + 10, by, 'left', '500 30px ' + FS, '#a8822f');
    g.font = '700 34px ' + F; txt(fit(g, C.iso(r.person) + (r.rel ? ' (' + C.lab('rel', r.rel) + ')' : ''), 500), Pd + 90, by, 'left', '700 34px ' + F, '#18202c');
    g.font = '700 34px ' + F; txt(fit(g, C.giftText(r), W - 2 * Pd - 620), W - Pd, by, 'right', '700 34px ' + F, '#0d2340');
    y += RH; g.fillStyle = '#e6dcc4'; g.fillRect(Pd, y - 1, W - 2 * Pd, 1);
  });
  y += 36; g.fillStyle = '#0d2340'; g.fillRect(Pd, y, W - 2 * Pd, 170);
  g.strokeStyle = gold(Pd, W - Pd); g.lineWidth = 1.2; g.strokeRect(Pd + 10, y + 10, W - 2 * Pd - 20, 150);
  txt(t('total') + ' · ' + t('people_n', gs.length), Pd + 40, y + 66, 'left', '400 32px ' + F, '#f1e6c8');
  g.font = '700 42px ' + F; txt(fit(g, C.mh(tt), W - 2 * Pd - 80), Pd + 40, y + 128, 'left', '700 42px ' + F, gold(Pd, W - Pd));
  orn(H - 58, 1.3);
}

module.exports = {
  draw: draw,
  /** 画到页面里的 <canvas type="2d">，返回临时图片路径 */
  toyImage: function (page, sel, x) {
    return font.ready().then(function () {
      return new Promise(function (resolve, reject) {
        wx.createSelectorQuery().in(page).select(sel).fields({ node: true, size: true }).exec(function (res) {
          var canvas = res && res[0] && res[0].node;
          if (!canvas) return reject(new Error('no canvas'));
          try { draw(canvas, x); } catch (e) { return reject(e); }
          wx.canvasToTempFilePath({ canvas: canvas, fileType: 'png', success: function (r) { resolve(r.tempFilePath); }, fail: reject });
        });
      });
    });
  }
};

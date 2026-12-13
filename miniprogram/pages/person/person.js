var P = require('../../utils/page');
var V = require('../../utils/views');
P({ vm: function (q) { var v = V.person(q); if (v.missing) setTimeout(function () { wx.navigateBack(); }, 0); return v; } });

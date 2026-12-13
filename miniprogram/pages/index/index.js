var P = require('../../utils/page');
var V = require('../../utils/views');
P({
  vm: function () { return V.home(); },
  onShareAppMessage: function () { return { title: this.data.T.app, path: '/pages/index/index' }; }
});

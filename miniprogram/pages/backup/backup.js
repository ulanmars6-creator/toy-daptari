/* 备份：导出文件发到微信聊天 / 复制文本；从聊天文件或粘贴文本恢复 */
var P = require('../../utils/page');
var V = require('../../utils/views');
var C = require('../../utils/core');
var A = require('../../utils/actions');
var F = require('../../utils/form');
var store = require('../../utils/store');
var sync = require('../../utils/sync');

P(Object.assign({
  data: { paste: '' },
  vm: function () { return V.backup(); },
  need: function () { return store.guard(); },
  /** 立即同步：先刷新显示“正在同步”，结束后再刷新 */
  syncNow: function () {
    if (!this.need()) return;
    var self = this; sync.resume();
    var p = sync.run(); self.refresh();
    p.then(function () { self.refresh(); });
  },
  /** 删除全部数据（本机 + 云端），二次确认 */
  wipe: function () {
    if (!this.need()) return;
    var self = this, T = this.data.T;
    this.confirm(T.wipeAsk, T.del, true).then(function (ok) {
      if (!ok) return;
      wx.showLoading({ title: '…', mask: true });
      sync.wipe().then(function () {
        wx.hideLoading(); wx.showToast({ title: T.wiped, icon: 'success' });
        wx.reLaunch({ url: '/pages/index/index' });
      }, function () { wx.hideLoading(); self.toast(T.netErr); });
    });
  },
  expFile: function () {
    if (!this.need()) return;
    var self = this, T = this.data.T, name = 'toy-daptari-' + C.today() + '.json', path = wx.env.USER_DATA_PATH + '/' + name;
    try { wx.getFileSystemManager().writeFileSync(path, A.backupJson(true), 'utf8'); } catch (e) { return this.toast(T.fileErr); }
    if (!wx.shareFileMessage) return this.toast(T.fileErr);
    wx.shareFileMessage({
      filePath: path, fileName: name,
      success: function () { A.markBackup(); self.refresh(); },
      fail: function (e) { if (!/cancel/.test((e && e.errMsg) || '')) self.toast(T.fileErr); }
    });
  },
  copyJson: function () {
    if (!this.need()) return;
    var self = this, T = this.data.T;
    wx.setClipboardData({ data: A.backupJson(false), success: function () { A.markBackup(); self.refresh(); wx.showToast({ title: T.copied, icon: 'none' }); } });
  },
  impFile: function () {
    if (!this.need()) return;
    var self = this;
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['json', 'txt'],
      success: function (r) {
        try { self.doImport(wx.getFileSystemManager().readFileSync(r.tempFiles[0].path, 'utf8')); } catch (e) { self.toast(self.data.T.badFile); }
      }
    });
  },
  pasteIn: function (e) { this.setData({ paste: e.detail.value }); },
  impPaste: function () { if (!this.need()) return; this.doImport(this.data.paste); },
  doImport: function (txt) {
    var self = this, T = this.data.T, d = A.parseBackup(txt);
    if (!d) return this.toast(T.badFile);
    wx.showActionSheet({
      alertText: C.stripIso(C.t('importAsk', d.toys.length, d.gifts.length)),
      itemList: [T.merge, T.replace],
      success: function (r) {
        var run = function () { A.importBackup(d, r.tapIndex === 1 ? 'replace' : 'merge'); wx.showToast({ title: T.restored, icon: 'success' }); self.setData({ paste: '' }); wx.reLaunch({ url: '/pages/index/index' }); };
        if (r.tapIndex === 1) self.confirm(T.confirmDel, T.replace, true).then(function (ok) { if (ok) run(); });
        else run();
      }
    });
  }
}, F.methods));

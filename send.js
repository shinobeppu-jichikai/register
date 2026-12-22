// 篠別府自治会 会長の［送る］の画面（ミニアプリを ?page=send で開いたとき。会長メニューの［送る］）
// 最初に「何を送るか」（週報・お知らせ・訃報）を選ぶ。訃報はここで選ぶときだけ見える（メニューに常に出さない）。
// GAS（Kaicho.js の sendGetFromLiff_）がLINEで本人と会長であることを確かめる。
// いまは選ぶと「準備中」と出るだけ（週報 → お知らせ → 訃報 の順に作る）。
window.startSend = function (ctx) {
  'use strict';
  var cfg = ctx.cfg, show = ctx.show, fail = ctx.fail;
  var $ = function (id) { return document.getElementById(id); };

  function post(body) {
    var idToken = liff.getIDToken();
    if (!idToken) return Promise.reject(new Error('IDトークンがありません'));
    body.idToken = idToken;
    return fetch(cfg.gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // 事前確認の通信を起こさない
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res.ok) { var e = new Error(res.error || 'うまくいきませんでした'); e.fromServer = true; throw e; }
      return res;
    });
  }

  var names = { shuho: '週報', oshirase: 'お知らせ', fuho: '訃報' };
  Array.prototype.forEach.call(document.querySelectorAll('#sSend [data-kind]'), function (b) {
    b.addEventListener('click', function () {
      $('sdMsg').textContent = '「' + names[b.getAttribute('data-kind')] + '」を送る画面は、準備中です。';
    });
  });

  $('loadingText').textContent = '読み込んでいます…';
  show('sLoading');
  post({ action: 'send_get' }).then(function (res) {
    $('sdName').textContent = res.name + 'さん（会長）';
    show('sSend');
  }).catch(function (e) {
    if (e && e.fromServer) fail(e.message);
    else fail('通信できませんでした。電波のよいところで、もう一度ためしてください。', e && e.message);
  });
};

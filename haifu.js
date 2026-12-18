// 篠別府自治会 紙の配布物の画面（ミニアプリを ?page=haifu で開いたとき）
// 広報つの・議会だより・健康カレンダーを、世帯ごとに［いる］［いらない］で選ぶ。
// ボタンは画面の上だけで切り替わり（待ち時間なし）、［送信する］で1回だけ送って画面を閉じる。
// GAS（Haifu.js）がLINEで本人を確かめて書き、終わったらトークに「変更しました」を送る。
window.startHaifu = function (ctx) {
  'use strict';
  var cfg = ctx.cfg, show = ctx.show, fail = ctx.fail;
  var $ = function (id) { return document.getElementById(id); };
  var ITEMS = [
    { key: 'koho', label: '広報つの' },
    { key: 'gikai', label: '議会だより' },
    { key: 'karenda', label: '健康カレンダー' }
  ];
  var YES = 'いる', NO = 'いらない';
  var values = {};      // 画面の上の今の選択
  var saved = {};       // GASに送った（または開いたときの）設定
  var buttons = {};   // key → {いる: button, いらない: button}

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

  // ---- 冊子ごとの［いる］［いらない］ ----
  var box = $('hItems');
  ITEMS.forEach(function (it) {
    var fs = document.createElement('fieldset');
    var lg = document.createElement('legend');
    lg.textContent = it.label;
    fs.appendChild(lg);
    var pair = document.createElement('div');
    pair.className = 'pair';
    buttons[it.key] = {};
    [YES, NO].forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt';
      b.addEventListener('click', function () { choose(it, v); });
      pair.appendChild(b);
      buttons[it.key][v] = b;
    });
    fs.appendChild(pair);
    box.appendChild(fs);
  });

  function render() {
    ITEMS.forEach(function (it) {
      [YES, NO].forEach(function (v) {
        var b = buttons[it.key][v];
        var on = values[it.key] === v;
        b.className = 'opt' + (on ? ' sel' : '');
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.textContent = (on ? '✓ ' : '') + v;
      });
    });
  }

  function dirty() {
    return ITEMS.some(function (it) { return values[it.key] !== saved[it.key]; });
  }

  function choose(it, v) {
    values[it.key] = v;
    render();
    $('hClose').textContent = dirty() ? '送信する' : '閉じる';
  }

  // 送る。画面を閉じても届くよう sendBeacon を使う（だめなら keepalive の fetch）
  // GASは変わったものだけ書き、終わったらトークに「変更しました」を送る（Haifu.js）
  // 画面から離れただけ（アプリの切り替え等）でも送る。戻って選び直したら、また送る
  function send() {
    if (!dirty()) return;
    var idToken = liff.getIDToken();
    if (!idToken) return;
    ITEMS.forEach(function (it) { saved[it.key] = values[it.key]; });
    $('hClose').textContent = '閉じる';
    var body = JSON.stringify({ action: 'haifu_save', idToken: idToken, values: values });
    var ok = false;
    try { ok = navigator.sendBeacon(cfg.gasUrl, new Blob([body], { type: 'text/plain;charset=UTF-8' })); } catch (e) { ok = false; }
    if (!ok) {
      fetch(cfg.gasUrl, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body })
        .catch(function () { /* 結果はトークの知らせで分かる */ });
    }
  }

  function closeWin() {
    if (liff.isInClient()) liff.closeWindow(); else window.close();
  }

  $('hClose').addEventListener('click', function () {
    if (!dirty()) { closeWin(); return; }
    send();
    // 閉じられない環境（ブラウザで開いた等）のために、送ったことを画面にも出す
    $('doneTitle').textContent = '送信しました';
    $('doneText').innerHTML = '変更が済んだら、<br>トークでお知らせします。';
    show('sDone');
    setTimeout(closeWin, 400);
  });
  // ［送信する］を押さずに閉じたときも送る（閉じる＝送信）
  window.addEventListener('pagehide', send);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') send();
  });

  // ---- 読み込み ----
  $('loadingText').textContent = '読み込んでいます…';
  show('sLoading');
  post({ action: 'haifu_get' }).then(function (res) {
    values = res.values;
    ITEMS.forEach(function (it) { saved[it.key] = res.values[it.key]; });
    $('hhName').textContent = res.name + 'さんの世帯の設定です。';
    render();
    show('sHaifu');
  }).catch(function (e) {
    if (e && e.fromServer) fail(e.message);
    else fail('通信できませんでした。電波のよいところで、もう一度ためしてください。', e && e.message);
  });
};

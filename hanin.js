// 篠別府自治会 班員へのお知らせの画面（ミニアプリを ?page=hanin で開いたとき。班長メニューの［班員へ］）
// 文を書く → ［見本を見る］で届く形を見る → ［送る］。×で閉じたら送らない。
// GAS（Hancho.js）がLINEで本人と班長であることを確かめてから、自分の班の登録済みの人へ送る（設計 04_お知らせ）。
window.startHanin = function (ctx) {
  'use strict';
  var cfg = ctx.cfg, show = ctx.show, fail = ctx.fail;
  var $ = function (id) { return document.getElementById(id); };
  var info = null;          // GASが返した {han, header, count, maxLen}
  var requestId = '';       // 二度押し・通信のやり直しで二重に送らないための印
  var sending = false;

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

  function onErr(e) {
    if (e && e.fromServer) fail(e.message);
    else fail('通信できませんでした。電波のよいところで、もう一度ためしてください。', e && e.message);
  }

  function text() { return $('hnText').value.replace(/\r\n/g, '\n').trim(); }

  function update() {
    var n = text().length;
    var over = n > info.maxLen;
    $('hnLen').textContent = n + '／' + info.maxLen + '字';
    $('hnLen').className = 'count' + (over ? ' over' : '');
    $('hnNext').disabled = !n || over || !info.count;
  }

  $('hnText').addEventListener('input', update);

  $('hnNext').addEventListener('click', function () {
    if (!text()) return;
    $('hnPreview').textContent = info.header + '\n\n' + text();
    $('hnErr').style.display = 'none';
    requestId = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    show('sHaninPreview');
  });

  $('hnBack').addEventListener('click', function () { show('sHanin'); });

  $('hnSend').addEventListener('click', function () {
    if (sending) return;
    sending = true;
    $('hnSend').disabled = true;
    $('hnBack').disabled = true;
    $('loadingText').textContent = '送っています…';
    show('sLoading');
    post({ action: 'hanin_send', text: text(), requestId: requestId }).then(function (res) {
      $('doneTitle').textContent = '送りました';
      $('doneText').innerHTML = '';
      $('doneText').appendChild(document.createTextNode(info.han + 'の' + res.count + '人に届けました。'));
      $('doneText').appendChild(document.createElement('br'));
      $('doneText').appendChild(document.createTextNode('ご自分のトークにも届きます。'));
      show('sDone');
    }).catch(function (e) {
      // 書いた文を消さないよう、見本の画面に戻して理由を出す（送れたかわからないときは同じ印で送り直せる）
      sending = false;
      $('hnSend').disabled = false;
      $('hnBack').disabled = false;
      var m = e && e.fromServer ? e.message : '通信できませんでした。電波のよいところで、もう一度［送る］を押してください。';
      $('hnErr').textContent = m;
      $('hnErr').style.display = 'block';
      show('sHaninPreview');
    });
  });

  // ---- 読み込み ----
  $('loadingText').textContent = '読み込んでいます…';
  show('sLoading');
  post({ action: 'hanin_get' }).then(function (res) {
    info = res;
    $('hnTo').textContent = res.han + 'の班員へ送ります';
    var c = res.count
      ? 'LINEに登録済みの ' + res.count + '人（ご自分を含む）に届きます。登録していない方には届きません。'
      : res.han + 'には、LINEに登録済みの方がまだいません。';
    $('hnCount').textContent = c;
    $('hnCount2').textContent = c;
    update();
    show('sHanin');
  }).catch(onErr);
};

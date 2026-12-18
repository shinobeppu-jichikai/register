// 篠別府自治会 紙の配布物の画面（ミニアプリを ?page=haifu で開いたとき）
// 広報つの・議会だより・健康カレンダーを、世帯ごとに［いる］［いらない］で切り替える。押すとすぐ保存する。
// 読み書きはGAS（Haifu.js）。IDトークンを付けて送り、GASがLINEで本人を確かめる。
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
  var values = {};
  var busy = false;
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

  function render(savingKey, savingValue) {
    ITEMS.forEach(function (it) {
      [YES, NO].forEach(function (v) {
        var b = buttons[it.key][v];
        var on = values[it.key] === v;
        var saving = savingKey === it.key && savingValue === v;
        b.className = 'opt' + (on ? ' sel' : '') + (saving ? ' busy' : '');
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.disabled = !!savingKey;
        b.textContent = '';
        if (saving) {
          var sp = document.createElement('span');
          sp.className = 'mini';
          sp.setAttribute('aria-hidden', 'true');
          b.appendChild(sp);
          b.appendChild(document.createTextNode('保存中'));
        } else {
          b.appendChild(document.createTextNode((on ? '✓ ' : '') + v));
        }
      });
    });
  }

  function message(text, ng) {
    var m = $('hSaved');
    m.textContent = text;
    m.className = 'saved' + (ng ? ' ng' : '');
  }

  function choose(it, v) {
    if (busy || values[it.key] === v) return;
    busy = true;
    message('');
    render(it.key, v);
    post({ action: 'haifu_set', i: it.key, v: v }).then(function (res) {
      values = res.values;
      busy = false;
      render();
      message(it.label + 'を「' + v + '」にしました');
    }).catch(function (e) {
      busy = false;
      render();
      message(e && e.fromServer ? e.message : '保存できませんでした。もう一度押してください。', true);
    });
  }

  $('hClose').addEventListener('click', function () {
    if (liff.isInClient()) liff.closeWindow(); else window.close();
  });

  // ---- 読み込み ----
  $('loadingText').textContent = '読み込んでいます…';
  show('sLoading');
  post({ action: 'haifu_get' }).then(function (res) {
    values = res.values;
    $('hhName').textContent = res.name + 'さんの世帯の設定です。';
    render();
    show('sHaifu');
  }).catch(function (e) {
    if (e && e.fromServer) fail(e.message);
    else fail('通信できませんでした。電波のよいところで、もう一度ためしてください。', e && e.message);
  });
};

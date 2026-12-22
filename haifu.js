// 篠別府自治会 紙の配布物の画面（ミニアプリを ?page=haifu で開いたとき）
// 冊子（広報つの・議会だより・健康カレンダー）・週報・回覧・御幣・御札・人形を、世帯ごとに［いる］［いらない］で選ぶ。
// ボタンは画面の上だけで切り替わり（待ち時間なし）、［送信する］で1回だけ送って画面を閉じる。×で閉じたら変更なし。
// GAS（Haifu.js）がLINEで本人を確かめて書き、終わったらトークに「変更しました」を送る。
// 項目は GAS が返したもの（連絡簿に列があるもの）だけを出す。値が空（未回答）の項目は、どちらにも✓を付けない。
window.startHaifu = function (ctx) {
  'use strict';
  var cfg = ctx.cfg, show = ctx.show, fail = ctx.fail;
  var $ = function (id) { return document.getElementById(id); };
  // 値段は 2026-12-19 安藤さん。変わったらここを直す
  var GROUPS = [
    {
      title: '冊子と週報・回覧',
      note: '冊子は、班長さんがお届けしているものです。週報・回覧は、紙の週報と回覧板です。',
      items: [
        { key: 'koho', label: '広報つの' },
        { key: 'gikai', label: '議会だより' },
        { key: 'karenda', label: '健康カレンダー' },
        { key: 'kairan', label: '週報・回覧' }
      ]
    },
    {
      title: '御幣・御札・人形',
      note: '冬祭りから年末にかけて、要るかどうかをお聞きしているものです。',
      items: [
        // 御幣は本数を選ぶ（2026-12-22 安藤さん決定。［－］［＋］、0〜10本。まだ選んでいなければ空欄のまま）
        { key: 'gohei_l', label: '御幣（大）', price: '1本120円', count: true },
        { key: 'gohei_s', label: '御幣（小）', price: '1本80円', count: true },
        { key: 'ofuda_ise', label: '御札（伊勢）', price: '1,000円' },
        { key: 'ofuda_ichi', label: '御札（一ノ宮）' },
        { key: 'ningyo', label: '人形' }
      ]
    }
  ];
  var YES = 'いる', NO = 'いらない';
  var COUNT_MAX = 10;
  var items = [];       // 画面に出した項目
  var values = {};      // 画面の上の今の選択（'いる'|'いらない'|''）
  var saved = {};       // GASに送った（または開いたときの）設定
  var buttons = {};     // key → {いる: button, いらない: button}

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

  // ---- 項目ごとの［いる］［いらない］（GASが返した項目だけ） ----
  function build(res) {
    var box = $('hItems');
    box.textContent = '';
    GROUPS.forEach(function (g) {
      var list = g.items.filter(function (it) { return Object.prototype.hasOwnProperty.call(res.values, it.key); });
      if (!list.length) return;
      var h = document.createElement('div');
      h.className = 'lead';
      h.style.marginTop = '6px';
      h.textContent = g.title;
      box.appendChild(h);
      var n = document.createElement('p');
      n.className = 'note';
      n.textContent = g.note;
      box.appendChild(n);
      list.forEach(function (it) {
        items.push(it);
        var fs = document.createElement('fieldset');
        var lg = document.createElement('legend');
        lg.textContent = it.label + (it.price ? '　' + it.price : '');
        fs.appendChild(lg);
        if (it.count) {
          // ［－］ 本数 ［＋］
          var row = document.createElement('div');
          row.style.cssText = 'display:grid;grid-template-columns:1fr 1.4fr 1fr;gap:10px;align-items:center';
          var minus = document.createElement('button'), plus = document.createElement('button'), show = document.createElement('div');
          minus.type = plus.type = 'button';
          minus.className = plus.className = 'opt';
          minus.textContent = '－';
          plus.textContent = '＋';
          minus.setAttribute('aria-label', it.label + 'を1本へらす');
          plus.setAttribute('aria-label', it.label + 'を1本ふやす');
          show.style.cssText = 'text-align:center;font-size:26px;font-weight:700';
          show.setAttribute('aria-live', 'polite');
          minus.addEventListener('click', function () { step(it, -1); });
          plus.addEventListener('click', function () { step(it, 1); });
          row.appendChild(minus); row.appendChild(show); row.appendChild(plus);
          buttons[it.key] = { minus: minus, plus: plus, show: show };
          fs.appendChild(row);
          box.appendChild(fs);
          return;
        }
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
    });
  }

  function render() {
    items.forEach(function (it) {
      if (it.count) {
        var b = buttons[it.key], v = values[it.key];
        b.show.textContent = v === '' ? '選んでいません' : v + '本';
        b.show.style.fontSize = v === '' ? '18px' : '26px';
        b.show.style.color = v === '' ? '#57606a' : '#1f2328';
        b.minus.disabled = v === '0';
        b.plus.disabled = v !== '' && Number(v) >= COUNT_MAX;
        return;
      }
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
    return items.some(function (it) { return values[it.key] !== saved[it.key]; });
  }

  // 本数：まだ選んでいないときは、［＋］で1本、［－］で0本（いらない）
  function step(it, d) {
    var v = values[it.key];
    var n = v === '' ? (d > 0 ? 1 : 0) : Math.max(0, Math.min(COUNT_MAX, Number(v) + d));
    choose(it, String(n));
  }

  function choose(it, v) {
    values[it.key] = v;
    render();
    $('hClose').textContent = dirty() ? '送信する' : '閉じる';
  }

  // 送る。画面を閉じても届くよう sendBeacon を使う（だめなら keepalive の fetch）
  // GASは変わったものだけ書き、終わったらトークに「変更しました」を送る（Haifu.js）
  function send() {
    if (!dirty()) return;
    var idToken = liff.getIDToken();
    if (!idToken) return;
    items.forEach(function (it) { saved[it.key] = values[it.key]; });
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
  // ［送信する］を押さずに×などで閉じたときは送らない（変更なし。2026-12-18 安藤さん決定）

  // ---- 読み込み ----
  $('loadingText').textContent = '読み込んでいます…';
  show('sLoading');
  post({ action: 'haifu_get' }).then(function (res) {
    build(res);
    items.forEach(function (it) {
      var v = res.values[it.key];
      values[it.key] = v === YES || v === NO || (it.count && /^\d+$/.test(String(v))) ? String(v) : '';
      saved[it.key] = values[it.key];
    });
    $('hhName').textContent = res.name + 'さんの世帯の設定です。';
    render();
    show('sHaifu');
  }).catch(function (e) {
    if (e && e.fromServer) fail(e.message);
    else fail('通信できませんでした。電波のよいところで、もう一度ためしてください。', e && e.message);
  });
};

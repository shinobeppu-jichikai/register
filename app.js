// 篠別府自治会 登録の画面（LIFF）
// 見本：claude.ai の「篠別府自治会 LINE登録の見本」（12/11 安藤さんと決めた見た目と動き）
(function () {
  'use strict';
  var cfg = window.APP_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };

  var page = (function () {
    var q = new URLSearchParams(location.search);
    var p = q.get('page');
    var st = q.get('liff.state');
    if (!p && st) p = new URLSearchParams(st.replace(/^[^?]*\?/, '')).get('page');
    return p || '';
  })();

  var state = { han: 0, autoSei: true, autoMei: true };
  var reading = '';

  function show(id) {
    ['sLoading', 'sForm', 'sDone', 'sHaifu', 'sHanin', 'sHaninPreview', 'sSend', 'sError'].forEach(function (s) {
      $(s).classList.toggle('on', s === id);
    });
  }
  // detail は原因を調べるための手がかり（小さく出す）
  function fail(msg, detail) {
    $('errorText').textContent = msg;
    $('errorDetail').textContent = detail ? '（' + detail + '）' : '';
    show('sError');
  }

  var toHira = function (v) {
    return v.replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
  };
  var trim = function (v) { return v.replace(/[\s　]/g, ''); };

  // ---- 班のボタン（3列×3段） ----
  var hanBox = $('hans');
  for (var n = 1; n <= 9; n++) {
    (function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'han';
      b.textContent = n + '班';
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { state.han = n; render(); });
      hanBox.appendChild(b);
    })(n);
  }

  // ---- 入力欄 ----
  var sei = $('sei'), mei = $('mei'), seiKana = $('seiKana'), meiKana = $('meiKana');

  // 変換する前のひらがなを拾って、ふりがなに入れる
  function wireKana(src, dst, autoKey) {
    src.addEventListener('compositionstart', function () { reading = ''; });
    src.addEventListener('compositionupdate', function (e) {
      var d = trim(toHira(e.data || ''));
      if (/^[ぁ-ゖー]+$/.test(d)) reading = d;
    });
    src.addEventListener('compositionend', function () {
      var r = reading; reading = '';
      if (r && state[autoKey]) dst.value = dst.value + r;
      render();
    });
    src.addEventListener('input', function () {
      if (src.value === '' && state[autoKey]) dst.value = '';
      render();
    });
    dst.addEventListener('input', function () {
      var v = toHira(dst.value);
      if (v !== dst.value) dst.value = v;
      state[autoKey] = v === '';   // 本人が直したら、もう自動では書き換えない
      render();
    });
  }
  wireKana(sei, seiKana, 'autoSei');
  wireKana(mei, meiKana, 'autoMei');

  function values() {
    return {
      han: state.han,
      sei: trim(sei.value), mei: trim(mei.value),
      seiKana: trim(seiKana.value), meiKana: trim(meiKana.value)
    };
  }

  function render() {
    var v = values();
    // 班
    Array.prototype.forEach.call(hanBox.children, function (b, i) {
      var on = state.han === i + 1;
      b.className = 'han' + (on ? ' sel' : state.han ? ' dim' : '');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    // 次に入れる欄を緑の枠に
    var next = !v.han ? '' : !v.sei ? 'sei' : !v.mei ? 'mei' : !v.seiKana ? 'seiKana' : !v.meiKana ? 'meiKana' : '';
    var checkKana = v.han && v.sei && v.mei;
    sei.classList.toggle('next', next === 'sei');
    mei.classList.toggle('next', next === 'mei');
    seiKana.classList.toggle('next', next === 'seiKana' || !!checkKana);
    meiKana.classList.toggle('next', next === 'meiKana' || !!checkKana);

    var kanaError = /[^ぁ-ゖー]/.test(v.seiKana + v.meiKana);
    $('kanaErr').style.display = kanaError ? 'block' : 'none';
    var ready = v.han && v.sei && v.mei && v.seiKana && v.meiKana && !kanaError;

    var box = $('summary');
    box.textContent = '';
    if (ready) {
      var b1 = document.createElement('b'); b1.textContent = v.han + '班'; b1.style.marginRight = '0.6em';
      var b2 = document.createElement('b'); b2.style.display = 'inline-block';
      b2.textContent = v.sei + ' ' + v.mei + '（' + v.seiKana + ' ' + v.meiKana + '）さん';
      box.appendChild(b1); box.appendChild(b2);
      box.appendChild(document.createElement('br'));
      box.appendChild(document.createTextNode('として登録します。'));
    } else {
      var s = document.createElement('span'); s.className = 'hint';
      s.textContent = !v.han ? '班を選んでください。' : (!v.sei || !v.mei) ? '漢字のお名前を入れてください。' : 'ふりがなを確かめてください。';
      box.appendChild(s);
    }
    $('submit').disabled = !ready;
  }

  // ---- 送信 ----
  $('submit').addEventListener('click', function () {
    var v = values();
    var idToken = liff.getIDToken();
    if (!idToken) { fail('LINEの確認ができませんでした。画面を閉じて、もう一度［登録する］を押してください。'); return; }
    $('loadingText').textContent = '送信しています…';
    show('sLoading');
    v.action = 'register';
    v.idToken = idToken;
    fetch(cfg.gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // GASへは text/plain で送る（事前確認の通信を起こさない）
      body: JSON.stringify(v)
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res.ok) { fail(res.error || '登録できませんでした。'); return; }
      if (res.result === 'registered') {
        $('doneTitle').textContent = '登録が完了しました';
        $('doneText').textContent = 'トーク画面の下のメニューをお使いください。';
      } else {
        $('doneTitle').textContent = '受け付けました';
        $('doneText').innerHTML = '確認ができしだい、<br>LINEでお知らせします。';
      }
      show('sDone');
    }).catch(function (e) {
      fail('通信できませんでした。電波のよいところで、もう一度ためしてください。', errText(e));
    });
  });

  $('close').addEventListener('click', function () {
    if (liff.isInClient()) liff.closeWindow(); else window.close();
  });
  $('sdClose').addEventListener('click', function () {
    if (liff.isInClient()) liff.closeWindow(); else window.close();
  });
  $('retry').addEventListener('click', function () {
    if (page === 'haifu' || page === 'hanin' || page === 'send') location.reload(); else { show('sForm'); render(); }
  });

  function errText(e) {
    if (!e) return '';
    return [e.code, e.message].filter(Boolean).join(' ') || String(e);
  }

  // ---- 起動 ----
  // どの画面か：?page=haifu なら紙の配布物、?page=hanin なら班員へのお知らせ（班長）。LINEから開いた直後は liff.state=?page=haifu の形で届く
  var titles = { haifu: '篠別府自治会　紙の配布物', hanin: '篠別府自治会　班員へのお知らせ', send: '篠別府自治会　会長から送る' };
  if (titles[page]) {
    document.title = titles[page];
    Array.prototype.forEach.call(document.querySelectorAll('.head'), function (h) { h.textContent = titles[page]; });
  } else {
    document.title = '篠別府自治会　登録';
  }
  if (!cfg.liffId) { fail('準備中です（LIFF IDが未設定）。'); return; }
  liff.init({ liffId: cfg.liffId }).then(function () {
    if (!liff.isLoggedIn()) { liff.login(); return; }
    if (page === 'haifu') { window.startHaifu({ cfg: cfg, show: show, fail: fail }); return; }
    if (page === 'hanin') { window.startHanin({ cfg: cfg, show: show, fail: fail }); return; }
    if (page === 'send') { window.startSend({ cfg: cfg, show: show, fail: fail }); return; }
    render();
    show('sForm');
  }).catch(function (e) {
    fail('LINEの中で開いてください。', 'init ' + errText(e));
  });
})();

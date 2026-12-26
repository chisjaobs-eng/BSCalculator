(function () {
  'use strict';

  /* ================= 原生桥 ================= */
  var N = window.BSNative || null;
  function nativeCall(name, arg) {
    try { if (N && typeof N[name] === 'function') { return N[name](arg); } } catch (e) {}
    return null;
  }

  /* ================= 设置 ================= */
  var LS_SET = 'bsCalc.settings.v1';
  var LS_HIS = 'bsCalc.history.v1';
  var settings = {
    theme: 'auto',
    vibrate: true,
    sound: true,
    decimals: 6,
    group: true,
    angle: 'deg',
    mode: 'classic'
  };

  function loadSettings() {
    try {
      var raw = localStorage.getItem(LS_SET);
      if (raw) {
        var o = JSON.parse(raw);
        for (var k in settings) {
          if (o && o[k] !== undefined && o[k] !== null) settings[k] = o[k];
        }
      }
    } catch (e) {}
  }
  function saveSettings() {
    try { localStorage.setItem(LS_SET, JSON.stringify(settings)); } catch (e) {}
  }

  /* ================= 状态 ================= */
  var state = {
    tokens: [],
    cur: '',
    lastExpr: '',
    lastVal: null,
    inv: false,
    angle: 'deg',
    errMsg: ''
  };

  var history = [];

  /* ================= DOM ================= */
  var app = document.getElementById('app');
  var exprEl = document.getElementById('expr');
  var resultEl = document.getElementById('result');
  var histList = document.getElementById('histList');
  var sheetSettings = document.getElementById('sheetSettings');
  var sheetHistory = document.getElementById('sheetHistory');
  var alertMask = document.getElementById('alertMask');
  var alertTitle = document.getElementById('alertTitle');
  var alertBody = document.getElementById('alertBody');
  var alertActions = document.getElementById('alertActions');
  var keyAngle = document.getElementById('keyAngle');
  var keyInv = document.getElementById('keyInv');

  /* ================= 数值格式化 ================= */
  function trimZeros(s) {
    if (s.indexOf('.') >= 0) {
      s = s.replace(/0+$/, '').replace(/\.$/, '');
    }
    return s;
  }

  function groupDigits(str) {
    if (!settings.group) return str;
    var neg = str.charAt(0) === '-';
    var s = neg ? str.slice(1) : str;
    var parts = s.split('.');
    var ip = parts[0];
    ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var out = ip + (parts.length > 1 ? '.' + parts[1] : '');
    return (neg ? '-' : '') + out;
  }

  function fmtDisplay(str) {
    if (str === '' || str === '-') return str === '-' ? '-' : '0';
    var s = str;
    var expPart = '';
    if (s.indexOf('e') >= 0) {
      var seg = s.split('e');
      s = seg[0];
      expPart = 'e' + seg[1];
    }
    var neg = s.charAt(0) === '-';
    if (neg) s = s.slice(1);
    var parts = s.split('.');
    var ip = parts[0] === '' ? '0' : parts[0];
    if (settings.group) ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var out = ip;
    if (parts.length > 1) out += '.' + parts[1];
    else if (str.indexOf('.') >= 0) out += '.';
    return (neg ? '-' : '') + out + expPart;
  }

  function fmtResult(n) {
    if (typeof n !== 'number' || isNaN(n)) return '错误';
    if (!isFinite(n)) return n > 0 ? '∞' : '-∞';
    if (n === 0) return '0';
    var abs = Math.abs(n);
    var dec = settings.decimals;
    var s;
    if (abs >= 1e12 || abs < 1e-9) {
      s = n.toExponential(Math.min(dec, 6));
      var seg = s.split('e');
      seg[0] = trimZeros(seg[0]);
      return seg[0] + 'e' + seg[1];
    }
    s = n.toFixed(dec);
    s = trimZeros(s);
    if (s === '-0') s = '0';
    return groupDigits(s);
  }

  function fmtRaw(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '0';
    if (n === 0) return '0';
    var abs = Math.abs(n);
    if (abs >= 1e15 || abs < 1e-9) return String(n);
    var s = parseFloat(n.toPrecision(12));
    return String(s);
  }

  /* ================= 数学函数 ================= */
  function factorial(n) {
    if (!isFinite(n)) throw new Error('数值无效');
    if (n < 0) throw new Error('负数没有阶乘');
    if (Math.abs(n - Math.round(n)) > 1e-9) throw new Error('阶乘需要整数');
    n = Math.round(n);
    if (n > 170) throw new Error('数值过大');
    var r = 1;
    for (var i = 2; i <= n; i++) r *= i;
    return r;
  }

  function callFn(name, x, angle) {
    var rad = (angle === 'deg') ? x * Math.PI / 180 : x;
    switch (name) {
      case 'sin': return Math.sin(rad);
      case 'cos': return Math.cos(rad);
      case 'tan':
        if (Math.abs(Math.cos(rad)) < 1e-14) throw new Error('该角度无定义');
        return Math.tan(rad);
      case 'asin':
        if (x < -1 || x > 1) throw new Error('定义域为 -1~1');
        var a1 = Math.asin(x);
        return angle === 'deg' ? a1 * 180 / Math.PI : a1;
      case 'acos':
        if (x < -1 || x > 1) throw new Error('定义域为 -1~1');
        var a2 = Math.acos(x);
        return angle === 'deg' ? a2 * 180 / Math.PI : a2;
      case 'atan':
        var a3 = Math.atan(x);
        return angle === 'deg' ? a3 * 180 / Math.PI : a3;
      case 'ln':
        if (x <= 0) throw new Error('定义域需大于 0');
        return Math.log(x);
      case 'log':
        if (x <= 0) throw new Error('定义域需大于 0');
        return Math.log(x) / Math.LN10;
      case 'sqrt':
        if (x < 0) throw new Error('负数不能开方');
        return Math.sqrt(x);
      case 'exp': return Math.exp(x);
      case 'pow10': return Math.pow(10, x);
    }
    throw new Error('未知函数');
  }

  /* ================= 解析器 ================= */
  function Parser(list, angle) {
    this.L = list;
    this.i = 0;
    this.angle = angle;
  }
  Parser.prototype.peek = function () { return this.L[this.i]; };
  Parser.prototype.next = function () { return this.L[this.i++]; };

  Parser.prototype.parseExpr = function () {
    var v = this.parseTerm();
    for (;;) {
      var tk = this.peek();
      if (tk && tk.t === 'op' && (tk.v === '+' || tk.v === '-')) {
        this.next();
        var r = this.parseTerm();
        v = (tk.v === '+') ? v + r : v - r;
      } else break;
    }
    return v;
  };

  Parser.prototype.parseTerm = function () {
    var v = this.parseUnary();
    for (;;) {
      var tk = this.peek();
      if (tk && tk.t === 'op' && (tk.v === '*' || tk.v === '/')) {
        this.next();
        var r = this.parseUnary();
        if (tk.v === '/') {
          if (r === 0) throw new Error('不能除以 0');
          v = v / r;
        } else v = v * r;
      } else if (tk && (tk.t === 'num' || tk.t === '(' || tk.t === 'fn' || tk.t === 'const')) {
        var r2 = this.parseUnary();
        v = v * r2;
      } else break;
    }
    return v;
  };

  Parser.prototype.parseUnary = function () {
    var tk = this.peek();
    if (tk && tk.t === 'op' && tk.v === '-') { this.next(); return -this.parseUnary(); }
    if (tk && tk.t === 'op' && tk.v === '+') { this.next(); return this.parseUnary(); }
    return this.parsePower();
  };

  Parser.prototype.parsePower = function () {
    var base = this.parsePrimary();
    var tk = this.peek();
    if (tk && tk.t === 'op' && tk.v === '^') {
      this.next();
      var ex = this.parseUnary();
      var r = Math.pow(base, ex);
      if (isNaN(r)) throw new Error('结果无效');
      return r;
    }
    return base;
  };

  Parser.prototype.parsePrimary = function () {
    var tk = this.next();
    if (!tk) throw new Error('表达式不完整');
    if (tk.t === 'num') {
      var v = parseFloat(tk.v);
      if (isNaN(v)) throw new Error('数字有误');
      return v;
    }
    if (tk.t === 'const') return tk.v === 'π' ? Math.PI : Math.E;
    if (tk.t === '(') {
      var inner = this.parseExpr();
      var c = this.next();
      if (!c || c.t !== ')') throw new Error('括号不匹配');
      return inner;
    }
    if (tk.t === 'fn') {
      var n = this.next();
      if (!n || n.t !== '(') throw new Error('表达式有误');
      var arg = this.parseExpr();
      var cl = this.next();
      if (!cl || cl.t !== ')') throw new Error('括号不匹配');
      return callFn(tk.v, arg, this.angle);
    }
    throw new Error('表达式有误');
  };

  function buildList() {
    var list = [];
    for (var i = 0; i < state.tokens.length; i++) {
      list.push({ t: state.tokens[i].t, v: state.tokens[i].v });
    }
    if (state.cur !== '' && state.cur !== '-' && state.cur !== '.') {
      list.push({ t: 'num', v: state.cur });
    }
    var open = 0;
    for (var j = 0; j < list.length; j++) {
      if (list[j].t === '(') open++;
      else if (list[j].t === ')') open--;
    }
    while (open-- > 0) list.push({ t: ')' });
    return list;
  }

  function evaluateList(list) {
    if (!list || !list.length) throw new Error('表达式不完整');
    var p = new Parser(list, state.angle);
    var v = p.parseExpr();
    if (p.i < list.length) throw new Error('表达式有误');
    if (typeof v !== 'number' || isNaN(v) || !isFinite(v)) throw new Error('结果无效');
    return v;
  }

  /* ================= 渲染 ================= */
  function fnLabel(name) {
    var map = {
      sin: 'sin', cos: 'cos', tan: 'tan',
      asin: 'sin⁻¹', acos: 'cos⁻¹', atan: 'tan⁻¹',
      ln: 'ln', log: 'log', sqrt: '√', exp: 'eˣ', pow10: '10ˣ'
    };
    return map[name] || name;
  }

  function opLabel(op) {
    if (op === '*') return '×';
    if (op === '/') return '÷';
    if (op === '-') return '−';
    return op;
  }

  function isValueTail(tk) {
    return tk && (tk.t === 'num' || tk.t === ')' || tk.t === 'const');
  }

  function renderExpr() {
    var s = '';
    for (var i = 0; i < state.tokens.length; i++) {
      var tk = state.tokens[i];
      var prev = (i > 0) ? state.tokens[i - 1] : null;
      var implicitMul = prev && isValueTail(prev) &&
        (tk.t === 'fn' || tk.t === '(' || tk.t === 'const');
      if (implicitMul) s += ' × ';
      if (tk.t === 'num') s += groupDigits(tk.v);
      else if (tk.t === 'op') s += ' ' + opLabel(tk.v) + ' ';
      else if (tk.t === 'fn') s += fnLabel(tk.v);
      else if (tk.t === '(') s += '(';
      else if (tk.t === ')') s += ')';
      else if (tk.t === 'const') s += tk.v;
    }
    if (state.cur !== '') {
      var prev = state.tokens[state.tokens.length - 1];
      if (s !== '' && isValueTail(prev)) s += ' × ';
      s += fmtDisplay(state.cur);
    }
    return s;
  }

  function autoShrink() {
    var text = resultEl.textContent || '';
    var base = Math.min(window.innerWidth * 0.105, 54);
    if (text.length > 9) {
      var f = Math.max(19, base * 9 / text.length);
      resultEl.style.fontSize = f.toFixed(1) + 'px';
    } else {
      resultEl.style.fontSize = '';
    }
  }

  function updateUI() {
    var exprText = state.lastExpr || renderExpr();
    exprEl.textContent = exprText;

    resultEl.classList.remove('error');
    var resText;

    if (state.errMsg) {
      resultEl.classList.add('error');
      resText = state.errMsg;
    } else if (state.cur !== '') {
      resText = fmtDisplay(state.cur);
    } else if (state.tokens.length) {
      try {
        var v = evaluateList(buildList());
        resText = fmtResult(v);
      } catch (e) {
        resText = state.lastVal !== null ? fmtResult(state.lastVal) : '0';
      }
    } else if (state.lastVal !== null) {
      resText = fmtResult(state.lastVal);
    } else {
      resText = '0';
    }

    resultEl.textContent = resText;
    autoShrink();
    updateInvLabels();
  }

  function updateInvLabels() {
    var fns = document.querySelectorAll('[data-act="fn"][data-inv]');
    for (var i = 0; i < fns.length; i++) {
      var el = fns[i];
      var normal = el.getAttribute('data-fn');
      var inv = el.getAttribute('data-inv');
      el.textContent = state.inv ? fnLabel(inv) : fnLabel(normal);
    }
    if (keyInv) keyInv.classList.toggle('on', state.inv);
  }

  /* ================= 反馈 ================= */
  var actx = null;
  function feedback() {
    if (settings.vibrate) nativeCall('vibrate', 12);
    if (settings.sound) blip();
  }
  function blip() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!actx) actx = new AC();
      if (actx.state === 'suspended') actx.resume();
      var t = actx.currentTime;
      var o = actx.createOscillator();
      var g = actx.createGain();
      o.type = 'sine';
      o.frequency.value = 1180;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      o.connect(g);
      g.connect(actx.destination);
      o.start(t);
      o.stop(t + 0.07);
    } catch (e) {}
  }

  /* ================= 输入动作 ================= */
  function clearError() {
    state.errMsg = '';
    state.lastExpr = '';
  }

  function flushCur() {
    if (state.cur !== '' && state.cur !== '-' && state.cur !== '.') {
      state.tokens.push({ t: 'num', v: state.cur });
    }
    state.cur = '';
  }

  function inputDigit(d) {
    clearError();
    var cur = state.cur;
    if (cur === '' || cur === '-' ) {
      cur = (cur === '-') ? '-' + d : d;
    } else if (cur === '0') {
      cur = d;
    } else if (cur === '-0') {
      cur = '-' + d;
    } else {
      if (cur.replace(/[-.]/g, '').length >= 16) return;
      cur += d;
    }
    state.cur = cur;
    if (state.tokens.length === 0) state.lastVal = null;
  }

  function inputDot() {
    clearError();
    if (state.cur === '' || state.cur === '-') state.cur += '0.';
    else if (state.cur.indexOf('.') < 0 && state.cur.indexOf('e') < 0) state.cur += '.';
  }

  function inputOp(op) {
    clearError();
    if (state.cur !== '' && state.cur !== '-' && state.cur !== '.') {
      flushCur();
    } else {
      state.cur = '';
      var last = state.tokens[state.tokens.length - 1];
      if (last && last.t === 'op') {
        state.tokens[state.tokens.length - 1] = { t: 'op', v: op };
        return;
      }
      if (!last && state.lastVal !== null) {
        state.tokens.push({ t: 'num', v: fmtRaw(state.lastVal) });
        state.lastVal = null;
      }
      if (!state.tokens.length) state.tokens.push({ t: 'num', v: '0' });
    }
    state.tokens.push({ t: 'op', v: op });
  }

  function pushParen(p) {
    clearError();
    if (p === '(') {
      if (state.cur !== '') flushCur();
      state.tokens.push({ t: '(' });
    } else {
      var open = 0;
      for (var i = 0; i < state.tokens.length; i++) {
        var tk = state.tokens[i];
        if (tk.t === '(') open++;
        else if (tk.t === ')') open--;
      }
      if (open <= 0) return;
      if (state.cur !== '') flushCur();
      var last = state.tokens[state.tokens.length - 1];
      if (last && (last.t === 'op' || last.t === '(' || last.t === 'fn')) return;
      state.tokens.push({ t: ')' });
    }
  }

  function pushFn(name) {
    clearError();
    if (state.cur !== '') flushCur();
    state.tokens.push({ t: 'fn', v: name });
    state.tokens.push({ t: '(' });
  }

  function pushConst(c) {
    clearError();
    if (state.cur !== '') flushCur();
    state.tokens.push({ t: 'const', v: c === 'pi' ? 'π' : 'e' });
  }

  function backspace() {
    clearError();
    if (state.errMsg) { state.errMsg = ''; return; }
    if (state.cur !== '') {
      state.cur = state.cur.slice(0, -1);
      return;
    }
    if (state.tokens.length) {
      var last = state.tokens.pop();
      if (last.t === 'num') {
        var v = last.v;
        if (v.length > 1) {
          state.tokens.push({ t: 'num', v: v.slice(0, -1) });
        }
      }
      return;
    }
    state.lastVal = null;
  }

  function clearAll() {
    state.tokens = [];
    state.cur = '';
    state.lastExpr = '';
    state.lastVal = null;
    state.errMsg = '';
  }

  function toggleSign() {
    clearError();
    if (state.cur !== '' && state.cur !== '-') {
      state.cur = (state.cur.charAt(0) === '-') ? state.cur.slice(1) : '-' + state.cur;
      return;
    }
    if (state.lastVal !== null) {
      state.lastVal = -state.lastVal;
    }
  }

  function currentValue() {
    if (state.cur !== '' && state.cur !== '-' && state.cur !== '.') {
      var v = parseFloat(state.cur);
      if (!isNaN(v)) return v;
    }
    try {
      return evaluateList(buildList());
    } catch (e) {
      return state.lastVal;
    }
  }

  function applyUnary(fn) {
    clearError();
    var v = currentValue();
    if (v === null || v === undefined || isNaN(v)) {
      state.errMsg = '没有可计算的数值';
      return;
    }
    var r;
    try { r = fn(v); } catch (e) { state.errMsg = e.message || '计算失败'; return; }
    if (typeof r !== 'number' || isNaN(r) || !isFinite(r)) { state.errMsg = '结果无效'; return; }
    state.tokens = [];
    state.cur = fmtRaw(r);
    state.lastVal = null;
    state.lastExpr = '';
  }

  function percent() {
    clearError();
    if (state.cur !== '') {
      var v = parseFloat(state.cur);
      if (!isNaN(v)) {

        // 若有前导运算，按"相对百分比"处理：a + b% → a + a*b/100
        var last = state.tokens[state.tokens.length - 1];
        if (last && last.t === 'op' && (last.v === '+' || last.v === '-')) {
          try {
            var base = evaluateList(state.tokens.slice(0, -1));
            state.cur = fmtRaw(base * v / 100);
            return;
          } catch (e) {}
        }
        state.cur = fmtRaw(v / 100);
      }
      return;
    }
    var val = currentValue();
    if (val !== null && !isNaN(val)) {
      state.tokens = [];
      state.cur = fmtRaw(val / 100);
      state.lastVal = null;
    }
  }

  function equals() {
    clearError();
    if (!state.tokens.length && state.cur === '' && state.lastVal !== null) {
      updateUI();
      return;
    }
    if (!state.tokens.length && state.cur === '') { updateUI(); return; }
    var exprText = renderExpr();
    try {
      var v = evaluateList(buildList());
      var display = fmtResult(v);
      state.lastExpr = exprText + ' =';
      state.lastVal = v;
      state.tokens = [];
      state.cur = '';
      addHistory(exprText, display, fmtRaw(v));
    } catch (e) {
      state.errMsg = e.message || '计算出错';
    }
  }

  /* ================= 历史记录 ================= */
  function loadHistory() {
    try {
      var raw = localStorage.getItem(LS_HIS);
      if (raw) {
        var arr = JSON.parse(raw);
        if (arr && arr.length) history = arr.slice(0, 50);
      }
    } catch (e) {}
  }
  function saveHistory() {
    try { localStorage.setItem(LS_HIS, JSON.stringify(history)); } catch (e) {}
  }
  function addHistory(expr, display, raw) {
    history.unshift({ e: expr, v: display, r: raw, t: Date.now() });
    if (history.length > 50) history = history.slice(0, 50);
    saveHistory();
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function renderHistory() {
    if (!history.length) {
      histList.innerHTML = '<div class="hist-empty">还没有计算记录</div>';
      return;
    }
    var html = '';
    for (var i = 0; i < history.length; i++) {
      var it = history[i];
      html += '<div class="hist-item" data-idx="' + i + '">'
        + '<div class="hist-expr">' + esc(it.e) + '</div>'
        + '<div class="hist-val">' + esc(it.v) + '</div>'
        + '</div>';
    }
    histList.innerHTML = html;
  }

  /* ================= 面板控制 ================= */
  var openSheet = null;
  function showSheet(el) {
    if (openSheet && openSheet !== el) closeSheet(openSheet);
    el.classList.add('open');
    openSheet = el;
    nativeCall('setBackGuard', true);
  }
  function closeSheet(el) {
    el.classList.remove('open');
    if (openSheet === el) openSheet = null;
    if (!openSheet && !alertMask.classList.contains('open')) nativeCall('setBackGuard', false);
  }
  window.BSCloseTop = function () {
    if (alertMask.classList.contains('open')) { closeAlert(); return; }
    if (openSheet) closeSheet(openSheet);
  };

  /* ================= 弹窗 ================= */
  var alertResolver = null;
  function showAlert(title, body, buttons) {
    alertTitle.textContent = title;
    alertBody.textContent = body || '';
    alertBody.style.display = body ? '' : 'none';
    alertActions.innerHTML = '';
    var list = buttons || [{ text: '好', primary: true }];
    for (var i = 0; i < list.length; i++) {
      (function (btn) {
        var b = document.createElement('button');
        b.className = 'alert-btn' + (btn.danger ? ' danger' : (btn.blue ? ' blue' : (btn.primary ? ' primary' : '')));
        b.textContent = btn.text;
        b.onclick = function () {
          closeAlert();
          if (btn.onClick) btn.onClick();
        };
        alertActions.appendChild(b);
      })(list[i]);
    }
    alertMask.classList.add('open');
    nativeCall('setBackGuard', true);
  }
  function closeAlert() {
    alertMask.classList.remove('open');
    if (!openSheet) nativeCall('setBackGuard', false);
  }

  /* ================= 主题 ================= */
  var mqlDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function applyTheme() {
    var dark = settings.theme === 'dark' || (settings.theme === 'auto' && mqlDark && mqlDark.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#000000' : '#f2f2f7');
    nativeCall('setLightStatusBar', !dark);
  }

  /* ================= 特效降级 ================= */
  function detectFx() {
    var sdk = nativeCall('sdkInt');
    var ok = true;
    if (sdk !== null && sdk !== undefined) {
      ok = Number(sdk) >= 31;
    } else {
      var st = document.createElement('div').style;
      ok = (st.backdropFilter !== undefined) || (st.webkitBackdropFilter !== undefined);
    }
    if (!ok) document.documentElement.classList.add('no-fx');
  }

  /* ================= 设置面板绑定 ================= */
  function syncSettingsUI() {
    var segs = document.querySelectorAll('#segTheme .seg');
    for (var i = 0; i < segs.length; i++) {
      segs[i].classList.toggle('active', segs[i].getAttribute('data-theme') === settings.theme);
    }
    var decs = document.querySelectorAll('#segDecimals .seg');
    for (var j = 0; j < decs.length; j++) {
      decs[j].classList.toggle('active', Number(decs[j].getAttribute('data-dec')) === Number(settings.decimals));
    }
    var angs = document.querySelectorAll('#segAngle .seg');
    for (var k = 0; k < angs.length; k++) {
      angs[k].classList.toggle('active', angs[k].getAttribute('data-angle') === settings.angle);
    }
    document.getElementById('swVibrate').classList.toggle('on', !!settings.vibrate);
    document.getElementById('swSound').classList.toggle('on', !!settings.sound);
    document.getElementById('swGroup').classList.toggle('on', !!settings.group);
    keyAngle.textContent = state.angle === 'deg' ? 'DEG' : 'RAD';
  }

  function bindSettings() {
    document.getElementById('segTheme').addEventListener('click', function (e) {
      var b = e.target.closest('.seg');
      if (!b) return;
      settings.theme = b.getAttribute('data-theme');
      saveSettings();
      applyTheme();
      syncSettingsUI();
      feedback();
    });

    document.getElementById('segDecimals').addEventListener('click', function (e) {
      var b = e.target.closest('.seg');
      if (!b) return;
      settings.decimals = Number(b.getAttribute('data-dec'));
      saveSettings();
      syncSettingsUI();
      updateUI();
      feedback();
    });

    document.getElementById('segAngle').addEventListener('click', function (e) {
      var b = e.target.closest('.seg');
      if (!b) return;
      settings.angle = b.getAttribute('data-angle');
      state.angle = settings.angle;
      saveSettings();
      syncSettingsUI();
      updateUI();
      feedback();
    });

    document.getElementById('swVibrate').addEventListener('click', function () {
      settings.vibrate = !settings.vibrate;
      saveSettings();
      syncSettingsUI();
      if (settings.vibrate) nativeCall('vibrate', 14);
    });

    document.getElementById('swSound').addEventListener('click', function () {
      settings.sound = !settings.sound;
      saveSettings();
      syncSettingsUI();
      if (settings.sound) blip();
    });

    document.getElementById('swGroup').addEventListener('click', function () {
      settings.group = !settings.group;
      saveSettings();
      syncSettingsUI();
      updateUI();
      feedback();
    });

    document.getElementById('rowClearHist').addEventListener('click', function () {
      if (!history.length) {
        showAlert('提示', '当前没有历史记录', [{ text: '好', primary: true }]);
        return;
      }
      showAlert('清空历史记录', '将删除全部 ' + history.length + ' 条记录，此操作无法撤销。', [
        { text: '取消' },
        { text: '清空', danger: true, onClick: function () {
            history = [];
            saveHistory();
            renderHistory();
          } }
      ]);
    });

    document.getElementById('rowAuthor').addEventListener('click', function () {
      nativeCall('openLink', 'https://github.com/chisjaobs-eng');
    });
  }

  /* ================= 模式切换 ================= */
  function setMode(mode) {
    settings.mode = mode;
    saveSettings();
    app.classList.toggle('sci-mode', mode === 'sci');
    document.getElementById('modeTitle').textContent = mode === 'sci' ? '科学' : '经典';
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-mode') === mode);
    }
  }

  /* ================= 事件绑定 ================= */
  function bindKeys() {
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-act]');
      if (!t) return;
      var act = t.getAttribute('data-act');
      feedback();

      switch (act) {
        case 'num': inputDigit(t.getAttribute('data-d')); break;
        case 'dot': inputDot(); break;
        case 'op': inputOp(t.getAttribute('data-op')); break;
        case 'ac': clearAll(); break;
        case 'del': backspace(); break;
        case 'sign': toggleSign(); break;
        case 'pct': percent(); break;
        case 'eq': equals(); break;
        case 'lparen': pushParen('('); break;
        case 'rparen': pushParen(')'); break;
        case 'const': pushConst(t.getAttribute('data-const')); break;
        case 'fn':
          var normal = t.getAttribute('data-fn');
          var inv = t.getAttribute('data-inv');
          pushFn(state.inv && inv ? inv : normal);
          break;
        case 'sqr': applyUnary(function (v) { return v * v; }); break;
        case 'recip':
          applyUnary(function (v) {
            if (v === 0) throw new Error('不能除以 0');
            return 1 / v;
          });
          break;
        case 'fact': applyUnary(factorial); break;
        case 'invMode':
          state.inv = !state.inv;
          updateInvLabels();
          break;
        case 'angle':
          state.angle = state.angle === 'deg' ? 'rad' : 'deg';
          settings.angle = state.angle;
          saveSettings();
          keyAngle.textContent = state.angle === 'deg' ? 'DEG' : 'RAD';
          document.querySelectorAll('#segAngle .seg');
          syncSettingsUI();
          break;
      }
      updateUI();
    });

    document.getElementById('btnSettings').addEventListener('click', function () {
      feedback();
      syncSettingsUI();
      showSheet(sheetSettings);
    });

    document.getElementById('btnHistory').addEventListener('click', function () {
      feedback();
      renderHistory();
      showSheet(sheetHistory);
    });

    document.querySelectorAll('.sheet .sheet-mask, .sheet .sheet-done').forEach(function (el) {
      el.addEventListener('click', function () {
        closeSheet(el.closest('.sheet'));
      });
    });

    document.getElementById('tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('.tab');
      if (!b) return;
      feedback();
      setMode(b.getAttribute('data-mode'));
    });

    // 历史项交互：点击复用数值 / 长按删除该条
    var histTimer = null;
    var histLongFired = false;
    var histTouchAt = 0;
    var histX = 0, histY = 0;

    function clearHistTimer() {
      if (histTimer) { clearTimeout(histTimer); histTimer = null; }
    }
    function histPoint(e) {
      if (e.touches && e.touches.length) return e.touches[0];
      if (e.changedTouches && e.changedTouches.length) return e.changedTouches[0];
      return e;
    }
    function askDeleteHistory(idx) {
      var rec = history[idx];
      if (!rec) return;
      showAlert('将删除这条记录', '', [
        { text: '取消', blue: true },
        { text: '好', danger: true, onClick: function () {
            var item = document.querySelector('.hist-item[data-idx="' + idx + '"]');
            if (!item) { history.splice(idx, 1); saveHistory(); renderHistory(); return; }
            item.style.overflow = 'hidden';
            item.style.height = item.offsetHeight + 'px';
            item.style.transition = 'opacity .22s ease, height .28s ease, padding .28s ease, transform .22s ease';
            requestAnimationFrame(function () {
              item.style.opacity = '0';
              item.style.transform = 'translateX(-10px)';
              item.style.height = '0';
              item.style.paddingTop = '0';
              item.style.paddingBottom = '0';
            });
            setTimeout(function () { history.splice(idx, 1); saveHistory(); renderHistory(); }, 300);
          } }
      ]);
    }
    function onHistDown(e) {
      if (e.type === 'mousedown') {
        if (Date.now() - histTouchAt < 900) return;
      } else {
        histTouchAt = Date.now();
      }
      var item = e.target.closest ? e.target.closest('.hist-item') : null;
      if (!item) return;
      var idx = Number(item.getAttribute('data-idx'));
      if (!history[idx]) return;
      var pt = histPoint(e);
      histX = pt.clientX; histY = pt.clientY;
      histLongFired = false;
      clearHistTimer();
      histTimer = setTimeout(function () {
        histTimer = null;
        histLongFired = true;
        feedback();
        askDeleteHistory(idx);
      }, 520);
    }
    function onHistMove(e) {
      if (!histTimer) return;
      var pt = histPoint(e);
      if (Math.abs(pt.clientX - histX) > 10 || Math.abs(pt.clientY - histY) > 10) clearHistTimer();
    }
    histList.addEventListener('touchstart', onHistDown, { passive: true });
    histList.addEventListener('touchmove', onHistMove, { passive: true });
    histList.addEventListener('touchend', clearHistTimer);
    histList.addEventListener('touchcancel', clearHistTimer);
    histList.addEventListener('mousedown', onHistDown);
    histList.addEventListener('mousemove', onHistMove);
    histList.addEventListener('mouseup', clearHistTimer);
    histList.addEventListener('mouseleave', clearHistTimer);
    histList.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    histList.addEventListener('click', function (e) {
      if (histLongFired) { histLongFired = false; return; }
      var item = e.target.closest('.hist-item');
      if (!item) return;
      var idx = Number(item.getAttribute('data-idx'));
      var rec = history[idx];
      if (!rec) return;
      feedback();
      state.errMsg = '';
      state.lastExpr = '';
      state.cur = rec.r;
      updateUI();
      closeSheet(sheetHistory);
    });

    // 长按结果复制
    var pressTimer = null;
    var displayEl = document.getElementById('display');
    displayEl.addEventListener('touchstart', function () {
      pressTimer = setTimeout(function () {
        var txt = resultEl.textContent || '';
        if (txt) {
          nativeCall('copy', txt);
          showAlert('已复制', txt, [{ text: '好', primary: true }]);
        }
      }, 550);
    }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach(function (ev) {
      displayEl.addEventListener(ev, function () {
        if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
      }, { passive: true });
    });
  }

  /* ================= 启动 ================= */
  function boot() {
    loadSettings();
    loadHistory();
    state.angle = settings.angle || 'deg';

    detectFx();
    applyTheme();
    if (mqlDark && mqlDark.addEventListener) {
      mqlDark.addEventListener('change', function () {
        if (settings.theme === 'auto') applyTheme();
      });
    }

    setMode(settings.mode || 'classic');
    bindKeys();
    bindSettings();
    syncSettingsUI();
    updateUI();

    window.addEventListener('resize', function () {
      autoShrink();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

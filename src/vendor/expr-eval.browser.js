import { scope } from './browser-scope.js';
const globalThis = scope;
const window = undefined;
{

(function (root, factory) {
  var api = factory();
  if (root) root.DataEngineExpressionEvaluator = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function ui(key, fallback, vars) {
    var text = String(fallback == null ? '' : fallback);
    if (!vars || typeof vars !== 'object') return text;
    return text.replace(/\{(\w+)\}/g, function (m, k) {
      return own(vars, k) && vars[k] != null ? String(vars[k]) : m;
    });
  }



  var FN_SPECS = {
    min: { arity: [1, Infinity], fn: function (a) { return Math.min.apply(null, a); } },
    max: { arity: [1, Infinity], fn: function (a) { return Math.max.apply(null, a); } },
    floor: { arity: [1, 1], fn: function (a) { return Math.floor(a[0]); } },
    ceil: { arity: [1, 1], fn: function (a) { return Math.ceil(a[0]); } },
    round: { arity: [1, 1], fn: function (a) { return Math.round(a[0]); } },
    abs: { arity: [1, 1], fn: function (a) { return Math.abs(a[0]); } },
    sqrt: { arity: [1, 1], fn: function (a) { if (a[0] < 0) throw new Error(ui('ui.exprEval.sqrtNegative', 'sqrt 不能开负数')); return Math.sqrt(a[0]); } },
    atan2: { arity: [2, 2], fn: function (a) { return Math.atan2(a[0], a[1]); } },
    sin: { arity: [1, 1], fn: function (a) { return Math.sin(a[0]); } },
    cos: { arity: [1, 1], fn: function (a) { return Math.cos(a[0]); } },
    tan: { arity: [1, 1], fn: function (a) { return Math.tan(a[0]); } },

    pow: { arity: [2, 2], fn: function (a) { return Math.pow(a[0], a[1]); } },
    lerp: { arity: [3, 3], fn: function (a) { return a[0] + (a[1] - a[0]) * a[2]; } },
    clamp: { arity: [3, 3], fn: function (a) { return Math.min(a[2], Math.max(a[1], a[0])); } },
    smoothstep: { arity: [3, 3], fn: function (a) {
      var e0 = a[0], e1 = a[1], x = a[2];
      var t = e0 === e1 ? (x < e0 ? 0 : 1) : (x - e0) / (e1 - e0);
      t = Math.min(1, Math.max(0, t));
      return t * t * (3 - 2 * t);
    } }
  };
  var FNS = Object.create(null), FN_OWNER = Object.create(null);
  Object.keys(FN_SPECS).forEach(function (k) {
    FNS[k] = { name: k, arity: FN_SPECS[k].arity, fn: FN_SPECS[k].fn, portable: true, builtin: true };
    FN_OWNER[k] = 'builtin';
  });

  var FN_NAME_RE = /^[A-Za-z][A-Za-z0-9_.]{0,47}$/;
  var FN_PARAM_RE = /^[A-Za-z_][A-Za-z0-9_]{0,23}$/;

  function registerFunction(def, owner) {
    if (!def || typeof def !== 'object') return { ok: false, why: ui('ui.exprEval.regNotObject', '函数注册要是对象') };
    var name = String(def.name || '');
    if (!FN_NAME_RE.test(name)) return { ok: false, why: ui('ui.exprEval.badFnName', '函数名要字母开头（≤48，可用字母 / 数字 / 下划线 / 点号）：{name}', { name: JSON.stringify(def.name) }) };
    if (FNS[name] && FNS[name].builtin) return { ok: false, why: ui('ui.exprEval.builtinOverride', '「{name}」是内置函数，不能覆盖（换个名字）', { name: name }) };
    var who = String(owner || 'user');
    if (FNS[name] && FN_OWNER[name] !== who) return { ok: false, why: ui('ui.exprEval.registeredBy', '函数「{name}」已由 {owner} 注册', { name: name, owner: FN_OWNER[name] }) };
    var entry;
    if (typeof def.expr === 'string' && def.expr) {
      var params = Array.isArray(def.params) ? def.params.map(String) : [];
      if (params.length > 8) return { ok: false, why: ui('ui.exprEval.tooManyParams', '数据定义函数最多 8 个参数') };
      for (var i = 0; i < params.length; i++) if (!FN_PARAM_RE.test(params[i])) return { ok: false, why: ui('ui.exprEval.badParam', '参数名要合法标识符：{param}', { param: params[i] }) };
      var probe = evaluate(def.expr, {});

      if (!probe.ok && probe.code !== 'unbound-name') return { ok: false, why: ui('ui.exprEval.badBody', '函数体算式不合法：{why}', { why: probe.why }) };
      entry = { name: name, params: params, expr: def.expr, arity: [params.length, params.length], portable: true, builtin: false };
    } else if (typeof def.fn === 'function') {
      var lo = typeof def.arity === 'number' ? def.arity : 0;
      entry = { name: name, fn: def.fn, arity: [lo, typeof def.arity === 'number' ? lo : Infinity], portable: false, builtin: false };
    } else {
      return { ok: false, why: ui('ui.exprEval.needExprOrFn', '要写 expr（数据定义）或 fn（代码定义）其中一种') };
    }
    FNS[name] = entry; FN_OWNER[name] = who;
    return { ok: true, name: name, portable: entry.portable };
  }
  function unregisterFunction(name, owner) {
    var n = String(name || '');
    if (!FNS[n]) return { ok: false, why: ui('ui.exprEval.notRegistered', '没有注册过：{name}', { name: n }) };
    if (FNS[n].builtin) return { ok: false, why: ui('ui.exprEval.builtinNoUnregister', '内置函数不能撤') };
    if (owner && FN_OWNER[n] !== String(owner)) return { ok: false, why: ui('ui.exprEval.ownedBy', '「{name}」属于 {owner}', { name: n, owner: FN_OWNER[n] }) };
    delete FNS[n]; delete FN_OWNER[n];
    return { ok: true };
  }
  function listFunctions() {
    return Object.keys(FNS).sort().map(function (k) {
      return { name: k, arity: FNS[k].arity, portable: FNS[k].portable, builtin: FNS[k].builtin, owner: FN_OWNER[k] };
    });
  }

  function callFunction(name, args, depth, checkOnly) {
    var e = FNS[name];
    if (!e) return { ok: false, why: ui('ui.exprEval.fnNotAllowed', '算式里不许用函数「{name}」（已注册：{list}）', { name: name, list: Object.keys(FNS).sort().join(' / ') }) };
    var lo = e.arity[0], hi = e.arity[1];
    if (args.length < lo || args.length > hi) {
      return { ok: false, why: hi === Infinity
        ? ui('ui.exprEval.arityAtLeast', '「{name}」参数个数不对（要 {min}–多 个）', { name: name, min: lo })
        : ui('ui.exprEval.arity', '「{name}」参数个数不对（要 {count} 个）', { name: name, count: lo === hi ? lo : lo + '–' + hi }) };
    }
    // 校验公式时只检查名称和参数个数，不运行登记的代码。
    if (checkOnly) return { ok: true, v: 1 };
    if (e.expr) {
      if ((depth || 0) > 16) return { ok: false, why: ui('ui.exprEval.tooDeep', '函数嵌套调用超过 16 层（可能是自己调自己）：{name}', { name: name }) };
      var bind = {};
      for (var i = 0; i < e.params.length; i++) bind[e.params[i]] = args[i];
      return evaluate(e.expr, bind, (depth || 0) + 1);
    }
    var v;
    try { v = e.builtin ? e.fn(args) : e.fn.apply(null, args); } catch (err) { return { ok: false, why: ui('ui.exprEval.fnThrew', '「{name}」算不出来：{error}', { name: name, error: (err && err.message) || err }) }; }
    if (typeof v !== 'number' || !isFinite(v)) return { ok: false, why: ui('ui.exprEval.fnNotFinite', '「{name}」没有返回有限数字', { name: name }) };
    return { ok: true, v: v };
  }


  function tokenize(src) {
    var out = [], i = 0, s = String(src);
    while (i < s.length) {
      var c = s.charAt(i);
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
      if ((c >= '0' && c <= '9') || (c === '.' && /[0-9]/.test(s.charAt(i + 1)))) {
        var j = i, dot = 0;
        while (j < s.length && (/[0-9]/.test(s.charAt(j)) || (s.charAt(j) === '.' && !dot++))) j++;
        out.push({ t: 'num', v: Number(s.slice(i, j)), at: i });
        i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        var k = i;

        while (k < s.length && /[A-Za-z0-9_.]/.test(s.charAt(k))) k++;
        out.push({ t: 'name', v: s.slice(i, k), at: i });
        i = k; continue;
      }
      if ('+-*/%(),'.indexOf(c) >= 0) { out.push({ t: c, at: i }); i++; continue; }

      var two = s.substr(i, 2);
      if (two === '==' || two === '!=' || two === '<=' || two === '>=') { out.push({ t: two, at: i }); i += 2; continue; }
      if (c === '<' || c === '>') { out.push({ t: c, at: i }); i++; continue; }
      if (c === '=' || c === '!') return { ok: false, why: ui('ui.exprEval.loneEqBang', '算式里「{ch}」只能与另一个字符组成 == / !=（第 {pos} 位）：{src}', { ch: c, pos: i + 1, src: src }) };
      return { ok: false, why: ui('ui.exprEval.badChar', '算式里有不认识的字符「{ch}」（第 {pos} 位）：{src}', { ch: c, pos: i + 1, src: src }) };
    }
    return { ok: true, tokens: out };
  }


  function evaluate(src, lookup, depth, checkOnly) {
    var look = typeof lookup === 'function'
      ? lookup
      : function (n) { return lookup && own(lookup, n) ? lookup[n] : undefined; };
    var tk = tokenize(src);
    if (!tk.ok) return tk;
    var toks = tk.tokens, pos = 0;
    function peek() { return toks[pos]; }
    function next() { return toks[pos++]; }
    function factor() {
      var t = next();
      if (!t) return { ok: false, why: ui('ui.exprEval.incomplete', '算式不完整：{src}', { src: src }) };
      if (t.t === 'num') return { ok: true, v: t.v };
      if (t.t === '-') { var f = factor(); return f.ok ? { ok: true, v: -f.v } : f; }
      if (t.t === '+') return factor();
      if (t.t === '(') {
        var e = cmp();
        if (!e.ok) return e;
        var close = next();
        if (!close || close.t !== ')') return { ok: false, why: ui('ui.exprEval.parenOpen', '括号没闭合：{src}', { src: src }) };
        return e;
      }
      if (t.t === 'name') {

        if (peek() && peek().t === '(') {
          next();
          var args = [];
          if (peek() && peek().t !== ')') {
            for (;;) {
              var a = cmp();
              if (!a.ok) return a;
              args.push(a.v);
              if (peek() && peek().t === ',') { next(); continue; }
              break;
            }
          }
          var close = next();
          if (!close || close.t !== ')') return { ok: false, why: ui('ui.exprEval.fnParenOpen', '函数括号没闭合：{src}', { src: src }) };
          var got = callFunction(t.v, args, depth, checkOnly);
          if (!got || !got.ok) return got;
          return got;
        }
        var r = look(t.v);
        if (r === undefined || r === null) return { ok: false, code: 'unbound-name', why: ui('ui.exprEval.unboundName', '算式里的「{name}」没有声明 —— 直接写成数字，或在 values 里加一条「{name}」；算式：{src}', { name: t.v, src: src }) };
        if (typeof r !== 'number' || !isFinite(r)) return { ok: false, why: ui('ui.exprEval.notFinite', '「{name}」不是有限数字：{src}', { name: t.v, src: src }) };
        return { ok: true, v: r };
      }
      return { ok: false, why: ui('ui.exprEval.unexpected', '算式在这里不该出现「{tok}」：{src}', { tok: t.t, src: src }) };
    }
    function term() {
      var a = factor();
      if (!a.ok) return a;
      for (;;) {
        var t = peek();
        if (!t || (t.t !== '*' && t.t !== '/' && t.t !== '%')) return a;
        next();
        var b = factor();
        if (!b.ok) return b;
        if (!checkOnly && (t.t === '/' || t.t === '%') && b.v === 0) return { ok: false, why: ui('ui.exprEval.divZero', '算式除以 0：{src}', { src: src }) };
        if (t.t === '*') a = { ok: true, v: a.v * b.v };
        else if (t.t === '/') a = { ok: true, v: a.v / b.v };
        else a = { ok: true, v: a.v % b.v };
      }
    }
    function expr() {
      var a = term();
      if (!a.ok) return a;
      for (;;) {
        var t = peek();
        if (!t || (t.t !== '+' && t.t !== '-')) return a;
        next();
        var b = term();
        if (!b.ok) return b;
        a = { ok: true, v: t.t === '+' ? a.v + b.v : a.v - b.v };
      }
    }

    function cmp() {
      var a = expr();
      if (!a.ok) return a;
      for (;;) {
        var t = peek();
        if (!t || (t.t !== '==' && t.t !== '!=' && t.t !== '<' && t.t !== '>' && t.t !== '<=' && t.t !== '>=')) return a;
        next();
        var b = expr();
        if (!b.ok) return b;
        var v = 0;
        if (t.t === '==') v = a.v === b.v ? 1 : 0;
        else if (t.t === '!=') v = a.v !== b.v ? 1 : 0;
        else if (t.t === '<') v = a.v < b.v ? 1 : 0;
        else if (t.t === '>') v = a.v > b.v ? 1 : 0;
        else if (t.t === '<=') v = a.v <= b.v ? 1 : 0;
        else v = a.v >= b.v ? 1 : 0;
        a = { ok: true, v: v };
      }
    }
    var r = cmp();
    if (!r.ok) return r;
    if (pos < toks.length) return { ok: false, why: ui('ui.exprEval.trailing', '算式后面还有多余的东西（第 {pos} 位）：{src}', { pos: toks[pos].at + 1, src: src }) };
    return { ok: true, v: r.v };
  }

  return { version: 1, tokenize: tokenize, evaluate: evaluate,
    check: function (src, lookup) { return evaluate(src, lookup, 0, true); },
    registerFunction: registerFunction, unregisterFunction: unregisterFunction, listFunctions: listFunctions };
}));





}

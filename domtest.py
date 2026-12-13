"""Run a page's calculator JS against a tiny DOM shim in quickjs, to check it still works.

  python3 domtest.py SCRIPT.js SETVALUES.json IDS.txt

SETVALUES: {"basic": "10000", "start": "2018-07-01"}   values assigned to elements by id
IDS: ids whose textContent is printed after the script runs
"""
import json
import sys

import quickjs

SHIM = r"""
var __els = {};
function El(id) {
  this.id = id; this.value = ''; this.textContent = ''; this.innerHTML = '';
  this.hidden = false; this.className = ''; this.children = []; this.style = {};
  this.dataset = {}; this.checked = false; this.tagName = 'DIV';
  this.classList = { add: function(){}, remove: function(){}, toggle: function(){}, contains: function(){return false} };
}
El.prototype.appendChild = function (c) { this.children.push(c); return c; };
El.prototype.removeChild = function (c) { return c; };
El.prototype.insertBefore = function (c) { this.children.push(c); return c; };
El.prototype.addEventListener = function () {};
El.prototype.removeEventListener = function () {};
El.prototype.setAttribute = function (k, v) { this[k] = v; };
El.prototype.getAttribute = function (k) { return this[k]; };
El.prototype.querySelectorAll = function () { return []; };
El.prototype.querySelector = function () { return null; };
El.prototype.focus = function () {};
El.prototype.cloneNode = function () { return new El(this.id); };
El.prototype.dispatchEvent = function () { return true; };
El.prototype.closest = function () { return null; };
El.prototype.getBoundingClientRect = function () { return {top:0,left:0,width:0,height:0}; };
El.prototype.setAttributeNS = function () {};
El.prototype.insertAdjacentHTML = function () {};
El.prototype.replaceChildren = function () {};
Object.defineProperty(El.prototype, 'firstChild', { get: function () { return this.children[0] || null; } });
Object.defineProperty(El.prototype, 'parentNode', { get: function () { return null; } });

var document = {
  getElementById: function (id) { if (!__els[id]) { __els[id] = new El(id); } return __els[id]; },
  createElement: function (tag) { var e = new El(''); e.tagName = tag.toUpperCase(); return e; },
  createElementNS: function (ns, tag) { var e = new El(''); e.tagName = tag; return e; },
  querySelector: function () { return null; },
  querySelectorAll: function () { return []; },
  addEventListener: function () {},
  body: new El('body'), documentElement: new El('html'), head: new El('head'),
  createTextNode: function (t) { var e = new El(''); e.textContent = t; return e; },
  cookie: ''
};
var window = { document: document, addEventListener: function () {}, matchMedia: function () { return {matches:false, addListener:function(){}} }, location: {search:'', href:'', pathname:'/'}, history: {replaceState:function(){}, pushState:function(){}} };
var location = {search:'', href:'', hash:'', pathname:'/', protocol:'https:', origin:'https://uae-desk.com', reload:function(){}};
var localStorage = { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} };
var navigator = { clipboard: { writeText: function () { return {then: function(){}}; } }, userAgent: 'test' };
function URLSearchParams(){ this.get = function(){return null}; }
function fetch(){ return {then: function(){return {catch:function(){}}}}; }
if (typeof Intl === 'undefined' || !Intl.NumberFormat) {
  var Intl = { NumberFormat: function () { this.format = function (v) { return String(Math.round(v * 100) / 100); }; } };
}
"""


def main():
    script = open(sys.argv[1], encoding="utf-8").read()
    vals = json.load(open(sys.argv[2], encoding="utf-8")) if len(sys.argv) > 2 else {}
    ids = [l.strip() for l in open(sys.argv[3], encoding="utf-8") if l.strip()] if len(sys.argv) > 3 else []
    ctx = quickjs.Context()
    ctx.eval(SHIM)
    for k, v in vals.items():
        ctx.set("__k", k)
        ctx.set("__v", v)
        ctx.eval("document.getElementById(__k).value = __v;")
    try:
        ctx.eval(script)
    except Exception as e:
        print("RUNTIME ERROR:", e)
        return
    for i in ids:
        ctx.set("__i", i)
        out = ctx.eval("(function(){var e=document.getElementById(__i);return (e.textContent||'')+' ||HTML: '+(e.innerHTML||'').slice(0,400);})()")
        print("[%s] %s" % (i, out))


if __name__ == "__main__":
    main()

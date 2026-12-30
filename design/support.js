// Small local viewer for the .dc.html design files, so they open from this folder without the design canvas.
(() => {
  class DCLogic { constructor(p) { this.props = p || {}; this.state = {}; } setState(s) { this.state = { ...this.state, ...(typeof s === 'function' ? s(this.state) : s) }; this._draw && this._draw(); } forceUpdate() { this._draw && this._draw(); } renderVals() { return {}; } }
  const get = (sc, p) => p === 'true' ? true : p === 'false' ? false : p.split('.').reduce((o, k) => o == null ? o : o[k], sc);
  const whole = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/, any = /\{\{\s*([^}]+?)\s*\}\}/g;
  const val = (sc, t) => { const m = whole.exec(t); return m ? get(sc, m[1]) : t.replace(any, (_, p) => get(sc, p) ?? ''); };
  const camel = (s) => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());
  async function load(name) { const h = await (await fetch(name + '.dc.html')).text(); return new DOMParser().parseFromString(h, 'text/html'); }
  function build(node, sc, out, kids) {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { // The canvas wraps each value in its own span, so do the same here
        n.data.split(/(\{\{[^}]+\}\})/).forEach((t) => { if (!t.startsWith('{{')) return t && out.append(t); const w = document.createElement('span'); w.textContent = val(sc, t) ?? ''; out.append(w); }); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.localName;
      if (tag === 'helmet') continue;
      if (tag === 'sc-if') { if (val(sc, n.getAttribute('value'))) build(n, sc, out, kids); continue; }
      if (tag === 'sc-for') { (val(sc, n.getAttribute('list')) || []).forEach((it, i) => build(n, { ...sc, [n.getAttribute('as')]: it, $index: i }, out, kids)); continue; }
      if (tag === 'dc-import') { const p = {}; for (const a of n.attributes) if (a.name !== 'name' && !a.name.startsWith('hint')) p[camel(a.name)] = val(sc, a.value); const el = document.createElement('div'); out.append(el); kids.push([n.getAttribute('name'), p, el]); continue; }
      const el = document.createElementNS(n.namespaceURI, n.localName); let later = null;
      for (const a of n.attributes) {
        const v = val(sc, a.value);
        if (/^on[a-z]/i.test(a.name)) { if (typeof v !== 'function') throw Error('missing handler ' + a.value); const ev = a.name.slice(2).toLowerCase(); const k = ev === 'change' && el.type === 'range' ? 'input' : ev; (el._on ??= {})[k] = v; listen(el, k); }
        else if (a.name === 'checked') el.checked = !!v;
        else if (a.name === 'value' && tag !== 'option') { later = v; el.setAttribute('value', v); }
        else el.setAttribute(a.name, v);
      }
      build(n, sc, el, kids); if (later != null) el.value = later; out.append(el);
    }
  }
  const KEEP = ['checked', 'value'];
  function morph(from, to) {
    const A = [...from.childNodes], B = [...to.childNodes];
    B.forEach((n, i) => {
      const o = A[i]; if (!o) return from.append(n);
      if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) return o.replaceWith(n);
      if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
      for (const x of [...o.attributes]) if (!n.hasAttribute(x.name) && x.name !== 'style') o.removeAttribute(x.name);
      for (const x of n.attributes) if (o.getAttribute(x.name) !== x.value) o.setAttribute(x.name, x.value);
      for (const k of KEEP) if (k in n && o.localName === 'input' && o[k] !== n[k] && (k === 'checked' || n.hasAttribute('value'))) o[k] = n[k];
      o._on = n._on; if (n._on) for (const e in n._on) listen(o, e);
      morph(o, n);
    });
    A.slice(B.length).forEach((x) => x.remove());
  }
  const listen = (el, ev) => { el._has ??= {}; if (!el._has[ev]) { el._has[ev] = 1; el.addEventListener(ev, (e) => el._on?.[ev]?.(e)); } };
  async function mount(doc, props, host) {
    for (const h of doc.querySelectorAll('helmet > *')) document.head.append(document.importNode(h, true));
    const C = new Function('DCLogic', doc.querySelector('[data-dc-script]').textContent + '\nreturn Component;')(DCLogic), c = new C(props), tpl = doc.querySelector('x-dc');
    const draw = () => {
      const frag = document.createDocumentFragment(), kids = []; build(tpl, c.renderVals(), frag, kids);
      morph(host, frag);
      kids.forEach(async ([n, p, el]) => mount(await load(n), p, el));
    };
    c._draw = draw; draw(); c.componentDidMount?.();
  }
  addEventListener('DOMContentLoaded', async () => { const doc = new DOMParser().parseFromString(document.documentElement.outerHTML, 'text/html'); const host = document.createElement('div'); document.querySelector('x-dc').replaceWith(host); await mount(doc, {}, host); document.body.dataset.ready = '1'; });
})();

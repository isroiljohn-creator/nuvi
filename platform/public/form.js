// Saytga qoʻyiladigan ariza formasi. Belgilangan joy boʻlmasa, skript turgan yerda chiqadi.
(() => {
  const me = document.currentScript, key = me.dataset.key, course = me.dataset.course || '', api = new URL('/api/public/lead', me.src);
  const host = document.querySelector('[data-nuvi-form]') || me.parentNode.insertBefore(document.createElement('div'), me), root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>:host{all:initial}form{font:16px/1.5 Inter,system-ui,sans-serif;display:grid;gap:12px;max-width:400px;color:#1b1b1b}input{font:inherit;min-height:48px;padding:0 16px;border:1px solid #e2e2e0;border-radius:12px;box-sizing:border-box;width:100%;background:#fff;color:inherit}button{font:500 16px Inter,system-ui;min-height:48px;border:0;border-radius:12px;background:#0057b8;color:#fff;cursor:pointer}[name=website]{position:absolute;left:-9999px}p{margin:0}:focus-visible{outline:2px solid #0057b8;outline-offset:2px}</style>
<form><input name="name" placeholder="Ismingiz" aria-label="Ismingiz" autocomplete="name" required maxlength="120"><input name="phone" type="tel" placeholder="+998 90 123 45 67" aria-label="Telefon" autocomplete="tel" required><input name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><button>Ariza qoldirish</button><p role="status"></p></form>`;
  const f = root.querySelector('form'), p = root.querySelector('p');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const b = f.querySelector('button'); b.disabled = true;
    try {
      const r = await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, course, ...Object.fromEntries(new FormData(f)) }) }), d = await r.json();
      if (!r.ok) throw new Error(d.error); f.reset(); p.textContent = 'Rahmat, tez orada bogʻlanamiz.';
    } catch (x) { p.textContent = x.message && !/fetch/i.test(x.message) ? x.message : 'Yuborilmadi. Internetni tekshirib, qayta urining.'; }
    b.disabled = false;
  });
})();

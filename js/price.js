// Shows prices in rupees for visitors in India and in dollars elsewhere.
// Uses the device's time zone only: nothing is sent or stored except the visitor's own choice.
// Without JavaScript the page keeps showing both prices.
(function () {
  var USD = { '1,999': '24', '3,499': '42' };
  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  var saved = null;
  try { saved = localStorage.getItem('ss-currency'); } catch (e) {}
  var cur = saved === 'INR' || saved === 'USD' ? saved
    : !tz ? null : /^Asia\/(Kolkata|Calcutta)$/.test(tz) ? 'INR' : 'USD';
  if (!cur) return;

  var texts = [], links = [], n;
  var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while ((n = walk.nextNode())) {
    if (/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) continue;
    if (/₹(1,999|3,499)|or \$(24|42)\b/.test(n.data)) texts.push([n, n.data]);
  }
  document.querySelectorAll('a[href*="%E2%82%B9"]').forEach(function (a) {
    links.push([a, a.getAttribute('href')]);
  });

  function show() {
    texts.forEach(function (t) {
      var s = t[1].replace(/\s*\(or \$\d+\)/g, '').replace(/^\s*or \$\d+\s*$/, '');
      if (cur === 'USD') s = s.replace(/₹(1,999|3,499)/g, function (m, p) { return '$' + USD[p]; });
      t[0].data = s;
    });
    links.forEach(function (l) {
      l[0].setAttribute('href', l[1].replace(/(%E2%82%B9\d+%2C\d+)%20or%20(%24\d+)/g, cur === 'USD' ? '$2' : '$1'));
    });
    if (btn) btn.textContent = cur === 'INR' ? 'Outside India? See prices in $' : 'In India? See prices in ₹';
  }

  var grid = document.querySelector('.pgrid'), btn = null;
  if (grid) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = 'display:block;margin:16px 0 0;padding:10px 0;background:none;border:0;color:#5b1e46;font:inherit;font-size:14px;text-decoration:underline;cursor:pointer';
    btn.onclick = function () {
      cur = cur === 'INR' ? 'USD' : 'INR';
      try { localStorage.setItem('ss-currency', cur); } catch (e) {}
      show();
    };
    grid.insertAdjacentElement('afterend', btn);
  }
  show();
})();

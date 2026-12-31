(function () {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
  const fmt = value => num(value).toLocaleString('en-US', {maximumFractionDigits: 1});
  const arr = value => Array.isArray(value) ? value : [];
  const icon = name => typeof window.QueenMarieIcon === 'function' ? window.QueenMarieIcon(name, 20) : '';
  const total = rows => rows.reduce((sum, row) => sum + num(row.count), 0);
  const percent = (n, d) => d ? Math.round(n / d * 100) : 0;
  const named = (rows, name) => rows.find(row => row.name === name);
  const heading = (title, subtitle) => '<div class="report-heading"><h2>' + escape(title) + '</h2><p>' + escape(subtitle) + '</p></div>';
  const empty = () => '<p class="report-empty">No activity in this period.</p>';
  function change(current, previous) {
    const delta = num(current) - num(previous);
    const cls = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
    const label = delta === 0 ? 'No change' : (delta > 0 ? '+' : '−') + fmt(Math.abs(delta));
    return '<span class="report-change report-' + cls + '">' + label + '</span>';
  }
  function bar(value, max, extra = '') {
    return '<span class="report-track ' + extra + '" aria-hidden="true"><span style="width:' + (max ? Math.min(100, num(value) / max * 100) : 0) + '%"></span></span>';
  }
  function segments(rows, label) {
    const sum = total(rows);
    if (!sum) return '';
    return '<div class="report-segments" role="img" aria-label="' + escape(label + ': ' + rows.map(r => r.name + ' ' + percent(num(r.count), sum) + '%').join(', ')) + '">' +
      rows.map((r, i) => num(r.count) ? '<span class="report-segment report-tone-' + (i % 5) + '" style="flex:' + num(r.count) + '"></span>' : '').join('') + '</div>';
  }
  function distribution(rows, type) {
    if (!rows.length) return empty();
    const sum = total(rows);
    const max = Math.max(...rows.map(r => num(r.count)), 1);
    return '<div class="report-distribution">' + rows.map((r, i) =>
      '<div class="report-dist-row"><div class="report-dist-label"><span>' + (type === 'device' ? icon(r.name === 'Mobile' ? 'phone' : r.name === 'Desktop' ? 'desktop' : 'tablet') : '') + escape(r.name) + '</span><strong>' + fmt(r.count) + ' <small>· ' + percent(num(r.count), sum) + '%</small></strong></div>' +
      bar(r.count, max, i ? 'report-soft' : '') + '</div>').join('') + '</div>';
  }
  function links(host, current, previous) {
    const rows = arr(current.platforms);
    const old = arr(previous.platforms);
    const sum = total(rows);
    const max = Math.max(...rows.map(r => num(r.count)), 1);
    host.innerHTML = '<div class="report-layout report-links"><section class="report-panel report-destinations">' +
      heading('Destinations', 'Select a platform to explore its placements.') +
      (rows.length ? '<div class="report-destination-list">' + rows.map((r, i) =>
        '<button type="button" class="report-destination" data-report-index="' + i + '" aria-pressed="false"><span class="report-platform-icon">' + icon(r.name) + '</span><span class="report-destination-main"><strong>' + escape(r.name) + '</strong>' + bar(r.count, max) + '</span><span class="report-destination-count">' + fmt(r.count) + '<small>clicks</small></span></button>'
      ).join('') + '</div>' : empty()) + '</section><section class="report-panel report-placement" aria-live="polite"></section></div>';
    const detail = host.querySelector('.report-placement');
    const buttons = Array.from(host.querySelectorAll('[data-report-index]'));
    function select(index) {
      const row = rows[index];
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
      if (!row) { detail.innerHTML = heading('Placements', 'Clicks by location on the page.') + empty(); return; }
      const placements = arr(row.placements);
      const prev = named(old, row.name);
      detail.innerHTML = '<div class="report-placement-title"><span class="report-platform-icon">' + icon(row.name) + '</span><div><h2>' + escape(row.name) + '</h2><p>Placement breakdown</p></div></div>' +
        '<div class="report-big-stat"><strong>' + fmt(row.count) + '</strong><span>clicks</span></div>' +
        '<p class="report-caption">' + percent(num(row.count), sum) + '% of destination clicks</p>' +
        '<div class="report-summary-line report-placement-change"><span>Change vs previous period</span>' + change(row.count, prev?.count) + '</div>' +
        '<div class="report-divider"></div><h3>Placements</h3>' +
        (placements.length ? segments(placements, 'Placement share') + '<div class="report-placement-list">' + placements.map((p, i) => '<div><span class="report-legend-name"><i class="report-dot report-tone-' + (i % 5) + '"></i>' + escape(p.name) + '</span><strong>' + fmt(p.count) + ' <small>· ' + percent(num(p.count), total(placements)) + '%</small></strong></div>').join('') + '</div>' : empty());
    }
    buttons.forEach((b, i) => b.addEventListener('click', () => select(i)));
    select(0);
  }
  function audience(host, current, previous) {
    const sources = arr(current.sources), countries = arr(current.countries), devices = arr(current.devices);
    const sum = total(countries);
    host.innerHTML = '<div class="report-layout report-audience"><section class="report-panel report-sources">' +
      heading('Traffic sources', 'Where visits began.') + distribution(sources) + '</section>' +
      '<section class="report-panel report-devices">' + heading('Devices', 'How visitors accessed the page.') + segments(devices, 'Device share') +
      (devices.length ? '<div class="report-device-list">' + devices.map((r, i) => '<div><span class="report-legend-name"><i class="report-dot report-tone-' + (i % 5) + '"></i>' + escape(r.name) + '</span><strong>' + fmt(r.count) + ' · ' + percent(num(r.count), total(devices)) + '%</strong></div>').join('') + '</div>' : empty()) + '</section>' +
      '<section class="report-panel report-countries">' + heading('Countries', 'Visits by country.') +
      (countries.length ? '<div class="report-country-list">' + countries.map((r, i) => '<div class="report-country-row"><span class="report-rank">' + String(i + 1).padStart(2, '0') + '</span><span>' + escape(r.name) + '</span><strong>' + fmt(r.count) + '</strong><small>' + percent(num(r.count), sum) + '%</small></div>').join('') + '</div>' : empty()) + '</section></div>';
  }
  function wishlist(host, current, previous) {
    const rows = arr(current.items), old = arr(previous.items);
    const sum = total(rows);
    const max = Math.max(...rows.map(r => num(r.count)), 1);
    const gainers = rows.map(r => ({name:r.name, gain:num(r.count) - num(named(old, r.name)?.count)}))
      .filter(r => r.gain > 0).sort((a,b) => b.gain - a.gain).slice(0, 3);
    host.innerHTML = '<div class="report-layout report-wishlist"><section class="report-panel report-gifts">' +
      heading('Wishlist ranking', 'Amazon clicks and the change from the previous period.') +
      (rows.length ? '<div class="report-gift-list">' + rows.map((r, i) => {
        const prev = named(old, r.name);
        return '<div class="report-gift-row"><span class="report-rank">' + String(i + 1).padStart(2, '0') + '</span><div class="report-gift-name"><strong>' + escape(r.name) + '</strong>' + bar(r.count, max) + '</div><div class="report-gift-value"><strong>' + fmt(r.count) + '</strong><small>clicks</small></div>' + change(r.count, prev?.count) + '</div>';
      }).join('') + '</div>' : empty()) + '</section>' +
      '<section class="report-panel report-wishlist-summary">' + heading('Period comparison', 'Amazon clicks across both periods.') +
      '<div class="report-compare-bars"><div><span>Current</span><strong>' + fmt(current.gifts) + '</strong>' + bar(current.gifts, Math.max(num(current.gifts), num(previous.gifts), 1)) + '</div>' +
      '<div><span>Previous</span><strong>' + fmt(previous.gifts) + '</strong>' + bar(previous.gifts, Math.max(num(current.gifts), num(previous.gifts), 1), 'report-previous') + '</div></div>' +
      '<div class="report-divider"></div><div class="report-summary-line"><span>Change</span>' + change(current.gifts, previous.gifts) + '</div>' +
      '<div class="report-divider"></div><h3>Largest increases in clicks</h3>' +
      (gainers.length ? '<div class="report-gainers">' + gainers.map(r => '<div><span>' + escape(r.name) + '</span><strong>+' + fmt(r.gain) + '</strong></div>').join('') + '</div>' : '<p class="report-caption">No increases this period.</p>') +
      '</section></div>';
  }
  window.QueenMarieReport = function (host, page, data) {
    if (!host) return;
    const current = data?.current || {}, previous = data?.previous || {};
    if (page === 'links') links(host, current, previous);
    else if (page === 'audience') audience(host, current, previous);
    else if (page === 'wishlist') wishlist(host, current, previous);
    else host.innerHTML = '';
  };
})();

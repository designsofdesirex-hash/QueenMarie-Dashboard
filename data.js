(function () {
  'use strict';

  const DAY = 86400000;
  const end = Date.UTC(2026, 11, 18);
  const sum = xs => xs.reduce((a, b) => a + b, 0);
  const date = t => new Date(t).toISOString().slice(0, 10);

  // Largest remainder allocation keeps every breakdown integral and exact.
  function allocate(total, weights) {
    const denominator = sum(weights);
    const raw = weights.map(w => total * w / denominator);
    const out = raw.map(Math.floor);
    const order = raw.map((v, i) => i).sort((a, b) =>
      (raw[b] - out[b]) - (raw[a] - out[a]) || a - b);
    const remainder = total - sum(out);
    for (let i = 0; i < remainder; i++) out[order[i]]++;
    return out;
  }

  const destinations = [
    ['loyalfans', 'LoyalFans', 22],
    ['x_main', 'X Main', 16],
    ['telegram_group', "Marie’s Slave Prison", 12],
    ['telegram_dm', 'Telegram DM', 9],
    ['x_backup', 'X Backup', 5],
    ['vinted', 'Vinted', 4],
    ['revolut', 'Revolut', 7],
    ['tipfunder', 'TipFunder', 5],
    ['amazon', 'Amazon Wishlist', 0]
  ];
  const dimensions = {
    sources: [['Direct', 'X', 'Google', 'LoyalFans', 'Other'], [42, 27, 18, 8, 5]],
    devices: [['Mobile', 'Desktop', 'Tablet'], [74, 21, 5]],
    countries: [['United Kingdom', 'United States', 'Canada', 'Australia', 'Germany', 'France', 'Other'], [36, 31, 10, 8, 5, 4, 6]],
    themes: [Object.values(dashboardThemes), [54, 28, 18]],
    items: [['Amazon Wishlist'], [1]]
  };

  // Independent daily profiles preserve the different timing of traffic,
  // outbound activity and Amazon interest.
  const visitShape = [245,286,353,331,306,392,413,514,465,429,365,382,367,445,548,588,472,439,491,459,403,356,381,479,538,506,475,504,630,590];
  const priorVisitShape = [322,308,290,315,310,362,345,329,354,399,418,365,370,403,422,396,367,348,360,397,422,405,430,411,433,452,427,410,438,462];
  const clickShape = [95,112,144,151,132,146,165,186,177,158,152,139,145,174,205,224,193,183,191,188,163,149,166,182,214,208,194,201,230,221];
  const priorClickShape = [113,125,120,134,145,132,140,156,149,166,175,169,158,166,177,154,151,147,155,169,182,170,165,171,183,186,172,177,183,195];
  const giftShape = [24,27,36,38,29,30,27,29,35,38,45,40,29,26,29,36,35,31,33,40,54,49,46,39,33,31,36,42,48,59];
  const priorGiftShape = [17,20,19,23,21,24,28,26,29,31,35,32,30,29,32,27,28,25,30,33,34,31,29,33,35,37,34,36,39,40];
  const recentVisits = allocate(12486, visitShape);
  const recentClicks = allocate(4728, clickShape);
  const recentGifts = allocate(968, giftShape);
  const priorVisits = allocate(10546, priorVisitShape);
  const priorClicks = allocate(4199, priorClickShape);
  const priorGifts = allocate(791, priorGiftShape);
  const recentRateShape = [29,31,32,34,30,29,31,33,32,30,28,30,32,33,34,32,31,29,30,33,31,29,30,32,34,33,30,29,31,32];
  const priorRateShape = [34,33,32,34,35,32,33,35,34,32,33,34,36,35,33,32,34,35,33,34,36,34,33,35,34,36,35,33,34,35];
  function clickedCounts(visits, shape, targetRate) {
    return allocate(Math.round(sum(visits) * targetRate / 100), visits.map((v, i) => v * shape[i]));
  }
  const recentClicked = clickedCounts(recentVisits, recentRateShape, 31);
  const priorClicked = clickedCounts(priorVisits, priorRateShape, 32.5);

  const records = [];
  for (let offset = 179; offset >= 0; offset--) {
    const day = 29 - offset % 30;
    const block = Math.floor(offset / 30);
    const scale = Math.pow(0.81, Math.max(0, block - 1));
    const oldVariation = 1 + 0.11 * Math.sin(day * 0.27 + block * 1.8);
    const visits = block === 0 ? recentVisits[day] : block === 1 ? priorVisits[day] : Math.round(priorVisits[day] * scale * oldVariation);
    const clicks = block === 0 ? recentClicks[day] : block === 1 ? priorClicks[day] : Math.round(priorClicks[day] * scale * (1 + 0.08 * Math.cos(day * 0.31 + block)));
    const gifts = block === 0 ? recentGifts[day] : block === 1 ? priorGifts[day] : Math.round(priorGifts[day] * scale * (1 + 0.11 * Math.sin(day * 0.41 + block)));
    const clickedVisits = block === 0 ? recentClicked[day] : block === 1 ? priorClicked[day] : Math.min(visits, clicks, Math.round(priorClicked[day] * visits / priorVisits[day] * (1 + 0.02 * Math.sin(block + day))));
    const t = end - offset * DAY;
    const daily = {date: date(t), visits, clicks, rate: 100 * clickedVisits / visits, gifts, clickedVisits};
    const other = allocate(clicks - gifts, destinations.map(([, , weight], i) =>
      weight * (1 + 0.10 * Math.sin(day * 0.23 + block * 1.3 + i * 1.9))));
    const platforms = destinations.map(([id, name], i) => {
      const count = id === 'amazon' ? gifts : other[i];
      const section = ['amazon', 'revolut', 'tipfunder'].includes(id) ? 'Spoil Me' : 'Home';
      const counts = allocate(count, [67 + 4 * Math.sin(day * 0.2 + i), 33]);
      return {id, name, count, placements: [section, 'Socials'].map((name, j) => ({name, count: counts[j]}))};
    });
    const splits = {};
    for (const [key, [names, weights]] of Object.entries(dimensions)) {
      const total = key === 'items' ? gifts : visits;
      const counts = allocate(total, weights.map((w, i) => w * (1 + 0.045 * Math.sin(day * 0.31 + i * 1.7 + block))));
      splits[key] = names.map((name, i) => ({name, count: counts[i]}));
    }
    records.push({daily, platforms, splits});
  }

  const descending = (a, b) => b.count - a.count || a.name.localeCompare(b.name);
  function combine(lists) {
    const counts = new Map();
    for (const list of lists) for (const {name, count} of list) counts.set(name, (counts.get(name) || 0) + count);
    return Array.from(counts, ([name, count]) => ({name, count})).sort(descending);
  }
  function period(rows) {
    const daily = rows.map(r => ({...r.daily}));
    const total = key => sum(daily.map(d => d[key]));
    const visits = total('visits');
    const clickedVisits = total('clickedVisits');
    const platforms = destinations.map(([id, name]) => {
      const entries = rows.map(r => r.platforms.find(p => p.id === id));
      return {id, name, count: sum(entries.map(p => p.count)), placements: combine(entries.map(p => p.placements))};
    }).sort(descending);
    const result = {start: daily[0].date, end: daily[daily.length - 1].date, daily, visits,
      clicks: total('clicks'), rate: 100 * clickedVisits / visits, gifts: total('gifts'), clickedVisits, platforms};
    for (const key of Object.keys(dimensions)) result[key] = combine(rows.map(r => r.splits[key]));
    return result;
  }
  function get(n) {
    if (![7, 14, 30, 90].includes(n)) throw new RangeError('Expected 7, 14, 30 or 90 days');
    return {current: period(records.slice(-n)), previous: period(records.slice(-2 * n, -n))};
  }
  window.QueenMarieData = {get, days: 90};
})();

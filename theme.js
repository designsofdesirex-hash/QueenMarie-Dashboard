const dashboardThemes = {emerald:'Emerald, White and Tangerine',jet:'Jet Black, Smoke Grey and Flash Red',navy:'Ink Navy, Pearl White and Electric Coral'};
try {
  const saved = localStorage.getItem('queenmarie-dashboard-theme');
  if (Object.hasOwn(dashboardThemes,saved)) document.documentElement.dataset.theme = saved;
  else if (saved) localStorage.removeItem('queenmarie-dashboard-theme');
} catch { /* Storage is optional when opening a local file. */ }

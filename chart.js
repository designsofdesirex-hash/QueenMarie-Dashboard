(() => {
  "use strict";
  const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
  const dateFormat = new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", timeZone: "UTC" });
  const dateLabel = d => d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? dateFormat.format(new Date(d + "T12:00:00Z")) : "";
  const short = n => n >= 1000000 ? +(n / 1000000).toFixed(1) + "m" : n >= 1000 ? +(n / 1000).toFixed(1) + "k" : String(+n.toFixed(2));
  const value = (d, metric) => Number.isFinite(Number(d?.[metric])) ? Math.max(0, Number(d[metric])) : 0;
  const display = (n, metric) => number.format(n) + (metric === "rate" ? "%" : "");
  const ns = "http://www.w3.org/2000/svg";
  function svg(tag, attrs = {}) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }
  function html(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  // Monotone cubic Hermite interpolation keeps extrema within the data range.
  function curve(points) {
    if (!points.length) return "";
    if (points.length === 1) return "M " + points[0].join(" ");
    const slopes = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
    const tangents = points.map((p, i) => {
      if (!i) return slopes[0];
      if (i === points.length - 1) return slopes[i - 1];
      const a = slopes[i - 1], b = slopes[i];
      return a * b <= 0 ? 0 : 2 * a * b / (a + b);
    });
    slopes.forEach((s, i) => {
      if (!s) { tangents[i] = 0; tangents[i + 1] = 0; return; }
      const a = tangents[i] / s, b = tangents[i + 1] / s;
      const mag = Math.hypot(a, b);
      if (mag > 3) {
        tangents[i] = 3 * a * s / mag;
        tangents[i + 1] = 3 * b * s / mag;
      }
    });
    let path = "M " + points[0].join(" ");
    for (let i = 0; i < points.length - 1; i++) {
      const [x, y] = points[i], [xx, yy] = points[i + 1], dx = (xx - x) / 3;
      path += ` C ${x + dx} ${y + dx * tangents[i]}, ${xx - dx} ${yy - dx * tangents[i + 1]}, ${xx} ${yy}`;
    }
    return path;
  }
  function scale(max, metric) {
    if (!(max > 0)) return { top: 4, step: 1 };
    const raw = max / 4, power = 10 ** Math.floor(Math.log10(raw));
    const unit = [1, 2, 2.5, 5, 10].find(n => n * power >= raw) || 10;
    const step = metric === "rate" ? unit * power : Math.max(1, unit * power);
    return { top: Math.ceil(max / step) * step, step };
  }
  let serial = 0;
  const mounted = new WeakMap();
  window.QueenMariePlot = function(host, data, metric, compare) {
    mounted.get(host)?.();
    const current = data?.current?.daily || [];
    const previous = compare ? data?.previous?.daily || [] : [];
    const root = html("div", "queenmarie-plot");
    root.tabIndex = 0;
    root.setAttribute("role", "group");
    root.setAttribute("aria-label", "Daily " + ({visits:"visits", clicks:"outbound clicks", gifts:"Amazon clicks", rate:"click-through rate"})[metric] + " chart. Use left and right arrow keys to explore.");
    const canvas = svg("svg", { "aria-hidden": "true", class: "queenmarie-plot-svg" });
    const tooltip = html("div", "queenmarie-plot-tip");
    tooltip.hidden = true;
    tooltip.setAttribute("role", "status");
    root.append(canvas, tooltip);
    host.replaceChildren(root);
    const id = "queenmarie-plot-fill-" + (++serial);
    let width = 0, height = 0, box, points = [], oldPoints = [], hoverLayer, active = -1;
    function hide() {
      active = -1;
      tooltip.hidden = true;
      if (hoverLayer) hoverLayer.replaceChildren();
    }
    function render() {
      const rect = root.getBoundingClientRect();
      width = Math.max(1, rect.width); height = Math.max(1, rect.height);
      canvas.setAttribute("viewBox", `0 0 ${width} ${height}`);
      canvas.replaceChildren();
      hide();
      const max = Math.max(0, ...current.map(d => value(d, metric)), ...previous.map(d => value(d, metric)));
      const { top, step } = scale(max, metric);
      const labels = Array.from({length: Math.round(top / step) + 1}, (_, i) => i * step);
      const labelWidth = Math.max(...labels.map(n => (short(n) + (metric === "rate" ? "%" : "")).length));
      const left = Math.max(36, labelWidth * 9 + 12), right = 12, upper = 13 + (max > 0 && max / top > .94 ? 8 : 0), bottom = 28;
      box = { left, right: Math.max(left + 1, width - right), top: upper, bottom: Math.max(upper + 1, height - bottom) };
      const x = i => box.left + (box.right - box.left) * (current.length <= 1 ? .5 : i / (current.length - 1));
      const y = n => box.bottom - n / top * (box.bottom - box.top);
      const defs = svg("defs");
      const gradient = svg("linearGradient", { id, x1: "0", y1: "0", x2: "0", y2: "1" });
      for (const [offset, opacity] of [["0%", ".30"], ["55%", ".10"], ["100%", ".015"]]) {
        gradient.append(svg("stop", { offset, "stop-color": "var(--accent)", "stop-opacity": opacity }));
      }
      defs.append(gradient); canvas.append(defs);
      for (const n of labels) {
        const yy = y(n);
        canvas.append(svg("line", { x1: box.left, x2: box.right, y1: yy, y2: yy, class: "queenmarie-plot-grid" }));
        const label = svg("text", { x: box.left - 9, y: yy, "text-anchor": "end", "dominant-baseline": "middle", class: "queenmarie-plot-label" });
        label.textContent = short(n) + (metric === "rate" ? "%" : "");
        canvas.append(label);
      }
      points = current.map((d, i) => [x(i), y(value(d, metric))]);
      oldPoints = previous.slice(0, current.length).map((d, i) => [x(i), y(value(d, metric))]);
      if (points.length) {
        const path = curve(points);
        canvas.append(svg("path", { d: path + ` L ${points.at(-1)[0]} ${box.bottom} L ${points[0][0]} ${box.bottom} Z`, fill: `url(#${id})` }));
        if (oldPoints.length) canvas.append(svg("path", { d: curve(oldPoints), class: "queenmarie-plot-previous" }));
        canvas.append(svg("path", { d: path, class: "queenmarie-plot-current" }));
        const [ex, ey] = points.at(-1);
        canvas.append(svg("circle", { cx: ex, cy: ey, r: 8, class: "queenmarie-plot-halo" }),
          svg("circle", { cx: ex, cy: ey, r: 3.5, class: "queenmarie-plot-dot" }));
      }
      // Measure the actual font at its rendered size, retaining fractional widths.
      const measure = svg("text", { class: "queenmarie-plot-label", visibility: "hidden" });
      canvas.append(measure);
      const widths = current.map(d => {
        measure.textContent = dateLabel(d.date);
        return measure.getComputedTextLength();
      });
      measure.remove();
      const anchorFor = i => current.length === 1 ? "middle" : i === 0 ? "start" : i === current.length - 1 ? "end" : "middle";
      const indexesFor = count => Array.from({length: count}, (_, i) => count <= 1 ? 0 : Math.round(i * (current.length - 1) / (count - 1)));
      function fits(indexes) {
        let previousRight = -Infinity;
        for (const i of indexes) {
          const anchor = anchorFor(i), w = widths[i];
          const l = x(i) - (anchor === "end" ? w : anchor === "middle" ? w / 2 : 0);
          const r = l + w;
          if (l < previousRight + 14 || l < 0 || r > width) return false;
          previousRight = r;
        }
        return true;
      }
      let count = Math.min(current.length, Math.max(2, Math.floor((box.right - box.left) / 55) + 1));
      let indexes = indexesFor(count);
      while (count > 1 && !fits(indexes)) indexes = indexesFor(--count);
      for (const i of indexes) {
        const anchor = anchorFor(i);
        const label = svg("text", { x: x(i), y: height - 8, "text-anchor": anchor, class: "queenmarie-plot-label" });
        label.textContent = dateLabel(current[i].date); canvas.append(label);
      }
      hoverLayer = svg("g", { class: "queenmarie-plot-hover" });
      canvas.append(hoverLayer);
    }
    function show(i) {
      if (!points.length) return;
      i = Math.max(0, Math.min(points.length - 1, i));
      if (active === i) return;
      active = i;
      const [x, y] = points[i];
      hoverLayer.replaceChildren(svg("line", { x1: x, x2: x, y1: box.top, y2: box.bottom, class: "queenmarie-plot-cross" }),
        svg("circle", { cx: x, cy: y, r: 5, class: "queenmarie-plot-dot queenmarie-plot-focus-dot" }));
      if (oldPoints[i]) hoverLayer.append(svg("circle", { cx: oldPoints[i][0], cy: oldPoints[i][1], r: 3.5, class: "queenmarie-plot-old-dot" }));
      tooltip.replaceChildren();
      function row(d, kind) {
        const line = html("div", "queenmarie-plot-tip-row");
        line.append(html("span", "queenmarie-plot-tip-mark " + kind), html("span", "queenmarie-plot-tip-date", dateLabel(d.date)), html("strong", "", display(value(d, metric), metric)));
        tooltip.append(line);
      }
      row(current[i], "is-current");
      if (previous[i]) row(previous[i], "is-previous");
      tooltip.hidden = false;
      const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
      tooltip.style.left = Math.max(2, Math.min(width - tw - 2, x + tw + 14 > width ? x - tw - 12 : x + 12)) + "px";
      tooltip.style.top = Math.max(2, Math.min(height - th - 2, y - th - 10)) + "px";
    }
    function pointer(e) {
      if (!points.length) return;
      const x = e.clientX - root.getBoundingClientRect().left;
      const fraction = (x - box.left) / (box.right - box.left);
      show(Math.round(fraction * (points.length - 1)));
    }
    function leave(e) { if (e.pointerType !== "touch") hide(); }
    function key(e) {
      if (["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(e.key)) {
        e.preventDefault();
        if (e.key === "Escape") hide();
        else if (e.key === "Home") show(0);
        else if (e.key === "End") show(points.length - 1);
        else show(active < 0 ? (e.key === "ArrowLeft" ? points.length - 1 : 0) : active + (e.key === "ArrowLeft" ? -1 : 1));
      }
    }
    root.addEventListener("pointermove", pointer);
    root.addEventListener("pointerdown", pointer);
    root.addEventListener("pointerleave", leave);
    root.addEventListener("pointercancel", hide);
    root.addEventListener("keydown", key);
    root.addEventListener("blur", hide);
    render();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(render) : null;
    if (observer) observer.observe(root);
    else window.addEventListener("resize", render);
    let disposed = false;
    function cleanup() {
      if (disposed) return;
      disposed = true;
      observer?.disconnect();
      window.removeEventListener("resize", render);
      root.removeEventListener("pointermove", pointer);
      root.removeEventListener("pointerdown", pointer);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("pointercancel", hide);
      root.removeEventListener("keydown", key);
      root.removeEventListener("blur", hide);
      root.remove();
      if (mounted.get(host) === cleanup) mounted.delete(host);
    }
    mounted.set(host, cleanup);
    return cleanup;
  };
})();

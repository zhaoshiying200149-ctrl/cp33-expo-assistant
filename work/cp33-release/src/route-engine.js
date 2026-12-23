/* CPRoute.plan(stops, entry, 'short' | 'hot') — coordinates use the same scale
 * on both axes. Return the caller's stop objects in a new array. */
(function (root) {
  'use strict';
  const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
  function compare(a, b) {
    const l = String(a.booth), r = String(b.booth);
    return collator.compare(l, r) || (l < r ? -1 : l > r ? 1 : 0);
  }
  function dist(a,b) {
    const dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // Within a single priority tier, adjacent visits may be reversed to remove
  // detours. The entrance is fixed, and there is no return trip to the start.
  function uncross(route, start, cost, eps) {
    const n = route.length;
    for (let pass = 0; pass < 8; pass++) {
      let change = false;
      for (let i = 0; i < n - 1; i++) {
        const a = i === 0 ? start : route[i-1], b = route[i];
        let best = eps, end = i;
        for (let j = i + 1; j < n; j++) {
          const c = route[j], d = route[j+1];
          const gain = cost(a,b) - cost(a,c) + (d ? cost(c,d) - cost(b,d) : 0);
          if (gain > best) { best = gain; end = j; }
        }
        if (end !== i) {
          for (let p = i, q = end; p < q; p++, q--) {
            [route[p],route[q]] = [route[q],route[p]];
          }
          change = true;
        }
      }
      if (!change) break;
    }
  }

  function plan(stops, entry, mode = 'short') {
    if(mode==='hot')return stops.slice().sort((a,b)=>(b.heat??-1)-(a.heat??-1));
    const tiers = [new Map(),new Map()];
    let x0 = entry.x, x1 = x0, y0 = entry.y, y1 = y0;
    for (const s of stops) {
      const {x,y} = s, hall = String(s.hall || '').trim();
      x0=Math.min(x0,x); x1=Math.max(x1,x);
      y0=Math.min(y0,y); y1=Math.max(y1,y);
      const tier = tiers[s.must ? 0 : 1];
      // A shared area pin is a single waypoint, not several exact positions.
      const key = JSON.stringify([hall,x,y]);
      if (!tier.has(key)) tier.set(key, {x, y, hall, items:[]});
      const g = tier.get(key);
      g.items.push(s);
    }
    const span = Math.hypot(x1-x0,y1-y0) || 1;
    const eps = span * 1e-10;
    const cost = (a,b) => dist(a,b) +
      (a.hall && b.hall && a.hall !== b.hall ? span * 0.22 : 0);
    const result = [];
    let pos = {x:entry.x, y:entry.y, hall:''};
    for (const tier of tiers) {
      if (!tier.size) continue;
      const remaining = Array.from(tier.values());
      for (const g of remaining) g.items.sort(compare);
      const start = pos, route = [];
      while (remaining.length) {
        let pick = 0, score = Infinity;
        for (let j=0; j<remaining.length; j++) {
          const g = remaining[j];
          const value = cost(pos,g);
          if (value < score-eps || (Math.abs(value-score)<=eps &&
              compare(g.items[0],remaining[pick].items[0]) < 0)) {
            pick = j; score = value;
          }
        }
        pos = remaining[pick];
        route.push(pos);
        remaining[pick] = remaining[remaining.length-1];
        remaining.pop();
      }
      if (route.length <= 450) uncross(route,start,cost,eps);
      for (const g of route) for (const s of g.items) result.push(s);
      pos = route[route.length-1];
    }
    return result;
  }
  root.CPRoute = Object.freeze({plan});
})(typeof window === 'undefined' ? globalThis : window);

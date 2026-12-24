// Within the linked-map closure. Use the map's grid, geometry and optimiser.
// Inputs are linked-map IDs, in the host app's order. No plan is saved here.
const northEntry=[822,273]
entrances['北厅']='北登录厅 NH · 摊主入口'
function linkedStart(start) {
  if (/摊主|北登录厅|^NH$/i.test(start)) return '北厅'
  if (by.has(start) || halls.includes(start) || Object.hasOwn(entrances, start)) return start
  if (/VIP/i.test(start)) return 'VIP'
  if (/COS|特殊|东厅|东登录/i.test(start)) return '东厅'
  if (/普票|常服|7\.1/.test(start)) return '普票'
  return '广场'
}

function linkedOptimize(ids, start, detour = false) {
  const todo = [...new Set(ids)].filter(id => by.has(id))
  const origin = linkedStart(start)
  const key = JSON.stringify([todo, origin, detour])
  if (linkedOptimize.last?.key !== key) {
    const result = plan(todo, origin)
    // Retain the original ordering algorithm. Gate choice and a possible
    // 4/5 closure are applied to the actual journey by linkedRoute.
    linkedOptimize.last = {key, ids: result.order.map(p => p.id)}
    for (const leg of result.legs) {
      let prev = leg.entry
      for (const step of leg.steps) {
        linkedWalk(leg.h, prev, step.p, step.path)
        prev = step.p
      }
    }
  }
  return linkedOptimize.last.ids.slice()
}

// A cached path only depends on its two walkable grid nodes and the hall.
// Hot/custom sorting and removing the first stop reuse unaffected paths.
function linkedWalk(h, a, b, known) {
  const g = grid(h), u = g.snap(a), v = g.snap(b), key = h + ':' + u + ':' + v
  const cache = linkedWalk.cache || (linkedWalk.cache = new Map())
  if (cache.has(key)) return cache.get(key)
  if (!known) {
    g.flood(u)
    known = g.trace(v)
  }
  if (cache.size >= 512) cache.delete(cache.keys().next().value)
  cache.set(key, known)
  return known
}

function linkedRoute(ids, start, detour = false) {
  start = linkedStart(start)
  const order = [...new Set(ids)].filter(id => by.has(id)).map(id => by.get(id))
  const legs = [], rr = {start, order, legs, leave: null, traces: []}
  if (!order.length) return rr
  const src = by.get(start), base = src ? src.h : halls.indexOf(start)
  // A manual or heat order can revisit a hall. Only group consecutive stops.
  order.forEach((p, i) => {
    if (legs.at(-1)?.h !== p.h) legs.push({h:p.h, steps:[], lines:[]})
    legs.at(-1).steps.push({p, n:i+1})
  })
  // Match both ends of each bridge, including when the departure hall
  // only contains the starting booth (just marked as visited).
  function crossing(a, b, p, q) {
    if (detour && ((a === 4 && b === 5) || (a === 5 && b === 4))) {
      const end = h => ({
        gate:4, x:1926, y:h === 4 ? 0 : 852, detour:true,
        title:gates[h][4].dir + '侧出入口 · 绕行中央广场西侧'
      })
      return [end(a), end(b)]
    }
    const score = x => (p ? Math.abs(p.x - x) : 0) + Math.abs(q.x - x)
    const side = score(565) < score(1280) ? 1 : 0
    return [portal(a, b, side), portal(b, a, side)]
  }
  for (const [i, leg] of legs.entries()) {
    const h = leg.h, before = legs[i-1]
    const from = before?.h ?? base, p = before?.steps.at(-1).p || src, q = leg.steps[0].p
    leg.from = from
    leg.to = legs[i+1]?.h ?? -1
    leg.ex = portal(h, -1)
    if (from >= 0 && from !== h) {
      const [ex, entry] = crossing(from, h, p, q)
      leg.entry = entry
      if (before) before.ex = ex
      else rr.leave = {h:from, to:h, ex, path:linkedWalk(from, p || portal(from, -1), ex)}
    } else if (from === h && src) leg.entry = src
    else if (start === 'VIP' && (h === 1 || h === 2)) {
      leg.from = 3 - h
      leg.entry = portal(h, leg.from, q.x < 922.5 ? 1 : 0)
    } else if (start === '北厅' && (h === 2 || h === 3)) {
      leg.entry = {...portal(h,5-h),title:'北登录厅 NH · 摊主入口'}
    } else if (start === '东厅' && (h === 0 || h === 1)) {
      leg.entry = portal(h, 1 - h)
    } else leg.entry = portal(h, -1)
  }
  for (const leg of legs) {
    let prev = leg.entry
    for (const step of leg.steps) {
      step.path = linkedWalk(leg.h, prev, step.p)
      leg.lines.push(step.path)
      prev = step.p
    }
    if (leg.to >= 0) leg.lines.push(linkedWalk(leg.h, prev, leg.ex))
  }
  rr.traces = linkedTraces(rr)
  return rr
}

// Based on CP33-Map's itinerary. Use an explicit start instead of cur().start
// so a new route never borrows a previous day's entrance or stale traces.
function linkedTraces({start, legs, leave}) {
  if (!legs.length) return []
  const result = [], first = legs[0], h0 = halls.indexOf(start)
  let last
  function add(points, dashed = false) {
    if (last) points = [last, ...points]
    last = points.at(-1)
    if (points.length > 1) result.push({points, dashed})
  }
  const inside = (h, path) => path.map(([x, y]) => local(h, x, y))
  const door = (h, d) => gates[h][d.gate].p
  if (leave) {
    if (h0 >= 0) add([gates[h0][6].p])
    add(inside(leave.h, leave.path))
    add([door(leave.h, leave.ex)])
  } else if (start === '北厅') {
    add([northEntry,hubs[2],...([2,3].includes(first.h) ? [] : [plaza])],true)
  } else if (start === '普票') {
    add([[1283,1477],[937,1124],[822,1109],...(first.h === 6 ? [] : [plaza])], true)
  } else if (start === '东厅') {
    add([[1421,809],hubs[0],...(first.h <= 1 ? [] : [plaza])], true)
  } else if (start === 'VIP') {
    const i = first.entry.gate === 2 ? 2 : 3
    add([[1386,265],mix(gates[1][i].p,gates[2][i].p,.5)], true)
    if (first.h !== 1 && first.h !== 2) add([[1015,635],plaza], true)
  } else if (start === '广场') add([plaza])
  for (const {h, from, to, entry, ex, lines} of legs) {
    if (!entry.id) {
      if (entry.detour) {
        // West-side crossing between halls 4 and 5 during departure.
        const west = [[609,622],[662,627],[605,789],[605,838],[662,990],[610,996]]
        add(from === 4 ? west : west.reverse(), true)
      } else {
        if (from >= 0 && Math.abs(from-h) > 1) add([porch(from), plaza], true)
        if (entry.gate === 6 && last) add([porch(h)], true)
      }
      add([door(h, entry)], true)
    }
    for (const path of lines) add(inside(h, path))
    if (to >= 0) add([door(h, ex)])
  }
  return result
}

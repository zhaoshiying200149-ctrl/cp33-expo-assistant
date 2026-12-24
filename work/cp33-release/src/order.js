(function(root) {
  'use strict';
  // Keep one stable item identity per work. A route may visit a booth only once.
  function order(items,mode,trip=[],mustFirst=false) {
    const rank=new Map(trip.map((g,i)=>[g.booth,i]));
    const open=[],done=[];
    for (const item of items) (item.done ? done : open).push(item);
    if (mode==='hot') {
      open.sort((a,b)=>(b.heat??-1)-(a.heat??-1));
    } else if(mode==='short'){
      open.sort((a,b)=>(rank.get(a.booth)??trip.length)-(rank.get(b.booth)??trip.length));
    }
    return open.concat(done);
  }

  function move(items,id,target,after=false) {
    const next=items.slice();
    if(id===target)return next;
    const i=next.findIndex(a=>a.uid===id);
    if(i===-1||!next.some(a=>a.uid===target))return next;
    const [row]=next.splice(i,1);
    next.splice(next.findIndex(a=>a.uid===target)+(after?1:0),0,row);
    return next;
  }

  // Pickup-only stops skip the queue order. In distance order a hall's stops are
  // the closest to each other, so its pickup stops follow the hall's last stop,
  // sorted by pickup time. Heat, custom and AI orders put them after the whole
  // route: nobody queues there, so they take no place in the order. A pickup
  // whose hall has no stop on the route goes into the least-detour gap instead.
  function placePickups(route,pickups,origin,policy,rule) {
    const minutes=g=>{const t=g.pickupAt||'';return /^\d{2}:\d{2}$/.test(t)?+t.slice(0,2)*60+ +t.slice(3):null};
    const later=pickups.slice().sort((a,b)=>(minutes(a)??1440)-(minutes(b)??1440));
    if(rule==='end')return route.concat(later);
    for(const p of later) {
      let k=-1;
      if(p.hall)for(let i=route.length-1;i>=0;i--)if(route[i].hall===p.hall){k=i+1;break}
      if(k<0)k=cheapestGap(route,p,origin,policy);
      route.splice(k<0?route.length:k,0,p);
    }
    return route;
  }
  // Least extra length along the real paths; earlier gaps win ties.
  function cheapestGap(route,p,origin,policy) {
    if(!policy?.leg||!origin)return -1;
    const ends=[policy.time?.mins??0];
    if(policy.step)for(let i=0;i<route.length;i++)ends.push(policy.step(ends[i],i?route[i-1]:origin,route[i]).endAt);
    else for(let i=0;i<route.length;i++)ends.push(ends[i]);
    const peakAt=minute=>policy.peakAt?policy.peakAt(minute):policy.peak;
    let best=-1,bestLen=Infinity;
    for(let k=0;k<=route.length;k++) {
      const prev=k?route[k-1]:origin,next=k<route.length?route[k]:null,peak=peakAt(ends[k]);
      const extra=policy.leg(prev,p,peak).length+(next?policy.leg(p,next,peak).length-policy.leg(prev,next,peak).length:0);
      if(extra<bestLen-1e-9){bestLen=extra;best=k}
    }
    return best;
  }
  function arrange(items,groups,start,mode,smart=false,mustFirst=true,policy=null) {
    if(mode!=='custom')for(const g of groups)if(g.onWay)delete g.onWay;
    const eligible=groups.filter(g=>!g.done&&g.pos);
    // Pickup-only booths skip the queue order; a deferred pickup keeps its place at the end.
    const pickups=eligible.filter(g=>g.pickupOnly&&!g.deferred),held=eligible.filter(g=>g.pickupOnly&&g.deferred);
    const queue=eligible.filter(g=>!g.pickupOnly);
    const byBooth=new Map(groups.map(g=>[g.booth,g]));
    const direct=g=>Math.hypot(g.x-start.x,g.y-start.y);
    let route=[],rows;
    if(mode==='custom'||mode==='hot') {
      rows=order(items,mode,[],mustFirst);
      const seen=new Set();
      for(const a of rows) {
        const g=byBooth.get(a.booth);
        if(!a.done && g.pos && !g.pickupOnly && !seen.has(g.booth)) {
          seen.add(g.booth);route.push(g);
        }
      }
    } else {
      if(!start) route=queue;
      else if (smart) {
        const input=mustFirst ? queue : queue.map(g=>({...g,must:false}));
        route=root.CPRoute.plan(input,start,mode).map(g=>byBooth.get(g.booth));
      } else {
        route=queue.sort((a,b)=>(mustFirst && Number(!!b.must)-Number(!!a.must)) || direct(a)-direct(b));
      }
    }
    if(pickups.length)route=placePickups(route,pickups,start,policy,mode==='short'?'hall':'end');
    if(held.length)route=route.concat(held);
    if(mode==='short')rows=order(items,'short',route);
    return {rows,trip:start?route:[]};
  }
  function manual(items,ids) {
    if(!ids?.length)return items.slice();
    const pool=new Map(items.map(a=>[a.uid,a])),result=[];
    for(const key of ids)if(pool.has(key)) {
      result.push(pool.get(key));pool.delete(key);
    }
    return result.concat([...pool.values()]);
  }
  function byBooth(items) {
    const buckets=new Map();
    for(const a of items){
      if(!buckets.has(a.booth))buckets.set(a.booth,[]);
      buckets.get(a.booth).push(a);
    }
    return [...buckets.values()];
  }
  function moveBooth(items,id,target,after) {
    const rows=byBooth(items).map(works=>({uid:works[0].uid,works}));
    const owner=key=>rows.find(r=>r.works.some(a=>a.uid===key))?.uid;
    return move(rows,owner(id),owner(target),after).flatMap(row=>row.works);
  }
  // Resolve the last actual check-in against the current map, including after
  // undo. Old saves only contain completion flags, which have no timestamp.
  function current(state,groups) {
    if(!Array.isArray(state.visitTrail)||!state.visitTrail.length)return null;
    const index=new Map(groups.map(g=>[g.booth,g]));
    const later=new Set(state.deferred);
    for(let i=state.visitTrail.length-1;i>=0;i--){
      const g=index.get(state.visitTrail[i]);
      if(g?.pos&&(g.done||later.has(g.booth))&&Number.isFinite(g.x)&&Number.isFinite(g.y))return g;
    }
    return null;
  }
  // Wait for two *completed booths* since the last deferral. A projected stop,
  // another deferral, a partial purchase or a duplicate isn't a check-in.
  function readyToReturn(groups,trail,held) {
    const ready=new Set(),seen=new Set();
    const index=new Map(groups.map(g=>[g.booth,g]));
    let completed=0;
    for(let i=trail.length-1;i>=0;i--){
      const b=trail[i],g=index.get(b);
      if(seen.has(b)||!g?.pos||!Number.isFinite(g.x)||!Number.isFinite(g.y))continue;
      seen.add(b);
      if(held.has(b)){
        if(!g.done&&completed>=2)ready.add(b);
      }else if(g.done)completed++;
    }
    return ready;
  }
  // Fractions of the floor plan, independent of screen zoom. These are area
  // markers, not metres. Never infer a shortcut through a third hall.
  function onLeg(from,p,next) {
    if(next.must&&!p.must || next.urgent&&!p.urgent&&!p.must)return false;
    const d=(a,b)=>Math.hypot(a.pos.x-b.pos.x,a.pos.y-b.pos.y);
    const before=d(from,p),after=d(p,next),direct=d(from,next);
    const hotter=!p.must&&!p.urgent&&(next.heat||0)>(p.heat||0);
    if(!p.hall || from.hall!==p.hall || p.hall!==next.hall){
      // Between halls the drawn route can bend around the plaza. Only count
      // a shared area at departure or arrival, never the chord between them.
      const near=(end,distance)=>distance<=(hotter ? .009 : .018)&&
        (!end.hall||!p.hall||end.hall===p.hall);
      return near(from,before)||near(next,after);
    }
    // In one hall compare via the return point against going straight there.
    // Be more conservative when the planned destination is more popular.
    const allowance=Math.min(.025,.008+.15*direct)*(hotter ? .5 : 1);
    return before+after-direct<=allowance;
  }
  // SmartRank knows straight-line distances. Check its local choices against
  // the open passages, keeping each coordinate together within its must tier.
  function walkPlan(stops,origin,policy,keepLast=false,offset=policy?.time?.mins||0) {
    const route=root.SmartRank.plan(stops,origin);
    if(route.length<2||typeof policy?.leg!=='function')return route;
    const pins=[];
    for(const g of route){
      const last=pins[pins.length-1]?.first;
      if(!last||last.x!==g.x||last.y!==g.y||!!last.must!==!!g.must)
        pins.push({first:g,rows:[],heat:0,urgent:false});
      const pin=pins[pins.length-1];
      pin.rows.push(g);pin.last=g;
      pin.heat=Math.max(pin.heat,g.heat||0);
      if(g.urgent)pin.urgent=true;
    }
    // Hold the last pin when it anchors the separately planned return trip.
    const limit=pins.length-Number(keepLast);
    // A path between other halls can also traverse the west detour. Use the
    // same leg data as the map rather than inferring closures from hall names.
    const byPhase=[new Map(),new Map()],end={length:0,via:''};
    function leg(a,b,peak){
      const cache=byPhase[peak?1:0];
      if(!b)return end;
      if(!cache.has(a))cache.set(a,new Map());
      const paths=cache.get(a);
      if(!paths.has(b)){
        const {length,via}=policy.leg(a,b,peak);
        paths.set(b,{length,via});
      }
      return paths.get(b);
    }
    // Moving a stop can change the passage used even on the unchanged edges
    // between the two positions. Evaluate just this small window and its exit.
    function segmentCost(from,i,j,moved) {
      let previous=from,k=offset,west=0,distance=0;
      const add=pin=>{
        const peak=policy.peakAt?policy.peakAt(k):policy.peak;
        const edge=leg(previous,pin.first,peak);
        distance+=edge.length;
        if(peak&&edge.via==='detour')west++;
        if(policy.step)for(const row of pin.rows){k=policy.step(k,previous,row).endAt;previous=row}
        else {previous=pin.last;k+=pin.rows.length}
      };
      if(moved)add(pins[j]);
      for(let n=i;n<=j-Number(moved);n++)add(pins[n]);
      if(pins[j+1])add(pins[j+1]);
      return {distance,west};
    }
    const crossing=(a,b)=>a.hall&&b?.hall&&a.hall!==b.hall?1:0;
    
    for(let i=0;i+1<limit;i++){
      const from=i?pins[i-1].last:origin,first=pins[i].first;
      let heat=0,urgent=false,best=i,saved=0,fewerWest=0,fewerHalls=0;
      // Only three hall transitions change. Restrict
      // both the lookahead and the actual shift to six pins, even on long lists.
      for(let j=i+1;j<limit&&j<=i+6;j++){
        const next=pins[j],before=pins[j-1];
        if(!!first.must!==!!next.first.must)break;
        heat=Math.max(heat,before.heat);urgent=urgent||before.urgent;
        if(next.heat<heat||(urgent&&!next.urgent))continue;
        const left=before.last,right=pins[j+1]?.first;
        const gain=edge=>edge(from,first)+edge(left,next.first)+edge(next.last,right)
          -edge(from,next.first)-edge(next.last,first)-edge(left,right);
        const h=gain(crossing);
        if(h<0)continue;
        const current=segmentCost(from,i,j,false),candidate=segmentCost(from,i,j,true);
        const w=current.west-candidate.west;
        if(w<fewerWest||(w===fewerWest&&h<fewerHalls))continue;
        const d=current.distance-candidate.distance;
        if(!Number.isFinite(d)||d<=1e-6)continue;
        if(w>fewerWest||h>fewerHalls||d>saved){
          best=j;saved=d;fewerWest=w;fewerHalls=h;
        }
      }
      const pick=pins[best];
      for(let j=best;j>i;j--)pins[j]=pins[j-1];
      pins[i]=pick;
      if(policy.step){let prev=from;for(const row of pick.rows){offset=policy.step(offset,prev,row).endAt;prev=row}}
      else offset+=pick.rows.length;
    }
    return pins.flatMap(p=>p.rows);
  }
  // A time slot is one booth, not one map pin. In particular, many different
  // booths in CPB share one position. Reserve a slot for the crossing itself.
  function beatClosure(route,origin,policy,offset=policy?.time?.mins||0){
    if(!policy?.step||!policy.leg||policy.peakAt(offset)||!route.length)return route;
    let slots=0,minute=offset;
    const from=i=>i?route[i-1]:origin;
    while(slots<route.length&&!policy.peakAt(minute)){
      minute=policy.step(minute,from(slots),route[slots]).endAt;slots++
    }
    if(slots===route.length)return route;
    const direct=(a,b)=>policy.leg(a,b,false).via==='direct';
    // If the existing plan already takes the bridge, don't create a new trip.
    for(let i=0;i<slots;i++)if(direct(from(i),route[i]))return route;

    // Look beyond the nearby pins used by walkPlan. The actual geometry also
    // resolves hand-adjusted pins and distinguishes the bridge from the ring.
    let anchor=-1,target=-1;
    const scanned=new Set();
    for(let i=0;i<slots;i++){
      const a=from(i);
      if(a.hall&&a.pos?.level!=='手动'){
        if((a.hall!=='肆'&&a.hall!=='CPB')||scanned.has(a.hall))continue;
        scanned.add(a.hall);
      }
      const j=route.findIndex((b,k)=>k>=slots&&direct(a,b));
      if(j!==-1){anchor=i;target=j;break}
    }
    if(target<0)return route;
    const first=route[target];
    let end=target+1;
    while(end<route.length&&!!route[end].must===!!first.must&&direct(from(anchor),route[end]))end++;
    // Move the destination hall together, without jumping mandatory or
    // time-sensitive stops. Keep the model's heat order within each group.
    for(let i=anchor;i<target;i++){
      if((route[i].must&&!first.must)||(route[i].urgent&&!first.urgent))anchor=i+1;
    }
    if(anchor>=slots)return route;
    const phase=[new Map(),new Map()];
    function cost(list){
      let prev=origin,detours=0,length=0,minute=offset;
      for(let i=0;i<list.length;i++){
        const g=list[i],peak=policy.peakAt(minute),cache=phase[+peak];
        minute=policy.step(minute,prev,g).endAt;
        if(!cache.has(prev))cache.set(prev,new Map());
        const edges=cache.get(prev);
        if(!edges.has(g)){
          const {length,via}=policy.leg(prev,g,peak);
          edges.set(g,{length,via});
        }
        const edge=edges.get(g);
        if(edge.via==='detour')detours++;
        length+=edge.length;prev=g;
      }
      return {detours,length}
    }
    const base=cost(route);
    let best=null;
    // Compare the entire trip, including the return. With two slots left,
    // going now and coming back can avoid a detour in both directions.
    for(let i=slots-1;i>=anchor;i--){
      if(!direct(from(i),first))continue;
      const plan=route.slice(0,i).concat(route.slice(target,end),route.slice(i,target),route.slice(end));
      const c=cost(plan);
      if(!Number.isFinite(c.length)||c.detours>base.detours)continue;
      if(!best||c.detours<best.detours||c.detours===best.detours&&c.length<best.length-1e-6)
        best={...c,plan};
    }
    return best?.plan||route;
  }
  function preservesBridge(route,origin,extra,policy){
    if(!policy?.step||!policy.peakAt||!policy.leg||policy.peakAt(policy.time.mins))return true;
    // Inserting a return changes only the first approach and the last slot
    // before the closure. A return in the opposite hall can itself use it.
    const direct=(a,b)=>policy.leg(a,b,false).via==='direct';
    let t=policy.time.mins,late=policy.step(t,origin,extra).endAt;
    for(let i=0;i<route.length&&!policy.peakAt(t);i++){
      const prev=i?route[i-1]:origin,other=i?prev:extra;
      if(direct(prev,route[i])&&(policy.peakAt(late)||!direct(other,route[i]))&&!(i===0&&direct(origin,extra)))return false;
      t=policy.step(t,prev,route[i]).endAt;late=policy.step(late,other,route[i]).endAt
    }
    return true;
  }
  function planWithReturns(groups,origin,state,policy) {
    const held=new Set(state.deferred),now=[],later=[];
    // Pickup stops are placed by insertPickups in arrange, not ranked here.
    for(const g of groups)if(!g.done&&g.pos&&!g.pickupOnly){
      (held.has(g.booth)?later:now).push(g);
    }
    const first=beatClosure(walkPlan(now,origin,policy,later.length>0),origin,policy);
    if(!later.length)return first;
    // Only promote one stop on the upcoming leg. The next actual check-in
    // will re-evaluate both the route and all remaining deferred booths.
    if(first.length && origin.pos && state.visitTrail?.length>=3){
      const ready=readyToReturn(groups,state.visitTrail,held);
      const options=later.filter(g=>ready.has(g.booth)&&g!==origin&&onLeg(origin,g,first[0])&&
        preservesBridge(first,origin,g,policy));
      if(options.length){
        const pick=root.SmartRank.plan(options,origin)[0];
        pick.onWay=true;
        first.unshift(pick);
        later.splice(later.indexOf(pick),1);
      }
    }
    const from=first.length?first[first.length-1]:origin;
    if(!first.length&&later.length>1&&held.has(origin.booth)){
      const here=later.find(g=>g.booth===origin.booth);
      if(here)return walkPlan(later.filter(g=>g!==here),from,policy,true).concat(here);
    }
    let minute=policy?.time?.mins||0,previous=origin;
    if(policy?.step)for(const row of first){minute=policy.step(minute,previous,row).endAt;previous=row}
    return first.concat(beatClosure(walkPlan(later,from,policy,false,minute),from,policy,minute));
  }
  function customRows(state,groups,entry,policy) {
    for(const g of groups)if(g.onWay)delete g.onWay;
    if(!state.manualOrder){state.autoRank=true;state.rankBackup=null}
    let hand=manual(state.items,state.manualOrder);
    const origin=current(state,groups)||entry;
    if(state.autoRank && origin){
      const plan=planWithReturns(groups,origin,state,policy);
      const rank=new Map(plan.map((g,i)=>[g.booth,i]));
      hand=byBooth(hand).sort(([a],[b])=>(rank.get(a.booth)??plan.length)-(rank.get(b.booth)??plan.length)).flat();
    }else hand=byBooth(hand).flat();
    state.manualOrder=hand.map(a=>a.uid);
    return hand;
  }
  root.WishOrder=Object.freeze({order,move,arrange,manual,byBooth,moveBooth,customRows,current});
})(typeof window==='undefined'?globalThis:window);

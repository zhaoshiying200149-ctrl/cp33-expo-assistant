'use strict';
(()=>{
 const list=$('list');
 let drag=null, suppressUntil=0, frame=0;
 const clamp=(a,v,b)=>Math.max(a,Math.min(b,v));
 const editable='input,textarea,select,[contenteditable="true"]';
 // WebKit may show the selection menu before the first pointermove. Protect
 // only the reorder surface; titles outside this list and fields stay usable.
 function preventCallout(e){
   if(e.target.closest('.manual .treeEntry,.manual .hallToggle')&&!e.target.closest(editable))
     e.preventDefault()
 }
 for(const name of ['contextmenu','selectstart','dragstart'])list.addEventListener(name,preventCallout,true);
 function begin(d){
   // Snapshot geometry once. Auto-scroll changes only the content offset.
   d.slots=Array.from(list.querySelectorAll('.hallRows:not([hidden]) .entry:not(.visited)'),el=>{
     const r=el.getBoundingClientRect();
     return {el,uid:el.dataset.id,top:r.top,bottom:r.top+r.height,inset:Math.min(18,r.height*.3)}
   });
   d.from=d.slots.findIndex(r=>r.el===d.row);
   if(d.from<0){stop(false);return}
   d.to=d.from;
   d.startScroll=list.scrollTop;
   const rect=d.row.getBoundingClientRect();
   d.bounds=list.getBoundingClientRect();
   const ghost=d.row.cloneNode(true);
   ghost.classList.add('drag-ghost');ghost.setAttribute('aria-hidden','true');ghost.inert=true;
   // Keep a long booth from covering every possible drop location.
   const cap=Math.min(96,Math.max(54,(d.bounds.bottom-d.bounds.top)*.44));
   const h=d.row.dataset.rank?36:Math.min(rect.height,cap);
   const top=d.row.dataset.rank||rect.height>cap?d.sy-h/2:rect.top;
   previewRank(d,ghost,d.from);
   Object.assign(ghost.style,{left:rect.left+'px',width:rect.width+'px',top:top+'px',height:h+'px'});
   document.body.append(ghost);d.ghost=ghost;
   d.row.classList.add('vacant');
   document.body.classList.add('reordering');
   paint(d);
   frame=requestAnimationFrame(tick);
 }
 function previewRank(d,ghost,next){
   const from=d.row.dataset.rank;
   if(!from)return;
   // Folded and filtered booths still count towards the destination rank.
   const to=d.slots[next].el.dataset.rank;
   ghost.setAttribute('data-move',from===to?'第 '+from+' 位':'第 '+from+' 位 → 第 '+to+' 位')
 }
 function target(d){
   const y=d.y+list.scrollTop-d.startScroll;
   const rows=d.slots,from=d.from;
   // Crossing the leading portion of a neighbour is sufficient, even when
   // that booth has many works. Hall labels are never treated as drop slots.
   const down=y>=rows[from].bottom;
   let lo=down?from+1:0,hi=down?rows.length:from;
   while(lo<hi){
     const mid=(lo+hi)>>1,row=rows[mid];
     if(down?y>=row.top+row.inset:y>row.bottom-row.inset)lo=mid+1;
     else hi=mid
   }
   return down?lo-1:lo
 }
 function paint(d){
   const next=target(d);
   if(d.painted!==d.y){
     d.ghost.style.transform='translate3d(0,'+(d.y-d.sy)+'px,0)';
     d.painted=d.y
   }
   if(next===d.to)return;
   previewRank(d,d.ghost,next);
   d.slots[d.to].el.classList.remove('dropBefore','dropAfter');
   d.to=next;
   if(next!==d.from)d.slots[next].el.classList.add(next>d.from?'dropAfter':'dropBefore')
 }
 function tick(time){
   const d=drag;if(!d||!d.ghost)return;
   if(!d.row.isConnected||S.mode!=='custom'){stop(false);return}
   const top=Math.max(0,d.bounds.top),bottom=Math.min(innerHeight,d.bounds.bottom);
   const elapsed=d.lastTime==null?1000/60:clamp(0,time-d.lastTime,34);
   d.lastTime=time;
   // Ramp in gently near the edge. Use elapsed time so a 120 Hz device
   // scrolls at the same pace as a 60 Hz device, including subpixel steps.
   if(bottom>top){
     const edge=Math.min(54,(bottom-top)/3);
     const depth=clamp(-1,(Math.min(d.y-top-edge,0)+Math.max(d.y-bottom+edge,0))/edge,1);
     if(depth&&((d.y-d.sy)*depth>0||Math.abs(depth)===1)){
       d.rest+=depth*Math.abs(depth)*.98*elapsed;
       const delta=Math.trunc(d.rest);
       if(delta){list.scrollTop+=delta;d.rest-=delta}
     }else d.rest=0
   }
   paint(d);
   frame=requestAnimationFrame(tick)
 }
 function stop(commit){
   const d=drag;if(!d)return;
   drag=null;cancelAnimationFrame(frame);
   if(!d.legacy&&d.handle.hasPointerCapture?.(d.pid))d.handle.releasePointerCapture(d.pid);
   if(!d.ghost)return;
   suppressUntil=performance.now()+400;
   d.ghost.remove();d.row.classList.remove('vacant');
   d.slots[d.to].el.classList.remove('dropBefore','dropAfter');
   document.body.classList.remove('reordering');
   if(commit&&d.from!==d.to&&d.row.isConnected&&d.slots[d.to].el.isConnected){
     shiftItem(d.id,d.slots[d.to].uid,d.to>d.from);
   }
 }
 function arm(handle,pid,y,legacy=false){
   suppressUntil=0;
   drag={pid,handle,id:handle.dataset.v,row:handle.closest('.entry'),sy:y,y,rest:0,legacy};
 }
 function move(e){
   const d=drag;
   d.y=e.clientY;
   if(!d.ghost&&Math.abs(d.sy-d.y)>=3)begin(d);
 }
 function drop(e){
   if(!drag)return;
   const r=list.getBoundingClientRect();
   drag.y=e.clientY;
   if(drag.ghost)paint(drag);
   stop(e.clientX>=r.left-45&&e.clientX<=r.right+45)
 }
 document.addEventListener('pointerdown',e=>{
   suppressUntil=0;
   if(drag&&drag.pid!==e.pointerId)stop(false)
 },true);
 list.addEventListener('pointerdown',e=>{
   const handle=e.target.closest('.grip');
   if(!handle||drag||e.button!==0||!e.isPrimary||S.mode!=='custom')return;
   arm(handle,e.pointerId,e.clientY);
   try{handle.setPointerCapture(e.pointerId)}catch{stop(false)}
 });
 list.addEventListener('pointermove',e=>{
   if(!drag||e.pointerId!==drag.pid)return;
   move(e);
   if(drag?.ghost&&e.cancelable)e.preventDefault()
 });
 list.addEventListener('pointerup',e=>{if(drag&&e.pointerId===drag.pid)drop(e)});
 for(const action of ['lostpointercapture','pointercancel'])list.addEventListener(action,e=>{
   if(drag?.pid===e.pointerId)stop(false)
 });
 if(!window.PointerEvent&&'ontouchstart' in window){
   // Legacy WebViews have no pointer capture. A touch remains bound to
   // its initial target; only take over the gesture on the handle.
   list.addEventListener('touchstart',e=>{
     const handle=e.target.closest('.grip');
     if(e.touches.length!==1){stop(false);return}
     if(!handle||drag||S.mode!=='custom')return;
     e.preventDefault();
     arm(handle,e.touches[0].identifier,e.touches[0].clientY,true)
   },{passive:false});
   list.addEventListener('touchmove',e=>{
     if(!drag?.legacy)return;
     if(e.touches.length!==1||e.touches[0].identifier!==drag.pid){stop(false);return}
     e.preventDefault();move(e.touches[0])
   },{passive:false});
   list.addEventListener('touchend',e=>{
     if(!drag?.legacy)return;
     const d=drag,last=e.changedTouches[0];
     if(last.identifier!==d.pid){stop(false);return}
     drop(last);
     if(!d.ghost&&d.handle.isConnected)d.handle.click()
   });
   list.addEventListener('touchcancel',()=>stop(false))
 }
 // A release may land on the newly rebuilt row, including its visit button.
 // Suppress just that synthetic click; a fresh contact clears the guard.
 document.addEventListener('click',e=>{
   if(suppressUntil>performance.now()&&e.detail){
     e.preventDefault();e.stopImmediatePropagation();suppressUntil=0
   }
 },true);
 window.addEventListener('blur',()=>stop(false));
 window.addEventListener('resize',()=>stop(false));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop(false)});
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&drag){stop(false);return}
   const handle=e.target.closest('.grip');
   if(!handle||drag||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   e.preventDefault();
   const handles=[...list.querySelectorAll('.hallRows:not([hidden]) .grip')],i=handles.indexOf(handle);
   const next=e.key==='Home'?0:e.key==='End'?handles.length-1:i+(e.key==='ArrowUp'?-1:1);
   if(handles[next]&&next!==i)shiftItem(handle.dataset.v,handles[next].dataset.v,next>i,true)
 })
})();

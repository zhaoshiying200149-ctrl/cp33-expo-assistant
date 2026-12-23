'use strict';
(()=>{
 const list=$('list');
 let drag=null, suppressUntil=0, frame=0;
 const clamp=(a,v,b)=>Math.max(a,Math.min(b,v));
 function begin(d){
   const rect=d.row.getBoundingClientRect();
   const rows=[...list.querySelectorAll('.hallRows:not([hidden]) .entry:not(.visited)')];
   d.slots=rows.map(el=>{
     const r=el.getBoundingClientRect();
     return {el,uid:el.dataset.id,center:r.top+r.height/2};
   });
   d.from=d.slots.findIndex(r=>r.el===d.row);
   if(d.from<0)return;
   d.to=d.from;
   d.startScroll=list.scrollTop;
   const ghost=d.row.cloneNode(true);
   ghost.classList.add('drag-ghost');ghost.setAttribute('aria-hidden','true');ghost.inert=true;
   Object.assign(ghost.style,{left:rect.left+'px',width:rect.width+'px',top:rect.top+'px'});
   document.body.append(ghost);d.ghost=ghost;
   d.row.classList.add('vacant');
   document.body.classList.add('reordering');
   frame=requestAnimationFrame(tick);
 }
 function update(d){
   d.ghost.style.transform='translateY('+(d.y-d.sy)+'px)';
   const y=d.y+list.scrollTop-d.startScroll;
   let next=d.from;
   while(next>0&&y<=d.slots[next-1].center+5)next--;
   while(next<d.slots.length-1&&y>=d.slots[next+1].center-5)next++;
   if(next===d.to)return;
   // Show the insertion boundary without moving rows across hall headings.
   d.slots[d.to].el.classList.remove('dropBefore','dropAfter');
   d.to=next;
   if(next!==d.from)d.slots[next].el.classList.add(next>d.from?'dropAfter':'dropBefore')
 }
 function tick(){
   const d=drag;if(!d||!d.ghost)return;
   if(!d.row.isConnected){stop(false);return}
   const r=list.getBoundingClientRect();
   const top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
   if(bottom>top){
     const edge=Math.min(47,(bottom-top)/3);
     const speed=clamp(-18,Math.round((Math.min(d.y-top-edge,0)+Math.max(d.y-bottom+edge,0))*.35),18);
     if(speed){
       const before=list.scrollTop;
       list.scrollTop+=speed;
       if(list.scrollTop!==before)update(d)
     }
   }
   frame=requestAnimationFrame(tick)
 }
 function stop(commit){
   const d=drag;if(!d)return;
   drag=null;cancelAnimationFrame(frame);
   if(d.handle.hasPointerCapture(d.pid))d.handle.releasePointerCapture(d.pid);
   if(!d.ghost)return;
   suppressUntil=performance.now()+360;
   d.ghost.remove();d.row.classList.remove('vacant');
   d.slots[d.to].el.classList.remove('dropBefore','dropAfter');
   document.body.classList.remove('reordering');
   if(commit&&d.from!==d.to&&d.row.isConnected){
     shiftItem(d.id,d.slots[d.to].uid,d.to>d.from);
   }
 }
 list.addEventListener('pointerdown',e=>{
   const handle=e.target.closest('.grip');
   if(!handle||drag||e.button!==0||!e.isPrimary||S.mode!=='custom')return;
   suppressUntil=0;
   drag={pid:e.pointerId,handle,id:handle.dataset.v,row:handle.closest('.entry'),sy:e.clientY,y:e.clientY};
   handle.setPointerCapture(e.pointerId)
 });
 list.addEventListener('pointermove',e=>{
   if(!drag||e.pointerId!==drag.pid)return;
   drag.y=e.clientY;
   if(!drag.ghost&&Math.abs(drag.sy-drag.y)>=4)begin(drag);
   if(drag.ghost){e.preventDefault();update(drag)}
 });
 list.addEventListener('pointerup',e=>{
   if(!drag||e.pointerId!==drag.pid)return;
   const r=list.getBoundingClientRect();drag.y=e.clientY;
   if(drag.ghost)update(drag);
   stop(e.clientX>=r.left-45&&e.clientX<=r.right+45)
 });
 for(const action of ['lostpointercapture','pointercancel'])list.addEventListener(action,e=>{
   if(drag?.pid===e.pointerId)stop(false)
 });
 document.addEventListener('click',e=>{
   if(suppressUntil>performance.now()&&e.detail&&e.target.closest('.grip')){
     e.preventDefault();e.stopImmediatePropagation();suppressUntil=0
   }
 },true);
 window.addEventListener('blur',()=>stop(false));
 window.addEventListener('resize',()=>stop(false));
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

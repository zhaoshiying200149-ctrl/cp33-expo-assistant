'use strict';
const Appearance=(()=>{
  // Keep the original img nodes so the mobile dock, keyboard focus, button
  // labels and the smallest responsive sizes are identical in both styles.
  const originals=new WeakMap(),urls=new Map();
  const icons={
    train:['#008971',
      '<rect x="11" y="6" width="26" height="31" rx="7"/><path d="M18 37l-5 6m17-6 5 6M11 25h26M19 11h10"/>'+
      '<g stroke="currentColor"><path d="M12 16h24M24 16v9M17 31h1m12 0h1"/></g>'],
    ticket:['#1968de',
      '<path d="M5 12a3 3 0 0 1 3-3h32a3 3 0 0 1 3 3v7c-7 0-7 10 0 10v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-7c7 0 7-10 0-10Z"/>'+
      '<path d="M31 10v4m0 8v4m0 8v4"/><path stroke="currentColor" d="m14 24 4 4 7-8"/>'],
    book:['#dc395f',
      '<path d="M9 36V12a6 6 0 0 1 6-6h23v36H15a6 6 0 0 1 0-12h23M17 36h21"/>'+
      '<path stroke="currentColor" fill="currentColor" stroke-width="1" d="M24 26c-9-6-11-10-7-13 2-1 5-1 7 2 2-3 5-3 7-2 4 3 2 7-7 13Z"/>'],
    upload:['#7750cf',
      '<rect x="6" y="14" width="29" height="28" rx="4"/><path d="m7 35 9-10 8 9 5-6 6 7"/><circle cx="14" cy="20" r="1"/>'+
      '<path stroke="currentColor" d="M36 23V5m-7 7 7-7 7 7" transform="translate(1 -1)"/>'],
    save:['#c06c06',
      '<path d="M7 27v10a4 4 0 0 0 4 4h26a4 4 0 0 0 4-4V27"/>'+
      '<path stroke="currentColor" d="M24 6v24M14 20l10 10 10-10"/>'],
    flag:['#1166e5',
      '<path d="M11 43V7m-5 36h11"/>'+
      '<path stroke="currentColor" fill="currentColor" d="M16 9c8-7 14 7 24 0v17c-10 7-16-7-24 0Z"/>'],
    map:['#1269ee',
      '<path d="m5 12 13-6 12 6 13-6v30l-13 6-12-6-13 6ZM18 6v30m12-24v30"/>'+
      '<path stroke="currentColor" stroke-width="3.7" d="m10 26 5-3 8 3 12-8"/><circle cx="37" cy="17" r="3" stroke="currentColor" fill="currentColor"/>'],
    wish:['#df3563',
      '<path d="M24 42 9 28C-4 15 11-2 24 12 37-2 52 15 39 28Z"/>'+
      '<path stroke="currentColor" d="M16 21h16M16 28h10"/>'],
    route:['#008777',
      '<path d="M15 37h19a6.5 6.5 0 0 0 0-13H14a6.5 6.5 0 0 1 0-13h9"/><circle cx="10" cy="37" r="5" stroke="currentColor"/>'+
      '<path stroke="currentColor" d="M42 12c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0Z"/><circle cx="35" cy="12" r="1" stroke="currentColor"/>'],
    tools:['#7750cf',
      '<rect x="6" y="6" width="14" height="14" rx="4"/><rect x="6" y="28" width="14" height="14" rx="4"/>'+
      '<rect x="28" y="28" width="14" height="14" rx="4"/><rect x="28" y="6" width="14" height="14" rx="4" stroke="currentColor" transform="rotate(15 35 13)"/>'],
    mark:['#1269ee',
      '<path d="m12 26-7 3v14l12-5 14 5 12-5V24l-6 3"/>'+
      '<path stroke="currentColor" fill="currentColor" d="M36 16c0 7-12 17-12 17S12 23 12 16a12 12 0 1 1 24 0Z"/><circle cx="24" cy="16" r="5" fill="white" stroke="none"/>']
  };
  function simple(name){
    if(urls.has(name))return urls.get(name);
    const [color,art]=icons[name];
    const tile=['train','ticket','book','upload','save'].includes(name);
    const ns=document.querySelector('svg').namespaceURI;
    const body='<svg xmlns="'+ns+'" viewBox="0 0 48 48" color="'+color+'">'+
      (tile?'<rect x="2" y="2" width="44" height="44" rx="14" fill="currentColor" opacity=".1"/>':'')+
      '<g stroke="#193653" fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"'+
      (tile?' transform="translate(6 6) scale(.75)"':'')+'>'+art+'</g></svg>';
    const url=URL.createObjectURL(new Blob([body],{type:'image/svg+xml'}));
    urls.set(name,url);
    return url
  }
  const style=()=>S.iconStyle==='bunny'?'bunny':'simple';
  function apply(){
    const selected=style();
    document.documentElement.dataset.iconStyle=selected;
    for(const img of document.querySelectorAll('header .brand img,img[data-skin]')){
      if(!originals.has(img))originals.set(img,img.getAttribute('src'));
      const original=originals.get(img);
      const name=original?.match(/(?:^|\/)([a-z]+)\.svg(?:\?.*)?$/)?.[1];
      if(!name||!Object.hasOwn(icons,name))continue;
      const src=selected==='simple'?simple(name):original;
      if(img.getAttribute('src')!==src)img.setAttribute('src',src)
    }
  }
  function menu(){
    const selected=style();
    const option=(kind,title)=>{
      const sample=['map','wish','route'].map(name=>{
        const src=kind==='simple'?simple(name):'bunny/'+name+'.svg';
        return '<img src="'+src+'" alt="" draggable="false">'
      }).join('');
      return '<button type="button" data-look="'+kind+'" aria-pressed="'+(kind===selected)+'">'+
        '<span class="lookSample" aria-hidden="true">'+sample+'</span>'+
        '<span class="lookChoice"><i aria-hidden="true"></i>'+title+'</span></button>'
    };
    modal('图标风格','<div id="iconChoices" role="group" aria-label="图标风格">'+
      option('simple','简洁版')+option('bunny','兔子版')+'</div>'+
      '<p class="lookTip">点选后立即切换，并保存在当前档案中。</p>');
    for(const btn of document.querySelectorAll('#iconChoices button'))btn.onclick=()=>{
      S.iconStyle=btn.dataset.look;apply();save();draw();close()
    }
  }
  return Object.freeze({apply,menu})
})();

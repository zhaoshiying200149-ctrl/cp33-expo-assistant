'use strict';
// Looking up another ticket or exit is read-only. Only the explicit switch
// action can hand an entrance back to the indoor route planner.
const Transport=(()=>{
  const posters=[
    ['入场路线','guide/entry.jpg'],['地铁与票种','guide/metro.jpg'],['打车与停车','guide/parking.jpg'],
    ['离场路线','guide/exit.jpg'],['离场交通','guide/leaving.jpg'],['摊主入口与停车场','guide/vendor.jpg'],['摊主入场通知','guide/vendor-notice.jpg']
  ];
  const modes=[['metro','地铁 2 号线','TrainFront'],['shuttle','接驳车','BusFront'],['taxi','网约车','CarFront']];
  const exits={
    west:['西','4、5 号馆之间','约 15:00 关闭'],
    sw:['西南','5、6 号馆之间','约 15:00 启用'],
    north:['北','3 号馆与北登录厅之间','约 15:00 启用'],
    east:['东','1、8 号馆之间','约 15:00 启用']
  };
  const viaBridge='经天桥步行至';
  const services={
    metro:[['west',viaBridge+'地铁 2 号线。'],['sw',viaBridge+'地铁 2 号线。']],
    shuttle:[['west',viaBridge+'国展 P2 停车场。'],['sw',viaBridge+'国展 P2 停车场。'],['north','步行至北广场停车场。']],
    taxi:[['north','经北广场停车场，步行至国展 P15 地面停车场。'],['east','过天桥步行约 800 米到虹桥枢纽商圈，推荐定位丽宝广场。也可在虹桥天街新天地休息、用餐。']]
  };
  const original=(i,title)=>'<button class="tg-original" type="button" data-poster="'+i+'">'+ic('Image')+title+'</button>';
  const selector=(group,val,txt,selected)=>'<button type="button" data-'+group+'="'+val+'" aria-pressed="'+selected+'">'+txt+'</button>';
  function arrive(id){
    const v=Journey.visitors[id],active=S.gate===String(id);
    const canSwitch=(!M||M.known)&&!start?.booth&&entrances.some(g=>g.id===String(id));
    const use=canSwitch&&!active?'<button type="button" data-use="'+id+'">设为入场口'+ic('ArrowRight')+'</button>':
      (active?'<span>'+ic('Check')+'已选入口</span>':'');
    const vendor=id===5||id===6,vendorCoser=id===6;
    const station=v.station||'2 号线 · 国家会展中心站 5 / 6 号口';
    return '<div class="tg-line"><strong>'+v.line+' · '+v.gate+'</strong>'+use+'</div>'+
      '<div class="tg-station">'+ic(vendorCoser?'CarFront':'TrainFront')+station+'</div><p>'+v.walk+'</p>'+
      '<div class="tg-car"><div>'+ic('CarFront')+(vendor?'网约车参考':'网约车下车点')+'<b>'+v.drop+'</b></div>'+
      '<div>'+ic('SquareParking')+'自驾停车<b>'+v.lot+'</b></div><small>'+v.address+'</small></div>'+
      '<details class="tg-more"><summary>火车站、机场怎么换乘？'+ic('ChevronDown')+'</summary>'+
        (vendor?'<p><b>上海虹桥站</b>　从虹桥火车站乘 17 号线至国家会展中心站，走 15 号口。也可乘 2 号线，走 5、6 号口。</p>':'<p><b>上海虹桥站</b>　从虹桥火车站乘 2 号线直达。</p>')+
        '<p><b>上海火车站</b>　乘 1 号线至人民广场，或乘 3、4 号线至中山公园，换乘 2 号线。</p>'+
        '<p><b>上海南站</b>　乘 15 号线至娄山关路，换乘 2 号线。</p>'+
        '<p><b>浦东国际机场</b>　从浦东 1 号 2 号航站楼乘 2 号线直达。</p>'+
        '<p>乘 2 号线往蟠祥路·国家会计学院方向，到国家会展中心站下车。该站已非终点站。</p>'+original(1,'地铁换乘原图')+'</details>'+
      '<p class="tg-note">'+(vendorCoser?'摊主COSER与游客COSER通道不同，请以现场分流和工作人员指引为准。':vendor?'停车收费标准：6元/小时（48元封顶，不可过夜）；车辆通行及停车以现场指引为准。':'车位有限，电子围栏可能限制下车点，以现场为准。')+'</p>'+
      '<div class="tg-links">'+original(vendor?5:0,'入场路线')+original(vendor?6:1,vendor?'摊主通知':'地铁换乘')+original(2,'停车原图')+'</div>'
  }
  function depart(key){
    const schedule=key==='shuttle'?'<div class="tg-hours"><strong>接驳车服务时间</strong><div>国展 P2 停车场<b>15:00–19:00</b></div><div>北广场停车场<b>16:00–19:00</b></div></div>':'';
    const list=services[key].map(([code,tip])=>{
      const [name,location,when]=exits[code];
      return '<li class="tg-exit" data-exit="'+code+'"><div><b>'+name+'出口</b><span>'+when+'</span></div><strong>'+location+'</strong><p>'+tip+'</p></li>'
    }).join('');
    return schedule+'<ol class="tg-exits">'+list+'</ol>'+
      '<p class="tg-note">'+(key==='taxi'?'其他位置可能受电子围栏限制。':'')+'出口可能因人流提前调整，请以现场广播和工作人员指引为准。</p>'+
      '<div class="tg-links">'+original(3,'离场路线原图')+original(4,'离场交通原图')+'</div>'
  }
  function showPoster(first){
    const viewer=document.createElement('dialog');
    viewer.id='tgViewer';viewer.setAttribute('aria-label','CP33 交通原图');
    viewer.innerHTML='<div class="tg-gallery"><button type="button" data-back aria-label="返回指南">'+ic('ChevronLeft')+'返回</button><strong></strong><button type="button" data-zoom></button></div>'+
      '<div class="tg-scroll"><img alt=""></div><div class="tg-gallery"><button type="button" data-step="-1">'+ic('ChevronLeft')+'上一张</button><span></span><button type="button" data-step="1">下一张'+ic('ChevronRight')+'</button></div>';
    document.body.append(viewer);
    const find=s=>viewer.querySelector(s),img=find('img'),frame=find('.tg-scroll');
    let n=first;
    function scale(zoomed){
      viewer.classList.toggle('zoomed',zoomed);
      find('[data-zoom]').innerHTML=ic(zoomed?'ZoomOut':'ZoomIn')+(zoomed?'适宽':'放大');
      frame.scrollLeft=zoomed?(frame.scrollWidth-frame.clientWidth)/2:0
    }
    function draw(){
      const [title,url]=posters[n];
      find('strong').textContent=img.alt=title;
      find('span').textContent=(n+1)+' / '+posters.length;
      img.src=url;scale(false);frame.scrollTop=0
    }
    const end=()=>{if(viewer.open)viewer.close();forgetSheet('poster');viewer.remove()};
    viewer.oncancel=e=>{e.preventDefault();end()};
    find('[data-back]').onclick=end;
    find('[data-zoom]').onclick=img.onclick=()=>scale(!viewer.classList.contains('zoomed'));
    for(const btn of viewer.querySelectorAll('[data-step]'))btn.onclick=()=>{
      n=(n+Number(btn.dataset.step)+posters.length)%posters.length;draw()
    };
    viewer.showModal();rememberSheet('poster',end);draw()
  }
  function open(mode){
    if(!$('gatePanel').hidden)toggleGate(false);
    let outgoing=mode==='exit'||(!mode&&groups.length>0&&visited.length===groups.length);
    let id=Journey.visitors[S.ticket]?Number(S.ticket):0,key='metro';
    modal('进出场指南','<div id="tg"><div class="tg-tabs" role="group" aria-label="行程方向"></div>'+
      '<div class="tg-picks" role="group"></div><div class="tg-body"><div class="tg-map"></div>'+
      '<div class="tg-content" aria-live="polite"></div></div></div>');
    const root=$('tg'),find=s=>root.querySelector(s);
    $('inner').querySelector('.dhead .close').insertAdjacentHTML('beforebegin',original(outgoing?3:0,'查原图'));
    const header=$('inner').querySelector('.dhead .tg-original');
    header.onclick=()=>showPoster(outgoing?3:id===5?5:0);
    function update(focus){
      const kind=outgoing?key:Journey.visitors[id].key;
      root.dataset.kind=kind;
    header.dataset.poster=outgoing?'3':id>=5?'5':'0';
      find('.tg-tabs').innerHTML=selector('phase','entry',ic('Ticket')+'入场路线',!outgoing)+selector('phase','exit',ic('DoorOpen')+'离场交通',outgoing);
      const picks=find('.tg-picks');
      picks.setAttribute('aria-label',outgoing?'离场方式':'票种与入场口');
      picks.innerHTML=outgoing?modes.map(([k,label,icon])=>selector('ride',k,ic(icon)+label,k===key)).join(''):
        [0,2,1,5,6].map(i=>selector('visitor',i,'<span>'+(i===1?'VIP<br>含 COSER':Journey.groups[i].join('<br>'))+'</span>',i===id)).join('');
      find('.tg-map').innerHTML=TransportMap.render(kind);
      find('.tg-content').innerHTML=outgoing?depart(key):arrive(id);
      $('dlg').scrollTop=0;
      if(focus)find(focus+' [aria-pressed=true]').focus({preventScroll:true})
    }
    root.onclick=e=>{
      const btn=e.target.closest('button');if(!btn)return;
      const d=btn.dataset;
      if(d.poster!=null)return showPoster(Number(d.poster));
      if(d.use!=null){
        if(start?.booth||M&&!M.known||!entrances.some(g=>g.id===d.use))return;
        close();setGate(d.use);if(!isRouteView())toast('已将入场口设为'+Journey.tickets[d.use]);return
      }
      if(d.phase){outgoing=d.phase==='exit';update('.tg-tabs');return}
      if(d.ride)key=d.ride;
      if(d.visitor!=null)id=Number(d.visitor);
      update('.tg-picks')
    };
    update()
  }
  return {open}
})();

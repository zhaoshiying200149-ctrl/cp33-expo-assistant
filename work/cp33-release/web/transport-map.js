'use strict';
// Separate schematic for the walking routes outside the halls. Coordinates
// are in this diagram's viewBox, independent of the indoor booth positions.
const TransportMap=(()=>{
  const blue='#196ad2',green='#388314',orange='#d76a00',red='#cc4057',slate='#465d73';
  const descriptions={
    vendorCoser:'摊主COSER建议打车至14号门，遵循现场指引，由东登录厅入场；摊主与游客COSER分队。',
    vendor:'摊主从 2 号线 5、6 号口或 17 号线 15 号口前往北广场，经 2、3 号馆之间的北登录厅 NH 入场。',
    regular:'常服普票从2号线5、6号口出站，沿蓝线经南广场到7.1馆安检。',
    coser:'普票 COSER 从2号线5、6号口出站，沿蓝线经南广场，在分流点改走橙线到东登录厅。',
    vip:'2号线5、6号口出站，沿绿线经北广场到2号馆和1号馆之间。',
    metro:'4、5号馆之间或5、6号馆之间离场，经天桥到地铁2号线。',
    shuttle:'4、5号馆之间或5、6号馆之间经天桥去国展P2，3号馆与北登录厅之间去北广场停车场。',
    taxi:'3号馆与北登录厅之间经北广场去国展P15，或1、8号馆之间过天桥去虹桥枢纽商圈。'
  };
  function render(key){
    if(!Object.prototype.hasOwnProperty.call(descriptions,key))return '';
    const regular=key==='regular',vip=key==='vip',coser=key==='coser',taxi=key==='taxi',shuttle=key==='shuttle';
    const entering=regular||vip||coser;
    let svg=`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${descriptions[key]}" viewBox="0 0 360 264" style="display:block;width:100%;height:auto" font-family="PingFang SC,Microsoft YaHei,sans-serif" text-anchor="middle" font-weight="700" stroke-linejoin="round" stroke-linecap="round">
      <rect width="360" height="264" rx="16" fill="#f2f6f9"/>
      <path d="M70 132H290 M180 34V230 M107 59L253 205 M107 205L253 59" stroke="#fff" stroke-width="14"/>
      <path d="M68 94L141 21H219L292 94V170L219 243H141L68 170Z" stroke="#fff" fill="none" stroke-width="12"/>
      <circle cx="180" cy="132" r="37" fill="none" stroke="#fff" stroke-width="15"/>
      <circle cx="180" cy="132" r="29" fill="#e1edea" stroke="#cadddb"/>
      <circle cx="180" cy="132" r="20" fill="#f9fcfc" stroke="#cee0e0"/>
      <path d="M320 27L325 11L330 27L325 24Z" fill="${slate}"/>
      <text x="325" y="42" fill="${slate}" font-size="13">北</text>`;
    function text(x,y,label,color=slate,size=14){
      svg+=`<text x="${x}" y="${y+size*.35}" fill="${color}" font-size="${size}">${label}</text>`;
    }
    function tag(x,y,label,w,color){
      svg+=`<rect x="${x-w/2}" y="${y-12}" width="${w}" height="24" rx="8" fill="${color}" stroke="white" stroke-width="2"/>`;
      text(x,y,label,'white');
    }
    function arrow(x,y,angle,c){
      svg+=`<path transform="translate(${x} ${y}) rotate(${angle})" d="M-6 -6L5 0L-6 6L-4 0Z" fill="${c}" stroke="${c}" stroke-width="1.5"/>`;
    }
    function line(d,c){
      svg+=`<path d="${d}" fill="none" stroke="white" stroke-width="9"/><path d="${d}" fill="none" stroke="${c}" stroke-width="5"/>`;
    }
    function dot(x,y,c){
      svg+=`<circle cx="${x}" cy="${y}" r="7" fill="white" stroke="white" stroke-width="3"/><circle cx="${x}" cy="${y}" r="5" fill="white" stroke="${c}" stroke-width="3.5"/>`;
    }
    // Mirrored pairs follow the four wings of the exhibition centre.
    for(const [sx,sy,a,b] of [[1,1,3,4],[-1,1,2,1],[1,-1,6,5],[-1,-1,7,8]]){
      const top=a===7?'#cedae6':a===6?'#f4dcea':'#f7eccc',bottom=b===5?'#f4dcea':'#f7eccc';
      svg+=`<g transform="translate(180 132) scale(${sx} ${sy})" stroke="white" stroke-width="2">
        <path d="M-67 -70L-40 -97Q-38 -99 -35 -96L-10 -71V-22L-15 -18Z" fill="${top}"/>
        <path d="M-70 -67L-97 -40Q-99 -38 -96 -35L-71 -10H-22L-18 -15Z" fill="${bottom}"/>
      </g>`;
      const inset=a===7&&regular?6:0;
      text(180-37*sx-inset,132-60*sy-inset,a===7?'7.1':a,slate,17);
      text(180-60*sx,132-37*sy,b,slate,17);
    }
    if(key==='vendorCoser'){
      const purple='#9b4aae';
      line('M305 132H243',purple);arrow(243,132,180,purple);dot(305,132,purple);
      tag(309,84,'14号门',72,purple);tag(283,117,'东登录厅',78,purple);
      text(309,154,'摊主COSER',purple,13);
      text(309,177,'入口',purple,13);
    }else if(key==='vendor'){
      const teal='#087669';
      line('M68 132V94L141 21H180V91',teal)
      line('M76 21H141',teal)
      dot(68,132,teal);dot(76,21,teal)
      arrow(93,69,-45,teal);arrow(109,21,0,teal);arrow(180,91,90,teal)
      tag(36,111,'2号线',54,'#257640');text(36,134,'5/6口')
      tag(36,21,'17号线',64,'#995043');text(36,44,'15口')
      text(217,21,'北广场',teal,13)
      tag(180,48,'常服摊主',78,teal)
      text(180,127,'北登录厅',teal,12);text(180,143,'NH',teal,12);
    }else if(entering){
      tag(36,111,'2号线',54,'#257640');
      text(36,134,'5/6口');
      if(vip){
        line('M68 132V94L141 21H219L252 54L228 78',green);
        arrow(93,69,-45,green);arrow(184,21,0,green);arrow(228,78,135,green);
        text(180,40,'北广场',green);
        tag(289,66,'VIP 入口',74,green);
      }else{
        line('M68 132V170L141 243L178 206L188 206L225 243L238 230'+(regular?'L211 203':''),blue);
        arrow(97,199,45,blue);arrow(162,222,-45,blue);
        text(180,250,'南广场',blue);
        if(regular){
          arrow(211,203,-135,blue);
          tag(294,210,'7.1馆入口',86,blue);
          text(294,234,'常服普票',blue,13);
        }else{
          line('M238 230L298 170L273 145V132H243',orange);
          arrow(274,194,-45,orange);arrow(243,132,180,orange);dot(238,230,orange);
          tag(281,235,'分流点',62,orange);tag(310,117,'东登录厅',78,orange);
          text(310,93,'普票 COSER',orange,13);
        }
      }
      dot(68,132,vip?green:blue);
    }else{
      if(!taxi){
        line('M126 132H52',blue);arrow(52,132,180,blue);dot(126,132,blue);
        line('M126 186L103 209L85 191H52V151',red);arrow(52,151,-90,red);dot(126,186,red);
        tag(47,110,shuttle?'国展 P2':'2号线',76,'#28547b');
        text(77,154,'天桥');text(72,218,'西南',red);text(143,132,'西',blue);
      }
      if(shuttle||taxi){
        line('M174 69L133 28',red);arrow(133,28,-135,red);dot(174,69,red);
        tag(73,22,taxi?'国展 P15':'北广场停车场',106,red);
        text(180,91,'北厅');
        if(taxi)text(110,47,'北广场');
      }
      if(taxi){
        line('M234 132H305',red);arrow(305,132,0,red);dot(234,132,red);
        tag(301,109,'虹桥枢纽商圈',106,red);
        text(306,151,'天桥');text(217,132,'东',red);
      }
    }
    return svg+'</svg>';
  }
  return {render};
})();

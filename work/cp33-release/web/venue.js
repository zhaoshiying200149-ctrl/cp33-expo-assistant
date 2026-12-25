'use strict';
const Atlas=(()=>{
  const halls=[
  // 名称、中心、旋转角、尺寸、填色、文字色、分区示意
  ['肆',209,267,36,325,163,'#a3dece','#236855',['Z–W','M–J','V–N','I–A']],
  ['叁',387,151,36,325,163,'#aad5f7','#265984',['M–I','H–A','Z–V','U–N']],
  ['贰',733,151,-36,325,163,'#c6b8f7','#593b96',['M–R','S–X','A–F','G–L']],
  ['壹',911,267,-36,325,163,'#ffbbad','#9e483c',['创','L–Q','A–C','D–I']],
  ['捌',875,577,36,345,180,'#ffd88b','#855210',[]],
  ['CPB',207,557,-36,319,153,'#b8ccdf','#395978',[]],
  ['CPA',366,660,-36,308,144,'#b8ccdf','#395978',[]],
  ['柒',723,687,36,280,140,'#f4c6da','#93466a',[]],
  ['NH',560,132,0,108,82,'#c3d9ec','#335771',[]]
  ];
  const ids=['4.1H','3H','2.1H','1.1H','8.1H','5.1H','6.1H','7.1H','NH'];
  const captions=['肆馆','叁馆','贰馆','壹馆','捌馆','CPB','CPA','柒馆','北厅'];
  const hallsById=['壹','贰','叁','肆','CPB','CPA','柒','捌','NH'];
  halls[1][2]=174;halls[2][2]=174;
  const gates=[
    ['常服普票入口',890,710,857,1098],['VIP 入口',953,107,1010,222],['普票 COSER 入口',1025,423,969,658]
  ];
  gates[5]=['摊主入口 · 北登录厅 NH',560,132,602,332];
  gates[6]=['摊主COSER入口 · 东登录厅',1025,395,955,604];
  const hallName=b=>{const prefix=b.match(/^(?:CPA|CPB|NH|[壹贰叁肆伍陆柒捌])/)?.[0]||'';return prefix==='伍'?'CPB':prefix==='陆'?'CPA':prefix};
  function hallLabel(j){
    const h=halls[j],offset=j===8?0:([0,1,5,6].includes(j)?1:-1)*(h[4]/2-27);
    // Keep the sign edges above the north bend of the walking route.
    if(j===1)return {x:510,y:240};
    if(j===2)return {x:610,y:240};
    if(j===3)return {x:734,y:349};
    return xy(h,offset,0)
  }
  function xy(h,a,b) {let r=h[3]*Math.PI/180;return {x:h[1]+a*Math.cos(r)-b*Math.sin(r),y:h[2]+a*Math.sin(r)+b*Math.cos(r)}}
  function locate(booth,known){
    let name=hallName(booth),i=halls.findIndex(h=>h[0]===name);
    if(i<0)return null;
    let h=halls[i],lettr=booth.slice(name.length).match(/^(创|[A-Z])/)?.[0];
    let k=lettr?h[8].findIndex(s=>s==='创'?lettr==='创':lettr>=s.split('–').sort()[0]&&lettr<=s.split('–').sort()[1]):-1;
    let res={hall:name,level:k<0?'馆级':'片区',zone:k<0?'':h[8][k]};
    if(!known){
      const p=k<0?xy(h,0,0):xy(h,k%2?77:-77,k>=2?38:-38);
      return {...res,x:p.x/1120,y:p.y/840};
    }
    const spots=[[[251,409],[239,336],[328,451],[315,410],[175,392]],[[388,287],[360,225],[448,292],[321,265],[398,346]],
      [[793,308],[750,308],[838,219],[802,353],[886,268]],[[930,412],[895,466],[962,339],[947,449],[1007,383]],
      [[910,826]],[[268,857]],[[393,961]]];
    if(!spots[i])return null;
    let [x,y]=spots[i][k+1];return {...res,x:x/1179,y:y/1166}
  }
  function pic(print=false,plan=null){
    let s=`<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="840" viewBox="0 0 1120 840" font-family="Microsoft YaHei, PingFang SC, sans-serif" text-anchor="middle">
    <defs><pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.15" fill="#ced8de"/></pattern><pattern id="blocks" width="25" height="17" patternUnits="userSpaceOnUse"><rect x="2" y="2" width="21.5" height="13" rx="1.7" fill="white" opacity=".48"/></pattern></defs>
    <rect width="1120" height="840" fill="#eff3f6"/><rect width="1120" height="840" fill="url(#dots)"/>
    <g fill="none" stroke-linecap="round"><rect x="14" y="14" width="1092" height="812" rx="50" fill="#e2edea" stroke="#d4dfe6" stroke-width="26"/><rect x="14" y="14" width="1092" height="812" rx="50" stroke="white" stroke-width="18"/>
    <path d="M48 420H1075M560 27V814M118 753 560 423 1032 91M104 95 560 423 1022 757" stroke="#fff" stroke-width="31"/>
    <circle cx="560" cy="423" r="159" stroke="#fff" stroke-width="34"/>
    <circle cx="560" cy="423" r="159" stroke="#c4d4da" stroke-width="2" stroke-dasharray="7 9"/>
    <path d="M45 426H321M560 53V106M556 634V789M784 425H1067" stroke="#cedee2" stroke-width="4" stroke-dasharray="6 9"/>
    </g>
    <g fill="#54707d" font-size="21" font-weight="700" letter-spacing="3" stroke="#fff" stroke-width="6" paint-order="stroke">
    <text x="560" y="21">崧泽大道</text><text x="560" y="833">盈港东路</text><text transform="translate(21 297) rotate(-90)">诸光路</text><text transform="translate(1098 292) rotate(90)">涞港路</text></g>
    <g font-size="22" font-weight="bold" fill="#4d6879" stroke="white" stroke-width="5" paint-order="stroke">
    <text x="560" y="72">北广场</text><text x="560" y="715">南广场</text>
\x20\x20\x20\x20
    </g>`;
    function tree(x,y,r=9){s+=`<g transform="translate(${x} ${y})"><circle cy="4" r="${r}" fill="#b5d5c9"/><circle r="${r}" fill="#c4e4d7" stroke="#a4cebc" stroke-width="1.4"/><path d="M-4 -1q1-4 5-4" stroke="#eefbf0" stroke-width="2.3" fill="none" stroke-linecap="round"/></g>`}
    [[78,161],[104,150],[128,148],[523,227],[595,226],[484,623],[495,639],[49,469],[64,478],[932,760],[954,748],[974,754],[734,52],[790,43],[1056,528],[1071,541],[183,724],[197,738],[213,746],[110,689],[521,788],[563,786],[590,783],[990,169],[1010,162]].forEach(p=>tree(...p));
    s+=`<circle cx="560" cy="423" r="116" fill="#dbe7ea" stroke="white" stroke-width="8"/><circle cx="560" cy="423" r="100" fill="#f8fcfd" stroke="#cadbe2" stroke-width="2"/>`;
    for(let j=0;j<8;j++)s+=`<path transform="rotate(${45*j} 560 423)" d="M535 338Q560 331 585 338L579 353Q560 348 541 353Z" fill="#b1dfc9"/>`
    s+=`<text x="560" y="432" font-size="23" fill="#5b7586" letter-spacing="2" font-weight="bold">中央广场</text>`;
    for(let [j,h] of halls.entries()){
      let [name,x,y,angle,w,l,c,f,z]=h, a=w/2,b=l/2;
      s+=`<g transform="translate(${x} ${y}) rotate(${angle})"><rect x="${-a}" y="${8-b}" width="${w}" height="${l}" rx="13" fill="#bed1dc" stroke="#bfcedc" stroke-width="6"/>
      <rect x="${-a}" y="${-b}" width="${w}" height="${l}" rx="13" fill="${c}" stroke="#ffffff" stroke-width="7"/>
      <rect x="${7-a}" y="${7-b}" width="${w-14}" height="${l-14}" rx="8" fill="none" stroke="${f}" stroke-width="1.8" opacity=".24"/>`;
      if(name==='柒'){
        // 7.1 is the regular-ticket security/holding area, not a booth grid.
        s+=`<g transform="translate(23 0)" fill="${f}" font-weight="bold">
          <text y="-8" font-size="20">常服普票</text>
          <text y="21" font-size="19">安检缓冲区</text>
        </g>`;
      }else if(name!=='NH')for(let k=0;k<4;k++){
        let left=k%2?9:16-a,top=k>1?9:15-b,ww=a-25,hh=b-24;
        for(let q=0;q<5;q++){
          let qx=left+q*(ww+6)/5;
          s+=`<rect x="${qx}" y="${top}" width="${(ww+6)/5-6}" height="${hh}" rx="3" fill="white" fill-opacity=".54" stroke="${f}" stroke-opacity=".24" stroke-width="1"/>
          <path d="M${qx} ${top+hh/3}h${(ww+6)/5-6}M${qx} ${top+hh*2/3}h${(ww+6)/5-6}" stroke="${c}" stroke-width="1.8"/>`;
        }
        if(z.length)s+=`<text x="${left+ww/2}" y="${top+hh/2+8}" font-size="21" fill="${f}" font-weight="700" stroke="white" stroke-width="4" paint-order="stroke">${z[k]}</text>`;
      }
      const pos=hallLabel(j),north=name==='NH';
      const kind=name==='CPA'||name==='CPB'?'企业':north||name==='柒'?'':'同人';
      s+=`</g><g transform="translate(${pos.x} ${pos.y})" font-weight="bold" fill="${f}">
        <rect x="-44" y="-30" width="88" height="60" rx="11" fill="white" stroke="${c}" stroke-width="3"/>
        <text y="-3" font-size="${north?19:23}">${north?'北登录厅':captions[j]}</text>
        <text y="20" font-size="${kind?17:20}">${ids[j]}${kind?' '+kind:''}</text>
      </g>`
    }
    s+=`<g font-size="21" font-weight="bold" fill="#4d6879" stroke="white" stroke-width="5" paint-order="stroke"><text x="220" y="431">西登录厅</text><text x="915" y="401">东登录厅</text><text x="915" y="456" font-size="18" fill="#a34806">普票 COSER</text></g>`;
    return s+'</svg>'
  }
  return {halls,gates,pic,hallName,locate,ids,captions,hallLabel,hallsById}
})();

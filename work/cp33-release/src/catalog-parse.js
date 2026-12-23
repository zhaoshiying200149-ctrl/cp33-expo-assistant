/* CPP exhibit cards and participation tables. Only explicit event fields count. */
;(function(root){
  'use strict';
  const event='COMICUP 33';
  const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
  const meta=s=>clean(s).normalize('NFKC').toUpperCase();
  const types='其他作品集|其他印刷品|其他周边|周边制品|亚克力|图文志|海报集|纸胶带|同人志|漫画|小说|图集|音乐|游戏|GAME|卡片|COS|其他|手办|徽章|色纸|无料|周边|画集|绘本|插画集|挂件|贴纸|明信片|立牌|吧唧|杂货|摄影集';
  const header=new RegExp('^('+types+')(?:\\s*[·•｜|：:]\\s*(.*))?$','i');
  const fields=/^(?:上传[者人]|(?:主催|作者)(?:名)?|(?:总|CPP|展品)?热度|社团(?:名称|名)?|参展(?:活动|信息|状态)?|活动(?:名称|日期)|摊位(?:名|号)|展品详情|REPO|读者|展品\s*\d+|关注|收藏|登录|注册|发布时间|简介|标签|原作|价格|状态|[#＃])/i;
  const missing=/^(?:[-—–·/]+|未公布|待公布|暂未公布|暂未分配|未定|待定|暂无|无|未知|待分配|待确认)$/;
  const retired=/退摊|撤摊|退展|撤展|已退出|已取消|取消参展|参展取消|停止参展/;
  const state=/^(?:直参|委参|委托(?:参展)?|直接参展|寄售|场贩|参展中|已参展|参展|已结束|已通过)$/;
  function booth(value){
    const s=meta(value).replace(/^(?:摊位号|展位号|摊位)\s*:?\s*/,'').replace(/^[【\[(]|[】\])]$/g,'');
    if(!s||missing.test(s)||/^(?:CP|DAY|UID|ID|DID)\s*\d+$/i.test(s))return '';
    const code=s.replace(/\s+/g,'').replace(/[‐–—]/g,'-');
    const range=code.match(/^([^-~至]+\d)[-~至]([壹贰叁肆伍陆柒捌玖]?(?:[A-Z]{1,3}|[甲乙丙丁戊己庚辛壬癸]|创摊?|企业?)?)(\d{1,5})号?$/);
    if(range){
      // A run of booths is one exhibit. Keep the printed endpoints intact.
      const left=booth(range[1]),prefix=left.replace(/\d+$/,'');
      if(!left||!prefix.endsWith(range[2])||Number(left.slice(prefix.length))>Number(range[3]))return '';
      return left+'-'+range[2]+range[3];
    }
    const m=code.match(/^([壹贰叁肆伍陆柒捌玖一二三四五六七八九1-9](?:\.1H?|号?馆)?[-·]?)?([A-Z]{1,3}|[甲乙丙丁戊己庚辛壬癸]|创摊?|企业?)([-·]?\d{1,5}[A-Z]?)号?$/);
    if(!m||(!m[1]&&m[2]==='D'&&/^0?[12]$/.test(m[3])))return '';
    const halls='壹贰叁肆伍陆柒捌玖';
    const hall=m[1]?halls[(halls+'一二三四五六七八九123456789').indexOf(m[1][0])%9]:'';
    return (hall+m[2]+m[3]).replace(/^伍CPB/,'CPB').replace(/^陆CPA/,'CPA');
  }
  function heat(value){
    const m=meta(value).match(/^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*([万萬WK千])?$/);
    if(!m||(!m[3]&&m[2]))return null;
    const n=Number(m[1].replace(/,/g,'')+(m[2]||''))*(m[3]?(/[万萬W]/.test(m[3])?10000:1000):1);
    return Number.isSafeInteger(n)?n:null;
  }
  function days(s){
    const m=meta(s).match(/^2026[-./年]12[-./月](26|27)日?(?:\s*(?:~|至|–|—|-)\s*(?:2026[-./年])?(?:12[-./月])?27日?)?$/);
    if(!m)return [];
    return m[1]==='26'&&/27/.test(m[0])?['2026-12-26','2026-12-27']:['2026-12-'+m[1]];
  }
  const isEvent=s=>/^COMICUP\s*33$/.test(meta(s));
  function tables(lines){
    const rows=[];
    let present=false;
    const columns=/^(参展状态)?活动名称活动日期摊位名(?:称)?摊位号$/;
    for(let i=0;i<lines.length;i++){
      if(!/^(?:参展状态|活动名称)/.test(lines[i]))continue;
      let title='',match,j=i;
      while(j<lines.length&&j<i+5&&!match){
        title+=lines[j++].replace(/\s/g,'');
        match=title.match(columns);
      }
      if(!match)continue;
      present=true;
      // A date, name and number belong only to the adjacent activity row.
      // Never look for the first plausible number elsewhere on this page.
      for(let k=j;k<lines.length;k++){
        if(/^(?:作者|展品详情|展品\s*\d+|社团|简介|活动名称|参展信息|读者|评论|相关推荐|REPO|#)/i.test(lines[k]))break;
        if(!isEvent(lines[k])||(match[1]&&!state.test(lines[k-1]))||retired.test(lines[k-1]))continue;
        const dates=days(lines[k+1]);
        if(!dates.length)continue;
        const a=lines[k+2]||'',b=lines[k+3]||'';
        const badge=lines[k+4]||'';
        if(retired.test(a)||retired.test(b)||(retired.test(badge)&&!/^COMICUP/i.test(lines[k+5]||'')))continue;
        const hasName=a&&!state.test(a)&&!fields.test(a)&&!missing.test(a)&&!isEvent(a);
        const code=booth(b);
        const name=hasName&&(!booth(a)||code)?a:'';
        for(const day of dates)rows.push({day,booth:code,boothName:name});
      }
      i=j-1;
    }
    return {present,rows};
  }
  function eventRows(value){
    const rows=[];
    // Search results may place several exhibitions in one field. A code
    // can only follow its own COMICUP 33 token, never another exhibition.
    const separated=meta(value)
      .replace(/([】\]])\s*(?=COMICUP)/g,'$1,')
      .replace(/(COMICUP\s*(?:\d+|CITYTOUR\s+[A-Z]+))\s+(?=COMICUP)/g,'$1,');
    for(const token of separated.split(/[,、;|/]+/)){
      const m=token.trim().match(/^COMICUP\s*33(?=$|\s|【|\[|\()(.*)$/);
      if(!m)continue;
      const tail=m[1].trim();
      const bracket=tail.match(/^[【\[(]([^】\])]+)[】\])]$/);
      const rest=bracket?bracket[1].trim():tail;
      const code=booth(rest);
      if(!rest||code||missing.test(rest)){
        rows.push({booth:code,boothName:'',day:''});
      }else if(days(rest).length){
        for(const day of days(rest))rows.push({day,booth:'',boothName:''});
      }
    }
    return rows;
  }
  function card(lines,type,title){
    const {rows,present}=tables(lines),values=[];
    let circle='',author='',uploader='',popularity=null;
    for(let i=0;i<lines.length;i++){
      const line=lines[i],next=lines[i+1]||'';
      const field=line.match(/^(参展(?:活动)?|上传[者人]|作者(?:名)?|社团(?:名(?:称)?)?|(?:总|CPP|展品)?热度)(?:\s*[:：]\s*|\s+|$)(.*)$/i);
      if(!field){
        const bare=line.match(/^[\[［]\s*(.+?)\s*[\]］]$/);
        if(!present&&bare&&values.length&&!booth(bare[1]))break;
        if(bare&&!circle&&!booth(bare[1])&&i<3)circle=bare[1];
        continue;
      }
      const key=field[1],v=field[2]||(!fields.test(next)?next:'');
      if(!present&&key.startsWith('上传')&&uploader)break;
      if(key.startsWith('参展')){
        let j=i+(field[2]?1:2);
        const removed=s=>!/^COMICUP/i.test(s)&&retired.test(s);
        if(!removed(lines[j]))values.push(v);
        while(j<lines.length&&/^COMICUP\s*\d/i.test(meta(lines[j]))){
          if(!removed(lines[j+1]))values.push(lines[j]);
          j++;
        }
      }else if(key.endsWith('热度')){
        const h=heat(v);
        if(h!==null&&(key==='总热度'||popularity===null))popularity=h;
      }else if(key.startsWith('社团'))circle||=v;
      else if(key.startsWith('上传'))uploader||=v;
      else if(key.startsWith('作者')){
        const name=/^(?:个人创作|多人合创|共同创作|合作创作)$/.test(v)?lines[i+(field[2]?1:2)]:v;
        if(name&&!fields.test(name))author||=name;
      }
    }
    if(!present)rows.push(...values.flatMap(eventRows));
    return rows.map(r=>({title:title.slice(0,240),booth:r.booth,circle:circle.slice(0,150),boothName:r.boothName.slice(0,150),
      heat:popularity,author:(author||uploader).slice(0,150),event,day:r.day,type}));
  }
  function parse(text){
    const lines=String(text??'').slice(0,1000000)
      .replace(/[\u0000\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufffc]/g,'')
      .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g,'\n')
      .split('\n').flatMap(s=>s.trim()?s.trim().split('\t').map(x=>clean(x)||'—'):[]);
    const found=new Map();
    for(let i=0;i<lines.length&&found.size<2000;){
      const h=lines[i++].match(header);
      if(!h)continue;
      const title=clean(h[2]||lines[i]);
      if(!title||fields.test(title)||header.test(title))continue;
      if(!h[2])i++;
      const start=i;
      while(i<lines.length&&!header.test(lines[i]))i++;
      for(const row of card(lines.slice(start,i),h[1],title)){
        const id=JSON.stringify([row.title,row.circle,row.author,row.boothName,row.day,row.booth,row.type]);
        if(!found.has(id)||row.heat!==null)found.set(id,row);
      }
    }
    return [...found.values()];
  }
  root.CPDirectoryParse=Object.freeze({parse});
})(globalThis);

'use strict';
// More layouts produced by copying the CPP detail screen and spreadsheet on a phone.
// Leave ordinary text, wrapped rows and quoted CSV to the shared CPP reader.
const WishPaste=(()=>{
  const clean=s=>s.replace(/\s+/g,' ').trim();
  const norm=s=>s.normalize('NFKC').replace(/\s/g,'').toUpperCase();
  function setBooth(item,value){
    const code=CPPReader.booth(value);
    if(code){item.booth=code;return true}
    const codes=CPPReader.booths(value);
    if(codes.length){
      item.booth=codes[0];
      if(codes.length>1)item.joint=codes;
      return true;
    }
    // A cropped second number is not a valid independent route stop.
    const pair=norm(value).match(/^([壹贰叁肆伍陆柒捌][A-Z甲乙丙丁戊己庚辛壬癸创游]\d{2,3}|CP[ABS]\d{2,3})[、,\/+&]?(?=[壹贰叁肆伍陆柒捌]|CP[ABS])/);
    if(!pair||!CPPReader.booth(pair[1]))return false;
    item.booth=CPPReader.booth(pair[1]);item.published=value.slice(0,64);
    return true;
  }
  function notices(items){
    const multiple=items.filter(a=>a.published&&a.published!==a.booth);
    return !multiple.length?'':'<p class="cppNotice">有 '+multiple.length+' 条可能包含多个摊号，当前只取首个完整摊号，请核对。'+
      multiple.slice(0,4).map(a=>esc(a.published)+' → '+esc(a.booth)).join('、')+'</p>';
  }
  function dayOf(s){
    const m=s.match(/\b(20\d\d)[./年-](\d\d?)[./月-](\d\d?)日?(?!\d)/);
    if(!m)return '';
    const d=new Date(Date.UTC(+m[1],m[2]-1,+m[3]));
    return d.getUTCMonth()===m[2]-1&&d.getUTCDate()===+m[3]?d.toISOString().slice(0,10):'';
  }
  const head=/^(?:摊位号|展位号|摊号)\s+(?:展品名称|作品名称|作品名|展品名)\s+类型\s+(?:总热度|热度)\s+筹备状态\s+原作\s+(?:社团名称|社团名|摊位名(?:称)?)$/;
  const shortHead=/^(?:摊位号|展位号|摊号)\s+(?:(?:总热度|热度)\s+(?:社团名称|摊位名(?:称)?)|(?:社团名称|摊位名(?:称)?)\s+(?:总热度|热度))$/;
  const flatHead=new RegExp('(?:'+head.source.slice(1,-1)+'|'+shortHead.source.slice(1,-1)+')(?=\\s)');
  const titleType='其他作品集|亚克力|图文志|海报集|纸胶带|漫画|小说|图集|音乐|GAME|卡片|COS|其他|手办|徽章|色纸';
  const states='余量发放|线上预约|仅供现场|策划中|已告罄|准备再刷|已售罄|已完售|准备中|筹备中';
  const landmarks=new RegExp('('+titleType+')\\s*([\\d０-９][\\d０-９,.，万千kKwW]*|[-—])\\s*('+states+')','i');
  function splitLead(s){
    // Spaces can appear inside the hall/row prefix. Stop at the first complete booth.
    const tokens=/\S+/g;
    while(tokens.exec(s)&&tokens.lastIndex<=70){
      const left=s.slice(0,tokens.lastIndex);
      if(setBooth({},left))return [left,s.slice(tokens.lastIndex).trim()];
      if(/^\d+$/.test(left))break;
    }
    return null;
  }
  // Restore keyboard-flattened rows only after an exact CPP header and a
  // complete hall-prefixed code. A digit in an exhibit title is not a split.
  function unflatten(text){
    const h=flatHead.exec(text);
    if(!h)return [text];
    const body=text.slice(h.index+h[0].length).trim();
    // Match a whole alias so "5.1馆 CPB 15" is only one boundary. Narrow
    // full-width characters solely for matching, preserving titles and names.
    const probe=body.replace(/[Ａ-Ｚａ-ｚ０-９．]/g,c=>c.normalize('NFKC'));
    const start=/(?:^|\s)(?:[壹贰叁肆伍陆柒捌1-8](?:[A-Z甲乙丙丁戊己庚辛壬癸游]|创摊?)|创摊?|原创摊|原创游戏|企(?:业)?(?:馆|区)?(?:\s*(?:CP\s*)?[ABS])?|CP\s*[ABS]|[56]\.1馆(?:\s*CP\s*[ABS])?|CPG(?=01(?!\d)))\s*\d{1,5}(?=\s|[【《\[壹贰叁肆伍陆柒捌]|CP[ABS])/gi;
    const rows=[];
    let begin=0,match;
    while((match=start.exec(probe))){
      if(!match.index)continue;
      rows.push(body.slice(begin,match.index));
      begin=match.index+1;
    }
    rows.push(body.slice(begin));
    return [text.slice(0,h.index),h[0],...rows];
  }
  // Some keyboards emit one spreadsheet cell per line. Keep exact column
  // boundaries even for multi-word society names and empty heat cells.
  function vertical(lines){
    const i=lines.findIndex(s=>/^(?:摊位号|展位号|摊号)$/.test(s.trim()));
    if(i<0)return lines;
    for(const width of [3,7]){
      const header=lines.slice(i,i+width).join(' ').trim();
      if(!(width===3?shortHead:head).test(header))continue;
      const body=lines.slice(i+width);
      while(body.length&&!body[body.length-1].trim()&&body.length%width)body.pop();
      if(!body.length||body.length%width)return lines;
      const rows=lines.slice(0,i).concat(header);
      for(let j=0;j<body.length;j+=width){
        if(!setBooth({},body[j]))return lines;
        rows.push(body.slice(j,j+width).join('\t'));
      }
      return rows;
    }
    return lines;
  }
  // A copied line can begin with e.g. 肆己 13 or 企业馆 CPB 15.
  // Keep tab delimiters and never append a number to a complete booth.
  function compact(text){
    if(!text.includes(' '))return text;
    return text.split('\n').map(line=>{
      if(!/^[ \u3000]*[1-8一二三四五六七八壹贰叁肆伍陆柒捌企创原游ＣC]/i.test(line))return line;
      const start=line.match(/^ *([^ \t]+)/);
      if(!start||CPPReader.booth(start[1])||/^(?:CP|COMICUP)$/i.test(start[1]))return line;
      const pair=splitLead(line.slice(0,Math.min(80,line.includes('\t')?line.indexOf('\t'):line.length)));
      if(!pair||!pair[0].includes(' '))return line;
      const code=CPPReader.booth(pair[0]);
      return code?code+line.slice(pair[0].length):line;
    }).join('\n');
  }
  function fullRow(line,data){
    const parts=line.split('\t');
    if(parts.length===7)return parts;
    if(parts.length>1)return null;
    const at=landmarks.exec(line);
    if(!at)return null;
    const left=line.slice(0,at.index).trim(),right=line.slice(at.index+at[0].length).trim();
    const joined=left.match(/^(\S+?)([【《\[].+)$/);
    const first=splitLead(left)||(joined&&joined.slice(1));
    if(!first)return null;
    // Do not guess a boundary where the final two spreadsheet fields run together.
    const tail=right.match(/^(\S+)\s+(.+)$/);
    if(!tail&&right)data.joinedFields=true;
    return [first[0],first[1],at[1],at[2],at[3],tail?tail[1]:'',tail?tail[2]:''];
  }
  function table(lines){
    const start=lines.findIndex(line=>head.test(line.trim())||shortHead.test(line.trim()));
    if(start<0)return null;
    const full=head.test(lines[start].trim()),heatFirst=/热度\s+/.test(lines[start]);
    const intro=lines.slice(0,start).join(' '),event=intro.match(/\b(?:COMICUP|CP)\s*(\d+)\b/i);
    // Repeated headers or event groups need the shared parser to select
    // only CP33 and the dates with items, even if a different event is first.
    if(lines.slice(start+1).some(line=>/^(?:COMICUP|CP)\s*\d+\b|^(?:摊位号|展位号|摊号)\s/i.test(line.trim())))return null;
    if(event&&event[1]!=='33')return {items:[],otherOnly:true};
    const day=dayOf(intro),count=intro.match(/共\s*([\d,]+)\s*件展品/);
    const data={table:true,items:[],issues:[],skipped:0,event:event?'COMICUP 33':'',days:day?[day]:[],expected:count?Number(count[1].replace(/,/g,'')):0};
    const byName=new Map();
    for(let i=start+1;i<lines.length;i++){
      const line=lines[i];
      if(!line.trim())continue;
      if(/^(?:相关推荐|猜你喜欢|热门推荐|推荐展品|其他活动|已有的展品|广告)$|^(?:合计|总计|小计|共)\s*\d+/.test(line.trim()))break;
      if(/^"|\t"/.test(line)||/^(?:COMICUP|CP)\s*\d+\b|^(?:摊位号|展位号|摊号)\s/i.test(line.trim()))return null;
      let cells;
      if(full){
        cells=fullRow(line,data);
        if(!cells)return null;
      }else{
        let values=line.split('\t');
        if(values.length!==3){
          const pair=splitLead(line.trim());
          if(!pair)return null;
          values=heatFirst?pair[1].match(/^(\S+)\s+(.+)$/):pair[1].match(/^(.+?)\s+(\S+)$/);
          if(!values)return null;
          values[0]=pair[0];
        }
        cells=[values[0],'','',values[heatFirst?1:2],'','',values[heatFirst?2:1]];
      }
      const [raw,title,type,heat,status,original,circle]=cells.map(clean);
      const item={};
      if(!setBooth(item,raw)){
        data.skipped++;if(data.issues.length<12)data.issues.push('第 '+(i+1)+' 行，摊位号未识别');
        continue;
      }
      item.title=title.slice(0,240)||item.booth;
      item.heat=CPPReader.amount(heat.replace(/\+$/,''),true);
      item.circle=circle.slice(0,150);item.type=type.slice(0,60);item.original=original.slice(0,120);item.status=status.slice(0,60);
      if(day)item.day=day;
      // A phone preview sometimes clips two works to an identical title.
      // Distinguish different types but still merge the exact same pasted row.
      const id=JSON.stringify([item.booth,norm(item.title),norm(item.circle)]);
      if(!byName.has(id))byName.set(id,[]);
      byName.get(id).push(item);
      data.items.push(item);
    }
    for(const works of byName.values()){
      if(works.length>1&&new Set(works.map(a=>a.type)).size>1){
        for(const a of works)if(a.type)a.title+=' · '+a.type;
      }
    }
    return data.items.length?data:null;
  }
  const keys={
    booth:'摊位号码|摊位编号|摊位号|展位号|摊号|摊位|展位',
    circle:'摊位名称|摊位名|社团名称|社团名|社团|摊名',
    heat:'总热度|CPP热度|展品热度|热度',
    title:'展品名称|展品名|作品名称|作品名|制品名|书名|标题',
    original:'原作名称|原作',type:'展品类型|类型',price:'价格|单价',status:'筹备状态'
  };
  const byLabel=new Map();
  for(const k of Object.keys(keys))for(const v of keys[k].split('|'))byLabel.set(v,k);
  const labels=Array.from(byLabel.keys()).sort((a,b)=>b.length-a.length).join('|');
  const split=new RegExp('(?:^|[\\s,，;；|｜])('+labels+')(?=[:：\\s]|$|[0-9０-９])\\s*[:：]?\\s*','gi');
  const titleLine=new RegExp('^('+titleType+')\\s*[·•・]\\s*(.+)$','i');
  function cards(text,lines){
    if(!/(?:摊位名|摊名|总热度|展品热度|参展信息|社团名称|热度)/.test(text)||
      /(?:COMICUP|CP)\s*\d+\s*[【\[]/i.test(text))return null;
    if(!/(?:摊位号|摊号|展位号|摊位编号|摊位[:：]|展位[:：]|摊位名(?:称)?[：:]|总热度)/.test(text))return null;
    // Never interpret a table header, a blank field or the next card as its value.
    if(lines.some(line=>{
      const names=line.trim().split(/[\s|｜,，;；]+/);
      return names.some((s,i)=>byLabel.get(s)==='booth'&&(byLabel.has(names[i-1])||byLabel.has(names[i+1])));
    }))return null;
    // Phone OCR may flatten the two columns and glue the caption to a value.
    // Restore boundaries only at labelled detail fields and event landmarks.
    const detail=/总热度|参展信息|摊位名/.test(text);
    if(detail){
      text=text.replace(/(\S)((?:摊位号|摊位名(?:称)?|社团名称|总热度)\s*[:：]|总热度(?=[\d０-９]))/g,'$1 $2')
        .replace(/[ \t](COMICUP\s*\d+\b|20\d\d[-./年]\d\d?[-./月]\d\d?日?(?=\s|$))/gi,'\n$1')
        .replace(/[ \t]((?:图集|图文志|漫画|小说)\s*[·•・]|原作[：:])/g,'\n$1')
        .replace(/[ \t](?:推荐\s+心愿单|展品详情\s+图文试阅)/g,'\n');
      lines=text.split('\n');
    }
    const data={items:[],skipped:0,issues:[],days:[]};
    let row={},held='',event='',sawBooth=false;
    function finish(){
      if(row.booth&&event!=='other'){
        if(row.day&&!data.days.includes(row.day)&&data.days.length<5)data.days.push(row.day);
        if(!row.title)row.title=row.booth;
        data.items.push(row);
      }else if(row.at){
        data.skipped++;if(data.issues.length<12)data.issues.push('第 '+row.at+' 行，'+(event==='other'?'其他展会':'请核对摊位号'));
      }
      row={};held='';
    }
    function assign(k,v,i){
      v=clean(v);
      if(!v){held=k;return}
      if(row.at&&(k==='booth'||k==='title'&&row.title||k==='heat'&&row.heat!=null||k==='circle'&&row.circle))finish();
      if(k==='booth'){
        sawBooth=true;row.at=i+1;
        if(!setBooth(row,v)){
          const lead=splitLead(v);
          if(lead&&lead[1]&&!/^[\d\-\/、+]/.test(lead[1])){setBooth(row,lead[0]);if(!row.title)row.title=lead[1].slice(0,240)}
        }
      }else if(k==='heat'||k==='price'){
        const m=v.match(/^[¥￥]?[\d０-９][\d０-９,.，万萬千元kKwW]*(?:\+)?(?=\s|$)/);
        row[k]=m?CPPReader.amount(m[0].replace(/\+$/,''),k==='heat'):null;
      }else row[k]=v.slice(0,k==='title'?240:k==='circle'?150:120);
    }
    for(let i=0;i<lines.length;i++){
      let line=lines[i].trim();
      if(!line)continue;
      if(/^(?:相关推荐|猜你喜欢|热门推荐|推荐展品|其他活动|已有的展品|广告)$/.test(line))break;
      const e=line.match(/^(?:COMICUP|CP)\s*(\d+)(?=\s|$)/i);
      if(e){
        if(row.at&&(event||e[1]!=='33'))finish();
        event=e[1]==='33'?'COMICUP 33':'other';
        if(event!=='other')data.event=event;
        line=line.slice(e[0].length).trim();
      }
      const d=dayOf(line);
      if(d&&(e||/^20\d\d[./年-]/.test(line)))row.day=d;
      const title=line.match(titleLine);
      if(title){
        assign('title',title[2],i);row.type=title[1];continue;
      }
      const hits=[];
      let m;
      split.lastIndex=0;
      while((m=split.exec(line)))hits.push({start:m.index,end:split.lastIndex,key:byLabel.get(m[1].toUpperCase())});
      if(!hits.length&&held){const key=held;held='';assign(key,line,i);continue}
      const prefix=hits.length?line.slice(0,hits[0].start):line;
      if(prefix&&!e&&!d&&!held&&detail){
        const lead=splitLead(prefix);
        if(lead){
          assign('booth',lead[0],i);
          if(lead[1])assign('title',lead[1],i);
        }
      }else if(!hits.length&&!e&&splitLead(line))return null;
      held='';
      for(let j=0;j<hits.length;j++){
        const h=hits[j];
        assign(h.key,line.slice(h.end,j+1<hits.length?hits[j+1].start:line.length),i);
      }
    }
    finish();
    if(!sawBooth)return null;
    if(!data.items.length&&event==='other')data.otherOnly=true;
    for(const a of data.items)delete a.at;
    return data;
  }
  function read(text){
    // Keep the shared parser's original spacing and group metadata on
    // regular flattened exports. Supplement it for clipped fields and
    // several different works with the same displayed title.
    const lines=text.includes('\n')?vertical(text.split('\n')):unflatten(text);
    const data=table(lines)||cards(text,lines);
    if(data&&data.table&&!text.includes('\n')&&data.items.length&&
       !data.items.some(a=>a.published)&&head.test((lines[1]||'').trim())){
      const standard=CPPReader.fromTable(text);
      if(standard&&standard.items.length===data.items.length&&
        data.items.every((a,i)=>['booth','title','heat','circle','type','original','status'].every(
          k=>clean(String(a[k]??''))===clean(String(standard.items[i][k]??'')))))return standard;
    }
    if(!data||!data.items.some(item=>item.joint))return data;
    const items=[],jointGroups=[];
    // Preserve the standard CPP choice between every booth or one selected
    // booth per work, including cards and spreadsheets copied on a phone.
    for(const item of data.items){
      const codes=item.joint;
      if(!codes){items.push(item);continue}
      delete item.joint;
      const indices=[];
      for(const booth of codes){
        indices.push(items.length);
        items.push({...item,booth,title:item.booth===item.title?booth:item.title});
      }
      jointGroups.push(indices);
    }
    return {...data,items,jointGroups,exhibits:data.items.length};
  }
  return {read,notices,compact};
})();
// Keyboard histories sometimes flatten cell tabs and newlines into spaces.
// Only split a bare list of valid codes or a fully labelled short table.
function miniWishRows(source){
  source=WishPaste.compact(source);
  const trimmed=source.trim();
  if(!trimmed||trimmed.length>100000)return source;
  const short=trimmed.match(/^(?:摊位号|展位号|摊号)\s+(?:作品名|作品名称|展品名称|展品名)\s+(?:CPP\s*)?热度\s+([\s\S]+)$/i);
  if(short&&!trimmed.includes('\t')){
    const cells=short[1].trim().split(/\s+/),records=[];
    let start=0;
    for(let i=0;i<=cells.length;i++){
      if(i<cells.length&&!(i>=start+3&&CPPReader.booth(cells[i])&&CPPReader.amount(cells[i-1],true)!==null))continue;
      if(i-start<3||!CPPReader.booth(cells[start])||CPPReader.amount(cells[i-1],true)===null)return source;
      records.push([cells[start],cells.slice(start+1,i-1).join(' '),cells[i-1]].join('\t'));
      start=i
    }
    if(records.length)return '摊位号\t作品名\t热度\n'+records.join('\n')
  }
  if(!/[\r\n\t]/.test(trimmed)){
    const codes=trimmed.split(/[\s,，、;；|｜]+/).filter(Boolean);
    if(codes.length>1&&codes.every(token=>token.length<22&&CPPReader.booth(token)))return codes.join('\n');
  }
  return source
}

/* Only rendered wishlist text. No form values, URLs, private page state or network access. */
;(function (root) {
  'use strict';
  const fields={
    booth:['摊位号','摊位编号','摊号','展位号','摊位','展位','展位编号','摊位号码','攤位號','BOOTH'],
    title:['展品名称','作品名称','展品名','作品名','制品名','制品名称','商品名称','本子名称','书名','标题','名称','展品','作品','展品名稱','TITLE'],
    circle:['社团名称','社团名','社团','摊位名称','摊位名','摊名','社團名稱','CIRCLE'],
    author:['作者','作者名','主催'],
    price:['价格','单价','售价','场贩价','展品价格','参考价格','价格(元)','单价(元)','PRICE'],
    heat:['CPP热度','总热度','热度','展品热度','熱度','HEAT'],
    original:['原作','原作名称','原作名','IP'],
    status:['筹备状态','展品状态','状态','籌備狀態'],
    type:['展品类型','类别','类型','分类','类型细分','類型'],
    event:['活动名称','参展活动','展会名称','展会','活动','展期','场次','活动场次','EVENT']
  };
  const clean=s=>String(s??'').replace(/[\u0000-\u001f\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\uE000-\uF8FF]/g,' ').replace(/\s+/g,' ').trim();
  const normal=s=>clean(s).normalize('NFKC').toUpperCase();
  const fieldMap=new Map(Object.entries(fields).flatMap(([k,labels])=>labels.map(v=>[v,k])));
  const field=s=>fieldMap.get(normal(s).replace(/\s+|:$/g,''));
  const labels=[...fieldMap.keys()].sort((a,b)=>b.length-a.length).map(s=>s.replace(/[()]/g,'\\$&')).join('|');
  const inline=new RegExp('(?:^|[\\s|｜;；])('+labels+')(?:[：:/]\\s*|\\s+)','gi');
  const typeNames='其他作品集|亚克力|图文志|海报集|纸胶带|漫画|小说|图集|音乐|GAME|卡片|COS|其他|手办|徽章|色纸';
  const states='余量发放|线上预约|仅供现场|策划中|已告罄|准备再刷|已售罄|已完售|准备中';
  const types=new RegExp('^('+typeNames+')(?:[·•｜|:\\s：]+|(?=[【《\\[])|$)','i');
  const status=new RegExp('^(?:'+states+')$');
  const metadata=new RegExp('('+typeNames+')(\\s*)([\\d０-９][\\d０-９,.，万千kKwW]*)(\\s*)('+states+')','gi');
  const rejectLine=/^(?:登录|注册|想看的展品|已有的展品|标为已有|标为想看|删除|编辑|推荐|收藏|加入心愿单|取消收藏|热度|下一页|上一页|展开|收起|详情|查看详情|举报|UID\b|个人信息|账号|昵称|用户名|手机号|邮箱|读者|好友|关注|粉丝|发布时间|上传人|[#￥¥])/i;
  const hallMap='壹贰叁肆伍陆柒捌玖';
  // Use the printed CP33 codes for the map, wishlist and the CPP helper.
  // A hall prefix can be repeated by spreadsheet exports. Never infer A/B/S
  // from a bare company number, or strip digits from a malformed range.
  function canonicalCode(value){
    let s=normal(value).replace(/\s/g,'').replace(/[‐‑–—−_·]/g,'-')
      .replace(/館/g,'馆').replace(/攤/g,'摊').replace(/號/g,'号').replace(/創/g,'创')
      .replace(/^(?:摊位号?|摊号|展位号?):?/,'').replace(/号$/,'');
    if(!s||s.length>64||/^\d+$/.test(s))return '';
    const boxed=s.match(/^(?:(?:CP|COMICUP)33)?[【\[]([^【】\[\]]+)[】\]]$/);
    if(boxed)s=boxed[1];
    s=s.replace(/^企业(?:馆|展位|摊位?|区)?[-:]?(?=[1-8一二三四五六七八壹贰叁肆伍陆柒捌])/,'');
    const head=s.match(/^([1-8一二三四五六七八壹贰叁肆伍陆柒捌])(?:\.1H?(?:号?馆)?|号?馆|H(?=[A-Z壹贰叁肆伍陆柒捌创游企]))?[-:]?/);
    const hall=head?hallMap['12345678一二三四五六七八壹贰叁肆伍陆柒捌'.indexOf(head[1])%8]:'';
    if(head){
      s=s.slice(head[0].length);
      if(s.startsWith(hall))s=s.slice(1).replace(/^馆?[-:]?/,'');
    }
    const parts=s.match(/^(.*?)[-:]?(\d{1,5})$/);
    if(!parts)return '';
    const prefix=parts[1],n=String(Number(parts[2])).padStart(2,'0');
    if(!hall||hall==='壹'){
      if(/^(?:创摊?|原创摊)(?:区|位)?$/.test(prefix))return '壹创'+n;
      if(/^(?:游|原创游戏|游戏)(?:摊位?|区)?$/.test(prefix))return '壹游'+n;
    }
    if(!hall||hall==='伍'||hall==='陆'){
      const p=prefix.replace(/^企(?:业)?(?:馆|展位|摊位?|区)?[-:]?/,'');
      const cp=p.match(/^(CP-?)?([ABS])(?:馆|区|摊位?)?$/);
      if(cp&&(cp[1]||p!==prefix||hall))return 'CP'+cp[2]+n;
      // The small unlettered stands on the 5.1 and 6.1 plans are CPB/CPA.
      if(hall&&(!p||p==='H')&&(!/^[56]$/.test(head[0])))return (hall==='伍'?'CPB':'CPA')+n;
    }
    if(hall&&/^(?:[A-Z]{1,3}|[甲乙丙丁戊己庚辛壬癸])$/.test(prefix))return hall+prefix+n;
    return '';
  }
  function needsCompanyPrefix(value){
    return /^企(?:业)?(?:馆|展位|摊位?|区)?[-—·:]?\d+号?$/.test(normal(value).replace(/\s/g,''));
  }
  // Only join a leading, complete code. Tabs delimit fields, and numbers
  // after an already complete code are part of the work title.
  function compactCodeStart(line){
    if(!/[ \u3000]/.test(line)||/^\s*(?:COMICUP|CP)\s*\d+\s*[【\[]/i.test(line))return line;
    const head=line.match(/^(?:[ \u3000]*(?:展位号|摊位号|摊号|摊位编号|摊位|展位)\s*[:：]?)?[ \u3000]*/)[0];
    const body=line.slice(head.length);
    const parts=body.slice(0,96).matchAll(/[^ \t\u3000\n]+/g);
    for(const m of parts){
      const end=m.index+m[0].length;
      if(end>80||body.slice(0,end).includes('\t'))break;
      const code=canonicalCode(body.slice(0,end));
      if(code)return m.index?head+code+body.slice(end):line;
      if(m.index&&needsCompanyPrefix(body.slice(0,end)))return head+normal(body.slice(0,end)).replace(/\s/g,'')+body.slice(end);
      if(!m.index&&(booth(m[0])||/^\d+$/.test(m[0])))break;
    }
    return line;
  }

  function booth(value) {
    let x=normal(value).replace(/\s+/g,'').replace(/[‐–—]/g,'-').replace(/^(?:摊位号|摊位|展位号|摊号):?/,'');
    const m=x.match(/(?:【|\[)([^】\]]+)(?:】|\])$/);
    if(m)x=m[1];
    const code=canonicalCode(x);
    if(code)return code;
    if(needsCompanyPrefix(x))return '';
    x=x.replace(/号$/,'').replace(/^([1-9一二三四五六七八九壹贰叁肆伍陆柒捌玖])(?:\.1H?|[号號]?[館馆])?[-·]?(?=[A-Z甲乙丙丁戊己庚辛壬癸创企])/,
      (_,h)=>hallMap[('123456789一二三四五六七八九'+hallMap).indexOf(h)%9]);
    if(/^(?:CP|DAY|UID|ID|DID|TEL|QQ)\d+$|^D[12]$/.test(x))return '';
    return /^(?:[壹贰叁肆伍陆柒捌玖]?(?:[A-Z]{1,3}|[甲乙丙丁戊己庚辛壬癸]|创摊?|游|原创游戏|企业?)|[壹贰叁肆伍陆柒捌玖]|CP[AB])[-·]?\d{1,5}[A-Z]?$/.test(x)?x:'';
  }
  // Require a full match for every booth. Never turn a malformed suffix
  // into a valid first stop, or lose the second half of a paired booth.
  function booths(value) {
    let s=normal(value).replace(/[‐–—]/g,'-').replace(/^(?:摊位号|摊位|展位号|摊号):?\s*/,'');
    if(!s||s.length>120)return [];
    const boxed=s.match(/^(?:(?:COMICUP|CP)\s*33\s*)?[【\[]([^【】\[\]]+)[】\]]$/);
    if(boxed)s=boxed[1];
    if(/[【】\[\]]/.test(s))return [];
    if(needsCompanyPrefix(s))return [];
    const codes=new Set();
    for(let part of s.split(/\s*[/、,;|&+~]\s*/)){
      const one=booth(part);
      if(one){codes.add(one);continue}
      if(!part)return [];
      while(part){
        // Hall prefixes let us split 壹R60壹R61. A letter before a digit
        // belongs to the following code in R60R61.
        const token=part.match(/^(?:[壹贰叁肆伍陆柒捌玖一二三四五六七八九1-9](?:\.1H?|[号號]?[館馆])?[-·]?)?(?:[A-Z]{1,3}|[甲乙丙丁戊己庚辛壬癸]|创摊?|游|原创游戏|企业?)[-·]?\d{1,5}(?:(?!CP[ABS])[A-Z](?!\d))?号?/);
        const code=token&&booth(token[0]);
        if(!code)return [];
        codes.add(code);
        part=part.slice(token[0].length).trimStart();
      }
    }
    return [...codes];
  }
  function amount(value,isHeat) {
    let s=normal(value).replace(/\s+/g,'');
    if(!isHeat)s=s.replace(/^(?:¥|RMB|CNY)/,'').replace(/(?:元|圆|RMB|CNY)$/,'');
    const m=s.match(/^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(万|萬|W|千|K)?$/);
    if(!m||(!isHeat&&m[3]))return null;
    const n=Number(m[1].replace(/,/g,'')+(m[2]||''))*(m[3]?(/[万萬W]/.test(m[3])?10000:1000):1);
    if(!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER||(isHeat&&!Number.isInteger(n)))return null;
    return n;
  }
  // Treat numbers in book titles as ordinary text. An event is a header, a labeled column or a location line.
  function eventOf(value,explicit=false) {
    const raw=normal(value);
    // CPG01 is a booth in 8.1, including when copied on its own line.
    if(!explicit&&/^CPG01(?=$|\s)/.test(raw))return '';
    const s=raw.replace(/^(?:(?:参展)?活动(?:名称)?|展会(?:名称)?|场次|心愿单|当前活动)\s*[:·|]?\s*/,'').trim();
    if(/^(?:COMICUP|CP)\s*33(?=$|\s|【|\[|[-·(]|心愿单|想看的展品)/.test(s))return 'COMICUP 33';
    if(/^(?:COMICUP(?:\s|[0-9])|CP(?:GZ?|TF?|SP|PLUS)?\s*\d)/.test(s))return 'other';
    return '';
  }
  function parseLines(input,seed={},hint='') {
    const lines=(Array.isArray(input)?input:String(input).split(/\r?\n/)).map(clean).filter(Boolean);
    const f={...seed},loose=[];
    let held='',ev=eventOf(f.event,true),bad=!!f.event&&!ev;
    for(let line of lines) {
      const loc=normal(line).match(/^(.*?)\s*[【\[]([^【】\[\]]+)[】\]]$/);
      let e=eventOf(line);
      if(e && loc && booths(loc[2]).length) {
        if(e==='other'||(f.booth&&booth(f.booth)!==booth(loc[2])))bad=true;
        ev=e;f.booth=loc[2];held='';continue;
      }
      if(e && /^(?:(?:活动|展会|场次|当前活动)(?:名称)?[:：\s]+)?(?:COMICUP|CP[A-Z]*)\s*\d+(?:[-\s]?(?:D\d|一期|二期))?$/i.test(normal(line))){
        ev=e;if(ev==='other')bad=true;held='';continue;
      }
      const exact=field(line);
      if(exact){held=exact;continue;}
      const matches=[...line.matchAll(inline)];
      if(matches.length&&matches[0].index===0) {
        held='';
        for(let j=0;j<matches.length;j++) {
          const m=matches[j],k=field(m[1]),val=clean(line.slice(m.index+m[0].length,matches[j+1]?.index));
          if(!val){held=k;continue;}
          if(k==='event'){ev=eventOf(val,true);if(ev!=='COMICUP 33')bad=true;}
          if(k==='booth'&&f.booth&&booth(f.booth)!==booth(val))bad=true;
          if(k&&!f[k])f[k]=val;
        }
        continue;
      }
      if(held) {
        if(held==='event'){ev=eventOf(line,true);if(ev!=='COMICUP 33')bad=true;}
        if(!f[held]&&!rejectLine.test(line))f[held]=line;
        if(held==='price'&&/^[￥¥]/.test(line))f.price=line;
        held='';continue;
      }
      if(status.test(line)){f.status ||= line;continue;}
      const type=line.match(types);
      if(type){
        f.type ||= type[1];line=clean(line.slice(type[0].length));
        if(!line)continue;
      }
      if(!f.price&&/^[￥¥]\s*[\d０-９]/.test(line)){f.price=line;continue;}
      if(!f.booth&&booths(line).length&&!/^([AB])\d$/i.test(line)){f.booth=line;continue;}
      if(!rejectLine.test(line)&&!e&&!/^[\d.,\s]+$/.test(line))loose.push(line);
    }
    ev=ev||hint;
    const codes=booths(f.booth),code=codes[0],title=clean(f.title||loose[0]);
    if(bad||ev==='other'||!code||!title||booth(title)===code||(!f.title&&rejectLine.test(title)))return null;
    return {item:{booth:code,title:title.slice(0,240),circle:clean(f.circle).slice(0,150),price:amount(f.price,false),heat:amount(f.heat,true),
      original:clean(f.original).slice(0,120),status:clean(f.status).slice(0,60),type:clean(f.type).slice(0,60)},event:ev||'',codes};
  }
  function collect(){
    const values=new Map(),jointGroups=[];let skipped=0,duplicates=0,exhibits=0,event='';
    function add(parsed) {
      if(!parsed){skipped++;return}
      const before=values.size;
      for(const booth of parsed.codes||[parsed.item.booth]){
        const a={...parsed.item,booth},id=JSON.stringify([booth,normal(a.title),normal(a.circle)]);
        if(values.has(id)){skipped++;duplicates++;continue}
        if(values.size>=2000)throw Error('一次最多导入 2,000 项，请拆分清单后再试。');
        values.set(id,a);
      }
      if(values.size>before)exhibits++;
      if(values.size-before>1)jointGroups.push(Array.from({length:values.size-before},(_,i)=>before+i));
      if(parsed.event)event=parsed.event;
    }
    return {add,result:()=>({items:[...values.values()],event,skipped,duplicates,exhibits,jointGroups})};
  }
  function locations(lines) {
    const set=new Set();
    for(const raw of lines) {
      const line=normal(raw);
      for(const m of line.matchAll(/(?:^|[^A-Z0-9])(?:COMICUP|CP)\s*33\s*[【\[]([^】\]]+)[】\]]/g)) {
        for(const code of booths(m[1]))set.add(code);
      }
    }
    return [...set];
  }
  const tableHead=/(?:摊位号|展位号|摊位编号)\s*展品名称\s*类型\s*热度\s*筹备状态\s*原作\s*社团名称(\s*(?:单价|价格))?/;
  // Preserve the original punctuation of titles and the tabs of intact TSV rows.
  function clipboardText(raw) {
    let text=String(raw||'').slice(0,600000)
      .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g,'\n')
      .replace(/[\u0000\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufffc]/g,'')
      .replace(/[\u00a0\u2007\u202f\u3000]/g,' ');
    text=text.split('\n').map(compactCodeStart).join('\n');
    // Whitespace can stand between the two full hall codes of a single
    // exhibit. Keep title text and the tabs of ordinary TSV rows intact.
    text=text.replace(/^([壹贰叁肆伍陆柒捌玖][A-Za-z]{1,3}\d{1,5}[A-Za-z]?) +([壹贰叁肆伍陆柒捌玖][A-Za-z]{1,3}\d{1,5}[A-Za-z]?)(?=[ \t]+\S|$)/gm,'$1/$2');
    // Only the CPP export has this complete header. Its copied text may be
    // enclosed in 【…】, with a literal backslash at each physical line break.
    const head=tableHead.exec(text);
    if(!head)return text;
    const tail=text.slice(head.index+head[0].length);
    if(/^\s*【\s*(?:(?:COMICUP|CP)\s*\d+|共\s*[\d０-９,，]+\s*件展品|摊位号|展位号|摊位编号)/i.test(text)
       &&text.indexOf('】')>head.index&&/】\s*$/.test(text)){
      text=text.trim().slice(1,-1);
    }
    if(/^[ \t]*[\\＼]/.test(tail)){
      // Some keyboards discard the newlines and keep only the separators.
      text=/^[ \t]*[\\＼][ \t]*\n/.test(tail)
        ?text.replace(/[\\＼][ \t]*(?=\n|$)/g,'')
        :text.replace(/[\\＼][ \t]*\n?/g,'\n');
    }
    return text;
  }
  function tableRows(raw) {
    let text=clipboardText(raw);
    // Some mobile selections serialize an entire table as one paragraph.
    // Restore boundaries only from table landmarks, not from arbitrary numbers.
    metadata.lastIndex=0;
    if(tableHead.test(text)||metadata.test(text)){
      text=text
        .replace(new RegExp(tableHead,'g'),(_,price)=>'\n摊位号\t展品名称\t类型\t热度\t筹备状态\t原作\t社团名称'+(price?'\t价格':'')+'\n')
        .replace(/(共\s*[\d０-９,，]+\s*件展品)/g,'\n$1\n')
        .replace(/((?:COMICUP|CP[A-Z]*)[ \t]*\d+)(?=[ \t]*国家会展中心|[ \t]+20\d\d[-./年]|[ \t]*\n[ \t]*(?:共|摊位号))/gi,'\n$1 ')
        .replace(/[ \t](相关推荐|猜你喜欢|热门推荐|推荐展品|其他活动|已有的展品|广告)(?=\s|$)/g,'\n$1\n')
        .replace(/((?:[壹贰叁肆伍陆柒捌玖](?:[A-Za-zＡ-Ｚａ-ｚ]{1,3}|[甲乙丙丁戊己庚辛壬癸]|创摊?|游|原创游戏|企业?)[-·]?[\d０-９]{1,5}[A-Za-z]?[/、,，;；|&+~]?)+)[ \t]*(?=[【《\[])/g,'\n$1\t')
        .replace(/[ \t]((?:[壹贰叁肆伍陆柒捌玖一二三四五六七八九1-9](?:号馆)?(?:[A-Za-zＡ-Ｚａ-ｚ]{1,3}|[甲乙丙丁戊己庚辛壬癸]|创摊?|游|原创游戏|企业?)|CP[ABS]|CPG(?=01\s))[-·]?[\d０-９]{1,5}[A-Za-z]?)(?=\s)/g,'\n$1')
        .replace(metadata,(all,type,a,heat,b,state,index,source)=>{
          const glue=index&&!/\s/.test(source[index-1]);
          if(!glue&&a&&b)return all;
          return (glue?(a||b||'\t'):'')+type+(a||'\t')+heat+(b||'\t')+state;
        });
    }
    return text.split('\n').map(s=>s.replace(/[\\＼][ \t]*$/,'').trim()).filter(Boolean);
  }
  // The CPP export can put the cover image and title on their own lines.
  // Collect only up to the next booth or event, never across a row boundary.
  function fromTable(raw) {
    const rows=tableRows(raw);
    const order=['booth','title','type','heat','status','original','circle'];
    const isHead=keys=>order.every((k,i)=>keys[i]===k);
    // An event starts a group. A title such as “CP33首发新刊” must stay a title.
    const heading=s=>/^(?:(?:活动|展会|场次|当前活动)(?:名称)?\s*:?\s*)?(?:COMICUP|CP[A-Z]*)\s*\d+(?=$|\s|[-·(]|心愿单|想看的展品)/.test(normal(s))&&!/[【\[]/.test(s)?eventOf(s):'';
    const pending=s=>/^(?:待定|暂无|未公布|未定|无摊位|没有摊位|待公布|暂未公布)(?:\s|$)/.test(s);
    const invalidRow=s=>pending(s)||s.split('\t').length>=7||/^[壹贰叁肆伍陆柒捌玖][A-Za-z]{1,3}\d+\S+\s/.test(s);
    const keyOf=s=>{
      const token=s.split(/\s+/,1)[0];
      return !/[【\[]/.test(token)&&booths(token)[0];
    };
    const hasEvent=rows.some(heading),days=new Set();
    function headingDay(line){
      const m=normal(line).match(/(?:^|[\s)])(20\d\d)[-./年](\d{1,2})[-./月](\d{1,2})日?(?=\s|$)/);
      if(!m)return '';
      const day=new Date(Date.UTC(+m[1],m[2]-1,+m[3]));
      return day.getUTCMonth()===m[2]-1&&day.getUTCDate()===+m[3]?day.toISOString().slice(0,10):'';
    }
    const {add,result}=collect();
    const issues=[];
    function skip(index,line,reason){
      add(null);
      if(issues.length<12)issues.push('第 '+(index+1)+' 行，'+reason+' · '+clean(line).slice(0,80));
    }
    let group='',groupDay='',inTable=false,recognized=false,otherTable=false,priceCol=-1,expected=0,counts=0,joinedFields=false;
    function readRow(block,code) {
      // Keep tabs, including empty cells, wherever they survived copying.
      const cells=block.flatMap(s=>s.split('\t')).map(c=>c.trim().replace(/^"([\s\S]*)"$/,'$1'));
      let title,type,heat,state,original,circle,price;
      const t=cells.findIndex((v,i)=>i>=2&&types.test(v)&&i+2<cells.length&&
        (amount(cells[i+1],true)!=null||status.test(cells[i+2])));
      if(cells.length>=5 && booths(cells[0])[0]===code && (t>=2||status.test(cells[4])||amount(cells[3],true)!=null)) {
        // Long titles may contain embedded newlines. Only join title pieces
        // before a recognizable type followed by heat and status columns.
        const first=t<2?2:t;
        title=cells.slice(1,first).join(' ').trim().replace(/^"([\s\S]*)"$/,'$1');
        [type,heat,state,original,circle]=cells.slice(first);
        if(priceCol>=0)price=cells[priceCol+first-2];
      } else {
        // Some mobile clipboards replace tabs with spaces. Anchor on the
        // type/heat/status columns, so digits in titles never become heat.
        const body=block.join(' ').replace(/^\S+\s+/,'');
        const words=[...body.matchAll(/\S+/g)],tokens=words.map(m=>m[0]);
        let at=-1;
        for(let j=1;j+2<tokens.length;j++){
          if(types.test(tokens[j]) && (amount(tokens[j+1],true)!=null||/^[-—]+$/.test(tokens[j+1]))){
            at=j;if(status.test(tokens[j+2]))break;
          }
        }
        if(at<1)return null;
        title=body.slice(0,words[at].index).trim();
        [type,heat,state,original]=tokens.slice(at,at+4);
        if(priceCol===7&&tokens.length>=at+6)price=tokens.pop();
        circle=tokens.slice(at+4).join(' ');
      }
      // Without any delimiter between the original work and the circle we
      // cannot tell where to split them. Keep only the verifiable columns.
      if(state&&!status.test(state)&&!original&&!circle){
        const known=state.match(new RegExp('^('+states+').+'));
        if(known){state=known[1];joinedFields=true}
      }
      if(!title||!type||(!inTable&&(!types.test(type)||!state||amount(heat,true)==null)))return null;
      if(heat&&!/^[-—]+$/.test(heat)&&amount(heat,true)==null&&!status.test(state))return null;
      const parsed=parseLines([],{booth:code,title,type,heat,status:state,original,circle,price},group);
      if(parsed)parsed.item.title=title.slice(0,240);
      return parsed;
    }
    for(let i=0;i<rows.length;i++){
      const line=rows[i],ev=heading(line);
      if(ev){
        group=ev;groupDay=ev==='COMICUP 33'?headingDay(line):'';
        inTable=false;priceCol=-1;continue
      }
      if(group==='other'||(hasEvent&&!group)){
        if(isHead(line.split(/\s+/).map(field)))otherTable=true;
        continue
      }
      if(/^(?:相关推荐|猜你喜欢|热门推荐|推荐展品|其他活动|已有的展品|广告)$/.test(line)&&recognized)break;
      const count=normal(line).match(/^共\s*([\d,]+)\s*件展品/);
      if(count){expected+=Number(count[1].replace(/,/g,''))||0;counts++;continue}
      if(field(line.split(/\s+/,1)[0])==='booth'){
        const keys=line.split(/\s+/).map(field);
        if(isHead(keys)){recognized=inTable=true;priceCol=keys.indexOf('price');continue}
        if(keys.length===1&&isHead(rows.slice(i,i+7).map(field))){
          recognized=inTable=true;priceCol=-1;i+=6;continue
        }
        if(keys.includes('title'))return null; // Another table schema uses its usual importer.
      }
      const code=keyOf(line),rowIndex=i;
      if(!code){
        if(invalidRow(line))skip(i,line,pending(line)?'摊位号待定':'摊位号无法识别');
        continue
      }
      const block=[line];
      // A normal TSV row is already complete. A split row may have as
      // many physical lines as fields, including one line for each field.
      while(block.length<(priceCol>=0?8:7)&&i+1<rows.length){
        const next=rows[i+1];
        if(keyOf(next)||invalidRow(next)||heading(next)||field(next.split(/\s+/,1)[0])==='booth'||/^共\s*\d+\s*件/.test(next))break;
        if(/^(?:相关推荐|猜你喜欢|热门推荐|推荐展品|其他活动|已有的展品|广告)$/.test(next))break;
        if(block.some(s=>s.split('\t').length>=7))break;
        if(block.length>=3&&types.test(block[2])&&block[2].split(/\s+/).length>=3)break;
        block.push(next);i++;
      }
      let data=readRow(block,code);
      if(data)recognized=true;
      else if(block.length===1){
        // Keep short rows beside full CPP rows. For a list made entirely of
        // short rows, leave parsing to the more general line reader.
        const title=line.replace(/^\S+\s*/,'').split('\t')[0].trim();
        data=parseLines([],{booth:code,title:title||code},group);
        if(!title)data={item:{booth:code,title:code},event:group};
      }
      if(data){
        add({...data,codes:booths(line.split(/\s+/,1)[0])});
        if(groupDay)days.add(groupDay);
      }else skip(rowIndex,line,'作品信息不完整');
    }
    if(!recognized)return otherTable?{...result(),table:true,otherOnly:true}:null;
    return {...result(),table:true,issues,days:[...days].slice(0,5),expected:counts===1?expected:0,joinedFields};
  }
  // A mobile card can have its label, title and event on the same line.
  // Use the event + booth as an anchor. Do not split at "CP33" in a title.
  function cardLines(text) {
    if(/(?:COMICUP|CP)\s*\d+\s*[【\[][^】\]\n]{1,25}\d[A-Z]?[】\]]/i.test(text)){
      text=text.replace(/[ \t]((?:原作|作者|展品名称|作品名称|作品名)[：:])/g,'\n$1')
        .replace(/((?:COMICUP|CP)\s*\d+\s*[【\[][^】\]\n]{1,25}\d[A-Z]?[】\]])[ \t]*/gi,'\n$1\n')
        .replace(/(?:^|\n)(标为已有|标为想看|编辑删除|删除|编辑)[ \t]+/g,'\n$1\n')
        .replace(new RegExp('(^|\\n|[ \\t])('+states+')[ \\t]+(?=(?:'+typeNames+')(?:\\s|【|《))','gi'),'\n$2\n');
    }
    return text.split('\n').map(s=>s.trim()).filter(Boolean);
  }
  function lastIndex(list,match){
    for(let i=list.length-1;i>=0;i--)if(match(list[i]))return i;
    return -1;
  }
  // A user may select just the booth and title columns on a phone.
  // Accept a list only when every non-heading row has this same structure.
  function shortList(lines){
    const {add,result}=collect();
    let event='';
    for(let i=0;i<lines.length;i++){
      const line=lines[i],ev=eventOf(line);
      if(ev==='other')return null;
      if(ev){event=ev;continue}
      if(/^共\s*\d+\s*件展品|^摊位号\s+展品名称$/.test(line))continue;
      const m=line.match(/^([^\s【《\[]+)(?:\s+|(?=[【《\[])|$)(.*)$/);
      if(!m||!booths(m[1]).length)return null;
      const title=m[2]||lines[++i];
      if(!title||eventOf(title)||rejectLine.test(title)||field(title)||booths(title.split(/\s/)[0]).length||title.includes('\t')||title.length>240)return null;
      add(parseLines([],{booth:m[1],title},event));
    }
    const data=result();
    return data.items.length?{...data,table:true}:null;
  }
  function fromText(raw) {
    const table=fromTable(raw);
    if(table)return table;
    const {add,result}=collect();
    const lines=cardLines(clipboardText(raw));
    let chunk=[],keys=null;
    const short=shortList(lines);
    if(short)return short;
    const locLine=s=>/(?:COMICUP|CP)[^【\[\n]{0,50}[【\[][^】\]]*\d+[A-Z]?[】\]]/i.test(normal(s));
    for(let i=0;i<lines.length;i++){
      const s=lines[i];
      if(/^(?:相关推荐|猜你喜欢|热门推荐|推荐展品|其他活动|广告)$/.test(s))break;
      if(s==='已有的展品'){if(lines.slice(0,i).some(locLine))break;chunk=[];continue;}
      if(s.includes('\t')){
        const cells=s.split('\t'), list=cells.map(field);
        if(list.includes('title')&&list.includes('booth')){keys=list;continue;}
        if(keys){const seed={};keys.forEach((k,j)=>{if(k)seed[k]=cells[j]});add(parseLines([],seed));continue;}
      }
      if(!locLine(s)){chunk.push(s);continue;}
      const refs=[s];
      while(i+1<lines.length&&locLine(lines[i+1]))refs.push(lines[++i]);
      const codes=locations(refs);
      const orig=lastIndex(chunk,t=>/^原作(?:[：:/\s]|$)/.test(t));
      const begin=lastIndex(chunk,t=>status.test(t)||/^(?:展品名称|作品名称|作品名)[:：]/.test(t));
      const title=orig>0?chunk[orig-1]:chunk.length===1&&!eventOf(chunk[0])?chunk[0]:'';
      const seed={};
      if(title&&!rejectLine.test(title)&&!status.test(title)&&!field(title)){
        const prefix=title.match(types);
        const name=clean(title.slice(prefix?.[0]?.length||0));
        if(name&&!field(name.split(/[:：]/)[0]))seed.title=name;
        if(prefix)seed.type=prefix[1];
      }
      const entries=chunk.slice(Math.max(0,begin,orig-4));
      if(!codes.length||(!seed.title&&begin<0))add(null);
      else add(parseLines(entries,{...seed,booth:codes.join('/')},'COMICUP 33'));
      chunk=[];
    }
    if(!keys&&chunk.length&&chunk.some(s=>/^摊位号[：:]/.test(s))&&chunk.some(s=>/^(?:展品名称|作品名称|作品名)[：:]/.test(s)))add(parseLines(chunk));
    return result();
  }
  const tag=n=>(n?.localName||n?.tagName||'').toLowerCase();
  const attr=(n,k)=>n.getAttribute?.(k)||'';
  const mark=n=>(attr(n,'id')+' '+attr(n,'class')).toLowerCase();
  const kids=n=>Array.from(n?.childNodes||[]).filter(c=>c.nodeType===1);
  const omitted=/^(?:head|script|style|noscript|template|nav|aside|footer|iframe|object|canvas|svg|img|picture|video|audio|input|textarea|select|option|button|form|dialog|datalist|output|link|meta)$/;
  const ignored=/(?:^|[\s_-])(?:ad[s]?|advert\w*|promo|banner|reco(?:mmend)?\w*|suggest\w*|guess|related|other-events?|rank\w*|hot-list|side(?:bar)?|nav\w*|footer|menu\w*|setmenu\w*|pagination|pager|control[s]?|action[s]?|toolbar|user(?:info|card|name|profile)?|account\w*|profile|login\w*|avatar|fans|hidden|sr-only|popup|modal|dialog|toast)(?=$|[\s_-])/i;
  const scopeRE=/(?:^|[\s_-])(?:want[-_]?buy|wanna[-_]?buy|wish[-_]?list|wishlist|wish-list|my-wishes|wishes|wish-items|favorites|favourites)(?=$|[\s_-])/i;
  const cardRE=/(?:^|[\s_-])(?:card|item|entry|exhibit|goods|book|doujinshi|wish-row|product)(?:[\s_-]|$)/i;
  const titleRE=/(?:^|[\s_-])(?:(?:book|product|exhibit|work|goods)[-_]?)?(?:title|name)(?:$|[\s_-])/i;
  const block=/^(?:article|section|address|main|div|ul|ol|li|p|h[1-6]|dl|dt|dd|tr|td|th|br|hr|figure|figcaption)$/;
  function read(doc=document){
    const {add,result}=collect(),memo=new WeakMap();
    let nodes=0;
    function visible(n) {
      if(memo.has(n))return memo.get(n);
      const classes=attr(n,'id')==='action-left'?attr(n,'class'):mark(n);
      let ok=n.nodeType===1&&!omitted.test(tag(n))&&!ignored.test(classes)&&!n.hasAttribute('hidden')&&!n.hasAttribute('inert')&&
        attr(n,'aria-hidden')!=='true'&&!/^(?:textbox|button|navigation|menu|dialog|complementary|search|banner|contentinfo|combobox)$/.test(attr(n,'role'))&&
        !n.isContentEditable&&!(n.hasAttribute('contenteditable')&&attr(n,'contenteditable')!=='false');
      if(ok) {
        const st=doc.defaultView?.getComputedStyle?.(n);
        if(st)ok=st.display!=='none'&&!/^(?:hidden|collapse)$/.test(st.visibility)&&st.contentVisibility!=='hidden'&&st.opacity!=='0';
        else ok=!/(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|opacity\s*:\s*0(?:[; !]|$))/i.test(attr(n,'style'));
      }
      memo.set(n,ok);return ok;
    }
    function linesOf(n,title) {
      const pieces=[];let length=0;
      function walk(el) {
        if(length>24000||!visible(el))return;
        const split=block.test(tag(el));if(split)pieces.push('\n');
        const begin=pieces.length;
        for(const c of Array.from(el.childNodes||[])){
          if(c.nodeType===3){const v=c.nodeValue||'';length+=v.length;pieces.push(v.slice(0,4096));}
          else if(c.nodeType===1)walk(c);
        }
        if(title&&!title.title&&(/^(?:h1|h3|h4)$/.test(tag(el))||titleRE.test(mark(el)))&&!/circle|author|stall|booth|event|status/.test(mark(el))){
          const s=clean(pieces.slice(begin).join(' ')),t=s.match(types);
          const candidate=clean(s.slice(t?.[0]?.length||0));
          if(candidate&&!field(candidate)&&!eventOf(candidate)&&!rejectLine.test(candidate)&&!field(candidate.split(/[:：]/)[0])&&!booth(candidate)){
            title.title=candidate;if(t)title.type=t[1];
          }
        }
        if(split)pieces.push('\n');
      }
      walk(n);return pieces.join('').split(/\n+/).map(clean).filter(Boolean);
    }
    function readCPP(list) {
      for(let n=list;n&&n.nodeType===1;n=n.parentNode)if(!visible(n))return;
      function part(el,name) {return kids(el).find(c=>visible(c)&&mark(c).split(/\s+/).includes(name));}
      for(const row of kids(list)){
        if(tag(row)!=='li'||!visible(row))continue;
        const info=part(row,'bz-info');
        if(!info){const seed={},lines=linesOf(row,seed),booths=locations(lines);if(!booths.length){add(null);continue;}
          add(parseLines(lines.filter(x=>!eventOf(x)),{...seed,booth:booths.join('/')},'COMICUP 33'));
          continue;
        }
        const events=part(info,'djs-event-list');
        const codes=events?locations(linesOf(events)):[];
        const h=kids(info).find(el=>tag(el)==='h1'&&visible(el));
        const title=part(h,'textdian')||kids(h).find(el=>tag(el)==='a'&&visible(el));
        if(!codes.length||!title){add(null);continue;}
        const type=kids(h).find(el=>tag(el)==='span'&&visible(el)),state=part(part(row,'bz-img'),'d-sell');
        const fields=kids(info).filter(el=>tag(el)==='h2'&&visible(el)).flatMap(el=>linesOf(el)).filter(s=>!/^作者/.test(s));
        const seed={title:linesOf(title).join(' '),type:type?linesOf(type).join(' '):'',status:state?linesOf(state).join(' '):''};
        if(!seed.title){add(null);continue;}
        add(parseLines(fields,{...seed,booth:codes.join('/')},'COMICUP 33'));
      }
    }
    function readTable(n,hint){
      let keys;
      function loop(row){
        if(!visible(row))return;
        if(tag(row)==='tr'||attr(row,'role')==='row') {
          const cells=kids(row).filter(c=>/^(?:td|th)$/.test(tag(c))||/^(?:columnheader|cell|gridcell)$/.test(attr(c,'role')));
          if(!keys){
            const headings=cells.map(c=>field(linesOf(c).join(' ')));
            if(headings.includes('booth')&&headings.includes('title'))keys=headings;
            return;
          }
          const seed={};keys.forEach((k,j)=>{if(k&&cells[j])seed[k]=linesOf(cells[j]).join(' ');});
          if((seed.title||seed.booth)&&field(seed.booth)!=='booth')add(parseLines([],seed,hint));
          return;
        }
        kids(row).forEach(loop);
      }
      loop(n);
    }
    function scan(n,inScope=false,hint=''){
      if(!n||++nodes>60000||!visible(n))return;
      const t=tag(n),m=mark(n),scope=inScope||scopeRE.test(m);
      if(t==='table'||attr(n,'role')==='table'||attr(n,'role')==='grid'){readTable(n,hint);return;}
      const card=t==='li'||t==='article'||attr(n,'role')==='listitem'||cardRE.test(m);
      if(card&&(scope||/(?:product|book|exhibit|doujinshi)[-_]?(?:card|item)|wish[-_]?item/.test(m))){
        const seed={},parts=linesOf(n,seed);
        if(!parts.length||parts.some(p=>/^(?:相关推荐|猜你喜欢|热门推荐|广告|推荐展品|其他活动)$/.test(p)))return;
        const parsed=parseLines(parts,seed,hint);
        if(parsed||parts.some(p=>/摊位号|展品名称|原作[：:]|【[^】]*\d+】/.test(p))){add(parsed);return;}
      }
      let localHint=hint,within=scope;
      for(const el of kids(n)){
        if(!visible(el))continue;
        if(/^h[1-5]$/.test(tag(el))||/(?:event|activity)[-_]?(?:name|title)|section[-_]?title/.test(mark(el))){
          const label=linesOf(el).join(' ');
          if(/^(?:相关推荐|猜你喜欢|热门推荐|广告|推荐展品|其他活动|已有的展品)$/.test(label)){within=false;localHint='other';continue;}
          if(/^(?:我的)?心愿单|^想看的展品/.test(label))within=true;
          localHint=eventOf(label)||localHint;
        }
        scan(el,within,localHint);
      }
    }
    const official=doc.getElementById?.('wantbuy-ul');
    if(official)readCPP(official);else scan(doc.body||doc.documentElement);
    return result();
  }
  root.CPPReader=Object.freeze({read,fromText,fromTable,parseLines,booth,booths,canonicalCode,needsCompanyPrefix,amount,clipboardText});
})(globalThis);

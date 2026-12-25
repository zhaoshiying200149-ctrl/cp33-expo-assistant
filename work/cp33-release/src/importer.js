/* CPP wishlist importer. Plain browser script. No network, eval, or third-party runtime. */
;(function (root) {
  'use strict';
  const MB = 1024 * 1024, MAXFILE = 5 * MB, MAXUNPACK = 24 * MB, MAXITEMS = 2000;
  const fail = message => { throw new Error(message); };
  const broken = () => fail('文件损坏或格式不受支持，请从 CPP 重新导出 .xlsx。');
  const huge = () => fail('表格数据过大，请删去空白格式、图片与无关列，或分批导入。');
  const text = v => String(v ?? '').replace(/[\uFEFF\u200B\u0000]/g, '').trim();
  const norm = v => text(v).normalize('NFKC').toUpperCase().replace(/\s+/g, '');
  const header = v => norm(v).replace(/[(（][^()（）]{0,30}[)）]/g,'').replace(/[：:|\/._-]/g,'');
  const names = {
    hall:['场馆','场馆号','展馆','展馆号','馆号','展厅','展厅号','HALL'],
    booth:['摊位号','摊位编号','摊位','摊位号码','摊号','展位号','展位编号','展位','展摊号','攤位號','攤位','BOOTH','BOOTHNO','BOOTHID'],
    title:['展品名称','展品名','作品名称','作品名','本子名称','本子名','作品','展品','书名','名称','标题','制品名称','制品名','商品名称','商品名','刊名','品名','展品名稱','TITLE','NAME'],
    heat:['热度','CPP热度','总热度','展品热度','人气','熱度','HEAT','POPULARITY'],
    circle:['社团名称','社团名','社团','社團名稱','摊位名称','摊位名','摊名','作者','CIRCLE','AUTHOR'],
    original:['原作','原作名称','原作名','原作作品','IP','ORIGINAL'],
    type:['类型','展品类型','类别','分类','类型细分','類型','TYPE'],
    status:['筹备状态','展品状态','制品状态','状态','籌備狀態','STATUS'],
    event:['活动名称','展会名称','展会','参展活动','EVENT'],
    day:['参展日期','参展日','展会日期','日期','DAY','DATE'],
    totalPrice:['总价','总金额'],
    unitPrice:['单价'],
    price:['价格','售价','场贩价','场贩价格','展品价格','金额','参考价格','PRICE','PRICECNY']
  };
  function layout(row) {
    const columns=row.map(header), map={};
    for (const [key, aliases] of Object.entries(names)) {
      for (const alias of aliases) {
        const i=columns.indexOf(alias);
        if (i!==-1) {map[key]=i;break;}
      }
    }
    return map;
  }
  function number(v,price=false) {
    let s=norm(v);
    if (price && /^(免费|无料|無料|FREE)$/.test(s)) return 0;
    if (price) s=s.replace(/^(¥|￥|RMB|CNY)/,'').replace(/(元|圆|RMB|CNY|R)$/,'');
    else s=s.replace(/\+$/,'');
    const match=s.match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:E[+-]?\d+)?)(万|萬|千|W|K)?$/);
    if (!match) return null;
    const value=Number(match[1].replace(/,/g,''))*(match[2]?(/[千K]/.test(match[2])?1000:10000):1);
    if (!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER) return null;
    return price ? value : Math.round(value);
  }
  function booth(v) {
    let s=norm(v);
    const brackets=s.match(/[【\[]([^【】\[\]]+)[】\]]$/);
    if (brackets) s=brackets[1];
    s=s.replace(/^(?:摊位号|摊位|摊号|展位号)[:：]?/,'').replace(/号$/,'').replace(/[‐‑‑–—]/g,'-');
    if (!s || s.length>48 || !/\d/.test(s) || /[<>{}=#%\u0000-\u001f]/.test(s) || /^(?:待定|未定|暂无|无摊位|没有摊位|待公布)/.test(s)) return '';
    return s;
  }
  function pendingBooth(v) {
    return /^(?:待定|未定|暂无|无摊位|没有摊位|待公布|未公布|暂未公布)/.test(text(v));
  }
  function boothCodes(raw,clipboard=false) {
    if(root.CPPReader?.booths)return root.CPPReader.booths(raw);
    const one=clipboard?root.CPPReader?.booth(raw):booth(raw);
    return one?[one]:[];
  }
  const eventName=v=>text(v).normalize('NFKC').slice(0,250).match(/^(?:(?:活动|展会|场次|当前活动)(?:名称)?\s*:?\s*)?((?:COMICUP|CP(?:GZ?|TF?|SP|PLUS)?)\s*\d+)(?=$|\s|[-·(]|心愿单|想看的展品)/i)?.[1].toUpperCase().replace(/\s+/g,' ')||'';
  // CPG01 is the printed 8.1 booth. Only disambiguate a leading booth
  // cell, never an explicit event field, sheet name or labeled heading.
  const rowHeading=(v,boothColumn,first=v)=>boothColumn===0&&norm(first)==='CPG01'?'':eventName(v);
  function eventDay(v) {
    const date=text(v).normalize('NFKC').match(/(?:^|[\s)])(20\d\d)[-./年](\d{1,2})[-./月](\d{1,2})日?(?=\s|$)/);
    if(!date)return '';
    const day=new Date(Date.UTC(+date[1],date[2]-1,+date[3]));
    return day.getUTCMonth()===date[2]-1&&day.getUTCDate()===+date[3]?day.toISOString().slice(0,10):'';
  }
  function collect(clipboard=false) {
    let skipped=0,duplicates=0,found=false,exhibits=0,other=false,expected=0,counts=0;
    const events=new Set(),unique=new Map(),issues=[],days=new Set(),jointGroups=[];
    const foreign=v=>v&&!/^(?:COMICUP|CP)\s*33$/.test(v);
    return {
      sheet(rows,name='',preset=null) {
        let keys=preset,event=eventName(name),groupDay=eventDay(name);
        if(keys)found=true;
        for(const [i,row] of rows.entries()) {
          if(!row.some(v=>text(v)))continue;
          const first=text(row[0]);
          // Event headers can recur after a header or between two data rows.
          // Never interpret a title in an ordinary row as a section header.
          const heading=rowHeading(first,keys?.booth);
          if(heading&&(!keys||!text(row[keys.booth])||keys.booth===0)){
            event=heading;groupDay=eventDay(row.map(text).join(' '));
            if(foreign(event))other=true;
            continue;
          }
          const count=first.match(/^共\s*([\d,]+)\s*件展品/);
          if(count){
            if(!foreign(event)){expected=Number(count[1].replace(/,/g,''));counts++}
            continue;
          }
          if(!keys||names.booth.includes(header(row[keys.booth]))){
            const candidate=layout(row);
            if(candidate.booth!==undefined){found=true;keys=candidate}
            continue;
          }
          const get=(key,limit=240)=>text(row[keys[key]]).slice(0,limit);
          const rowEvent=eventName(get('event'))||event;
          if(foreign(rowEvent)){other=true;continue}
          const raw=get('booth',100);
          const hall=get('hall',24);
          const tag=/^[1-8]$/.test(hall)?hall+'号馆':hall;
          const full=tag&&raw&&root.CPPReader?.canonicalCode(tag+raw);
          const codes=boothCodes(full||raw,clipboard).filter(code=>code&&!/^(?:CP|DAY|ID|UID)\d+$/.test(code)&&!/^\d{8,}$/.test(code));
          if(!codes.length) {
            if(!names.booth.includes(header(raw)) && !/^(总计|合计|小计|共\s*\d+\s*件)/.test(text(row[0]||raw))) {
              skipped++;
              const reason=!raw?'缺少摊位号':pendingBooth(raw)?'摊位号待定':root.CPPReader?.needsCompanyPrefix(raw)?'企业摊请补全 CPA、CPB 或 CPS 前缀':'摊位号无法识别';
              if(issues.length<12)issues.push((name?name.slice(0,40)+' · ':'')+'第 '+(row.lineNumber||i+1)+' 行，'+reason+(raw?' · '+raw:'')+(get('title')?' · '+get('title',40):''));
            }
            continue;
          }
          const date=get('day',25);
          const day=/^20\d\d[-./年]/.test(date)?eventDay(date):date||eventDay(get('event'))||groupDay;
          if(rowEvent)events.add(rowEvent);
          if(day&&!/^\d{5}(?:\.\d+)?$/.test(day))days.add(day);
          const title=get('title'),circle=get('circle',150);
          const total=number(get('totalPrice'),true),unit=number(get('unitPrice'),true);
          const price=total??unit??number(get('price'),true);
          const firstIndex=unique.size;
          for(const code of codes){
            const item={booth:code,title:title||circle||code,heat:number(get('heat')),circle,status:get('status',60),original:get('original',120),type:get('type',60),price};
            if(total!==null||unit!==null)item.priceBasis=total!==null?'total':'unit';
            const id=JSON.stringify([code,norm(title),norm(circle)]);
            if (unique.has(id)) {
              const prev=unique.get(id);
              if(item.heat!==null&&(prev.heat===null||item.heat>prev.heat))prev.heat=item.heat;
              if(prev.price===null){
                prev.price=item.price;
                if(item.priceBasis)prev.priceBasis=item.priceBasis;
              }
              duplicates++;skipped++;continue;
            }
            unique.set(id,item);
            if(unique.size>MAXITEMS)fail('一次最多导入 2,000 项，请拆分清单后再试。');
          }
          if(unique.size>firstIndex)exhibits++;
          if(unique.size-firstIndex>1)jointGroups.push(Array.from({length:unique.size-firstIndex},(_,n)=>firstIndex+n));
        }
      },
      state() {
        return {items:Array.from(unique.values()),event:[...events].slice(0,8).join('、'),skipped,duplicates,issues,days:[...days].slice(0,5),exhibits,jointGroups,found,otherOnly:other&&!unique.size,expected:counts===1?expected:0};
      },
      result() {
        if(other&&!unique.size)fail('请在 CPP 选择 COMICUP 33 后重新导出。');
        if(!found)fail('没找到「摊位号」列，请上传 CPP 导出的心愿单，或把对应列命名为「摊位号」。');
        if(!unique.size)fail('没有找到有效摊位号，请确认表格中已有公布的摊位号。 '+issues.slice(0,3).join('；'));
        return this.state();
      }
    };
  }
  function decode(data,xml=false) {
    if (data[0]===0xff&&data[1]===0xfe)return new TextDecoder('utf-16le').decode(data);
    if (data[0]===0xfe&&data[1]===0xff)return new TextDecoder('utf-16be').decode(data);
    try {return new TextDecoder('utf-8',{fatal:true}).decode(data);}
    catch {if(xml)broken();return new TextDecoder('gb18030',{fatal:true}).decode(data);}
  }
  function csvRows(data,separator='') {
    let csv=(typeof data==='string'?data:decode(data)).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const hint=csv.match(/^sep=([,;\t，；])\n/i);
    if(hint) csv=csv.slice(hint[0].length);
    const lines=csv.slice(0,50000).split('\n',100);
    let sep=separator||hint?.[1]||',',score=-1;
    if(!hint&&!separator)for(const delim of [',','\t',';','，','；']) {
      for(const line of lines) {
        const cells=line.split(delim).map(s=>s.replace(/^"|"$/g,''));
        if(cells.length>160)continue;
        const cols=layout(cells);
        if(cols.booth===undefined)continue;
        const n=Object.keys(cols).length;
        if(n>score){sep=delim;score=n;}
      }
    }
    const rows=[];let current=[],value='',q=false,cells=0;
    for(let i=0;i<=csv.length;i++){
      const ch=i===csv.length?'\n':csv[i];
      if(q) {
        if(ch==='"'&&csv[i+1]==='"'){value+='"';i++;}
        else if(ch==='"')q=false;
        else value+=ch;
      }else if(ch==='"'&&!value){q=true;}
      else if(ch===sep||ch==='\n'){
        current.push(value);value='';
        if(++cells>100000||current.length>160)huge();
        if(ch==='\n'){rows.push(current);current=[];if(rows.length>10000)huge();}
      }else value+=ch;
      if(value.length>32768)huge();
    }
    if(q)fail('表格中有未配对的引号，请重新复制完整的行。');
    return rows;
  }
  // Read pasted tables as strings. File, Blob and clipboard permissions are
  // unnecessary. Do not infer the location of "heat" from a numeric column.
  function paste(textInput) {
    const raw=root.CPPReader.clipboardText(textInput);
    const sample=raw.slice(0,50000).split('\n',100);
    let delim='',columns=0;
    for(const line of sample){
      if(!/摊|展位|攤|booth/i.test(line))continue;
      for(const sep of ['\t',',','，',';','；','|','｜']){
        if(!line.includes(sep))continue;
        const cells=line.split(sep).map(x=>x.trim().replace(/^"|"$/g,''));
        if(cells.length>160)continue;
        const map=layout(cells),score=Object.keys(map).length;
        if(map.booth!==undefined&&score>=2&&score>columns){columns=score;delim=sep}
      }
    }
    let rows;
    // A full tab-separated CPP row is enough to recover a missing header.
    // Lists of booth/title pairs are handled below or by parseWishLines().
    if(!delim&&sample.some(s=>s.split('\t').length>=7&&boothCodes(s.split('\t')[0],true).length))delim='\t';
    if(!delim){
      // Accept a simple space-separated table only when its labels and
      // boundaries are unambiguous. Rich CPP mobile tables use fromTable().
      const headerRow=sample.findIndex(line=>{
        const fields=line.trim().split(/\s+/);
        if(fields.length<2||fields.length>5)return false;
        const map=layout(fields);
        return map.booth!==undefined&&map.title!==undefined&&Object.keys(map).length===fields.length
      });
      if(headerRow<0)return null;
      const labels=sample[headerRow].trim().split(/\s+/),{title:index,booth}=layout(labels);
      rows=raw.split('\n').map((line,i)=>{
        const values=line.trim().split(/\s+/);
        if(i<headerRow||rowHeading(line,booth,values[0])||/^共\s*[\d,]+\s*件展品/.test(line))return [line];
        if(values.length>labels.length)values.splice(index,values.length-labels.length+1,values.slice(index,index+values.length-labels.length+1).join(' '));
        return values
      })
    }else rows=csvRows(raw,delim);
    const headerAt=rows.findIndex(row=>layout(row).booth!==undefined);
    const inferred=headerAt===-1;
    if(inferred&&!rows.some(row=>row.length>=7&&boothCodes(row[0],true).length))return null;
    const template=inferred?{booth:0,title:1,type:2,heat:3,status:4,original:5,circle:6,price:7}:layout(rows[headerAt]);
    // A split booth line can end in empty tab cells. Leave intact TSV rows
    // (including blank titles with populated metadata) to the CSV parser.
    const splitBooth=(row,i)=>i>headerAt&&boothCodes(row[0],true).length&&
      (row.length===1||row.slice(1).every(v=>/^[\\＼]?$/.test(text(v)))&&
       rows[i+1]&&!boothCodes(rows[i+1][0],true).length);
    const spaced=row=>row.length===1&&/^\S+\s+\S/.test(text(row[0]))&&
      (boothCodes(text(row[0]).split(/\s+/,1)[0],true).length||pendingBooth(row[0]));
    if(template.status!==undefined&&((!inferred&&rows.length===1)||template.circle!==undefined&&(rows.some(splitBooth)||rows.some(spaced)))){
      const wrapped=root.CPPReader.fromTable(raw);
      if(wrapped?.items.length||wrapped?.otherOnly)return wrapped;
    }
    const data=collect(true);
    // A tabbed selection may include plain-space rows copied from a phone.
    if(template.booth===0&&template.title===1){
      rows=rows.map(row=>spaced(row)?text(row[0]).split(/\s(.*)/s,2):row);
    }
    data.sheet(rows,'',inferred?template:null);
    return {...data.state(),table:true}
  }
  // Decode only the visible sheets and shared strings. Bound declared and actual inflation separately.
  function zip(data) {
    const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
    const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true);
    let end=data.length-22;
    while(end>=Math.max(0,data.length-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==data.length))end--;
    if(end<Math.max(0,data.length-65557)||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))broken();
    let pos=u32(end+16),size=0,actual=0;
    if(pos+u32(end+12)!==end)broken();
    const n=u16(end+10),entries=new Map();
    if(n>512)huge();
    for(let i=0;i<n;i++) {
      if(pos+46>end||u32(pos)!==0x02014b50)broken();
      const len=u16(pos+28),cs=u32(pos+20),us=u32(pos+24),off=u32(pos+42),method=u16(pos+10);
      if(len>1024||off+30>u32(end+16)||pos+46+len>end)broken();
      const filename=new TextDecoder().decode(data.subarray(pos+46,pos+46+len));
      if(u16(pos+8)&1)fail('请先解除表格的打开密码，或从 CPP 重新导出。');
      size+=us;if(size>MAXUNPACK)huge();
      if(entries.has(filename))broken();
      entries.set(filename,{cs,us,off,method,crc:u32(pos+16)});
      pos+=46+len+u16(pos+30)+u16(pos+32);
    }
    if(pos!==end||!entries.has('xl/workbook.xml'))broken();
    const crcTable=Uint32Array.from({length:256},(_,v)=>{for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0);return v;});
    return async(name,optional=false)=>{
      if(optional&&!entries.has(name))return null;
      const entry=entries.get(name);if(!entry)broken();
      const {cs,us,off,method,crc}=entry;
      if(us>8*MB)huge();
      const base=off+30+u16(off+26)+u16(off+28);
      if(u32(off)!==0x04034b50||base+cs>u32(end+16)||u16(off+8)!==method||u16(off+6)&1)broken();
      const raw=data.subarray(base,base+cs);
      actual+=us;if(actual>MAXUNPACK)huge();
      let bytes=raw;
      if (method===8) {
        let inflater;
        try {inflater=new DecompressionStream('deflate-raw');}catch{}
        if(inflater&&typeof Blob.prototype.stream==='function'){
          const reader=new Blob([raw]).stream().pipeThrough(inflater).getReader();
          let cursor=0; bytes=new Uint8Array(us);
          while(true){
            const {done,value}=await reader.read();
            if(done)break;
            if(cursor+value.length>us){await reader.cancel();huge();}
            bytes.set(value,cursor);cursor+=value.length;
          }
          if(cursor!==us)broken();
        } else if(root.fflate?.inflateSync){
          // Older phone WebViews lack DecompressionStream. Keep a fixed output cap and verify CRC below.
          bytes=root.fflate.inflateSync(raw,{out:new Uint8Array(us+1)});
          if(bytes.length!==us)broken();
        } else fail('浏览器无法解压 Excel，请将表格另存为 CSV，或粘贴心愿单。');
      } else if(method!==0||us!==cs)broken();
      let sum=-1;for(let j=0;j<bytes.length;j++)sum=crcTable[(sum^bytes[j])&255]^(sum>>>8);
      if(((~sum)>>>0)!==crc)broken();
      const xml=decode(bytes,true);
      if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml))broken();
      let tags=0;for(let j=0;j<xml.length;j++)if(xml[j]==='<'&&++tags>330000)huge();
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      if(!doc.documentElement||doc.getElementsByTagNameNS('*','parsererror').length)broken();
      return doc;
    };
  }
  const tags=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
  const stringOf=node=>tags(node,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('');
  async function xlsx(data,result) {
    const read=zip(data);
    const book=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels');
    const sheets=new Map();
    for(const e of tags(rels,'Relationship')){
      if(e.getAttribute('TargetMode')==='External'||!/\/worksheet$/.test(e.getAttribute('Type')))continue;
      const target=e.getAttribute('Target').replace(/^\/?(?:xl\/)?(?:\.\/)?/,'');
      if(/^worksheets\/[^/\\]+\.xml$/.test(target))sheets.set(e.getAttribute('Id'),'xl/'+target);
    }
    const sharedDoc=await read('xl/sharedStrings.xml',true);
    const shared=sharedDoc?tags(sharedDoc,'si').map(stringOf):[];
    let rowCount=0,cellCount=0;const seen=new Set();
    for(const sheet of tags(book,'sheet')){
      if(/hidden/i.test(sheet.getAttribute('state')))continue;
      const id=Array.from(sheet.attributes).find(a=>a.localName==='id')?.value;
      const path=sheets.get(id);if(!path||seen.has(path))continue;
      seen.add(path);if(seen.size>32)huge();
      const sheetDoc=await read(path),rows=[];
      for(const r of tags(sheetDoc,'row')){
        if(++rowCount>10000)huge();
        const row=[];let index=-1;
        if(/^[1-9]\d{0,6}$/.test(r.getAttribute('r')))row.lineNumber=Number(r.getAttribute('r'));
        for(const c of tags(r,'c')){
          if(++cellCount>100000)huge();
          const ref=(c.getAttribute('r')||'').match(/^[A-Z]{1,3}/i)?.[0];
          index=ref?[...ref.toUpperCase()].reduce((p,x)=>p*26+x.charCodeAt(0)-64,0)-1:index+1;
          if(index>=160)continue;
          const kind=c.getAttribute('t'), value=c.getElementsByTagNameNS('*','v')[0]?.textContent||'';
          row[index]=kind==='inlineStr'?stringOf(c):kind==='s'?(shared[value]??''):kind==='e'?'':value;
        }
        rows.push(row);
      }
      result.sheet(rows,sheet.getAttribute('name')||'');
    }
  }
  async function parse(file) {
    if (!file||!file.size)fail('请选择非空的 CPP 心愿单。');
    if (file.size>MAXFILE)fail('文件超过 5 MB，请拆分后分批导入。');
    const ext=(file.name||'').toLowerCase().split('.').pop();
    if(!['xlsx','csv','tsv'].includes(ext))fail('请选择 .xlsx、.csv 或 .tsv 文件。旧版 .xls 请先另存为 .xlsx。');
    const result=collect();
    try{
      const data=new Uint8Array(await file.arrayBuffer());
      if(data.length>MAXFILE)huge();
      if(ext==='xlsx')await xlsx(data,result);
      else result.sheet(csvRows(data));
      return result.result();
    }catch(e) {
      if(e instanceof Error&&/^[\u4e00-\u9fff]|^CSV /.test(e.message))throw e;
      broken();
    }
  }
  root.CPImport=Object.freeze({parse,paste});
})(window);

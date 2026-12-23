function mapMenu(){
 modal('场地图与定位','<p>'+(!M?'当前使用 CP33 分区示意图。按摊位号前缀可定位到馆或片区，无法精确到单摊。':esc(M.name)+' · '+M.w+' × '+M.h)+'</p>'+
   button('choosePhoto','从相册选择场地图','btn primary wide','Image')+
   '<p>支持 JPG、PNG、WebP 图片。自选底图需要手动标记入口和摊位，可双指放大后定位。</p>'+
   button('placeStart','在图上设起点','btn wide','LocateFixed')+
   button('todo','查看待定位摊位（'+pending.length+'）','btn wide','MapPin')+
   (M?button('defaultMap','恢复 CP33 分区示意图','btn wide','RotateCcw'):'')+
   '<div class="tip">换底图将清除旧图上的手动标点和自定起点，保留心愿单。</div>')
}
async function readMap(file){
 if(!file)return;
 const r=++loadId;
 modal('正在读取场地图','<p>正在本机处理图片…</p>');
 try{
  const data=await CPMap.read(file);
  if(loadId!==r||!$('dlg').open)return;
  modal('使用这张场地图？','<img class="thumb" id="newmap" alt="地图预览"><p>'+esc(file.name)+' · '+data.w+' × '+data.h+'</p>'+
   '<p>'+(data.known?'已匹配 CP33 总图，可自动标注分区。':'请在图片上手动标记入口与摊位，完成后再查看路线。')+'</p>'+
   (S.custom||Object.keys(S.pins).length?'<p>应用后将清除旧图手动标点和起点。</p>':'')+
   end(button('close','取消'),button('confirm','使用这张图','btn primary')));
  $('newmap').src=data.src;
  actions.confirm=()=>{
    installMap({...data,name:file.name,page:1});
    modal('核对场地图','<p>'+(data.known?'可定位到馆或片区，请以现场标识为准。':'点「标记入口」后在图上轻触起点。再点清单中的摊位号，逐一标记位置。')+'</p>'+
    end(button('close','查看地图'),!start?button('placeStart','标记入口','btn primary'):pending.length?button('firstPin','定位第一摊','btn primary'):''))
  }
 }catch(e){if(r===loadId){mapMenu();error(e)}}
}
function exportMenu(){
 if(!S.items.length)return toast('请先添加摊位或导入心愿单。');
 if(!ordered.length)return visitHistory();
 const count=groups.filter(g=>g.pos&&!g.done).length;
 modal('保存地图', '<p>'+count+' 摊已定位 · '+pending.length+' 摊待定位 · '+visited.length+' 摊已逛</p>'+
 (!S.boothsOnly&&trip.length?button('png','生成路线图','btn primary wide','Route'):'')+
 (count?button('boothPng','仅摊位图 · 无路线',S.boothsOnly?'btn primary wide':'btn wide','MapPinned'):'<div class="tip">先给摊位标记位置，即可生成地图。</div>')+
 button('txt','查看文字清单','btn wide','ListOrdered')+
 '<p>圆点字母对应下方索引，同片区或相邻摊位会合并显示。生成后可预览或保存到相册。</p>')
}


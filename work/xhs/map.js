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


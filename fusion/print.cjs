'use strict';

// Patch only the map layer. The 030 work index, page splitting, mobile preview,
// desktop PNG/ZIP download and handling of unplaced items stay in ExportMap.
module.exports = function patchPrint(edit) {
  edit('export-map.js',
    [/    const route=only\?null:journey\(\)[\s\S]*?(?=    const \{keys,pins\}=place\()/,
`    const route=only?null:journey();
    const mapW=1644,mapH=1618,sc=Math.min(inner/mapW,1480/mapH);
    const x0=(width-mapW*sc)/2,y0=178;
    // Host coordinates are still 1120 by 840. Scale each axis independently.
    const sx=mapW*sc/W,sy=mapH*sc/H;
    const px=p=>x0+p.x*sx,py=p=>y0+p.y*sy;
    const rect={top:y0-20,left:x0-20,bottom:y0+mapH*sc+20,right:x0+mapW*sc+20};
    const reserve=[];
    // Keep the white-outlined letter badges away from the hall captions.
    for(const [x,y] of [[1315,1094],[1316,524],[1107,315],[536,315],
        [328,524],[328,1094],[536,1303],[1107,1303],[822,809]]){
      reserve.push({x:x0+x*sc,y:y0+y*sc,w:x===822?136:100,h:66});
    }
    let from=null;
    if(!only){
      // A visited booth and a custom origin both use linked booth positions.
      // Ticket IDs 0/1/2 match the first vertex in linkedTraces().
      const here=start.booth?CPLinked.position(start.booth):
        start.id==='own'&&S.custom?.linked?CPLinked.position(S.custom.linked):null;
      const [x,y]=[[1283,1477],[1386,265],[1421,809]][Number(start.id)]||[822,809];
      from={...start,x:W*(here?.x??x/mapW),y:H*(here?.y??y/mapH)};
      reserve.push({x:px(from),y:py(from),w:74,h:74});
    }
`],
    [/    let source=M\?\.src;[\s\S]*?(?=    return \{only,route,info,from,)/,
      '    const source=CPLinked.print(only);\n'],
    ['return {only,route,info,from,notes,nextKey,','return {only,notes,nextKey,'],
    ['px,py,closed,keys,pins,plaques,sheets:pages(rows)','px,py,keys,pins,sheets:pages(rows)'],
    ['const {only,route,from,info,nextKey,px,py,pins,sc,x0,y0,mapW,mapH,closed}=v;',
      'const {only,nextKey,pins,sc,x0,y0,mapW,mapH}=v;'],
    [/    if\(!only\)\{\n      c\.save\(\);c\.textBaseline='alphabetic';[\s\S]*?(?=    for\(const pin of pins\))/,
      '    // The linked image includes all walking lines and the origin label.\n'],
    ['蓝线下一段  ·  虚线后续  ·  以现场通行为准','红色虚线为路线  ·  金星为下一站  ·  通行以现场为准'],
    ['图中位置按片区示意，具体摊位以现场为准。','联图 cn：pigeonry  ·  摊位位置及通道以现场为准。']
  );
};

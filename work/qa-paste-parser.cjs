'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
const src=name=>fs.readFileSync(path.join(__dirname,'cp33-release/src',name+'.js'),'utf8');
const context={};context.window=context;
const parse=vm.runInNewContext([src('read'),src('importer'),src('cpp-flow').split('// SHARED_CPP_FLOW')[1],'readWishText'].join('\n;\n'),context);
const cases=[
['bare','壹B82\n壹D34\n贰W36'],
['short','壹B82 《书名123》\n壹B82 没有空格的作品\n贰W36，作品，热度：23\n缺号条目\n捌A24'],
['two lines','壹B82\n《书名》\n壹D34\n第二件'],
['spaces','壹B82 有 空格的标题 2026\n壹D34 无热度 40'],
['spaces table','摊位号 作品名 热度\n壹B82 作品 100\n壹D34 另一件 251'],
['csv','名称,摊号,热度,社团,单价\n"第一,本",壹B82,36,作者,46\n第二本,贰W36,1.2万,社团,30\n标题,待定,123,未知,89'],
['tsv','作品名\t展位号\t热度\t社团\t单价\n第一本\t壹B82\t36\t社团\t46\n第一本\t壹B82\t36\t社团\t46\n第二本\t贰W36\t1.2万\t社团\t30\n缺号条目\t待定\t123\t未知\t89'],
['table tabs','摊位号\t展品名称\t类型\t热度\t筹备状态\t原作\t社团名称\n壹B82\t"书名\n这一行"\t漫画\t600\t筹备中\t原作\t社团\n待定\t未定作品\t漫画\t999\t筹备中\t原作\t社团'],
['official split','COMICUP 33\n共 2 件展品\n摊位号\n展品名称\n类型\n热度\n筹备状态\n原作\n社团名称\n壹B82\n一本书\n漫画\n203\n准备中\n原作一\n社团甲\n贰W36\n第二本\n漫画\n880\n准备中\n原作二\n社团乙'],
['cols no header','壹B82\t作品一\t漫画\t200\t准备中\t原作\t社团\n壹D34\t作品二\t漫画\t111\t准备中\t原作\t社团'],
['card','展品名称：作品一\n社团名称：社团甲\n热度：120\nCOMICUP 33【壹B82】\n展品名称：作品二\nCOMICUP 33【贰W36】'],
['labels','作品名：作品一 摊位号：壹B82 热度：980\n作品名：作品二 摊位号：贰W36'],
['labeled vertically','摊位号：壹B82\n作品名：作品一\n社团：社团甲\n热度：880\n作品名：作品二\n摊位号：贰W36'],
['no gap','壹B82《作品一》\n贰W36【作品二】\n【贰W36】作品三'],
['phone','13888888888\n123456\n售价 80\nCP33\n错行\n壹D34 应导入'],
['mix','壹B82 《书名》\n待定 作品\n贰W36\t第二本\t128\n作品名：作品三\n摊位号：捌A24'],
['hinted','壹B82 作品一 热度：123 社团：甲\n贰W36 作品二 价格：30 热度：2.4万'],
['dupe','壹B82 作品一\n壹B82 作品一\n壹B82 作品二'],
['quote','摊位号\t作品名\n壹B82\t《未完的123》\n壹D34\t"Hello ""World"""'],
['other','COMICUP 32\n壹B82 其他展会\nCOMICUP 33\n壹D34 本展会'],
['comma-no-header','壹B82,作品一\n贰W36,作品二'],
['hidden','\uFEFF展品名\t摊位号\n作品 A\t一号馆B82\n作品 B\t１Ｄ３４\n！\t暂无'],
['number','壹B82 32 1080p 第3版'],
['invalid','摊位号\t作品名\nOOO\t无效作品\n待定\t无效作品二'],
['url','https://example.com/abc?aa=123'],
];
for(const [k,s] of cases){
 try{const d=parse(s);console.log(k,JSON.stringify(d.items.map(a=>[a.booth,a.title,a.heat??null,a.circle||'',a.price??null])),d.duplicates||0,d.skipped||0)}catch(e){console.log(k,'!!!',e.message)}
}

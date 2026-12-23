'use strict';
const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'cp33-release','assets','bunny');fs.mkdirSync(dir,{recursive:true});
const ink='#273149',ivory='#fffefa',blush='#ff8da6';
const shape=(d,fill='none',width=2.8,line=ink)=>`<path d="${d}" stroke="${width?line:'none'}" stroke-width="${width}" fill="${fill}"/>`;
const flat=(d,c)=>shape(d,c,0);
const group=(trans,inner)=>`<g transform="${trans}">${inner}</g>`;
const tilt=(angle,inner,x=32,y=30)=>group(`rotate(${angle} ${x} ${y})`,inner);
const oval=(cx,cy,rx,ry,c=ivory,s=0)=>`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" stroke-width="${s}" fill="${c}"/>`;
const star=(x,y,r=1,c='#ffbd38')=>group(`translate(${x} ${y}) scale(${r})`,flat('M0-6Q1-1 5 0Q1 1 0 6Q-1 1-5 0Q-1-1 0-6',c));
const paw=(x,y,a=-15)=>tilt(a,oval(x,y,4.7,4,ivory,2.4),x,y);
const eyes={
 smile:'M23.6 25v2.6M39.8 25v2.6',
 wink:'M23.5 25v2.7M41.8 24.5l-4.2 2.4 4 1.1',
 joy:'M21.8 27q2-5 5 0M37 27q2.5-5 5 0',
 happy:'M21 24.7l4.6 2-4.3 1.5M40.2 25v2.5'
};
function bunny(mood='smile',a=0,style='upright'){
 const ears={
 upright:'M19 16C13 3 19 0 24 5Q28 9 29 14L35 14C37 0 47 0 47 8Q47 13 44 16',
 floppy:'M19 16C16 6 6 16 8 10Q11 2 21 5Q27 7 29 14L35 14C35 2 45-2 46 8L44 16',
 spread:'M19 16C5 4 17-3 28 14L35 14C44-4 55 4 44 16'
 };
 const pink={
 upright:'M20.5 8 23 13M41.9 7.4 40 13',
 floppy:'M14 9q6-2.8 9.3 3.4M41 7 40 12',
 spread:'M17 8.7 22 13M44 9 40 13'
 };
 return tilt(a,
 shape(ears[style]+'C55 20 56 35 46 39Q32 45 17 39C8 35 8 21 19 16Z',ivory)+
 flat('M12 29C17 41 47 40 51.5 29Q49 41 32 40.6Q13 41 12 29','#f2e9ef')+
 shape(pink[style],'none',3.1,'#ffb4bf')+
 oval(18.8,31,4,2.5,blush)+oval(45,31,4,2.5,blush)+
 shape(eyes[mood],'none',3.3)+
 (mood==='joy'?shape('M29 30h6q-3 9-6 0Z','#ff8992',1.8):shape('M29.5 30q2.4 3.5 5 0','none',2.25))
 )
}
function out(name,bits,sw=2.8){
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${bits}</svg>\n`;
 fs.writeFileSync(path.join(dir,name+'.svg'),svg);
}
const paws=(y)=>paw(17,y)+paw(47,y,15);
// Mint metro car. The little rabbit is visible behind the windshield.
out('train',
 star(6,16,.95)+star(58,8,.75,'#36c796')+
 shape('M18 52l-6 8m34-8 6 8M16 58h32','none',3.2)+
 shape('M9 47V25Q9 14 20 14H44Q55 14 55 25V47Q55 54 47 54H17Q9 54 9 47Z','#49daac')+
 shape('M14 36V25Q14 19 21 19H43Q50 19 50 25V36Z','#d9faff',2.2)+
 group('translate(5 1) scale(.84)',bunny('smile',-4,'upright'))+
 shape('M9 35H55V47Q55 54 47 54H17Q9 54 9 47Z','#59e3ac')+
 flat('M11 44Q27 53 53 44V48Q52 53 46 52.5H18Q11 53 11 47','#18b883')+
 oval(18.5,44,3.7,3.7,'#ffef90',2)+oval(45.5,44,3.7,3.7,'#ffef90',2)+
 shape('M28 44h8','none',3)+shape('M3.5 27v6M60.5 27v6','none',3.4)
);
out('ticket',
 star(55,13,1.1)+star(7,22,.72,'#52b6ff')+
 bunny('wink',-8,'upright')+
 tilt(-10,shape('M8 35H55Q58 35 58 38V42C52 43 52 49 58 50V54Q58 57 55 57H8Q5 57 5 54V50C11 49 11 43 5 42V38Q5 35 8 35Z','#72c5ff')+
 flat('M7 51Q27 56 56 49V55H7Z','#3994fc')+
 shape('M43 38v3m0 4v2m0 4v3','none',2,'#255899')+
 flat('M26 38 29 43 35 44 30.5 48 31.5 53 26 50 20 53 21 47.5 17 44 23 43Z','#fff')+
 paws(35))
);
const heart='M32 55C28 52 20 49 21 43C22 37 29 37 32 42C36 36 43 38 43 44Q43 49 32 55Z';
out('book',star(57,17,.97,'#ff9bbb')+star(7,10,.82)+
 bunny('joy',4,'spread')+
 shape('M9 33Q20 31 32 39Q44 31 55 33V52H9Z','#fff5dd',2.5)+
 shape('M5 36Q17 35 32 42Q47 35 59 36L57 56Q45 55 32 61Q19 55 7 56Z','#ff719c')+
 flat('M33 43Q46 37 57 37L56 54Q45 54 33 59Z','#f94d80')+
 shape('M32 43V59','none',2.2)+
 group('translate(25 14) scale(.61)',flat(heart,'#fff'))+
 paw(10,42,-18)+paw(54,42,18)
);
out('upload',star(52,8,.84,'#a384ff')+star(6,17,1)+
 group('translate(-1 1)',bunny('happy',6,'floppy'))+
 tilt(4,shape('M6 38 22 34 39 39 55 34 59 54 41 60 23 55 5 60Z','#c5afff')+
 flat('M22 36 39 40 41 58 23 54Z','#9871ee')+
 shape('M22 36 23 54M39 40 41 58','none',1.9,'#65519f')+
 shape('M11 51 17 45 24 48 31 43 37 46','none',2.8,'#fff')+
 paw(13,37,-25))+
 shape('M43 49V40H37L49 26 61 40H55V49Z','#925aff',2.7)+
 shape('M49 34v8','none',2.4,'#efeaff')
);
out('save',star(56,14,.9)+star(8,29,.6,'#fa9b41')+
 bunny('smile',-5,'floppy')+
 shape('M5 42 11 34H53L59 42V55Q59 59 54 59H10Q5 59 5 55Z','#ffc451')+
 shape('M6 42H58','none',2.4)+
 flat('M7 53Q27 57 57 52V56Q57 58 53 57.5H11Q7 58 7 55Z','#ff8c2a')+
 paw(13,36,-26)+paw(51,36,26)+
 shape('M27 35H37V44H43L32 55 21 44H27Z','#fffefa',2.45)
);
// Bottom navigation uses fewer details and heavier strokes for small sizes.
const navHead=(mood='smile',tilt=0)=>group('translate(-3 0) scale(1.08)',bunny(mood,tilt,'upright'));
out('map',navHead('smile',-4)+shape('M5 38 22 34 40 40 58 34 59 55 42 61 23 55 5 60Z','#82caff',3.4)+
 flat('M23 36 39 41 41 59 23 54Z','#3680f7')+shape('M22 36 23 54M40 41 41 59','none',2.4)+shape('M10 51l7-6 14 5L50 42','none',3.8,'white'));
out('wish',navHead('wink',5)+group('translate(-17 -21) scale(1.53)',shape(heart,'#ff6c97',2.1))+shape('M21 48q-1-4 3-4','none',2.7,'white')+paw(14,46,-30)+paw(49,46,30));
out('route',navHead('smile',-2)+shape('M12 36H41V30L59 46 41 61V55H12Q7 55 7 51V40Q7 36 12 36Z','#4fd3a9',3.25)+shape('M22 45h16','none',3.7,'white')+paw(16,36,-20));
out('tools',navHead('joy',5)+shape('M6 46Q6 39 12 39H52Q58 39 58 46V55Q58 60 52 60H12Q6 60 6 55Z','#ffb252',3.3)+shape('M7 48H57','none',2.7)+shape('M27 46H37V53H27Z','#fff',2.6)+shape('M43 38 49 29Q44 20 52 16L53 23 60 21Q62 30 54 32L50 38Z','#d3dfff',2.8)+paw(15,39,-16));
out('flag',star(9,18,.86)+shape('M9 51Q9 36 23 36T37 51V54Q37 60 23 60T9 51Z',ivory)+group('translate(-2 6) scale(.89)',bunny('wink',-3))+
 shape('M44 59 48 9','none',3.25)+shape('M47 12Q56 11 62 17L60 30Q51 24 46 26Z','#4089ff')+
 flat('M54 15 55 18 58 20 55 21 54 24 52 21 49 20 52 18Z','#fff')+paw(42,43,17)+paw(16,55,-15));

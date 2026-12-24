'use strict';
// Chrome/WebView 61 fallback for native APIs used by this build.
(()=>{
  const supply=(obj,key,method)=>{if(!(key in obj))Object.defineProperty(obj,key,{value:method,writable:true,configurable:true})};
  supply(window,'globalThis',window);
  supply(String.prototype,'trimStart',function(){return this.replace(/^\s+/,'')});
  supply(String.prototype,'trimEnd',function(){return this.replace(/\s+$/,'')});
  supply(Object,'hasOwn',(obj,name)=>Object.prototype.hasOwnProperty.call(obj,name));
  supply(Object,'fromEntries',pairs=>{const out={};for(const [key,val] of pairs)Object.defineProperty(out,key,{value:val,enumerable:true,writable:true,configurable:true});return out});
  supply(Array.prototype,'at',function(i){i=Math.trunc(+i)||0;return this[i<0?this.length+i:i]});
  supply(Array.prototype,'flat',function(depth=1){const out=[];for(const item of this){if(depth&&Array.isArray(item)){for(const val of item.flat(depth-1))out.push(val)}else out.push(item)}return out});
  supply(Array.prototype,'flatMap',function(fn,context){return this.map(fn,context).flat()});
  supply(String.prototype,'matchAll',function*(regex){const re=new RegExp(regex.source,regex.flags.includes('g')?regex.flags:regex.flags+'g');let hit;while((hit=re.exec(String(this)))!==null){yield hit;if(!hit[0].length)re.lastIndex++}});
  supply(String.prototype,'replaceAll',function(key,value){return key instanceof RegExp?this.replace(key,value):this.split(key).join(value)});
  supply(Element.prototype,'replaceChildren',function(...kids){this.textContent='';this.append(...kids)});
  supply(HTMLFormElement.prototype,'requestSubmit',function(button){if(button)return button.click();const b=this.querySelector('[type=submit]');if(b)b.click();else if(this.reportValidity())this.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))});
  supply(Blob.prototype,'arrayBuffer',function(){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsArrayBuffer(this)})});
  if(typeof window.ResizeObserver!=='function'){
    window.ResizeObserver=class{
      constructor(fn){this.fn=fn}
      observe(el){
        let w,h;
        const watch=()=>{const a=el.clientWidth,b=el.clientHeight;if(w!==a||h!==b){w=a;h=b;this.fn([{target:el,contentRect:el.getBoundingClientRect()}])}};
        const queue=()=>{if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=null;watch()})};
        this.resize=queue;
        this.m=new MutationObserver(queue);
        for(let p=el;p;p=p.parentElement)this.m.observe(p,{attributes:true,childList:true});
        addEventListener('resize',queue);queue()
      }
      disconnect(){if(this.m)this.m.disconnect();removeEventListener('resize',this.resize);cancelAnimationFrame(this.frame)}
    }
  }
  const probe=document.createElement('div');
  probe.style.cssText='position:absolute;left:-300px;top:-300px;display:flex;flex-direction:column;row-gap:1px;';
  probe.append(document.createElement('i'),document.createElement('i'));document.body.appendChild(probe);
  document.documentElement.classList.toggle('needFlexSpace',probe.scrollHeight!==1);
  probe.remove();
  // Older WebKit has no modal dialog implementation. The full map can
  // remain underneath the wish editor, so restore focus to the right layer.
  for(const dialog of document.querySelectorAll('dialog')){
    if(typeof dialog.showModal==='function'&&typeof dialog.close==='function')continue;
    const shade=document.createElement('div');
    shade.className='miniShade';shade.hidden=true;dialog.before(shade);
    if(dialog.id==='bigMap')shade.style.zIndex='79';
    dialog.classList.add('miniDialog');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
    Object.defineProperty(dialog,'open',{configurable:true,get(){return this.hasAttribute('open')}});
    let previous=null;
    dialog.showModal=function(){
      if(this.open)return;
      previous=document.activeElement;
      this.setAttribute('open','');shade.hidden=false;
      const button=this.querySelector('[autofocus],.close');
      if(button)button.focus();
    };
    dialog.close=function(){
      if(!this.open)return;
      this.removeAttribute('open');shade.hidden=true;
      if(previous&&previous.isConnected)previous.focus();
      this.dispatchEvent(new Event('close'));
    };
    shade.onclick=()=>{const btn=dialog.querySelector('.close,#exitMap');if(btn)btn.click()};
    dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();shade.click()}});
  }
})();


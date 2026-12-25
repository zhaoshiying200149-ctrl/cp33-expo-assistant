'use strict'
async function compressLocalPhoto(file,avatarOnly=false) {
    if(!file.type.startsWith('image/')||file.size>16000000)throw Error('请选择 16 MB 以内的照片')
    const image=new Image(), url=URL.createObjectURL(file)
    try {
      image.src=url
      await image.decode()
      const canvas=document.createElement('canvas')
      const w=image.naturalWidth,h=image.naturalHeight
      const crop=avatarOnly?Math.min(w,h):0
      const ctx=canvas.getContext('2d')
      let last=0
      for(const edge of avatarOnly?[320,240]:[1600,1280,960,720]){
        const scale=Math.min(1,edge/(crop||Math.max(w,h)))
        if(last===scale)continue
        last=scale
        canvas.width=Math.max(1,Math.round((crop||w)*scale))
        canvas.height=Math.max(1,Math.round((crop||h)*scale))
        ctx.fillStyle='#fff'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(image,crop?(w-crop)/2:0,crop?(h-crop)/2:0,crop||w,crop||h,0,0,canvas.width,canvas.height)
        for(const quality of [.86,.8,.72,.65]){
          const result=canvas.toDataURL('image/jpeg',quality)
          if(result.length<(avatarOnly?130000:465000))return result
        }
      }
      throw Error()
    } catch {throw Error('这张照片无法处理，请换一张较小的图片')}
    finally {URL.revokeObjectURL(url)}
  }

function createBoardUI({host, places, stats, refresh}) {
  const {el,esc,modal,ic} = host
  const api = typeof CP33_BOARD_URL==='string'?CP33_BOARD_URL:'/api/community/'
  let adminSession=''
  const img = id => api+'photo?id='+id
  const photoLink = (id,description) => '<a href="'+img(id)+'" target="_blank" rel="noopener" aria-label="打开大图"><img loading="lazy" alt="'+description+'" src="'+img(id)+'&amp;size=thumb"></a>'
  const inner = el('inner')
  const dialog = el('dlg')
  const btn = (act,text,kind='') => '<button type="button" class="cbButton '+kind+'" data-cb="'+esc(act)+'">'+text+'</button>'
  const page = () => inner.querySelector('.cbPage')
  const current = node => node && node.isConnected && dialog.open
  const date = stamp => new Date(stamp).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
  async function request(url,data) {
    let r
    try {
      const admin = url.startsWith('admin/')
      const headers = {'Content-Type':'application/json','X-CP33':'board'}
      if(admin && adminSession)headers['X-CP33-Admin']=adminSession
      r = await fetch(api+url,data?{method:'POST',headers,body:JSON.stringify(data),redirect:'error'}:{cache:'no-store'})
      if(admin && r.ok){
        const value=r.headers.get('X-CP33-Admin')
        if(value==='logout')adminSession=''
        else if(value && /^[a-f0-9]{64}$/.test(value))adminSession=value
      }
    } catch {}
    if (!r?.headers.get('Content-Type')?.includes('application/json')) throw Error('暂时连接不上留言服务，请联网后再试')
    const result = await r.json()
    if (!r.ok) throw Object.assign(Error(result.error),{status:r.status})
    return result
  }
  function show(title,html,actions={}) {
    hideCard()
    modal(title,'<section class="cbPage">'+html+'<div class="cbError" role="alert"></div></section>')
    const root = page()
    root.onclick = async event => {
      const button = event.target.closest('[data-cb]')
      const action = button?.dataset.cb
      if (!action || !Object.hasOwn(actions,action)) return
      root.querySelector('.cbError').textContent=''
      button.disabled=true
      try { await actions[action](button) }
      catch(e) { if(current(root)) root.querySelector('.cbError').textContent=e.message }
      finally { button.disabled=false }
    }
    return root
  }
  // Only public, first-page thread JSON lives in this per-tab cache. Never cache forms.
  const recent=new Map()
  async function load(title,url,render,cacheKey) {
    const previous=recent.get(cacheKey)
    if(previous && Date.now()-previous.time<60000){
      render(previous.data)
      const cached=page()
      let touched=false
      for(const event of ['pointerdown','input','keydown','focusin','wheel'])cached.addEventListener(event,()=>{touched=true},{once:true})
      try {
        const data=await request(url)
        if(recent.get(cacheKey)!==previous)return
        remember(cacheKey,data)
        if(current(cached)&&!touched&&data.total!==previous.data.total)render(data)
      }catch(e){
        if(e.status===404){
          recent.delete(cacheKey)
          if(current(cached))show(title,'<p>帖子已删除</p>')
        }else if(current(cached))cached.querySelector('.cbError').textContent='暂时离线，显示最近查看的留言'
      }
      return
    }
    const root = show(title,'<p class="cbMuted" role="status">读取中…</p>')
    try {
      const data = await request(url)
      if(cacheKey)remember(cacheKey,data)
      if (current(root)) render(data)
    } catch(e) {
      if (current(root)) show(title,'<p>'+esc(e.message)+'</p>'+btn('retry','重试'),{retry:()=>load(title,url,render,cacheKey)})
    }
  }
  function remember(key,data){
    recent.delete(key)
    recent.set(key,{data,time:Date.now()})
    if(recent.size>12)recent.delete(recent.keys().next().value)
  }
  function avatar(id){
    if(typeof id==='number')return '<img class="cbAvatar" alt="" src="'+img(id)+'">'
    const girl=id==='pink'
    return '<span class="cbAvatar cbBunny '+(girl?'pink':'blue')+'" aria-hidden="true"></span>'
  }
  const author = p => '<button type="button" class="cbAuthor" data-person="'+p.author+'" aria-label="查看 '+esc(p.cn)+' 的名片">'+avatar(p.avatar)+'<strong>'+esc(p.cn)+'</strong></button>'
  // Keep the reading position and draft intact. Each preview belongs to this post only.
  let preview
  const hideCard = () => {preview?.remove();preview=null}
  dialog.addEventListener('close',hideCard)
  dialog.addEventListener('keydown',e=>{
    if(preview&&e.key==='Escape'){e.preventDefault();e.stopPropagation();hideCard()}
  },true)
  dialog.addEventListener('cancel',e=>{if(preview){e.preventDefault();hideCard()}})
  document.addEventListener('pointerdown',e=>{
    if (!e.target.closest('.cbCard,[data-person]')) hideCard()
  },true)
  inner.addEventListener('click',async e=>{
    const who=e.target.closest('[data-person]')
    if (!who) return
    const same=preview?.previousElementSibling===who
    hideCard()
    if(same)return
    const card=preview=document.createElement('aside')
    card.className='cbCard'
    card.setAttribute('role','status')
    card.textContent='读取名片…'
    who.after(card)
    const box=who.closest(".cbFeed").getBoundingClientRect(), anchor=who.getBoundingClientRect()
    const above=anchor.top-box.top,below=box.bottom-anchor.bottom
    if(below<245&&above>below)card.classList.add('above')
    card.style.maxHeight=Math.max(85,Math.min(260,Math.max(above,below)-8))+'px'
    try {
      const user=await request('profile?id='+who.dataset.person)
      card.innerHTML='<div>'+avatar(user.avatar)+'<b>'+esc(user.cn)+'</b><button type="button" aria-label="收起名片">'+ic('X')+'</button></div><p>'+esc(user.card||'')+'</p>'+
        '<div class="cbCardPics">'+(user.images||[]).map(id=>photoLink(id,'名片照片')).join('')+'</div>'
      card.querySelector('button').onclick=hideCard
      // A pre-upgrade edit might still be private on this browser. Only its owner
      // can choose to publish those photos. A matching CN alone never grants access.
      const mine=localProfile()
      if(mine?.images?.length&&!mine.ref&&!user.images?.length&&preview===card){
        const own=await request('card/status',{device:mine.device,author:Number(who.dataset.person)}).catch(()=>null)
        if(own?.owns&&preview===card){
          const sync=document.createElement('button')
          sync.type='button'
          sync.className='cbSync'
          sync.textContent='公开本机保存的名片和照片'
          sync.onclick=async()=>{
            sync.disabled=true
            try{
              await syncCard(mine)
              if(preview===card){hideCard();who.click()}
            }catch{sync.disabled=false;sync.textContent='同步失败，点此重试'}
          }
          card.append(sync)
        }
      }
    } catch(e){card.textContent=e.message}
  })
  function photoPicker(root,avatarOnly=false,select,initial=[]) {
    const input=root.querySelector(avatarOnly?'.cbFaces input[type=file]':'input[type=file]:not(.cbFaces input)'),save=root.querySelector('[data-cb=save]')
    let images=initial.slice(0,3)
    if(images.length)render()
    input.onchange=async()=>{
      const files=Array.from(input.files)
      if(!files.length)return
      const hint=root.querySelector('.cbError')
      if(root.dataset.processing)return
      root.dataset.processing='1'
      save.disabled=input.disabled=true
      hint.textContent=''
      try {
        if(files.length+images.length>3&&!avatarOnly)throw Error('最多添加 3 张照片')
        const added=[]
        for(const f of files)added.push(await compressLocalPhoto(f,avatarOnly))
        images=avatarOnly?added:images.concat(added)
        if(avatarOnly){select(images[0]);root.querySelector('.cbPortrait').innerHTML='<img alt="头像预览" src="'+images[0]+'">'}
        else render()
      } catch(e){hint.textContent=e.message}
      finally {delete root.dataset.processing;input.value='';input.disabled=save.disabled=false}
    }
    function render(){
      const container=root.querySelector('.cbPreviews')
      container.innerHTML=images.map(src=>'<button type="button" aria-label="移除照片"><img alt="" src="'+esc(src)+'"><span>×</span></button>').join('')
      Array.from(container.children).forEach((b,i)=>b.onclick=()=>{images.splice(i,1);render()})
    }
    return ()=>images
  }
  const storageKey='cp33.community.signature.v1'
  function localProfile(){
    try {
      const value=JSON.parse(localStorage.getItem(storageKey))
      if(value?.cn && typeof value.cn==='string' && typeof value.avatar==='string' && /^[0-9a-f]{32}$/.test(value.device))return value
    }catch{}
    return null
  }
  async function syncCard(profile){
    const {ref}=await request('card/save',profile)
    if(ref&&JSON.stringify(localProfile())===JSON.stringify(profile)){
      localStorage.setItem(storageKey,JSON.stringify({...profile,ref}))
    }
    return !!ref
  }
  function account(next) {
    const user=localProfile()||{}
    let chosen=user.avatar||'blue'
    const root=show('个人资料','<div class="cbNotice">'+esc(profilePrivacyNotice)+'</div>'+
      '<label>CN · 必填<input maxlength="24" placeholder="大家怎么称呼你" value="'+esc(user.cn||'')+'"></label>'+
      '<div class="cbFaces">'+['blue','pink'].map(key=>'<button type="button" data-bunny="'+key+'" aria-label="'+(key==='pink'?'蝴蝶结兔子头像':'领结兔子头像')+'" aria-pressed="'+(chosen===key)+'">'+avatar(key)+'</button>').join('')+
      '<label class="cbUpload"><span class="cbPortrait">'+(chosen.startsWith('data:image/jpeg;base64,')?'<img src="'+esc(chosen)+'" alt="">':ic('Plus'))+'</span>自选头像<input type="file" accept="image/*"></label></div>'+
      '<label>个人名片 · 选填<textarea maxlength="180" rows="3" placeholder="喜欢的作品、想逛的摊位…">'+esc(user.card||'')+'</textarea></label>'+
      '<div class="cbPreviews"></div><label class="cbUpload">'+ic('Image')+'添加名片照片（最多 3 张）<input type="file" accept="image/*" multiple></label>'+
      '<div class="cbBar">'+btn('save',next?'保存并继续发言':'保存资料','primary')+'</div>',{
        save:async()=>{
          const cn=root.querySelector('input[maxlength]').value.trim(),card=root.querySelector('textarea').value.trim()
          if(!cn)throw Error('请先填写 CN')
          const profile={cn,card,avatar:chosen,images:cardPhotos(),device:user.device||newNonce()}
          try {
            localStorage.setItem(storageKey,JSON.stringify(profile))
          } catch {throw Error('浏览器无法保存资料，请允许本机存储后再试')}
          let published=false
          if(user.device){
            try{
              const status=await request('card/status',{device:user.device})
              if(status.published)published=await syncCard(profile)
            }catch{throw Error('已保存到本机，公开名片未同步。请联网后再次保存。')}
          }
          if(!current(root))return
          if(next)next()
          else {host.close();host.toast(published?'已更新旧帖中的公开名片':'资料已保存在本机')}
        }
      })
    const select=value=>{
      chosen=value
      for(const button of root.querySelectorAll('[data-bunny]'))button.setAttribute('aria-pressed',String(button.dataset.bunny===value))
      root.querySelector('.cbUpload').classList.toggle('chosen',value.startsWith('data:'))
    }
    for(const button of root.querySelectorAll('[data-bunny]'))button.onclick=()=>select(button.dataset.bunny)
    select(chosen)
    photoPicker(root,true,select)
    const cardPhotos=photoPicker(root,false,null,user.images||[])
  }
  const previewText = count => '当前已有'+count.messages+'条讨论，'+count.threads+'个帖子'
  let managing=false
  async function admin(){
    const root=show('留言板管理','<p>正在检查登录状态…</p>')
    try{
      const session=await request('admin/status',{})
      if(!current(root))return
      managing=session.active
      if(managing){
        show('留言板管理','<p class="cbNotice">已登录。打开任意公告、场馆或街道主帖，即可置顶或删除该帖。</p>'+
          '<div class="cbBar">'+btn('logout','退出管理','text')+btn('open',places.get('all').name,'primary')+'</div>',{
            open:()=>board('all'),
            logout:async()=>{await request('admin/logout',{});managing=false;host.close();host.toast('已退出管理')}
          })
        return
      }
      const panel=show('管理员登录','<label>账号<input name="login" autocomplete="username" value="admin"></label>'+
        '<label>密码<input type="password" autocomplete="current-password" maxlength="256"></label>'+
        '<div class="cbBar cbLogin">'+btn('login','登录','primary')+'</div>',{
          login:async()=>{
            const login=panel.querySelector('[name=login]').value
            const password=panel.querySelector('[type=password]').value
            await request('admin/login',{login,password})
            managing=true
            if(current(panel))board('all')
          }
        })
      panel.querySelector('[type=password]').onkeydown=e=>{if(e.key==='Enter')panel.querySelector('[data-cb=login]').click()}
    }catch(e){if(current(root))root.querySelector('.cbError').textContent=e.message}
  }
  function board(key,locate=false) {
    const place=places.get(key)
    if(!place)return
    if(locate)place.locate()
    if(place.booth)return thread(key)
    const title=key==='all'?place.name:place.name+' · 留言板'
    const url='board?board='+encodeURIComponent(key)
    return load(title,url,({topics,cap,total,next})=>{
      const actions={create:()=>compose(key),locate:()=>{host.close();place.locate()},reload:()=>board(key)}
      let content='<div class="cbBoardTools">'+btn('locate',ic('MapPin')+'定位','text')+btn('reload','刷新','text')+
        '<span>'+total+' / '+cap+'</span>'+(total<cap?btn('create',ic('Plus')+'发帖','primary'):'<b>主帖已满</b>')+'</div>'
      const children=key==='all'?[]:place.children.filter(k=>stats(k).messages).sort((a,b)=>stats(b).messages-stats(a).messages)
      if(children.length){
        content+='<details class="cbRelated"><summary>下属区域讨论 · '+children.length+' 处</summary>'
        for(const child of children){
          actions[child]=()=>board(child,true)
          content+=btn(child,esc(places.get(child).name)+' · '+stats(child).messages+' 条')
        }
        content+='</details>'
      }
      function cards(rows){
        return rows.map(topic=>{
          actions['t'+topic.id]=()=>thread(key,topic.id)
          return btn('t'+topic.id,'<strong>'+(topic.pinned?'<em>置顶</em>':'')+esc(topic.title)+'</strong><span>'+esc(topic.body)+'</span>'+ic('ChevronRight'),'topic')
        }).join('')
      }
      if(!topics.length)content+='<p class="cbEmpty">这里还没有帖子，来分享第一条见闻吧。</p>'
      content+='<div class="cbList"><div class="cbGrid">'+cards(topics)+'</div>'+btn('more','加载更多','text')+'</div>'
      const root=show(title,content,actions)
      const list=root.querySelector('.cbList'), more=list.querySelector('[data-cb=more]')
      more.hidden=!next
      actions.more=async()=>{
        if(!next)return
        const result=await request(url+'&before='+next)
        list.querySelector('.cbGrid').insertAdjacentHTML('beforeend',cards(result.topics.filter(row=>!actions['t'+row.id])))
        next=result.next
        more.hidden=!next
      }
      list.onscroll=()=>{
        if(next&&!more.disabled&&list.scrollHeight-list.scrollTop-list.clientHeight<100)more.click()
      }
    })
  }
  const newNonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
  const tagOptions=announcement=>'<div class="cbTags">'+(announcement?['失物招领','现场求助','实时资讯','自定义']:['实时资讯','趣事分享','扩列找人','自定义']).map((t,i)=>
    '<button type="button" aria-pressed="'+(i===0)+'">'+t+'</button>').join('')+'</div>'+
    '<input hidden maxlength="16" aria-label="自定义标签" placeholder="输入自定义标签，最多 16 字">'
  function setupEditor(root,key,id) {
    const photos=photoPicker(root)
    const nonce=newNonce()
    const custom=root.querySelector('[aria-label="自定义标签"]')
    const tags=root.querySelectorAll('.cbTags button')
    for(const tag of tags)tag.onclick=()=>{
      for(const item of tags)item.setAttribute('aria-pressed',String(item===tag))
      custom.hidden=tag!==tags[3]
      if(!custom.hidden)custom.focus()
    }
    return async function send() {
      const body=root.querySelector('textarea').value.trim()
      const title=root.querySelector('input[maxlength="60"]')?.value.trim()
      const tag=custom.hidden?root.querySelector('.cbTags [aria-pressed=true]').textContent:custom.value.trim()
      if(!body||!tag||title==='')throw Error('请填写完整的内容和标签')
      const signature=localProfile()
      if(!signature)throw Error('请先在更多里填写 CN')
      const sendWith=profile=>request('post',{board:key,thread:id,body,title,tag,images:photos(),nonce,signature:profile})
      let result
      try{
        result=await sendWith(signature.ref?{device:signature.device,ref:signature.ref}:signature)
      }catch(e){
        if(e.status!==410||!signature.ref)throw e
        delete signature.ref
        result=await sendWith(signature)
      }
      // Reuse the published snapshot without uploading the same three photos per reply.
      if(!signature.ref&&result.ref){
        try{
          const currentProfile=localProfile()
          if(currentProfile&&currentProfile.device===signature.device&&currentProfile.cn===signature.cn&&
            currentProfile.card===signature.card&&currentProfile.avatar===signature.avatar&&
            JSON.stringify(currentProfile.images)===JSON.stringify(signature.images)){
            localStorage.setItem(storageKey,JSON.stringify({...signature,ref:result.ref}))
          }
        }catch{}
      }
      recent.delete(key+':'+(places.get(key).booth?0:result.thread))
      refresh()
      if(current(root))thread(key,result.thread)
    }
  }
  function floorHTML(p,removable=false) {
    return '<article class="cbPost" data-floor="'+p.floor+'"><div class="cbByline">'+author(p)+
      '<time>'+date(p.created)+' · '+p.floor+' 楼</time>'+(removable?'<button type="button" class="cbButton text" data-cb="deleteFloor" data-floor="'+p.floor+'">删除</button>':'')+'</div>'+
      '<div class="cbBody"><small># '+esc(p.tag)+'</small><p>'+esc(p.body)+'</p><div class="cbImages">'+
      p.images.map(id=>photoLink(id,'留言照片')).join('')+'</div></div></article>'
  }
  function thread(key,id,focus=false) {
    const place=places.get(key)
    const cacheKey=key+':'+(place.booth?0:id)
    const query='thread?board='+encodeURIComponent(key)+'&id='+(id||0)
    return load(place.name,query,async ({topic,posts,total})=>{
      const profile=localProfile()
      let ownership={topic:false,floors:[]}
      if(profile&&topic?.id){
        try { ownership=await request('ownership',{board:key,id:topic.id,device:profile.device}) }
        catch { ownership={topic:false,floors:[]} }
      }
      const title=place.booth?place.name+' · 留言':topic.title
      const prefix=place.booth?'':btn('board','‹ '+esc(place.name)+(key==='all'?'':' 留言板'),'text')
      const empty='<div class="cbVacant"><span class="cbChatIcon"></span><p>这里空空如也，快来当第一个留言的人吧！</p></div>'
      const actions={board:()=>board(key),reload:()=>thread(key,id)}
      const adminControls=managing&&topic?.id?btn('pin',topic.pinned?'取消置顶':'置顶','text')+btn('remove','删除帖子','text'):''
      const ownControls=ownership.topic?(!place.booth?btn('editTitle','修改标题','text'):'')+(managing?'':btn('removeOwn','删除帖子','text')):''
      const controls=adminControls||ownControls?'<div class="cbAdmin">'+adminControls+ownControls+'</div>':''
      const moderate=async action=>{
        try{
          await request('admin/'+action,{id:topic.id,board:key,pinned:!topic.pinned})
          recent.delete(cacheKey)
          refresh()
          if(current(root))board(key)
        }catch(e){
          if(e.status===401){managing=false;return admin()}
          throw e
        }
      }
      actions.pin=()=>moderate('pin')
      actions.remove=()=>{
        if(confirm('确认删除《'+topic.title+'》及全部跟楼和留言照片？删除后无法恢复。'))return moderate('delete')
      }
      async function deleteOwn(floor){
        await request('delete-post',{board:key,id:topic.id,floor,device:profile.device})
        recent.delete(cacheKey)
        refresh()
        if(floor===1)board(key)
        else thread(key,id)
      }
      actions.removeOwn=()=>{
        if(confirm('确认删除《'+topic.title+'》及全部跟楼和留言照片？删除后无法恢复。'))return deleteOwn(1)
      }
      actions.deleteFloor=button=>{
        const floor=Number(button.dataset.floor)
        if(confirm('确认删除自己在 '+floor+' 楼发布的留言及照片？删除后无法恢复。'))return deleteOwn(floor)
      }
      actions.editTitle=()=>{
        const editorActions={back:()=>thread(key,id)}
        const editorRoot=show('修改帖子标题','<label>帖子标题<input maxlength="60" value="'+esc(topic.title)+'"></label>'+
          '<div class="cbBar">'+btn('back','取消','text')+btn('save','保存标题','primary')+'</div>',editorActions)
        editorActions.save=async()=>{
          const value=editorRoot.querySelector('input').value.trim()
          await request('edit-title',{board:key,id:topic.id,title:value,device:profile.device})
          recent.delete(cacheKey)
          thread(key,id)
        }
      }
      const floorMarkup=p=>floorHTML(p,ownership.floors.includes(p.floor)&&p.floor!==1)
      const root=show(title,
        '<div class="cbThreadHead">'+prefix+'<span>共 '+total+' 层</span>'+btn('reload','刷新','text')+'</div>'+controls+
        '<div class="cbFeed" tabindex="0" aria-label="留言楼层">'+
        '<div class="cbEarlier" hidden></div><div class="cbFloors">'+(posts.length?posts.map(floorMarkup).join(''):empty)+'</div></div>'+
        '<div class="cbComposer"><div class="cbExtras" hidden>'+tagOptions(false)+'<div class="cbPreviews"></div></div>'+
        '<div class="cbReply"><textarea aria-label="回复内容" maxlength="1000" rows="1" placeholder="'+(total?'写下你的回复…':'写下第一条留言…')+'"></textarea>'+
        '<label class="cbUpload" title="添加照片（最多 3 张）">'+ic('Plus')+'<input type="file" multiple accept="image/*" aria-label="添加照片（最多 3 张）"></label>'+
        btn('save','发送','primary')+'</div></div>',actions)
      const feed=root.querySelector('.cbFeed'), floors=root.querySelector('.cbFloors')
      const earlier=root.querySelector('.cbEarlier'), input=root.querySelector('textarea')
      const extras=root.querySelector('.cbExtras')
      const save=root.querySelector('[data-cb=save]'), upload=root.querySelector('input[type=file]')
      const send=setupEditor(root,key,topic?.id)
      let first=posts[0]?.floor||1,loading=false
      const latest=()=>{feed.scrollTop=feed.scrollHeight}
      function updateEarlier(){
        earlier.hidden=first<=1
        earlier.textContent='向上滚动查看更早的留言'
      }
      updateEarlier()
      latest()
      requestAnimationFrame(latest)
      async function prepend(){
        if(first<=1||loading)return
        loading=true
        earlier.textContent='正在加载…'
        try {
          const result=await request(query+'&before='+first)
          if(!current(root)||!result.posts.length)return
          const previousHeight=feed.scrollHeight,offset=feed.scrollTop
          first=result.posts[0].floor
          floors.insertAdjacentHTML('afterbegin',result.posts.map(floorMarkup).join(''))
          updateEarlier()
          feed.scrollTop=offset+feed.scrollHeight-previousHeight
        }catch{
          earlier.textContent='加载失败，点此重试'
        }finally{loading=false}
      }
      feed.onscroll=()=>{if(feed.scrollTop<90)prepend()}
      earlier.onclick=prepend
      // Keep the most recent floor above the input when the keyboard or tags open.
      function expand(){
        const pinned=feed.scrollHeight-feed.scrollTop-feed.clientHeight<32
        extras.hidden=false
        if(pinned)latest()
      }
      input.oninput=()=>{
        input.style.height='auto'
        input.style.height=Math.min(input.scrollHeight+2,96)+'px'
      }
      const resume=()=>thread(key,topic?.id,true)
      function begin(){
        if(!localProfile())return account(resume)
        input.readOnly=false
        upload.disabled=false
        expand()
        input.focus()
      }
      input.readOnly=!localProfile()
      upload.disabled=input.readOnly
      input.onfocus=()=>{if(input.readOnly)begin();else expand()}
      root.querySelector('.cbUpload').onclick=e=>{
        if(upload.disabled){e.preventDefault();begin()}else expand()
      }
      actions.save=()=>input.readOnly?begin():send()
      actions.reload=()=>{
        if(input.value.trim()||root.querySelector('.cbPreviews img'))throw Error('请先发送或清空正在编辑的留言')
        recent.delete(cacheKey)
        thread(key,topic?.id)
      }
      feed.addEventListener('pointerdown',()=>{
        if(!input.value&&!root.querySelector('.cbPreviews img')&&!save.disabled)extras.hidden=true
      })
      if(focus)begin()
    },managing?undefined:cacheKey)
  }
  function compose(key) {
    if(!localProfile())return account(()=>editor(key))
    editor(key)
  }
  function editor(key) {
    const actions={back:()=>board(key)}
    const root=show('在'+places.get(key).name+'发帖',
      '<label>帖子标题<input maxlength="60" placeholder="一句话说说主题"></label>'+
      '<label>正文<textarea maxlength="1000" rows="5" placeholder="分享排队情况、现场见闻，或找找同好…"></textarea></label>'+
      tagOptions(key==='all')+'<div class="cbPreviews"></div><label class="cbUpload">'+ic('Plus')+'添加照片（最多 3 张）<input type="file" multiple accept="image/*"></label>'+
      '<div class="cbBar">'+btn('back','返回','text')+btn('save','发布帖子','primary')+'</div>',actions)
    actions.save=setupEditor(root,key)
  }
  return {board,account,admin,request,previewText,btn}
}

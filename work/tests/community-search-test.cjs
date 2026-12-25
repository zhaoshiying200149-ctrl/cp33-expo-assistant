'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const {streetBoardKey}=require('../../community/board-keys.js')
const source=readFileSync(join(__dirname,'../../community/layer.js'),'utf8')
const count={board:'z146.5',messages:7,threads:2,people:4}
const tick=()=>new Promise(resolve=>setImmediate(resolve))

function setup(){
  const requests=[],events={},timers=new Map(),navigator={onLine:true}
  const summary={dataset:{cbSummary:count.board}},booth={dataset:{cbCount:'b壹A01'}}
  let toggle
  const tools={classList:{add(){}},append(node){toggle=node}}
  const document={
    hidden:false, addEventListener(){}, querySelector(){return null},
    createElement:()=>({setAttribute(){},querySelector:()=>({}),replaceChildren(){}}),
    querySelectorAll:selector=>selector==='[data-cb-count]'?[booth]:selector==='#lkMatches [data-cb-summary]'?[summary]:[]
  }
  const layer=runInNewContext(source+'\ncreateBoardLayer',{
    document,navigator,streetBoardKey,MutationObserver:class{observe(){}},
    window:{addEventListener(name,fn){events[name]=fn}},matchMedia:()=>({matches:false}),
    setTimeout(fn,ms){timers.set(fn,ms);return fn},clearTimeout(fn){timers.delete(fn)},
    createBoardUI:()=>({
      request(action){
        assert.equal(action,'stats')
        const request=Promise.withResolvers()
        requests.push(request)
        return request.promise
      },
      previewText:item=>item.messages+'条讨论，'+item.threads+'个帖子'
    })
  })
  const lane={name:'夏以昼街道',n:5,box:{mid:[1,2]}}
  const zone={name:'恋与深空',h:0,id:146,tags:[[1,2]],streets:[lane]}
  const map=layer({
    host:{
      el:()=>({querySelector:()=>tools,append(){},setAttribute(){}}),
      esc:String,ic:()=>'',button:(action,html)=>html,bind(){},toast(){}
    },
    arr:[{id:'壹A01',h:0,lane}],axes:[0],zoneIndex:[zone],plaza:[0,0],
    displayName:p=>p.id,title:()=>1,uv:()=>[0,0],paint(){}
  })
  toggle.onclick()
  return {requests,summary,booth,search:()=>map.searchRows(zone,[lane]),
    connect(value){navigator.onLine=value;events[value?'online':'offline']()},
    fire(expire=false){
      const fn=[...timers.keys()].find(f=>(timers.get(f)===60000)===expire)
      assert.ok(fn,'missing '+(expire?'expiry':'poll')+' timer')
      timers.delete(fn);fn()
    }
  }
}

test('留言搜索区分等待和真实零，统计返回时原地更新，不需重新搜索',async()=>{
  const {requests,summary,search,fire}=setup()
  assert.match(search(),/正在加载/)
  assert.doesNotMatch(search(),/0条讨论/)
  requests[0].resolve([count])
  await tick()
  assert.match(summary.textContent,/7条讨论，2个帖子/)
  assert.match(search(),/7条讨论，2个帖子/)
  fire()
  requests[1].resolve([])
  await tick()
  assert.match(summary.textContent,/0条讨论，0个帖子/)
})

test('刷新返回过慢时清除过期值，失败与无效响应不得显示为零',async()=>{
  const {requests,summary,booth,search,fire}=setup()
  requests[0].resolve([{...count,board:'b壹A01'}])
  await tick()
  assert.match(summary.textContent,/7条讨论/)
  assert.equal(booth.textContent,'4 人在聊')
  fire()
  fire(true)
  assert.match(summary.textContent,/正在加载/)
  assert.equal(booth.textContent,'查看讨论')
  requests[1].reject(Error('断连'))
  await tick()
  assert.match(summary.textContent,/暂不可用/)
  assert.doesNotMatch(search(),/条讨论/)
  fire()
  requests[2].resolve([count,{}])
  await tick()
  assert.match(summary.textContent,/暂不可用/)
  assert.doesNotMatch(search(),/条讨论/)
})

test('断网后原位提示，重连请求不被上一次请求的迟到结果覆盖',async()=>{
  const {requests,summary,search,connect}=setup()
  connect(false)
  assert.match(summary.textContent,/当前离线/)
  assert.match(search(),/当前离线/)
  connect(true)
  assert.match(summary.textContent,/正在加载/)
  requests[1].resolve([count])
  await tick()
  requests[0].resolve([])
  await tick()
  assert.match(summary.textContent,/7条讨论/)
  connect(false)
  assert.doesNotMatch(summary.textContent,/条讨论/)
})

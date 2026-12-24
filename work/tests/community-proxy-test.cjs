'use strict'
const { test } = require('node:test')
const { equal, throws } = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { Readable } = require('node:stream')
const { createCommunity } = require('../../community/api.cjs')

function client(api, peer, headers = {}) {
  const body = Buffer.from(JSON.stringify({login:'test-account',password:'test-password'}))
  return async action => {
    const req = Readable.from([body])
    req.method = 'POST'
    req.socket = {remoteAddress:peer}
    req.headers = {'content-type':'application/json','x-cp33':'board',...headers}
    const res = {statusCode:200,setHeader(){},end(){}}
    await api(req,res,new URL('/api/community/'+action,'http://localhost'))
    return res.statusCode
  }
}

test('Nginx clients have separate auth quotas and forwarded identity requires a verified proxy', async () => {
  const nginxProxyToken = randomBytes(32).toString('hex')
  const api = createCommunity(':memory:',{nginxProxyToken,legacyAuth:true})
  const tunnel = ip => ({'x-cp33-client-ip':ip,'x-cp33-proxy-token':nginxProxyToken})
  const first = client(api,'127.0.0.1',tunnel('198.51.100.20'))
  const second = client(api,'127.0.0.1',tunnel('2001:db8::20'))

  equal(await first('register'),200)
  for (let i=0;i<29;i++) equal(await first('login'),200)
  equal(await first('register'),429)
  equal(await first('login'),429)
  equal(await second('login'),200)

  equal(await client(api,'127.0.0.1',{'x-cp33-client-ip':'198.51.100.21'})('login'),503)
  equal(await client(api,'127.0.0.1',{...tunnel('198.51.100.21'),'x-cp33-proxy-token':'a'.repeat(64)})('login'),503)
  equal(await client(api,'192.0.2.5',tunnel('198.51.100.21'))('login'),503)
  equal(await client(api,'127.0.0.1',tunnel('198.51.100.21, 192.0.2.5'))('login'),503)
  equal(await client(api,'127.0.0.1',{...tunnel('198.51.100.20'),'x-forwarded-for':'198.51.100.21'})('login'),429)
})

test('Missing or malformed proxy configuration cannot silently use the supplied IP', async () => {
  throws(()=>createCommunity(':memory:',{nginxProxyToken:'invalid'}),/CP33_NGINX_PROXY_TOKEN/)
  const api = createCommunity(':memory:',{legacyAuth:true})
  const first = client(api,'198.51.100.20')
  equal(await first('register'),200)
  for (let i=0;i<29;i++) equal(await first('login'),200)
  const spoofed = client(api,'198.51.100.20',{'x-cp33-client-ip':'198.51.100.21','x-forwarded-for':'198.51.100.21'})
  equal(await spoofed('login'),429)
  equal(await client(api,'198.51.100.21')('login'),200)
})

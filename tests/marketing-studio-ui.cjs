process.env.NODE_ENV='test'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),babel=require('next/dist/compiled/babel/core'),{JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>',{url:'https://portal.test/'})
Object.assign(global,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true})
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client')
window.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){}})
let drafts=[],writes=[],readAllowed=true
const fixture=()=>({canEdit:readAllowed,defaultUrl:'https://team.example/store',links:[{id:'link1',channel:'facebook',label:'Launch',code:'launch',share_url:'https://www.fundraisercommand.com/m/launch',enabled:true,clicks:10,target_url:'https://team.example/store'}],templates:drafts,settings:{name:'Team',accent:'#2457d6'},activity:[]})
global.fetch=async(url,options)=>{if(options?.method==='POST'){const body=JSON.parse(options.body);writes.push(body);if(body.action==='save_template'){const d={id:'saved-id',name:body.name,content:body.content,metadata:body.metadata,updated_at:new Date().toISOString()};drafts=[d];return {ok:true,json:async()=>({template:d})}}return {ok:true,json:async()=>({ok:true})}}return {ok:true,json:async()=>fixture()}}
const helpers=(()=>{const mod=new Module(path.resolve('lib/marketing/studio.ts'),module);mod.filename=path.resolve('lib/marketing/studio.ts');mod.paths=Module._nodeModulePaths(path.dirname(mod.filename));const result=babel.transformSync(fs.readFileSync(mod.filename,'utf8'),{filename:mod.filename,presets:['next/babel']});mod._compile(result.code,mod.filename);return mod.exports})()
const file=path.resolve('components/portal/MarketingTools.tsx'),mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));mod.require=name=>{
 if(name.endsWith('.css'))return {}
 if(name==='@/lib/marketing/studio')return helpers
 if(name==='@/lib/marketing/render')return {renderMarketingGraphic:async()=>({canvas:Object.assign(document.createElement('canvas'),{width:1080,height:1350})})}
 if(name==='qrcode')return {toCanvas:async()=>{},toString:async()=>'<svg/>'}
 if(name==='@/lib/activity/client')return {recordActivity(){}}
 return Module.prototype.require.call(mod,name)
};mod._compile(babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,presets:['next/babel']}).code,file)
const Marketing=mod.exports.default,root=createRoot(document.getElementById('app'))
const button=text=>[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===text)
const click=async text=>{assert.ok(button(text),text);await act(async()=>{button(text).click();await new Promise(r=>setTimeout(r,0))})}
;(async()=>{
 await act(async()=>{root.render(React.createElement(Marketing,{campaignId:'campaign',organizationId:'org',url:'https://team.example/store',orgName:'Team',campaignName:'Team fundraiser',campaignStatus:'active',hasGoal:true,pct:25,raised:'$250',goal:'$1000',products:[{id:'p',title:'Team tee',price:25}],daysRemaining:10,last3Sales:0,previous3Sales:0}));await new Promise(r=>setTimeout(r,10))})
 assert.ok(document.querySelector('textarea').value.includes('Team'))
 assert.ok(!document.querySelector('textarea').readOnly,'Caption must be editable')
 await click('Save post');assert.equal(writes.find(w=>w.action==='save_template').metadata.graphic.format,'portrait')
 await click('Saved & planned');assert.ok(document.body.textContent.includes('Team fundraiser launch'));await click('Open & edit');assert.ok(button('Save changes'))
 await click('Links & QR');assert.ok(document.body.textContent.includes('www.fundraisercommand.com/m/launch'));assert.ok(document.querySelector('canvas[aria-label="Campaign QR code"]'))
 await click('Brand & message');assert.equal(document.querySelector('input[type=color]').value,'#2457d6');await click('Save brand defaults');assert.ok(writes.some(w=>w.action==='save_settings'))
 await click('Ideas & playbook');assert.equal([...document.querySelectorAll('button')].filter(b=>b.textContent==='Use this idea').length,8)
 await act(async()=>root.unmount())
 console.log('PASS marketing UI: editable captions, saved post and graphic state, draft reopening, tracked-link/QR selection, brand persistence and eight editorial ideas.')
})().catch(e=>{console.error(e);process.exitCode=1})

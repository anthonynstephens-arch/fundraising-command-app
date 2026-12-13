// React component tests require the test runtime even when Vercel builds with NODE_ENV=production.
// This setting is isolated to this test process; the subsequent Next.js build stays in production mode.
process.env.NODE_ENV="test"
// Isolated DOM tests: these synthetic variants are test fixtures, never catalog data.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const Module=require('node:module')
const babel=require('next/dist/compiled/babel/core')
const {JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>',{url:'http://localhost/'})
Object.assign(global,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,sessionStorage:dom.window.sessionStorage,HTMLElement:dom.window.HTMLElement,CustomEvent:dom.window.CustomEvent,IS_REACT_ACT_ENVIRONMENT:true})
let scrollCalls=[]
window.scrollTo=options=>scrollCalls.push(options)
window.requestAnimationFrame=callback=>{callback();return 1}
window.cancelAnimationFrame=()=>{}
window.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}})
window.HTMLElement.prototype.scrollIntoView=function(){}
window.HTMLElement.prototype.getClientRects=function(){return [this.getBoundingClientRect()]}
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client')
const cache=new Map()
function load(file){
 file=path.resolve(file)
 if(cache.has(file))return cache.get(file).exports
 const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));cache.set(file,mod)
 mod.require=function(name){
  if(name.endsWith('.css'))return {}
  if(name==='@/components/storefront/BaseStorefront')return {
    useCampaignCart:()=>({count:0}), CartDrawer:()=>null, money:String
  }
  if(name==='@/components/public/useDialogAccessibility')return {}
  if(name==='@/components/storefront/FloatingProductImage')return {FloatingProductImage:()=>null}
  if(name==='next/navigation')return {usePathname:()=>'/dashboard'}
  if(name==='next/link')return {default:({children,...props})=>React.createElement('a',props,children),__esModule:true}
  if(name==='next/image')return {default:({fill,priority,sizes,...props})=>React.createElement('img',props),__esModule:true}
  if(name.startsWith('@/')||name.startsWith('.')){
   const target=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name)
   for(const suffix of ['.tsx','.ts'])if(fs.existsSync(target+suffix))return load(target+suffix)
  }
  return Module.prototype.require.call(this,name)
 }
 mod._compile(babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,envName:'test',presets:[require('next/babel')],babelrc:false,configFile:false}).code,file)
 return mod.exports
}



const StoreSectionsEditor=load('components/portal/StoreSectionsEditor.tsx').default
const Club=load('app/stores/play-manakoa/Volleyball.tsx').default
const products=['Polo','Tee','Hoodie'].map((title,i)=>({title,id:String(100+i),images:[],minPrice:25,maxPrice:25}))
const view={name:'Volleyball',slug:'manakoa-volleyball',revision:0,sections:[],products}
const writes=[]
global.fetch=async (url,opts)=>{
  if(!opts?.body)return {ok:true,json:async()=>view}
  const body=JSON.parse(opts.body)
  writes.push(body)
  return {ok:true,json:async()=>({sections:body.sections,revision:1})}
}
const root=createRoot(document.querySelector('#app'))
const click=async el=>{assert(el);await act(async()=>{el.click()})}
const btn=label=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label)
async function add(title,index){
  await click(btn('+ Add section'))
  const input=document.querySelector('input[type=text]')
  await act(async()=>{
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,title)
    input.dispatchEvent(new window.Event('input',{bubbles:true}))
  })
  await click(document.querySelectorAll('input[type=checkbox]')[index])
}
;(async()=>{
  await act(async()=>root.render(React.createElement(StoreSectionsEditor,{campaignId:'active',organizationId:'owner'})))
  await add('Shirts',1)
  await add('Warm layers',2)
  await click(document.querySelector('[aria-label="Move Warm layers up"]'))
  assert.equal(writes.length,0)
  await click(btn('Save sections'))
  assert.equal(writes.length,1)
  assert.deepEqual(writes[0].sections.map(s=>[s.title,s.productIds]),[['Warm layers',['102']],['Shirts',['101']]])
  assert.match(document.body.textContent,/Sections saved/)
  await click(btn('Remove section'))
  await click(btn('Discard changes'))
  assert.equal(writes.length,1)
  const campaign={...view,storefront_sections:writes[0]}
  await act(async()=>root.render(React.createElement(Club,{campaign,designerPromo:'Design a shirt'})))
  const links=[...document.querySelectorAll('nav[aria-label="Shop by section"] a')]
  assert.equal(links.length,3)
  assert.deepEqual(links.map(link=>document.getElementById(link.hash.slice(1)).querySelector('h3').textContent),['Warm layers','Shirts','More gear'])
  assert.deepEqual(links.map(link=>document.getElementById(link.hash.slice(1)).querySelector('.mk-product-meta button').textContent),['Hoodie','Tee','Polo'])
  await act(async()=>root.render(React.createElement(Club,{campaign:view})))
  assert.equal(document.querySelectorAll('article').length,3)
  assert.equal(document.querySelector('nav[aria-label="Shop by section"]'),null)
  await act(()=>root.unmount())
  console.log('PASS: create sections, select items, reorder, save, discard, jump links and fallback grid.')
})().catch(e=>{console.error(e);process.exitCode=1})

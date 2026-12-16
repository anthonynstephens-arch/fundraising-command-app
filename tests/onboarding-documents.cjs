const assert = require('node:assert/strict')
const {storeDocument,downloadDocument,removeDocument} = require('../lib/onboarding/documents.ts')
const org = '11111111-1111-1111-1111-111111111111', other = '22222222-2222-2222-2222-222222222222'
const step = 'approved_logos-1', stored = new Map(), calls = []
const db = {storage:{from(bucket) {
  assert.equal(bucket,'onboarding-private')
  return {
    async upload(path,body,options) {
      calls.push(['upload',path])
      assert.equal(options.upsert,false)
      assert.equal(options.cacheControl,'0')
      assert.ok(!stored.has(path))
      stored.set(path,new Blob([body],{type:options.contentType}))
      return {data:{path}}
    },
    async download(path,_,options) {
      calls.push(['download',path])
      assert.equal(options.cache,'no-store')
      return {data:stored.get(path)}
    },
    async remove(paths) {
      calls.push(['remove',...paths])
      assert.equal(paths.length,1)
      return {error:stored.delete(paths[0]) ? null : 'missing'}
    }
  }
}}}
const make = (value,name='test.svg',type='image/svg+xml') => new File([value],name,{type})
const svg = `<?xml version="1.0" encoding="utf-8"?>
  <!-- Company logo -->
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12">
    <style type="text/css">.main{fill:#000}</style>
    <defs><linearGradient id="g"><stop offset="0" stop-color="#333"/></linearGradient></defs>
    <g><path d="M1,2 L3,4" style="fill:url(#g);" class="main"/></g>
  </svg>`
const pdf = '%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n'
const fixtures = [
  make(svg,'Café "MACAC".SVG'),
  make(pdf,'Agreement.pdf','application/pdf'),
  make(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mNgYGAAAAAEAAHI6uv5AAAAAElFTkSuQmCC','base64'),'test.png','image/png'),
  make(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJ/AB//Z','base64'),'test.jpeg','image/jpeg'),
  make(Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v02aAA=','base64'),'test.webp','image/webp'),
]

;(async()=>{
  for (const file of fixtures) {
    const doc = await storeDocument(db,org,step,file)
    assert.ok(doc.path.startsWith(org+'/'+step+'/'))
    assert.ok(!doc.path.includes(file.name))
    assert.equal(doc.size,file.size)
    assert.equal(doc.type,file.type)
    assert.equal(doc.name,file.name)
    const response = await downloadDocument(db,org,step,doc)
    assert.equal(response.status,200)
    assert.match(response.headers.get('content-disposition'),/^attachment; filename="[^"]+"; filename\*=UTF-8''/)
    assert.equal(response.headers.get('content-type'),file.type==='image/svg+xml' ? 'application/octet-stream' : file.type)
    assert.match(response.headers.get('content-security-policy'),/sandbox/)
    assert.match(response.headers.get('cache-control'),/private, no-store/)
    assert.equal(response.headers.get('x-content-type-options'),'nosniff')
    assert.deepEqual(await response.arrayBuffer(),await file.arrayBuffer())
    const initial = calls.length
    for (const path of [doc.path.replace(org,other), doc.path.replace(step,'another'), doc.path+'/../x',doc.path+'?download',doc.path+'%2F..',doc.path+'\n']) {
      await assert.rejects(downloadDocument(db,org,step,{...doc,path}))
      await assert.rejects(removeDocument(db,org,step,path))
    }
    await assert.rejects(downloadDocument(db,org,step,{...doc,name:'hello\r\nX: header.svg'}))
    assert.equal(calls.length,initial)
    await removeDocument(db,org,step,doc.path)
    await assert.rejects(downloadDocument(db,org,step,doc),/unavailable/)
  }
  const before = calls.length
  for (const invalid of [
    make(''),make('plain HTML','test.png','image/png'),make('fake','test.pdf','application/pdf'),
    make(svg,'test.svg','image/jpeg'),make(svg,'../other.svg'),make(svg,'test.html','text/html'),
    make(new Uint8Array(4194304),'test.pdf','application/pdf'),
    make('<script/>'),make('<svg onload="alert(1)"/>'),make('<svg><script>1</script></svg>'),
    make('<svg><foreignObject/></svg>'),make('<svg><use href="https://outside.test/logo.svg"/></svg>'),
    make('<svg><a href="javascript:test()"/></svg>'),make('<svg><path fill="url(https://outside.test)"/></svg>'),
    make('<svg><style>@import "x";</style></svg>'),make('<svg><path style="fill:u&#114;l(x)"/></svg>'),
    make('<?xml-stylesheet href="x"?><svg/>'),make('<!DOCTYPE svg><svg/>'),make('<svg><g></svg>'),
    make('<svg/><svg/>'),make('<svg><animate attributeName="href"/></svg>'),
  ]) await assert.rejects(storeDocument(db,org,step,invalid))
  await assert.rejects(storeDocument(db,org,'../other',fixtures[0]))
  await assert.rejects(storeDocument(db,'invalid',step,fixtures[0]))
  assert.equal(calls.length,before)
  const doc=await storeDocument(db,org,step,fixtures[0])
  const copy=await storeDocument(db,org,step,fixtures[0])
  assert.notEqual(copy.path,doc.path)
  await assert.rejects(downloadDocument(db,org,step,{...doc,size:3}))
  stored.set(doc.path,new Blob([new Uint8Array(doc.size)],{type:doc.type}))
  await assert.rejects(downloadDocument(db,org,step,doc))
  const broken = {storage:{from(){throw Error('PRIVATE SERVICE DETAILS')}}}
  await assert.rejects(storeDocument(broken,org,step,fixtures[0]),e=>!e.message.includes('PRIVATE'))
  console.log('PASS: five private document formats, attachment-only downloads, scope checks, malformed SVG, size, type and storage failures.')
})().catch(error=>{console.error(error);process.exitCode=1})

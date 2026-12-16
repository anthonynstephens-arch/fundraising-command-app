const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {stripTypeScriptTypes} = require('node:module')

// Calculate contrast from the rendered hex colors, independently of themeColors.
function luminance(hex) {
  assert.match(hex, /^#[\da-f]{6}$/i)
  const channels = hex.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255)
  const [r, g, b] = channels.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function legible(light, dark) {
  const ratio = (luminance(light) + 0.05) / (luminance(dark) + 0.05)
  assert.ok(ratio >= 4.5, `${light} on ${dark} has contrast ${ratio}`)
}

async function run() {
  const source = stripTypeScriptTypes(readFileSync('lib/store-style/model.ts', 'utf8'))
  const {defaultStyle: base, validateStyle, assetIds, themeColors, textLimit, originalStyle, typographyVariables, fonts, ranges} =
    await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
  const parse = patch => validateStyle({...base, ...patch})
  const reject = patch => assert.throws(() => parse(patch), Error, JSON.stringify(patch).slice(0, 100))
  const uuid = n => '12345678-abcd-4ef0-9000-' + String(n).padStart(12, '0')
  assert.deepEqual(parse({}), base)
  assert.deepEqual(assetIds(base), [])
  for (const invalid of [null, [], {}, false, 'MACAC']) assert.throws(() => validateStyle(invalid))
  assert.deepEqual(parse({customCSS:'body{display:none}', script:'bad'}), base)
  const title = 'A'.repeat(textLimit('heroTitle'))
  assert.equal(parse({heroTitle:title}).heroTitle, title)
  for (const patch of [
    {heroTitle:title+'B'}, {footerText:'a\0b'}, {collectionTitle:' '}, {showFilters:'true'},
    {supportEmail:'a@example.org?bcc=b@example.org'}, {heroTarget:'https://example.org'},
    {primary:'#fff'}, {background:'url(//example.org)'}, {accent:'#abcdef;'}, {font:'url(bad)'},
    {columns:3.5}, {logoWidth:0}, {shade:100}, {heroX:-1}, {mobileY:101}, {heroLayout:'arbitrary'},
    {heroImage:'../'+uuid(1)}, {heroMobile:'https://example.org/image.jpg'}, {logo:'data:image/svg+xml,bad'}
  ]) reject(patch)

  const banner = {id:'banner-'+uuid(1), image:uuid(2), alt:'Students', caption:'Community',
    title:'A Michigan connection', text:'College fairs', cta:'Shop', target:'collection',
    layout:'full', focusX:0, focusY:100}
  const order = ['story', banner.id, 'collection', 'feature', 'hero']
  const tile = {id:'10851684909349', image:uuid(3), alt:'Polo'}
  const custom = {banners:[banner], order, hidden:['feature', 'story'], tiles:[tile, {...tile,id:'cap'}],
    logo:uuid(4), heroImage:uuid(5), heroMobile:uuid(6), storyImage:uuid(7), featureImage:uuid(5),
    featureProduct:tile.id, columns:4, showFilters:false, showNumbers:false}
  const style = parse(custom)
  assert.deepEqual(style, {...base, ...custom})
  assert.deepEqual(assetIds(style).sort(), [2,3,4,5,6,7].map(uuid))
  assert.deepEqual(parse({banners:[{...banner, image:''}], order}).order, order)
  const many = Array.from({length:5}, (_, i) => ({...banner, id:'banner-'+uuid(i)}))
  reject({banners:many, order:[...base.order, ...many.map(b => b.id)]})
  reject({banners:[banner, banner], order})
  reject({banners:[banner]})
  reject({banners:[{...banner, id:'banner-invalid'}], order:[...base.order,'banner-invalid']})
  for (const patch of [{focusX:101}, {target:'javascript:alert(1)'}, {layout:'custom'}, {image:'org/'+uuid(2)}])
    reject({banners:[{...banner,...patch}], order})
  for (const patch of [
    {order:['hero','hero','story','collection']}, {order:['hero','unknown','collection','feature']},
    {hidden:['collection']}, {hidden:['hero','hero']}, {hidden:['invalid']},
    {tiles:[tile,tile]}, {tiles:[{...tile,id:'other-product'}]}, {tiles:[{...tile,image:''}]},
    {tiles:[{...tile,image:'../'+tile.image}]}, {featureProduct:'https://example.org/'}
  ]) reject(patch)

  for (const page of ['macac','volleyball','flag-football','home']) {
    const style=originalStyle(page)
    assert.deepEqual(validateStyle(style),style)
    assert.deepEqual(typographyVariables(style),{})
    for (const role of ['heading','accent','label','body']) {
      const name=role+'Font',space=role+'Tracking',[lo,hi]=ranges[space]
      for (const face of Object.keys(fonts)) {
        const vars=typographyVariables(validateStyle({...style,[name]:face,[space]:0}))
        assert.equal(vars['--sf-'+role+'-tracking'],'0em')
        if(face!=='default')assert.ok(vars['--sf-'+role+'-font'])
      }
      for (const n of [lo,hi])assert.equal(typographyVariables(parse({[space]:n}))['--sf-'+role+'-tracking'],(n/1000)+'em')
      for (const invalid of [lo-1,hi+1,1.5,null,'1px','0',false])reject({[space]:invalid})
      for (const invalid of ['constructor','url(invalid)','inherit',null])reject({[name]:invalid})
    }
  }
  reject({footballImage:'https://example.com/tracker'})
  reject({volleyballImage:'../picture'})
  assert.deepEqual(assetIds(parse({volleyballImage:uuid(2),footballImage:uuid(3)})),[uuid(2),uuid(3)])
  const swatches = ['#000000','#FFFFFF','#808080','#f90000','#00ff00','#0000ff','#ff00ff','#ffff00']
  for (const primary of swatches) for (const accent of swatches) for (const background of swatches) {
    const c = themeColors(parse({primary, accent, background}))
    for (const dark of [c.primary, c.deep]) {
      legible('#ffffff', dark)
      legible(c.accent, dark)
    }
    for (const text of [c.primary, c.ink, c.muted]) legible(c.background, text)
  }
  assert.deepEqual(parse({}),base)
  console.log('PASS: storefront defaults, input limits, banner order, hidden sections, photo IDs, product covers and 512 color combinations.')
}
run().catch(error => { console.error(error); process.exitCode = 1 })

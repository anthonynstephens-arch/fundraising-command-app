import {jsPDF} from 'jspdf'
import {letterhead} from './brand'
import {intro,sections,consent,version} from './terms'

export type SignedBy = {
  seat:'president'|'representative'|'owner'
  name:string
  title:string
  email:string
  signature:string
  signedAt:string
}

const seats = [
  ['president','MACAC representative 1'],
  ['representative','MACAC representative 2'],
  ['owner','Detroit Decal & Apparel, LLC']
] as const
const navy = '#12344c', teal = '#12617a', ink = '#1b303c', muted = '#425f70'
const line = '#b9cfd7', tint = '#eaf4f6'
const x = 46, right = 612-x, width = right-x
const dateFormat = new Intl.DateTimeFormat('en-US',{
  timeZone:'America/Detroit',month:'short',day:'numeric',year:'numeric',
  hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'
})

/** Produce a static copy from the three completed server-side records. */
export function agreementPdf(signers:SignedBy[],digest:string):Buffer {
  const ordered = seats.map(([seat,label])=>{
    const signer = signers.find(s=>s.seat===seat)
    if(!signer || !Number.isFinite(Date.parse(signer.signedAt))) throw Error('Missing signature record.')
    return {signer,label}
  })
  const pdf = new jsPDF({unit:'pt',format:'letter',compress:true,putOnlyUsedFonts:true})
  pdf.setProperties({
    title:'MACAC | The Collection · Fundraising partnership agreement',
    subject:'Signed agreement '+version,author:'Detroit Decal & Apparel, LLC',creator:'Fundraiser Command'
  })
  pdf.setCreationDate(new Date(Math.max(...ordered.map(r=>Date.parse(r.signer.signedAt)))))
  const font = (size:number,color:string,style='normal',family='helvetica')=>
    pdf.setFont(family,style).setFontSize(size).setTextColor(color)
  const rule = (y:number,left=x,end=right)=>
    pdf.setDrawColor(line).setLineWidth(.65).line(left,y,end,y)
  const light = '#ffffff'
  function sheet(n:number) {
    if(n>1)pdf.addPage()
    pdf.setFillColor(navy).rect(x,28,width,52,'F')
    pdf.setFillColor('#21a4b5').rect(x,80,width,2,'F')
    pdf.addImage(letterhead,'PNG',x+12,36,135,36,'brand','FAST')
    font(12,light,'bold').text('MACAC   |   THE COLLECTION',right-15,51,{align:'right'})
    font(9,'#ccedf1').text('Michigan Association for College Admission Counseling',right-15,65,{align:'right'})
    rule(746)
    font(9,muted).text(version+'   /   '+digest.slice(0,16),x,763)
    font(9,teal,'bold').text('SIGNED COPY     ·     '+n+' / 3',right,763,{align:'right'})
  }
  // Use the same frozen paragraphs as the signing screen, including the split.
  function paragraph(body:string,y:number,bullets=false,emphasize=false) {
    const left = x+(bullets?15:0)+(emphasize?10:0)
    const leading = page===1?16:14.1
    font(page===1?11.1:(emphasize?10.3:10.4),emphasize?navy:ink,emphasize?'bold':'normal')
    const rows:string[] = pdf.splitTextToSize(body,right-left-(emphasize?10:6))
    const last = rows.length-1
    if(last>0 && rows[last].length<12) {
      const at = rows[last-1].lastIndexOf('. ')
      if(at>=0){
        rows[last] = rows[last-1].slice(at+2)+' '+rows[last]
        rows[last-1] = rows[last-1].slice(0,at+1)
      }
    }
    if(bullets)pdf.setFillColor(teal).circle(x+4,y-3.6,1.8,'F')
    if(emphasize)pdf.setFillColor(tint).rect(x,y-13,width,rows.length*leading+5,'F')
    for(const row of rows) {
      pdf.text(row,left,y)
      const store = 'www.fundraisercommand.com/stores/macac'
      const tos = 'Fundraiser Command Terms of Service'
      const linked = row.includes(store)?store:row.includes(tos)?tos:''
      if(linked){
        const from = left+pdf.getTextWidth(row.slice(0,row.indexOf(linked)))
        const span = pdf.getTextWidth(linked)
        pdf.link(from,y-10,span,13,{url:linked===store?'https://'+store:'https://www.fundraisercommand.com/terms'})
        pdf.setDrawColor(teal).setLineWidth(.45).line(from,y+2,from+span,y+2)
      }
      y+=leading
    }
    return y
  }
  let page = 1
  sheet(page)
  font(26,navy,'bold','times').text('Fundraising partnership agreement',x,122)
  let y = paragraph(intro,149)+6
  for(const [index,section] of sections.entries()){
    if(index===4){page=2;sheet(page);y=97}
    const heading = page===1?14:12
    font(heading,teal,'bold').text(section.heading,x,y+heading)
    y+=page===1?35:29
    for(const [i,body] of section.paragraphs.entries()){
      const split = index===4 && (i===1||i===2)
      if(index===4 && (i===1 || i===3))y+=4
      y = paragraph(body,y,section.bullets,split)+4
    }
    y+=page===1?8:3
  }
  sheet(3)
  font(26,navy,'bold','times').text('Electronic signatures',x,120)
  font(10.5,muted,'bold').text('Each representative verified their email and accepted this statement before signing.',x,144)
  font(10.5,ink).text(pdf.splitTextToSize('“'+consent+'”',width),x,161,{lineHeightFactor:1.35})

  // jsPDF's width table omits some WinAnsi glyphs. Bound those and
  // measure without kerning so an unusually long name cannot clip.
  function fit(value:string,initial:number) {
    let size = initial
    const room = width-99
    const widths = Array.from(value,c=>c.charCodeAt(0)>126 ? 1.04 : pdf.getTextWidth(c)/initial+.01)
    const total = widths.reduce((sum,w)=>sum+w,0)
    while(size>8 && size*total>room)size-=.5
    const rows:string[] = []
    let start=0, used=0
    for(const [i,w] of widths.entries()) {
      if(used+w*size>room){
        rows.push(value.slice(start,i))
        start=i
        used=0
      }
      used+=w*size
    }
    rows.push(value.slice(start))
    return {size,rows}
  }
  ordered.forEach(({signer:s,label},i)=>{
    const top = 201+i*158, left=x+13
    pdf.setLineWidth(.65).setFillColor(tint).rect(x,top,width,24,'F')
    pdf.setDrawColor(line).rect(x,top,width,146,'S')
    font(10,teal,'bold').text(label.toUpperCase(),left,top+16)
    const time = dateFormat.format(new Date(s.signedAt)).replace(/\s/g,' ')
    font(9.5,ink).text('Signed '+time,right-13,top+16,{align:'right'})
    font(9,muted,'bold').text('Signature',left,top+46)
    font(20,navy,'italic','times')
    const sig = fit(s.signature,20)
    pdf.setFontSize(sig.size).text(sig.rows,x+84,top+41+sig.size*.34-(sig.rows.length-1)*sig.size*.55,{lineHeightFactor:1.1})
    rule(top+58,left,right-13)
    const fields = [['Name',s.name],['Title',s.title],['Verified email',s.email]].map(([key,value])=>{
      font(10.5,ink)
      return {key,...fit(value,10.5)}
    })
    const height = fields.reduce((sum,f)=>sum+f.size*1.13*f.rows.length,0)
    const gap = (146-58-height)/4
    let row = top+58+gap
    for(const {key,size,rows} of fields){
      font(9,muted,'bold').text(key,left,row+size*.95)
      font(size,ink).text(rows,x+84,row+size*.95,{lineHeightFactor:1.13})
      row += size*1.13*rows.length+gap
    }
  })
  font(9,muted,'bold').text('Agreement SHA-256',x,700)
  font(10,ink,'normal','courier').text(digest,x,717)
  return Buffer.from(pdf.output('arraybuffer'))
}

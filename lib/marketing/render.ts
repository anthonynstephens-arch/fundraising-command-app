import QRCode from 'qrcode'
import {formats,type Brand,type Graphic} from './studio'
function image(url:string){return new Promise<HTMLImageElement|null>(resolve=>{if(!url)return resolve(null);const img=new Image();img.crossOrigin='anonymous';img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=url})}
function contain(ctx:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number){const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);ctx.drawImage(img,x+(w-img.naturalWidth*scale)/2,y+(h-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale)}
function lines(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,size:number,maxLines:number){
 let font=size,rows:string[]=[];for(let trial=0;trial<8;trial++){
 ctx.font=`700 ${font}px Arial, sans-serif`;rows=[];let row='';for(const word of text.split(/\s+/)){if(ctx.measureText(row+' '+word).width>width&&row){rows.push(row);row=word}else row=(row+' '+word).trim()}if(row)rows.push(row);if(rows.length<=maxLines&&rows.every(r=>ctx.measureText(r).width<=width))break;font*=.88
 }
 rows.slice(0,maxLines).forEach((line,i)=>ctx.fillText(line,x,y+i*font*1.12));return y+Math.min(rows.length,maxLines)*font*1.12
}
function textColor(hex:string){const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179?'#152538':'#ffffff'}
export async function renderMarketingGraphic(brand:Brand,g:Graphic,logo:string,url:string){
 const f=formats[g.format]||formats.portrait,canvas=document.createElement('canvas');canvas.width=f.width;canvas.height=f.height;const c=canvas.getContext('2d')!;const s=f.width/1080,w=1080,h=f.height/s,pad=72
 c.scale(s,s);c.fillStyle=g.layout==='minimal'?brand.paper:brand.ink;c.fillRect(0,0,w,h)
 const background=g.layout==='minimal'?brand.paper:brand.ink,text=textColor(background),muted=text==='#ffffff'?'#c3cedc':'#516176'
 const [photo,mark,qr]=await Promise.all([image(g.imageUrl),g.showLogo?image(logo):null,g.showQr&&url?QRCode.toDataURL(url,{width:320,margin:4,color:{dark:'#14243b',light:'#ffffff'},errorCorrectionLevel:'M'}).then(image):Promise.resolve(null)])
 c.fillStyle=brand.accent;c.fillRect(pad,60,64,6)
 c.fillStyle=text;c.font='700 26px Arial, sans-serif';c.fillText(brand.name.slice(0,55),pad,120)
 if(mark){c.fillStyle='#ffffff';c.fillRect(w-pad-106,60,106,106);contain(c,mark,w-pad-98,68,90,90)}
 const headY=mark?235:205
 c.fillStyle=text;let bottom=lines(c,g.headline||'Your campaign. Your community.',pad,headY,w-pad*2,g.layout==='minimal'?90:82,3)
 c.fillStyle=muted;c.font='400 30px Arial, sans-serif';bottom=Math.max(bottom+32,headY+100)
 const subLines=g.subhead.split(/\s+/);let row='',sy=bottom
 for(const word of subLines){if(c.measureText(row+' '+word).width>w-pad*2&&row){c.fillText(row,pad,sy);row=word;sy+=39;if(sy>bottom+80)break}else row=(row+' '+word).trim()}if(row)c.fillText(row,pad,sy)
 const footerY=h-242,photoTop=Math.min(sy+52,footerY-160),photoHeight=footerY-photoTop-36
 if(photo&&photoHeight>60){c.fillStyle='#ffffff';c.fillRect(pad,photoTop,w-pad*2,photoHeight);contain(c,photo,pad+22,photoTop+22,w-pad*2-44,photoHeight-44)}
 else if(g.layout==='editorial'){c.strokeStyle=brand.accent;c.lineWidth=2;c.beginPath();c.moveTo(pad,photoTop+40);c.lineTo(w-pad,photoTop+40);c.stroke();c.fillStyle=muted;c.font='400 26px Arial';lines(c,g.footer||'Created for the people who show up.',pad,photoTop+95,w-pad*2,32,3)}
 c.fillStyle=brand.accent;c.fillRect(pad,footerY,qr?w-pad*2-200:w-pad*2,72)
 c.fillStyle=textColor(brand.accent);lines(c,g.cta||'Shop the collection',pad+22,footerY+47,qr?w-pad*2-244:w-pad*2-44,29,1)
 c.fillStyle=muted;c.font='400 23px Arial';lines(c,g.footer||url.replace(/^https?:\/\//,''),pad,footerY+118,qr?w-pad*2-205:w-pad*2,23,2)
 if(qr)contain(c,qr,w-pad-170,footerY-10,170,170)
 c.fillStyle=brand.accent;c.fillRect(0,h-12,w,12)
 return {canvas,imageMissing:!!g.imageUrl&&!photo,logoMissing:!!logo&&g.showLogo&&!mark}
}

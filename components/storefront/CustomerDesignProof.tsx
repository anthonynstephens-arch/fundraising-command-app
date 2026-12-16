import {printFinish} from '@/lib/prints/spec'
export default function CustomerDesignProof({proof}:{proof:any}){
  const g=proof.graphic
  if(!g)return null
  const spec=proof.design?.printSpec
  if(spec)return <figure style={{margin:0,maxWidth:480}}>
    <img src={proof.design.proofImages.front} alt={proof.garment+' preview'} style={{width:'100%',borderRadius:12}}/>
    <figcaption>{printFinish(spec)&&printFinish(spec)+' · '}{spec.width}″ × {spec.height}″ · {spec.cut==='contour'?'Contour cut':'Straight cut'}{(!spec.finish||spec.finish==='white')&&' · '+(spec.cut==='contour'?'Border':'Background')+' '+spec.border}
      {spec.removeWhite&&' · White background removed'}<br/>
      <a href={proof.design.proofImages.front} target="_blank" rel="noreferrer">View full-size mockup</a>
    </figcaption>
  </figure>
  if(proof.design?.proofImages)return <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,360px))',gap:16}}>{Object.entries(proof.design.proofImages).map(([side,url])=><figure key={side} style={{margin:0}}><img src={url as string} alt={side+' design proof'} style={{width:'100%',borderRadius:10,objectFit:'contain'}}/><figcaption>{side.replace(/([A-Z])/g,' $1')} · {proof.design.placements?.[side]?.decorationMethod||'Printing'} · {Number(proof.design.printDimensions?.[side]?.widthIn||0).toFixed(2)}″ wide <a href={url as string} target="_blank" rel="noreferrer">Full-size proof</a></figcaption></figure>)}</div>
  const position:Record<string,[number,number]>={'left-chest':[61,35],'right-chest':[39,35],'full-front':[50,45],'full-back':[50,45],'left-sleeve':[82,33],'right-sleeve':[18,33]}
  const [x,y]=position[g.garment_placement]||[50,45]
  return <figure style={{margin:'1rem 0'}}><div style={{position:'relative',maxWidth:360,aspectRatio:'1',background:'#eee',borderRadius:8}}>
    {proof.image&&<img src={proof.image} alt={proof.garment} style={{width:'100%',height:'100%',objectFit:'contain'}}/>}
    <img src={g.url} alt={g.name} style={{position:'absolute',left:x+'%',top:y+'%',transform:'translate(-50%,-20%)',width:Math.min(70,Number(g.print_width_inches)*3)+'%',maxHeight:'55%',objectFit:'contain'}}/>
  </div><figcaption>{g.name} · {g.print_width_inches}″ wide · {g.garment_placement.replaceAll('-',' ')}<br/>Placement preview on supplier garment image</figcaption></figure>
}

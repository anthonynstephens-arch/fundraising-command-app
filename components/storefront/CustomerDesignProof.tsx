export default function CustomerDesignProof({proof}:{proof:any}){
  const g=proof.graphic
  if(!g)return null
  const position:Record<string,[number,number]>={'left-chest':[61,35],'right-chest':[39,35],'full-front':[50,45],'full-back':[50,45],'left-sleeve':[82,33],'right-sleeve':[18,33]}
  const [x,y]=position[g.garment_placement]||[50,45]
  return <figure style={{margin:'1rem 0'}}><div style={{position:'relative',maxWidth:360,aspectRatio:'1',background:'#eee',borderRadius:8}}>
    {proof.image&&<img src={proof.image} alt={proof.garment} style={{width:'100%',height:'100%',objectFit:'contain'}}/>}
    <img src={g.url} alt={g.name} style={{position:'absolute',left:x+'%',top:y+'%',transform:'translate(-50%,-20%)',width:Math.min(70,Number(g.print_width_inches)*3)+'%',maxHeight:'55%',objectFit:'contain'}}/>
  </div><figcaption>{g.name} · {g.print_width_inches}″ wide · {g.garment_placement.replaceAll('-',' ')}<br/>Placement preview on supplier garment image</figcaption></figure>
}

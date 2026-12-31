export const dynamic="force-dynamic"
export async function GET(request:Request){
  const p=new URL(request.url).searchParams
  const src=p.get("src")||"",id=p.get("id")||"",style=p.get("style")||""
  if(!/^(san|ss)$/.test(src)||!/^\d{1,7}$/.test(id)||!/^[-\w. +/]{1,55}$/.test(style))return Response.json({tables:[]},{status:400})
  const query=new URLSearchParams({src,id,style})
  try{
    const response=await fetch("https://production-command.anthony-n-stephens.chatgpt.site/api/apparel-size?"+query,{
      headers:{Origin:"https://www.fundraisercommand.com",Accept:"application/json"},
      signal:AbortSignal.timeout(12000),cache:"no-store",redirect:"manual"
    })
    const data=response.ok?await response.json().catch(()=>null):null
    if(!Array.isArray(data?.tables))return Response.json({tables:[],upstream:response.status},{status:502})
    const tables=data.tables.filter((t:any)=>t.kind!=="fit"&&t.sizes?.length&&t.rows?.length)
    return Response.json({tables},{headers:{"Cache-Control":tables.length?"public, s-maxage=86400, stale-while-revalidate=604800":"no-store"}})
  }catch{return Response.json({tables:[]},{status:503})}
}

export type Player={id?:string,first_name:string,last_name:string,jersey:string,birthday:string,parent_email:string,graphic?:string,active?:boolean}
export type Program={program:string,currency:string,rate:number,enabled:boolean,products:string[],basis:'purchase'|'dollar'}
export const defaults:Program={program:'Manakoa Rewards',currency:'Points',rate:1,enabled:false,basis:'dollar',products:[]}
export const clean=(s:string)=>s.trim().normalize('NFKC').replace(/\s+/g,' ')
export const family=(s:string)=>clean(s).toLowerCase()
export function dates(value:string){
 const a=value.trim(),out=new Set<string>()
 function add(m:string,d:string,y:string){
  const iso=[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-')
  const dt=new Date(iso+'T00:00:00Z')
  if(+y>=1900&&+dt<=Date.now()&&dt.toISOString().slice(0,10)===iso)out.add(iso)
 }
 const iso=a.match(/^(\d{4})-(\d\d)-(\d\d)$/),us=a.match(/^(\d\d?)[./-](\d\d?)[./-](\d{4})$/)
 if(iso)add(iso[2],iso[3],iso[1])
 else if(us)add(us[1],us[2],us[3])
 else if(/^\d{6,8}$/.test(a))for(const n of [1,2])if(a.length-n-4>=1&&a.length-n-4<=2)add(a.slice(0,n),a.slice(n,-4),a.slice(-4))
 return [...out]
}
export function age(date:string){
 const today=new Date().toISOString()
 return dates(date).length===1?+today.slice(0,4)-Number(date.slice(0,4))-Number(today.slice(5,10)<date.slice(5,10)):'—'
}
export function valid(p:Player){
 return [p.first_name,p.last_name,p.jersey,p.parent_email,p.birthday].every(v=>typeof v==='string'&&!!v.trim()&&!/[\x00-\x1f]/.test(v))&&
 p.first_name.length<=60&&p.last_name.length<=60&&/^\d{1,4}$/.test(p.jersey)&&dates(p.birthday)[0]===p.birthday&&p.parent_email.length<=254&&/^[^<>,;@\s]+@[^<>,;@\s]+\.[^<>,;@\s]+$/.test(p.parent_email)
}
export function rows(grid:string[][]){
 const offset=grid.some(r=>r.length>=7)?1:0
 const result:Player[]=[]
 for(const row of grid){
  const [jersey='',first_name='',last_name='',dob='',,parent_email='']=row.slice(offset).map(v=>String(v??'').trim())
  if(![jersey,first_name,last_name,dob,parent_email].some(Boolean)||/jersey|number|^#$/i.test(jersey)&&/first/i.test(first_name))continue
  const d=dates(dob)
  result.push({jersey,first_name,last_name,birthday:d.length===1?d[0]:dob,parent_email})
 }
 return result
}
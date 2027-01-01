import {colors,remaining,type Release} from '@/lib/manakoa/releases'
import styles from './ReleaseBadge.module.css'
export default function ReleaseBadge({release}:{release?:Release}){
 if(!release)return null
 const {rule}=release,left=remaining(release)
 if(!rule.exclusive&&!Number.isFinite(left))return null
 const color=rule.color||'Grape'
 return <div className={styles.stack+' '+styles[rule.style||'Pill']+(rule.pulse&&left?' '+styles.pulse:'')} style={{'--badge':colors[color],'--ink':color==='Gold'?'#20170b':'#fff'} as React.CSSProperties}>
  {rule.exclusive&&<b>Players only</b>}
  {Number.isFinite(left)&&<b>{left?<><em>Special release · </em><i>Limited · </i>{left} left</>:'Sold out'}</b>}
 </div>
}

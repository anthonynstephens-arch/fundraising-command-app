'use client'

import {useEffect,useMemo,useState} from 'react'
import type {SectionProduct,StoreLayout,StoreSection} from '@/lib/public/store-sections'
import {storeGroups} from '@/lib/public/store-sections'
import styles from './StoreSectionsEditor.module.css'

type Store = StoreLayout & {name:string;slug:string;products:SectionProduct[]}
type Props = {campaignId:string;organizationId:string}

export default function StoreSectionsEditor({campaignId,organizationId}:Props) {
  const [store,setStore]=useState<Store|null>(null)
  const [groups,setGroups]=useState<StoreSection[]>([])
  const [active,setActive]=useState('')
  const [filter,setFilter]=useState('')
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [saving,setSaving]=useState(false)
  const [reload,setReload]=useState(0)
  const selected=groups.find(group=>group.id===active)
  const dirty=!!store && JSON.stringify(store.sections)!==JSON.stringify(groups)
  const preview=useMemo(()=>storeGroups(store?.products||[],groups),[store,groups])
  useEffect(()=>{
    const controller=new AbortController()
    async function load(){
      setStore(null);setError('');setMessage('')
      try{
        const query=new URLSearchParams({campaignId,organizationId})
        const response=await fetch('/api/portal/store-sections?'+query,{cache:'no-store',signal:controller.signal})
        const data=await response.json()
        if(!response.ok)throw Error(data.error)
        if(controller.signal.aborted)return
        setStore(data);setGroups(data.sections);setActive(data.sections[0]?.id||'');setFilter('')
      }catch(e){if(!controller.signal.aborted)setError((e as Error).message)}
    }
    void load()
    return ()=>controller.abort()
  },[campaignId,organizationId,reload])
  function change(next:StoreSection[]){setGroups(next);setMessage('');setError('')}
  function edit(values:Partial<StoreSection>){change(groups.map(g=>g.id===active?{...g,...values}:g))}
  function choose(id:string){setActive(id);setFilter('')}
  function add(){
    const id=crypto.randomUUID()
    change([...groups,{id,title:'',productIds:[]}]);choose(id)
  }
  function move(i:number,by:number){
    const next=[...groups]
    next.splice(i+by,0,...next.splice(i,1))
    change(next)
  }
  function remove(){
    const next=groups.filter(g=>g.id!==active)
    change(next);choose(next[0]?.id||'')
  }
  async function save(){
    if(!store || saving)return
    setSaving(true);setError('');setMessage('')
    try{
      const response=await fetch('/api/portal/store-sections',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({campaignId,organizationId,sections:groups,revision:store.revision})})
      const data=await response.json()
      if(!response.ok)throw Error(data.error)
      setStore({...store,...data});setGroups(data.sections);setMessage('Sections saved to '+store.name+'.')
    }catch(e){setError((e as Error).message || 'Could not save sections.')}
    finally{setSaving(false)}
  }
  const matches=store?.products.filter(p=>p.title.toLowerCase().includes(filter.trim().toLowerCase()))||[]
  return <section className={styles.panel} aria-label="Store sections">
    <header className={styles.head}>
      <div><small>{store?.name || 'Storefront'}</small><h2>Store sections</h2>
        <p>Name a section and choose its garments. Shoppers can jump to each section from the top of the store.</p>
      </div>
      {store&&<a href={'/stores/play-manakoa/'+store.slug.slice('manakoa-'.length)} target="_blank" rel="noreferrer">View store ↗</a>}
    </header>
    {!store&&!error&&<p role="status">Loading garments…</p>}
    {store&&<fieldset disabled={saving} className={styles.fields}>
      <div className={styles.layout}>
        <div className={styles.list}>
          <div className={styles.row}><strong>Section order</strong><button type="button" onClick={add} disabled={groups.length>=60}>+ Add section</button></div>
          {!groups.length&&<p>Your products appear in one grid. Add a section to start organizing them.</p>}
          {groups.map((g,i)=><div className={styles.item} data-active={active===g.id} key={g.id}>
            <button type="button" aria-pressed={active===g.id} onClick={()=>choose(g.id)}><span>{g.title||'New section'}</span><b>{g.productIds.length}</b></button>
            <button type="button" disabled={i===0} aria-label={'Move '+(g.title||'section')+' up'} onClick={()=>move(i,-1)}>↑</button>
            <button type="button" disabled={i===groups.length-1} aria-label={'Move '+(g.title||'section')+' down'} onClick={()=>move(i,1)}>↓</button>
          </div>)}
          <p>Empty sections stay hidden. Unassigned garments stay available under More gear.</p>
        </div>
        {selected&&<div className={styles.picker}>
          <label>Section title<input key={selected.id} type="text" maxLength={70} value={selected.title} onChange={e=>edit({title:e.target.value})} placeholder="e.g. Hoodies & sweatshirts"/></label>
          <div className={styles.row}><strong>Garments · {selected.productIds.length} selected</strong>
            <button type="button" onClick={remove}>Remove section</button></div>
          <input aria-label="Find a garment" type="search" placeholder="Search garments" value={filter} onChange={e=>setFilter(e.target.value)}/>
          <div className={styles.catalog}>
            {matches.map(product=>{
              const checked=selected.productIds.includes(product.id)
              return <label key={product.id} data-checked={checked}>
                <input type="checkbox" checked={checked} onChange={()=>edit({productIds:checked?
                  selected.productIds.filter(id=>id!==product.id):[...selected.productIds,product.id]})}/>
                {product.image&&<img src={product.image} alt="" loading="lazy"/>}<span>{product.title}</span>
              </label>
            })}
            {!matches.length&&<p>{filter?'No matching garments.':'There are no active products in this store yet.'}</p>}
          </div>
        </div>}
      </div>
      {preview.length>0&&<div className={styles.preview}><strong>Quick navigation preview</strong>
        {preview.map(group=><span key={group.id}>{group.title.trim()||'New section'} · {group.items.length}</span>)}</div>}
      <footer className={styles.foot}>
        <button type="button" className={styles.save} onClick={save} disabled={!dirty||saving}>{saving?'Saving…':'Save sections'}</button>
        <button type="button" disabled={!dirty} onClick={()=>{change(store.sections);choose(store.sections[0]?.id||'')}}>Discard changes</button>
        <p role="status">{message||(dirty?'Unsaved changes':'')}</p>
      </footer>
    </fieldset>}
    {error&&<div role="alert" className={styles.error}>{error} <button type="button" onClick={()=>setReload(i=>i+1)}>Reload saved sections</button></div>}
  </section>
}

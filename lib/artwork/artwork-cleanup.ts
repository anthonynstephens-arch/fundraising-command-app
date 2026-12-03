import {STUDIO_ORIGIN} from '@/lib/portal/product-builder'

export function rasterArtworkToPng(file:File):Promise<File|null>{
  const dialog=document.createElement('dialog')
  dialog.style.cssText='padding:0;border:0;border-radius:12px;width:96vw;height:95dvh;max-width:1200px'
  const frame=document.createElement('iframe')
  frame.title='Advanced artwork editor'
  frame.style.cssText='display:block;width:100%;height:100%;border:0'
  frame.src=STUDIO_ORIGIN+'/artwork-editor'
  dialog.append(frame)
  document.body.append(dialog)
  return new Promise((resolve,reject)=>{
    const timeout=window.setTimeout(()=>finish(null,'Editor could not open. Please retry.'),30000)
    function finish(result:File|null,error?:string){
      clearTimeout(timeout)
      window.removeEventListener('message',receive)
      dialog.remove()
      if(error)reject(Error(error))
      else resolve(result)
    }
    function receive(event:MessageEvent){
      if(event.source!==frame.contentWindow||event.origin!==STUDIO_ORIGIN)return
      if(event.data?.type==='editor-ready'){
        clearTimeout(timeout)
        frame.contentWindow?.postMessage({type:'edit-file',file},STUDIO_ORIGIN)
      }
      if(event.data?.type==='editor-finished')finish(event.data.file||null,event.data.error)
    }
    window.addEventListener('message',receive)
    dialog.oncancel=()=>finish(null)
    dialog.showModal()
  })
}

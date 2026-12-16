import {Manrope,DM_Sans,Montserrat,Oswald,Barlow_Condensed,Playfair_Display,Lora,Fraunces,Source_Serif_4} from 'next/font/google'

// Self-host the families. Browsers only fetch faces used in the current design
// or visible in the selector, never the whole library on every shop visit.
const manrope=Manrope({subsets:['latin'],display:'swap',preload:false})
const dm=DM_Sans({subsets:['latin'],display:'swap',preload:false,style:['normal','italic']})
const montserrat=Montserrat({subsets:['latin'],display:'swap',preload:false,style:['normal','italic']})
const oswald=Oswald({subsets:['latin'],display:'swap',preload:false})
const barlow=Barlow_Condensed({subsets:['latin'],display:'swap',preload:false,weight:['400','600','800'],style:['normal','italic']})
const playfair=Playfair_Display({subsets:['latin'],display:'swap',preload:false,style:['normal','italic']})
const lora=Lora({subsets:['latin'],display:'swap',preload:false,style:['normal','italic']})
const fraunces=Fraunces({subsets:['latin'],display:'swap',preload:false,style:['normal','italic']})
const source=Source_Serif_4({subsets:['latin'],display:'swap',preload:false,style:['normal','italic']})
const families={manrope,dm,montserrat,oswald,barlow,playfair,lora,fraunces,source}
const declarations=Object.entries(families).map(([key,face])=>'--studio-'+key+':'+face.style.fontFamily).join(';')

// Keep bindings with the stylesheets that Preview clones into its own document.
// All values come from the static imports above, never from store input.
export default function StoreFonts(){
 return <style>{'.macac-store,.manakoa-store,.se-editor{'+declarations+'}'}</style>
}

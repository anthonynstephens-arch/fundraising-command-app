import type {Kind,Plan,Step} from './types'

export function template(org:{name:string;slug:string},campaignId:string):Plan{
 const mac=org.slug==='macac'
 const steps:Step[]=[]
 function add(kind:Kind,title:string,who:string,instructions:string,required=true){
  steps.push({kind,id:kind,title,instructions,assignee:who,assigneeId:'',due:'',link:'',required,
   state:'open',answers:{},files:[],comments:[]})
 }
 const lead=mac?'Adanna Smith':'Organization lead'
 const team=mac?'Advancement Committee':'Merchandise team'
 const treasurer=mac?'Kristin Ansel':'Treasurer'
 add('profile','Confirm your organization',lead,'Tell Detroit Decal & Apparel who should receive updates about the store. Include your organization’s preferred contact details.')
 add('team','Choose your launch team',lead,mac?'Confirm who needs access and which responsibilities each person should have. Include Carla Hotts for conference apparel, Kristin Ansel for finances and Lauren Penner for leadership review.':'List the people who need access and the responsibilities each person should have. Account approvals are managed separately.')
 add('domain','Choose your vanity URL',lead,'Choose a short, memorable .store address for your community. We’ll check the preferred name first, then your backup if needed.')
 add('artwork','Share your approved logos',mac?'Adanna Smith & Lauren Penner':'Brand lead','Attach approved color variations and any brand guidelines. Tell us which designs are permitted on light and dark products. Files stay private until separately added to the store artwork library.')
 add('designer','Offer a customer designer?',team,'Decide whether shoppers can personalize items using only the logos your organization has approved. Your team keeps its own admin design tools either way.')
 add('merchandise','Review products and pricing',team,'Confirm the garments, colors, sizes, logo placements and retail prices. Include any changes you want us to make before launch.')
 add('funding','Confirm fundraising terms',team,mac?'MACAC administrators set retail prices above the minimum for each item. MACAC receives 75% of the markup. Detroit Decal & Apparel retains the minimum plus 25% of the markup for processing and platform fees.':'Confirm the contribution percentage or fixed amount per item. Note any products that need different terms. The store team will verify the configured rates.')
 add('finance','Set up payouts and reports',treasurer,'Choose your reporting schedule and payment contact. Complete banking details separately in Payment Preferences. Keep account information out of the checklist.')
 if(mac)add('conference','Plan annual conference apparel','Carla Hotts','Share the conference date, apparel ideas, additional event logo, preferred quantities and ordering deadline. You can continue this after the main store opens.',false)
 add('agreement','Review and sign the agreement',lead,mac?'Two authorized MACAC representatives and Anthony Stephens sign online. After all three sign, the portal saves a PDF and emails a copy to each signer.':'An authorized representative can review the agreement supplied by Detroit Decal & Apparel and sign this exact version.')
 add('preview','Approve the storefront',mac?'Lauren Penner & leadership':'Organization lead','Review the storefront, product lineup and retail prices. Ask for changes or approve the proposed launch.')
 add('launch','Choose a launch date',lead,'Propose an opening date and share your announcement plan. Detroit Decal & Apparel will confirm the date and open the store after review.')
 return {title:mac?'MACAC | The Collection':'Storefront onboarding',welcome:mac?'Welcome, MACAC. Let’s prepare your collection for members across Michigan.':'Work with Detroit Decal & Apparel to prepare your store for launch.',
  launchDate:'',enabled:mac,steps,events:[],domainStatus:'requested',domainChoice:'',designer:mac?'disabled':null,launchedAt:'',campaignId}
}

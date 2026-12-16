export const types = {
  profile:'Organization details', team:'Team & access', domain:'Vanity URL', artwork:'Approved logos',
  designer:'Customer designer', merchandise:'Merchandise & pricing', funding:'Fundraising terms',
  finance:'Payouts & reporting', conference:'Special collections', agreement:'Agreement',
  preview:'Storefront preview', launch:'Launch planning', custom:'Custom task'
} as const
export type Kind = keyof typeof types
export type State='open'|'review'|'changes'|'approved'
export type Person={id:string;name:string;email:string;role:string}
export type Attachment={path:string;name:string;size:number;type:string;id:string;at:string;by:string;official:boolean}
export type Comment={id:string;by:string;at:string;body:string}
export type Spec={
  id:string; kind:Kind; title:string; instructions:string; assignee:string; assigneeId:string;
  required:boolean; due:string; link:string
}
export type Step=Spec & {
  state:State; answers:Record<string,string>; files:Attachment[]; comments:Comment[];
  submittedBy?:string; submittedAt?:string; approvedAt?:string; approvedBy?:string;
  signature?:{by:string;name:string;at:string;fileId:string;actor:string}
}
export type Plan={
  title:string;welcome:string;launchDate:string;enabled:boolean;steps:Step[];
  events:{id:string;by:string;at:string;message:string;stepId:string}[];
  domainStatus:'requested'|'available'|'unavailable'|'connected'; domainChoice:string;
  designer:'enabled'|'disabled'|null; launchedAt:string;campaignId:string
}
export type Campaign={id:string;name:string;slug:string;status:string;url:string}
export type Context={
  actor:Person;admin:boolean;platform:boolean;org:{id:string;name:string;slug:string};
  participants:Person[];campaigns:Campaign[];logoCount:number;revision:number;plan:Plan
}
export type Change=(action:string,body?:Record<string,unknown>,file?:File)=>Promise<boolean>
export type StoreItem={title:string;image:string;price:string;count:number}
export type Workspace=Context & {catalog:StoreItem[];payoutStatus:string;editable:string[];readable:string[]}

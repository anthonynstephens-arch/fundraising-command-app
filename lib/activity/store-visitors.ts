// Public route allowlist shared by the browser and server. Client tenant IDs are never trusted.
export function storeVisitScope(path:string):{campaignSlug?:string;organizationSlug?:string;area:string}|null{
 const pathname=path.split('?')[0]
 let match=/^\/fundraisers\/([a-z0-9-]+)(?:\/products\/([a-z0-9-]+))?\/?$/i.exec(pathname)
 if(match)return {campaignSlug:match[1],area:match[2]?'Product page':'Storefront'}
 match=/^\/customize\/([a-z0-9-]+)\/?$/i.exec(pathname)
 if(match)return {campaignSlug:match[1],area:'Customer designer'}
 if(pathname==='/stores/dmd/private')return {organizationSlug:'detroit-metropolitan-dance',area:'Private store'}
 if(/^\/stores\/play-manakoa\/?$/.test(pathname))return {organizationSlug:'play-manakoa',area:'Store home'}
 match=/^\/stores\/play-manakoa\/(volleyball|flag-football)\/?$/.exec(pathname)
 if(match)return {campaignSlug:'manakoa-'+match[1],area:'Club store'}
 match=/^\/stores\/(macac|echinus)\/?$/.exec(pathname)
 return match?{campaignSlug:match[1],area:'Storefront'}:null
}

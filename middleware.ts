import {NextRequest,NextResponse} from 'next/server'
export function middleware(request:NextRequest){
 if(!request.cookies.has('fc_owner_view_as'))return NextResponse.next()
 const path=request.nextUrl.pathname
 if(path==='/api/admin/view-as')return NextResponse.next()
 if(!['GET','HEAD','OPTIONS'].includes(request.method)&&path!=='/api/portal/collections')return NextResponse.json({error:'View as is read-only. Exit preview to make changes.'},{status:403})
 if(path.startsWith('/api/')&&!path.startsWith('/api/portal/'))return NextResponse.json({error:'Exit user preview to access administration.'},{status:403})
 if(!path.startsWith('/api/')&&!path.startsWith('/portal')&&!path.startsWith('/_next/')&&!/\.[a-z0-9]+$/i.test(path))return NextResponse.redirect(new URL('/portal',request.url))
 return NextResponse.next()
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico).*)']}

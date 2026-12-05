import {inviteMember} from '@/lib/portal/member-invite'
import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { authorizeAccessAdministration, canEditAccessRole } from "@/lib/portal/access-administration"

const allowedRoles=["owner","admin","manager","viewer"]

async function access(organizationId:string){
  return authorizeAccessAdministration(organizationId)
}

async function findUserByEmail(db:any,email:string){
  let page=1
  for(let i=0;i<10;i++){
    const {data,error}=await db.auth.admin.listUsers({page,perPage:1000})
    if(error) throw error
    const match=data.users.find((u:any)=>(u.email||"").toLowerCase()===email.toLowerCase())
    if(match) return match
    if(data.users.length<1000) break
    page++
  }
  return null
}

export async function POST(req:NextRequest){
  try{
    const body=await req.json()
    const organizationId=String(body.organizationId||"")
    const email=String(body.email||"").trim().toLowerCase()
    const role=String(body.role||"viewer")
    const action=String(body.action||"add")
    if(!organizationId||!email||!allowedRoles.includes(role)) return NextResponse.json({error:"Invalid member details."},{status:400})
    const gate=await access(organizationId)
    if(!gate.ok) return NextResponse.json({error:"Not authorized."},{status:gate.status})
    if(role==="owner"&&!gate.platform&&gate.role!=="owner") return NextResponse.json({error:"Only an owner can assign another owner."},{status:403})

    const db=createAdminClient()

    if(action==="resend"){
      const membershipId=String(body.membershipId||"")
      if(!membershipId) return NextResponse.json({error:"Missing membership."},{status:400})
      const {data:membership}=await db.from("organization_members").select("id,user_id,role").eq("id",membershipId).eq("organization_id",organizationId).maybeSingle()
      if(!membership) return NextResponse.json({error:"Membership not found."},{status:404})
      const {data:userData}=await db.auth.admin.getUserById(membership.user_id)
      const oldUser=userData?.user
      if(oldUser?.email_confirmed_at) return NextResponse.json({error:"This member has already activated their account."},{status:400})
      if(!oldUser?.email)return NextResponse.json({error:'User email not found.'},{status:400})
      await inviteMember(db,oldUser.email)
      return NextResponse.json({ok:true,invited:true,userId:oldUser.id})
    }

    let authUser=await findUserByEmail(db,email)
    let invited=false
    if(!authUser){
      authUser=await inviteMember(db,email)
      invited=true
    }
    if(!authUser) return NextResponse.json({error:"Unable to create user access."},{status:400})

    const {data:existing}=await db.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",authUser.id).maybeSingle()
    if(existing&&!canEditAccessRole(gate,existing.role,role))return NextResponse.json({error:"Only an owner can change another owner."},{status:403})
    const {data,error}=await db.from("organization_members")
      .upsert({organization_id:organizationId,user_id:authUser.id,role},{onConflict:"organization_id,user_id"})
      .select("id,user_id,role,created_at").single()
    if(error) return NextResponse.json({error:error.message},{status:400})
    return NextResponse.json({member:data,email:authUser.email,invited,message:"User added. Assign collections in Users & Access."})
  }catch(e:any){return NextResponse.json({error:e?.message||"Unable to add member."},{status:500})}
}

export async function PATCH(req:NextRequest){
  try{
    const body=await req.json()
    const organizationId=String(body.organizationId||"")
    const membershipId=String(body.membershipId||"")
    const role=String(body.role||"")
    if(!organizationId||!membershipId||!allowedRoles.includes(role)) return NextResponse.json({error:"Invalid role update."},{status:400})
    const gate=await access(organizationId)
    if(!gate.ok) return NextResponse.json({error:"Not authorized."},{status:gate.status})
    if(role==="owner"&&!gate.platform&&gate.role!=="owner") return NextResponse.json({error:"Only an owner can assign another owner."},{status:403})
    const db=createAdminClient()
    const {data:target}=await db.from("organization_members").select("role").eq("id",membershipId).eq("organization_id",organizationId).maybeSingle()
    if(!target)return NextResponse.json({error:"Member not found."},{status:404})
    if(!canEditAccessRole(gate,target.role,role))return NextResponse.json({error:"Only an owner can change another owner."},{status:403})
    const {error}=await db.from("organization_members").update({role}).eq("id",membershipId).eq("organization_id",organizationId)
    if(error) return NextResponse.json({error:error.message},{status:400})
    return NextResponse.json({ok:true})
  }catch(e:any){return NextResponse.json({error:e?.message||"Unable to update member."},{status:500})}
}

export async function DELETE(req:NextRequest){
  try{
    const body=await req.json()
    const organizationId=String(body.organizationId||"")
    const membershipId=String(body.membershipId||"")
    if(!organizationId||!membershipId) return NextResponse.json({error:"Invalid member."},{status:400})
    const gate=await access(organizationId)
    if(!gate.ok) return NextResponse.json({error:"Not authorized."},{status:gate.status})
    const db=createAdminClient()
    const {data:target}=await db.from("organization_members").select("role").eq("id",membershipId).eq("organization_id",organizationId).maybeSingle()
    if(!target)return NextResponse.json({error:"Member not found."},{status:404})
    if(!canEditAccessRole(gate,target.role))return NextResponse.json({error:"Only an owner can remove another owner."},{status:403})
    const {error}=await db.from("organization_members").delete().eq("id",membershipId).eq("organization_id",organizationId)
    if(error) return NextResponse.json({error:error.message},{status:400})
    return NextResponse.json({ok:true})
  }catch(e:any){return NextResponse.json({error:e?.message||"Unable to remove member."},{status:500})}
}

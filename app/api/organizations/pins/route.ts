import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { authorizeAccessAdministration, canEditAccessRole } from "@/lib/portal/access-administration"

const MACAC_ORG_ID = "9434cfa4-934a-40da-ac52-88be9f4cc33f"
const roles = new Set(["owner", "admin", "manager", "viewer"])

async function canManageOrganization(organizationId: string) {
  return (await authorizeAccessAdministration(organizationId)).ok
}

export async function GET(request: Request) {
  const organizationId = new URL(request.url).searchParams.get("organizationId")
  if (!organizationId) {
    return NextResponse.json({ error: "Organization is required." }, { status: 400 })
  }
  if (!await canManageOrganization(organizationId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const db = createAdminClient()
  const { data: credentials, error } = await db
    .from("portal_pin_credentials")
    .select("id,display_name,email,access_status,role,active,created_at")
    .eq("organization_id", organizationId)
    .order("created_at")
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  const ids = (credentials || []).map((credential) => credential.id)
  const { data: events } = ids.length
    ? await db
      .from("portal_pin_login_events")
      .select("credential_id,logged_in_at")
      .in("credential_id", ids)
      .order("logged_in_at", { ascending: false })
    : { data: [] as any[] }

  const stats = new Map<string, { loginCount: number; lastLogin: string | null }>()
  for (const event of events || []) {
    const current = stats.get(event.credential_id) || { loginCount: 0, lastLogin: null }
    current.loginCount += 1
    current.lastLogin ||= event.logged_in_at
    stats.set(event.credential_id, current)
  }

  return NextResponse.json({
    credentials: (credentials || []).map((credential) => ({
      ...credential,
      ...(stats.get(credential.id) || { loginCount: 0, lastLogin: null }),
    })),
  })
}

export async function POST(request: Request) {
  const { organizationId, displayName, role, pin } = await request.json()
  if (!organizationId || typeof displayName !== "string" || !roles.has(role) || !/^\d{4,8}$/.test(pin || "")) {
    return NextResponse.json({ error: "Enter a name, role, and a 4–8 digit PIN." }, { status: 400 })
  }
  const gate=await authorizeAccessAdministration(organizationId)
  if (!gate.ok || !canEditAccessRole(gate,"viewer",role)) return NextResponse.json({error:"Only department admins or owners can assign this role."},{status:403})
  const db = createAdminClient()
  const { data, error } = await db.rpc("create_portal_pin_credential", {
    input_organization_id: organizationId,
    input_display_name: displayName,
    input_role: role,
    input_pin: pin,
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true, id: data })
}

export async function PATCH(request: Request) {
 try {
  const { id, active, role } = await request.json()
  if (typeof id!=="string" || (active===undefined&&role===undefined) || (active!==undefined&&typeof active!=="boolean") || (role!==undefined&&!roles.has(role))) return NextResponse.json({error:"Invalid PIN login update."},{status:400})
  const db=createAdminClient()
  const {data:credential}=await db.from("portal_pin_credentials").select("organization_id,access_status,role").eq("id",id).maybeSingle()
  if(!credential)return NextResponse.json({error:"PIN login not found."},{status:404})
  const gate=await authorizeAccessAdministration(credential.organization_id)
  if(!gate.ok||!canEditAccessRole(gate,credential.role,role))return NextResponse.json({error:"Not authorized to change this access."},{status:403})
  if(credential.access_status!=="approved")return NextResponse.json({error:"Only approved PIN logins can be changed here."},{status:400})
  const {data:updated,error}=await db.from("portal_pin_credentials").update({...(active===undefined?{}:{active}),...(role===undefined?{}:{role}),updated_at:new Date().toISOString()}).eq("id",id).eq("organization_id",credential.organization_id).eq("access_status","approved").select("id").maybeSingle()
  if(error||!updated)return NextResponse.json({error:"Unable to update PIN access."},{status:400})
  if(active===false){const {error:sessionError}=await db.from("portal_pin_sessions").delete().eq("credential_id",id);if(sessionError)return NextResponse.json({error:"Access disabled, but session cleanup needs a retry."},{status:500})}
  return NextResponse.json({ok:true})
 }catch{return NextResponse.json({error:"Unable to update PIN access."},{status:400})}
}

export async function DELETE(request: Request) {
  const { id } = await request.json()
  if (!id) return NextResponse.json({ error: "PIN login is required." }, { status: 400 })
  const db = createAdminClient()
  const { data: credential } = await db.from("portal_pin_credentials").select("organization_id,access_status,role").eq("id", id).maybeSingle()
  const gate=credential?await authorizeAccessAdministration(credential.organization_id):null
  if (!credential || !gate?.ok || !canEditAccessRole(gate,credential.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const macac = credential.organization_id === MACAC_ORG_ID
  if (macac && credential.access_status === "pending") {
    return NextResponse.json({ error: "This MACAC access request is awaiting Adanna Smith’s review." }, { status: 409 })
  }
  const deletion = db.from("portal_pin_credentials").delete().eq("id", id).eq("organization_id", credential.organization_id)
  const { error } = await (macac ? deletion.eq("access_status", credential.access_status) : deletion)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}

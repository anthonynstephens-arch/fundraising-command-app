import {assignedCampaignIds} from './collection-access'
import 'server-only'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getPortalPinSession } from '@/lib/pin-auth'

const CAMPAIGN_MANAGER_ROLES = new Set(['owner', 'admin', 'manager'])
const CAMPAIGN_STOREFRONT_EDITOR_ROLES = new Set(['owner', 'admin', 'manager', 'viewer'])

function adminPermissions(isAdmin: boolean) {
  return {canRemoveProducts: isAdmin, canDeleteArtworkCollections: isAdmin}
}

async function authorizeCampaignForRoles(
  campaignId: string,
  organizationId: string,
  allowedRoles: Set<string>
) {
  const auth = await createClient()
  const [{ data: { user } }, pinSession] = await Promise.all([
    auth.auth.getUser(),
    getPortalPinSession(),
  ])

  if (!user && !pinSession) {
    return { ok: false as const, status: 401, error: 'Sign in to manage this campaign.' }
  }

  const db = createAdminClient()
  const { data: campaign, error: campaignError } = await db
    .from('campaigns')
    .select('id,organization_id,name,slug')
    .eq('id', campaignId)
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (campaignError) throw campaignError
  if (!campaign) {
    return { ok: false as const, status: 404, error: 'Campaign not found.' }
  }

  const {data:requirements,error:requirementsError}=await db.from('organizations').select('require_details,details_status').eq('id',organizationId).single()
  if(requirementsError)throw requirementsError
  if(requirements.require_details&&requirements.details_status!=='approved'){
    return {ok:false as const,status:403,error:'Department details must be accepted before managing campaigns.'}
  }

  if (
    !pinSession?.delegated &&
    pinSession?.organizationId === organizationId &&
    allowedRoles.has(pinSession.role) && pinSession.campaignIds?.includes(campaignId)
  ) {
    return { ok: true as const, db, campaign, actorId: `pin:${pinSession.credentialId}`, ...adminPermissions(new Set(['owner','admin']).has(pinSession.role)) }
  }

  if (!user) {
    return { ok: false as const, status: 403, error: 'You do not have permission to manage this campaign.' }
  }

  const [{ data: platform }, { data: membership }] = await Promise.all([
    db.from('platform_admins').select('user_id').eq('user_id', user.id).eq('is_active', true).maybeSingle(),
    db.from('organization_members').select('role').eq('organization_id', organizationId).eq('user_id', user.id).maybeSingle(),
  ])

  if (platform || (allowedRoles.has(membership?.role || '') && (await assignedCampaignIds(db,user.id)).includes(campaignId))) {
    return { ok: true as const, db, campaign, actorId: user.id, ...adminPermissions(!!platform || new Set(['owner','admin']).has(membership?.role || '')) }
  }

  return { ok: false as const, status: 403, error: 'You do not have permission to manage this campaign.' }
}

export function authorizeCampaignAdministration(campaignId: string, organizationId: string) {
  return authorizeCampaignForRoles(campaignId, organizationId, new Set(['owner','admin']))
}

export function authorizeCampaignManagement(campaignId: string, organizationId: string) {
  return authorizeCampaignForRoles(campaignId, organizationId, CAMPAIGN_MANAGER_ROLES)
}

export function authorizeCampaignStorefrontEditing(campaignId: string, organizationId: string) {
  return authorizeCampaignForRoles(campaignId, organizationId, CAMPAIGN_STOREFRONT_EDITOR_ROLES)
}

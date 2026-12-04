import type {createAdminClient} from '@/lib/supabase/admin'
export async function storeFeaturedProducts(db:ReturnType<typeof createAdminClient>,organizationId:string){
 const {data,error}=await db.from('store_featured_products').select('product_id,title,image_url,handle').eq('organization_id',organizationId).order('created_at').order('product_id')
 if(error)throw error
 return data||[]
}

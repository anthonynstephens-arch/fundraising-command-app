insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('marketing-assets','marketing-assets',true,15000000,array['image/png','image/jpeg','image/webp']) on conflict(id) do nothing;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('pending-store-artwork','pending-store-artwork',false,52428800,array['image/png']);
update storage.buckets set file_size_limit=52428800 where id='store-designer-artwork';

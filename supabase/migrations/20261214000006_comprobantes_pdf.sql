-- La mayoría de los comprobantes llegan en PDF: el bucket también los acepta.
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    file_size_limit = 10 * 1024 * 1024
where id = 'comprobantes';

const SHARE_CACHE_NAME = 'personal-os-share-target-v1';
const SHARED_FILE_KEY = '/Personal-OS/__shared_file__';
const SHARED_IMAGE_KEY = '/Personal-OS/__shared_image__';
const SHARED_TEXT_KEY = '/Personal-OS/__shared_text__';

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method === 'POST' &&
    url.pathname.endsWith('/share-target')
  ) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const candidates = [
            ...formData.getAll('file'),
            ...formData.getAll('files'),
          ].filter((entry) => entry && typeof entry.arrayBuffer === 'function');

          const cache = await caches.open(SHARE_CACHE_NAME);

          if (candidates.length > 0) {
            const file = candidates[0];
            const buffer = await file.arrayBuffer();
            const isImage =
              (file.type && file.type.startsWith('image/')) ||
              /\.(png|jpe?g|webp)$/i.test(file.name || '');

            if (isImage) {
              await cache.put(
                SHARED_IMAGE_KEY,
                new Response(buffer, {
                  headers: {
                    'Content-Type': file.type || 'image/png',
                    'X-Shared-Filename': encodeURIComponent(
                      file.name || 'comprobante.png'
                    ),
                  },
                })
              );
              return Response.redirect('/Personal-OS/?shared_image=1', 303);
            }

            await cache.put(
              SHARED_FILE_KEY,
              new Response(buffer, {
                headers: {
                  'Content-Type': file.type || 'application/octet-stream',
                  'X-Shared-Filename': encodeURIComponent(
                    file.name || 'macrofactor-export.xlsx'
                  ),
                },
              })
            );
            return Response.redirect('/Personal-OS/?shared=1', 303);
          }

          // Fallback: shared receipt text (Mercado Pago / Naranja X)
          const title = String(formData.get('title') || '').trim();
          const text = String(formData.get('text') || '').trim();
          const sharedUrl = String(formData.get('url') || '').trim();
          const combined = [title, text, sharedUrl].filter(Boolean).join('\n');

          if (combined) {
            await cache.put(
              SHARED_TEXT_KEY,
              new Response(combined, {
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              })
            );
            return Response.redirect('/Personal-OS/?shared_text=1', 303);
          }
        } catch (err) {
          console.error('[Personal OS] Error al recibir contenido compartido:', err);
        }

        return Response.redirect('/Personal-OS/', 303);
      })()
    );
  }
});

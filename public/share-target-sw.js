const SHARE_CACHE_NAME = 'personal-os-share-target-v1';
const SHARED_FILE_KEY = '/Personal-OS/__shared_file__';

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

          if (candidates.length > 0) {
            const file = candidates[0];
            const buffer = await file.arrayBuffer();
            const cache = await caches.open(SHARE_CACHE_NAME);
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
          }
        } catch (err) {
          console.error('[Personal OS] Error al recibir archivo compartido:', err);
        }

        return Response.redirect('/Personal-OS/?shared=1', 303);
      })()
    );
  }
});

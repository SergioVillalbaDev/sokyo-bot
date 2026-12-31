// Carga y guarda el perfil de «Mi cuenta» (api/routes/perfil.js) con la sesión que se le pase.
import { useCallback, useEffect, useState } from 'react';

const leerJson = (r) => r.json().catch(() => ({}));

export default function usePerfil(portalFetch) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    if (!portalFetch) return undefined;
    let vivo = true;
    portalFetch('/api/portal/perfil')
      .then(async (r) => { const d = await leerJson(r); if (!r.ok) throw new Error(d.error || String(r.status)); return d; })
      .then((d) => { if (vivo) { setDatos(d); setError(''); } })
      .catch((e) => { if (vivo) setError(e.message || 'error'); });
    return () => { vivo = false; };
  }, [portalFetch, vuelta]);

  const recargar = useCallback(() => setVuelta((n) => n + 1), []);

  // Guarda cambios (solo lo que cambia). Devuelve { ok, error }.
  const guardar = useCallback(async (cambios) => {
    try {
      const r = await portalFetch('/api/portal/perfil', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios) });
      const d = await leerJson(r);
      if (!r.ok) return { ok: false, error: d.error };
      setDatos(d);
      return { ok: true };
    } catch { return { ok: false }; }
  }, [portalFetch]);

  // Sube la foto de perfil o la portada (dataURL). Devuelve { ok, url, error }.
  const subir = useCallback(async (tipo, dataUrl) => {
    try {
      const r = await portalFetch('/api/portal/perfil/imagen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, datos: dataUrl }) });
      const d = await leerJson(r);
      if (!r.ok) return { ok: false, error: d.error };
      setDatos((x) => (x ? { ...x, perfil: { ...x.perfil, [tipo]: { url: d.url, x: 50, y: 50, zoom: 1 } } } : x));
      return { ok: true, url: d.url };
    } catch { return { ok: false }; }
  }, [portalFetch]);

  // 2.9.29: lo mismo desde un enlace (el servidor la descarga). Devuelve { ok, url, error, codigo }.
  const subirEnlace = useCallback(async (tipo, enlace) => {
    try {
      const r = await portalFetch('/api/portal/perfil/imagen-enlace', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, url: enlace }) });
      const d = await leerJson(r);
      if (!r.ok) return { ok: false, error: d.error, codigo: d.codigo };
      setDatos((x) => (x ? { ...x, perfil: { ...x.perfil, [tipo]: { url: d.url, x: 50, y: 50, zoom: 1 } } } : x));
      return { ok: true, url: d.url };
    } catch { return { ok: false }; }
  }, [portalFetch]);

  const quitar = useCallback(async (tipo) => {
    try {
      const r = await portalFetch(`/api/portal/perfil/imagen/${tipo}`, { method: 'DELETE' });
      if (!r.ok) return { ok: false };
      setDatos((x) => (x ? { ...x, perfil: { ...x.perfil, [tipo]: { ...x.perfil[tipo], url: null } } } : x));
      return { ok: true };
    } catch { return { ok: false }; }
  }, [portalFetch]);

  return { datos, error, recargar, guardar, subir, subirEnlace, quitar };
}

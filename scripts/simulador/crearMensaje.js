// ✉️ Pruebas por la API de «Crear mensaje» (mensajes guardados, programados, auto-respuestas) y de las copias de
// seguridad, contra la demo de scripts/demo-panel/demo.js (misma base que el simulador del panel).
//   DEMO_PUERTO=3150 node scripts/demo-panel/demo.js &
//   DEMO_PUERTO=3150 node scripts/simulador/crearMensaje.js        (sale con código 1 si algo falla)
const fs = require('fs');
const path = require('path');
const s = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo-panel', 'sesiones.json'), 'utf8'));
const BASE = `http://localhost:${process.env.DEMO_PUERTO || 3150}`;
const G = '700000000000000001';
const token = new URL(s.dueno.url).searchParams.get('token');

async function api(metodo, ruta, cuerpo, tk = token) {
    const r = await fetch(BASE + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    return { status: r.status, cuerpo: await r.json().catch(() => ({})) };
}
let fallos = 0; let total = 0;
const prueba = (nombre, ok, detalle = '') => { total++; if (!ok) fallos++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${nombre}${ok ? '' : ` — ${detalle}`}`); };
const embed = { titulo: 'Reglas del servidor', descripcion: 'Sé amable.', color: '#5865f2' };

(async () => {
    const canales = (await api('GET', `/api/servidor/canales?guildId=${G}`)).cuerpo;
    const canalId = Array.isArray(canales) && canales[0]?.id;
    prueba('hay un canal de texto en la demo', !!canalId, JSON.stringify(canales).slice(0, 80));

    // Mensajes guardados (plantillas)
    let r = await api('POST', '/api/anuncios/presets', { guildId: G, nombre: '', contenido: 'hola' });
    prueba('guardar sin nombre → 400', r.status === 400, r.status);
    r = await api('POST', '/api/anuncios/presets', { guildId: G, nombre: 'Vacío', contenido: '', embed: {} });
    prueba('guardar vacío → 400', r.status === 400, r.status);
    r = await api('POST', '/api/anuncios/presets', { guildId: G, nombre: 'Sim reglas', contenido: 'Mira las reglas', embed });
    const pid = r.cuerpo?.preset?._id;
    prueba('guardar mensaje con embed', r.status === 200 && !!pid, r.status);
    r = await api('GET', `/api/anuncios/presets?guildId=${G}`);
    prueba('aparece en la lista', Array.isArray(r.cuerpo) && r.cuerpo.some((x) => x._id === pid && x.embed?.titulo === embed.titulo), r.status);
    r = await api('PUT', `/api/anuncios/presets/${pid}`, { nombre: 'Sim reglas 2', contenido: 'Otra versión', embed });
    prueba('editar (Guardar con uno abierto)', r.status === 200 && r.cuerpo.preset?.nombre === 'Sim reglas 2' && r.cuerpo.preset?.contenido === 'Otra versión', r.status);
    r = await api('PUT', `/api/anuncios/presets/${pid}`, { contenido: '', embed: {} });
    prueba('editar dejándolo vacío → 400', r.status === 400, r.status);
    r = await api('PUT', '/api/anuncios/presets/000000000000000000000000', { contenido: 'x' });
    prueba('editar uno que no existe → 404', r.status === 404, r.status);

    // Mensajes programados
    const manana = new Date(Date.now() + 86400000).toISOString();
    r = await api('POST', '/api/anuncios', { guildId: G, canalId, contenido: 'Hola', fechaEnvio: new Date(Date.now() - 3600000).toISOString() });
    prueba('programar en el pasado → 400', r.status === 400, r.status);
    r = await api('POST', '/api/anuncios', { guildId: G, canalId, contenido: '', fechaEnvio: manana });
    prueba('programar vacío → 400', r.status === 400, r.status);
    r = await api('POST', '/api/anuncios', { guildId: G, canalId: '1', contenido: 'Hola', fechaEnvio: manana });
    prueba('programar en un canal que no existe → 400', r.status === 400, r.status);
    r = await api('POST', '/api/anuncios', { guildId: G, canalId, contenido: 'Hola mañana', embed, fechaEnvio: manana, repetir: 'semanal' });
    const aid = r.cuerpo?.anuncio?._id;
    prueba('programar para mañana (semanal)', r.status === 200 && !!aid && r.cuerpo.anuncio.repetir === 'semanal', `${r.status} ${JSON.stringify(r.cuerpo).slice(0, 80)}`);
    r = await api('GET', `/api/anuncios?guildId=${G}`);
    prueba('aparece en los programados', Array.isArray(r.cuerpo) && r.cuerpo.some((x) => x._id === aid), r.status);
    r = await api('PUT', `/api/anuncios/${aid}`, { contenido: 'Cambiado', embed, fechaEnvio: manana, canalId, repetir: 'no' });
    prueba('editar el programado', r.status === 200, `${r.status} ${JSON.stringify(r.cuerpo).slice(0, 80)}`);
    r = await api('DELETE', `/api/anuncios/${aid}`);
    prueba('borrar el programado', r.status === 200, r.status);
    r = await api('DELETE', `/api/anuncios/${aid}`);
    prueba('borrarlo otra vez → 404', r.status === 404, r.status);

    // Auto-respuestas
    r = await api('PUT', `/api/config/${G}/autorespuestas`, { autoRespuestas: [
        { nombre: 'Horario', patron: 'horario', tipo: 'contiene', respuesta: 'Abrimos de 10 a 20h' },
        { nombre: 'Sin respuesta', patron: 'x', respuesta: '' },
    ] });
    const guardadas = r.cuerpo?.config?.autoRespuestas || [];
    prueba('guardar auto-respuestas (descarta las incompletas)', r.status === 200 && guardadas.length === 1 && guardadas[0].patron === 'horario', `${r.status} ${guardadas.length}`);

    // Copias de seguridad: exportar, importar de vuelta y listar
    r = await api('GET', `/api/config/${G}/export`);
    const copia = r.cuerpo;
    prueba('exportar la configuración', r.status === 200 && copia.config && Array.isArray(copia.areas), r.status);
    r = await api('POST', `/api/config/${G}/import`, { config: copia.config, soloAreas: ['mensajes'] });
    prueba('restaurar solo «mensajes»', r.status === 200, `${r.status} ${JSON.stringify(r.cuerpo).slice(0, 100)}`);
    r = await api('GET', `/api/config/${G}/export`);
    prueba('tras restaurar siguen las auto-respuestas', (r.cuerpo.config?.autoRespuestas || []).some((a) => a.patron === 'horario'), r.status);
    r = await api('GET', `/api/config/${G}/copias`);
    prueba('lista de copias automáticas', r.status === 200 && Array.isArray(r.cuerpo.copias), r.status);
    r = await api('GET', `/api/config/${G}/copias/zzz`);
    prueba('copia que no existe → 404', r.status === 404, r.status);

    // Limpieza y permisos
    r = await api('DELETE', `/api/anuncios/presets/${pid}`);
    prueba('borrar el mensaje guardado', r.status === 200, r.status);
    await api('PUT', `/api/config/${G}/autorespuestas`, { autoRespuestas: [] });
    prueba('sin sesión no se guarda → 401/403', (await api('GET', `/api/anuncios/presets?guildId=${G}`, null, 'malo')).status >= 400);
    console.log(`\n${total - fallos}/${total} bien${fallos ? `, ${fallos} FALLOS` : ''}`);
    process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

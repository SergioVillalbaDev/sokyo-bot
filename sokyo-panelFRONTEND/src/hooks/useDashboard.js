// ============================================================================
// useDashboard — TODA la lógica del panel de staff (estado + efectos + fetch).
// ----------------------------------------------------------------------------
// Este hook contiene EXACTAMENTE la misma lógica que tenía el antiguo App.jsx:
// los mismos useState, useEffect, llamadas fetch y handlers. Se ha extraído a
// un hook para que la nueva UI (Tailwind + Framer Motion) la consuma sin
// cambiar el comportamiento. NO se ha alterado ninguna llamada a la API.
// ============================================================================
import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { apiFetch, API_URL, procesarRespuesta, getStaffSession, getStaffToken } from '../lib/api';
import { esSesionCaducada } from '../lib/sesionStaff';

// Una sola recarga aunque fallen a la vez muchas peticiones hechas con la sesión anterior.
let recargando = false;
const recargarConSesionNueva = () => {
  if (recargando) return;
  recargando = true;
  window.location.reload();
};
import { isValidTheme, isPremiumTheme } from '../lib/themes';
import { temaEfectivo, suscribirAspecto } from '../lib/aspecto';
import { marcarEco } from './useDesdeServidor';
import { tabConocida } from '../components/dashboard/navConfig';
import { preguntar } from '../lib/preguntar';
import { borrarConDeshacer, sinPendientes } from '../lib/borrarConDeshacer';

// Siempre la misma lista vacía: una nueva en cada render haría que la campana se recalculara sin parar.
const SIN_PENDIENTES = [];


// Última sección abierta en este dispositivo (2.8.2): /panel sin #dashboard/<sección> vuelve a ella si fue hace menos de 24 h.
const CLAVE_ULTIMA = 'sokyoUltimaSeccion';
function ultimaSeccion() {
  try {
    const u = JSON.parse(localStorage.getItem(CLAVE_ULTIMA) || 'null');
    return u && typeof u.tab === 'string' && Date.now() - (Number(u.t) || 0) < 24 * 60 * 60 * 1000 ? u.tab : null;
  } catch { return null; }
}
function guardarUltimaSeccion(tab) {
  try { localStorage.setItem(CLAVE_ULTIMA, JSON.stringify({ tab, t: Date.now() })); } catch { /* sin almacenamiento */ }
}

export function useDashboard() {
  // Tema persistido. Si el guardado es premium pero el plan no lo es, cae a 'lima'.
  const [theme, setThemeState] = useState(() => {
    const guardado = localStorage.getItem('sokyoTheme');
    return guardado && isValidTheme(guardado) ? guardado : 'lima';
  });
  // Pestaña inicial: la de la URL (#dashboard/<pestaña>: enlaces directos y
  // recargas) o la que se pidió antes de pasar por el login de Discord.
  const { i18n: i18nPanel } = useTranslation();
  const idiomaPanel = i18nPanel.language;
  const [activeTab, setActiveTab] = useState(() => {
    const enUrl = window.location.hash.match(/^#dashboard\/([\w-]+)/);
    const pedida = (enUrl && enUrl[1]) || sessionStorage.getItem('sokyoPestanaTrasLogin') || ultimaSeccion() || 'inicio';
    return tabConocida(pedida) ? pedida : 'inicio';
  });
  useEffect(() => { sessionStorage.removeItem('sokyoPestanaTrasLogin'); }, []);
  // 2.8.2: al volver a abrir /panel (sin sección en la URL), la última que se usó en este dispositivo (24 h).
  useEffect(() => { guardarUltimaSeccion(activeTab); }, [activeTab]);

  // Servidor (guild) seleccionado en el panel + lista de servidores del bot.
  // 2.0.0: /panel?servidor=<id> (enlace del mensaje de entrada del bot) abre directamente ese servidor.
  const [guildId, setGuildIdState] = useState(() => {
    const pedido = new URLSearchParams(window.location.search).get('servidor') || sessionStorage.getItem('sokyoGuildTrasLogin');
    sessionStorage.removeItem('sokyoGuildTrasLogin');
    if (pedido && /^\d{17,20}$/.test(pedido)) { localStorage.setItem('sokyoGuild', pedido); return pedido; }
    return localStorage.getItem('sokyoGuild') || '';
  });
  const [servidores, setServidores] = useState([]);
  // Modal "elige servidor": se muestra al entrar si hay varios y aún no se eligió
  // uno en ESTE dispositivo (localStorage es por navegador, de ahí la confusión).
  const [mostrarSelectorServidor, setMostrarSelectorServidor] = useState(false);
  const setGuildId = (id) => {
    setGuildIdState(id);
    localStorage.setItem('sokyoGuild', id || '');
    if (id) setMostrarSelectorServidor(false); // al elegir, cerramos el modal
  };
  // Sufijo de query con el servidor activo (para filtrar las llamadas a la API).
  const gp = () => (guildId ? `?guildId=${guildId}` : '');

  // Texto del buscador del header (filtra la rejilla de tickets)
  const [query, setQuery] = useState('');

  const [ticketsReales, setTicketsReales] = useState([]);

  // Estados de Chat y Notas
  const [ticketSeleccionado, setTicketSeleccionado] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [nuevoMensaje, setNuevoMensaje] = useState('');
  // Respuesta a un ticket: el que está abierto ahora (para no pintar una respuesta
  // en otro chat si se cambia mientras se envía), si hay un envío en curso, cuándo
  // llegó el último (para no pisarlo con un refresco que salió antes) y el error.
  const ticketAbierto = useRef(null);
  const enviandoMensaje = useRef(false);
  const ultimoEnvio = useRef(0);
  const [errorEnvio, setErrorEnvio] = useState(null); // { canalId } del envío que falló
  const [nuevaNota, setNuevaNota] = useState('');

  // Estados de Configuración de Textos
  const [configServidor, setConfigServidor] = useState(null);
  const [tituloMensaje, setTituloMensaje] = useState('');
  const [descripcionMensaje, setDescripcionMensaje] = useState('');
  const [footerMensaje, setFooterMensaje] = useState('');
  // Personalización / marca (Fase 2)
  const [colorEmbed, setColorEmbed] = useState('#5865F2');
  const [textoBoton, setTextoBoton] = useState('📩 Open a ticket');
  const [mensajeBienvenida, setMensajeBienvenida] = useState('A team member will review it shortly.');
  const [prefijo, setPrefijo] = useState('!');
  const [idioma, setIdioma] = useState('en');
  const [categoriaArchivados, setCategoriaArchivados] = useState('🗄️ Tickets Archivados');

  // Estados de Incidencias
  const [motivos, setMotivos] = useState([]);
  const [nuevoMotivo, setNuevoMotivo] = useState('');
  const [nuevaUrgencia, setNuevaUrgencia] = useState('Normal');
  const [urgencias, setUrgencias] = useState([]);
  const [nuevaUrgNombre, setNuevaUrgNombre] = useState('');
  const [nuevaUrgColor, setNuevaUrgColor] = useState('#e74c3c');
  const [nuevaUrgNivel, setNuevaUrgNivel] = useState(1);

  const [usuariosStats, setUsuariosStats] = useState([]);

  // Estados de Logs y Plan
  const [logsRegistrados, setLogsRegistrados] = useState([]);
  const [limiteLogs, setLimiteLogs] = useState(50);
  // null = aún no se sabe (cargando): no es lo mismo que «Free».
  const [esPremium, setEsPremium] = useState(null);
  // Temas premium: con plan de pago, para los propietarios del bot siempre, y
  // mientras se carga el plan (si al final es Free, el efecto de abajo lo deshace).
  const temasPremium = !!getStaffSession()?.owner || esPremium !== false;

  // Uso de memoria del plan + datos del servidor de Discord (vista Inicio)
  const [usoStats, setUsoStats] = useState(null);
  const [ping, setPing] = useState(null);
  const [servidorInfo, setServidorInfo] = useState({ nombre: 'Mi Servidor', icono: null });

  // Roles y categorías del servidor (para los selectores de Comportamiento/Reglas)
  const [roles, setRoles] = useState([]);
  const [categorias, setCategorias] = useState([]);

  // Gestión de roles (panel mejorado): lista detallada + catálogo de permisos.
  const [rolesDetalle, setRolesDetalle] = useState([]);
  const [permisosCatalogo, setPermisosCatalogo] = useState([]);
  // Opciones de rol que dependen de las mejoras del servidor (degradado, emoji).
  const [funcionesRol, setFuncionesRol] = useState({ degradado: false, iconos: false });
  // Gestión de categorías y canales del servidor (árbol completo + catálogo de permisos por canal).
  const [estructuraCanales, setEstructuraCanales] = useState({ categorias: [], sinCategoria: [] });
  const [permisosCanalCatalogo, setPermisosCanalCatalogo] = useState([]);
  // Paneles de autoasignación de roles + canales y emojis del servidor.
  const [paneles, setPaneles] = useState([]);
  const [canales, setCanales] = useState([]);
  const [canalesVoz, setCanalesVoz] = useState([]);   // canales de voz (generadores)
  const [vozActivos, setVozActivos] = useState([]);   // salas temporales en vivo
  const [ownerServidores, setOwnerServidores] = useState([]); // (owner) todas las suscripciones
  const [emojisServidor, setEmojisServidor] = useState([]);
  const [stickers, setStickers] = useState([]);
  const [ranking, setRanking] = useState([]);
  const [catalogoPresets, setCatalogoPresets] = useState({ ocultos: [], personalizados: [] });
  // Seguridad: reportes de usuarios.
  const [reportes, setReportes] = useState([]);
  // Comunidad: sorteos, eventos, encuestas, sugerencias, presentaciones.
  const [sorteos, setSorteos] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [encuestas, setEncuestas] = useState([]);
  const [sugerencias, setSugerencias] = useState([]);
  // 🔔 2.5.3: lo demás que espera al staff (presentaciones, verificaciones, solicitudes, confesiones) para la campana.
  const [pendientesDe, setPendientes] = useState({ g: null, items: [] }); // de qué servidor son
  const [presentaciones, setPresentaciones] = useState([]);
  const [trivia, setTrivia] = useState([]); // banco de preguntas de la dinámica Trivia
  // Productividad: anuncios programados + presets de anuncio.
  const [anuncios, setAnuncios] = useState([]);
  const [presetsAnuncio, setPresetsAnuncio] = useState([]);
  // Difusión (solo IDs autorizadas): permiso + nº de servidores del bot.
  const [esBroadcaster, setEsBroadcaster] = useState(false);
  const [servidoresBot, setServidoresBot] = useState(0);

  // Moderación (Centro de Mando).
  const [tiposSancion, setTiposSancion] = useState([]);
  const [tiposSancionCargados, setTiposSancionCargados] = useState(false); // 2.9.3: «0 tipos» solo cuando ya han llegado
  const [sanciones, setSanciones] = useState([]);
  const [statsSancion, setStatsSancion] = useState(null);
  // Usuario a preseleccionar al saltar al Centro de Mando desde otra vista.
  const [objetivoMod, setObjetivoMod] = useState(null);

  // Secciones del panel que el usuario actual puede ver (según su rol en el servidor).
  const [misPermisos, setMisPermisos] = useState(null);
  // ¿Administrador de este servidor? (lo que pide exigeAdmin: instalación guiada, «Activar»). null = no se sabe.
  const [esAdmin, setEsAdmin] = useState(null);
  // «Ver el panel como…» (1.13.0): el menú y las secciones se ven con los permisos de otra
  // persona. Solo cambia lo que se ve: la API sigue usando los permisos reales de quien mira.
  const [verComo, setVerComo] = useState(null); // { nombre, avatar, areas }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- otro servidor: se deja de «ver como»
  useEffect(() => { setVerComo(null); }, [guildId]);

  // Servidor sobre el que actúan las acciones: el elegido en el panel (o, si aún
  // no hay, el de la configuración cargada). Antes dependían solo de la
  // configuración y, al entrar directo en una sección que no la carga (p. ej.
  // Categorías y canales), no se cargaba ni guardaba nada.
  // Si la configuración en pantalla es de OTRO servidor (se acaba de cambiar y aún
  // no ha llegado la nueva), no se actúa sobre ninguno: así nunca se guardan los
  // datos de un servidor en otro.
  const gidActivo = () => {
    const cargado = configServidor && configServidor.guildId;
    if (guildId && cargado && cargado !== guildId) return '';
    return guildId || cargado || '';
  };
  // Los formularios que viven en este hook (motivos, urgencias, textos) salen de la
  // configuración cargada: solo se guardan si es la del servidor activo.
  const formularioDelServidor = () => !!(configServidor && configServidor.guildId && configServidor.guildId === gidActivo());

  // Mensaje de error de conexión con la API (se muestra como banner)
  const [errorConexion, setErrorConexion] = useState('');
  // Sube al pedir «recargar la sección» (p. ej. tras deshacer un cambio): vuelve a
  // traer sus datos y la vista se monta de nuevo con lo que hay guardado.
  const [recarga, setRecarga] = useState(0);
  // La API rechaza la sesión de Discord: el banner ofrece volver a entrar.
  const [sesionCaducada, setSesionCaducada] = useState(false);
  // Con la sesión caducada, se vuelve a entrar en otra pestaña (o en la app): esta se recarga con la sesión nueva.
  const caducadaRef = useRef(false);
  useEffect(() => { caducadaRef.current = sesionCaducada; }, [sesionCaducada]);
  useEffect(() => {
    const alCambiar = (e) => { if (e.key === 'sokyoStaffToken' && e.newValue && caducadaRef.current) recargarConSesionNueva(); };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  // Cambia de tema (valida y persiste). Bloquea temas premium en plan Free.
  const setTheme = (id) => {
    if (!isValidTheme(id)) return;
    if (isPremiumTheme(id) && !temasPremium) return; // bloqueado sin Premium
    setThemeState(id);
    localStorage.setItem('sokyoTheme', id);
  };

  const reportarError = (contexto) => (err) => {
    // 403: a esta persona no le han dado esa parte del panel. No es un fallo: se queda vacío, sin banner.
    if (err && err.status === 403) return;
    // La respuesta de una petición hecha con una sesión que ya no es la de ahora (se ha vuelto a entrar o se ha
    // renovado mientras tanto) no dice nada de la sesión actual: ni banner ni «vuelve a entrar».
    // Esa sesión vieja no valía, así que lo cargado con ella falta: se recarga el panel con la nueva.
    if (err && err.code === 'session_invalid' && !esSesionCaducada(err, getStaffToken())) { recargarConSesionNueva(); return; }
    console.error(`Error ${contexto}:`, err);
    if (err && err.code === 'session_invalid') {
      setSesionCaducada(true);
      setErrorConexion(err.message);
      return;
    }
    // La dirección y el código, solo en la consola (con el error de arriba); en el panel, un texto normal.
    console.error(`API: ${API_URL} — ${err?.message}`);
    setErrorConexion(i18nPanel.t('dashboard.errorConexion'));
  };

  const cargarUso = () => apiFetch(`/api/stats/uso${gp()}`).then(procesarRespuesta).then((datos) => {
    setUsoStats(datos);
    if (datos.servidor) setServidorInfo(datos.servidor);
    if (typeof datos.esPremium === 'boolean') setEsPremium(datos.esPremium);
    setErrorConexion('');
  }).catch(reportarError('cargando uso'));

  const cargarPing = () => apiFetch('/api/ping')
  .then(procesarRespuesta)
  .then((datos) => setPing(datos.ping))
  .catch(() => setPing(null));
 
  const cargarRoles = () => apiFetch(`/api/servidor/roles${gp()}`).then(procesarRespuesta).then((datos) => setRoles(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando roles'));
  const cargarCategorias = () => apiFetch(`/api/servidor/categorias${gp()}`).then(procesarRespuesta).then((datos) => setCategorias(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando categorías'));

  // --- Gestión de roles (panel mejorado) ---
  const cargarRolesDetalle = () => apiFetch(`/api/roles${gp()}`).then(procesarRespuesta).then((datos) => { setRolesDetalle(Array.isArray(datos) ? datos : []); setErrorConexion(''); }).catch(reportarError('cargando roles'));
  const cargarPermisosCatalogo = () => apiFetch('/api/roles/catalogo').then(procesarRespuesta).then((datos) => setPermisosCatalogo(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando catálogo de permisos'));
  const cargarFuncionesRol = () => apiFetch(`/api/roles/funciones${gp()}`).then(procesarRespuesta).then((d) => setFuncionesRol({ degradado: !!d?.degradado, iconos: !!d?.iconos })).catch(() => {});

  // Datos del formulario de rol que se mandan a la API (modo simple y avanzado).
  const datosRol = ({ nombre, color, permisos, separado, mencionable, colorSecundario, emoji }) => ({
    guildId, nombre, color, permisos, separado, mencionable, colorSecundario, emoji,
  });

  // Crea un rol y refresca la lista. Devuelve true/false según el resultado.
  const crearRol = async (datos, opciones = {}) => {
    try {
      const res = await apiFetch('/api/roles', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datosRol(datos)),
      });
      const data = await res.json().catch(() => ({}));
      // 2.8.3: { recargar: false } para crear varios seguidos (plantillas de paneles); devuelve el rol creado.
      if (data.success) { if (opciones.recargar !== false) await cargarRolesDetalle(); return { ok: true, rol: data.rol || null }; }
      return { ok: false, error: data.error || null, codigo: data.codigo || null, permisos: data.permisos || [] };
    } catch (error) { console.error('Error creando rol:', error); }
    return { ok: false };
  };

  // Edita un rol existente (nombre, color, permisos y opciones de mostrar) y refresca la lista.
  const editarRol = async (roleId, datos) => {
    try {
      const res = await apiFetch(`/api/roles/${roleId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datosRol(datos)),
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) { await cargarRolesDetalle(); return { ok: true }; }
      return { ok: false, error: data.error || null, codigo: data.codigo || null, permisos: data.permisos || [] };
    } catch (error) { console.error('Error editando rol:', error); }
    return { ok: false };
  };

  // Elimina un rol (con confirmación previa) y refresca la lista.
  const eliminarRol = async (roleId) => {
    try {
      const res = await apiFetch(`/api/roles/${roleId}${gp()}`, { method: 'DELETE' });
      if (res.ok) { await cargarRolesDetalle(); return true; }
    } catch (error) { console.error('Error eliminando rol:', error); }
    return false;
  };

  // Miembros que tienen un rol concreto (para el desplegable). Devuelve un array.
  const listarMiembrosRol = async (roleId) => {
    try {
      const res = await apiFetch(`/api/roles/${roleId}/miembros${gp()}`);
      const datos = await res.json();
      return Array.isArray(datos) ? datos : [];
    } catch (error) { console.error('Error listando miembros del rol:', error); return []; }
  };

  // Busca miembros del servidor por nombre (para elegir a quién asignar). Devuelve un array.
  const buscarMiembros = async (q) => {
    try {
      const sep = gp() ? '&' : '?';
      const res = await apiFetch(`/api/servidor/miembros${gp()}${sep}q=${encodeURIComponent(q || '')}`);
      const datos = await res.json();
      return Array.isArray(datos) ? datos : [];
    } catch (error) { console.error('Error buscando miembros:', error); return []; }
  };

  // Asigna un rol a un miembro y refresca los contadores de la lista.
  const asignarRolMiembro = async (roleId, userId) => {
    try {
      const res = await apiFetch(`/api/roles/${roleId}/miembros`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, userId }),
      });
      if (res.ok) { await cargarRolesDetalle(); return true; }
    } catch (error) { console.error('Error asignando rol:', error); }
    return false;
  };

  // Quita un rol a un miembro y refresca los contadores de la lista.
  const quitarRolMiembro = async (roleId, userId) => {
    try {
      const res = await apiFetch(`/api/roles/${roleId}/miembros/${userId}${gp()}`, { method: 'DELETE' });
      if (res.ok) { await cargarRolesDetalle(); return true; }
    } catch (error) { console.error('Error quitando rol:', error); }
    return false;
  };

  // --- Gestión de categorías y canales (crear/editar/eliminar con todas las opciones) ---
  const cargarEstructuraCanales = () => {
    if (!gidActivo()) return Promise.resolve();
    return apiFetch(`/api/config/${gidActivo()}/canales/estructura`).then(procesarRespuesta)
      // `comunidad` y `permisosBot` sirven para avisar antes de guardar (tipos de
      // canal que no existen en el servidor, permisos que el bot no puede dar).
      .then((datos) => setEstructuraCanales({
        categorias: datos?.categorias || [], sinCategoria: datos?.sinCategoria || [],
        comunidad: datos?.comunidad !== false, permisosBot: Array.isArray(datos?.permisosBot) ? datos.permisosBot : null,
      }))
      .catch(reportarError('cargando la estructura de canales'));
  };
  const cargarPermisosCanalCatalogo = () => apiFetch('/api/servidor/permisos-canal').then(procesarRespuesta).then((datos) => setPermisosCanalCatalogo(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando catálogo de permisos de canal'));

  // Guardar categorías y canales: devuelven { ok, aviso, minutos } o { ok: false,
  // error }. Nunca se quedan esperando para siempre (en el móvil la red se corta):
  // a los 30 s se da por fallido.
  const guardarCanales = async (ruta, method, cuerpo, etiqueta) => {
    if (!gidActivo()) return { ok: false };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/canales${ruta}`, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
        signal: AbortSignal.timeout?.(30000),
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        await cargarEstructuraCanales();
        return { ok: true, aviso: data.aviso || null, minutos: data.minutos || 0 };
      }
      // `codigo` (y `canales`, `permisos`, `detalle`) dicen por qué para que el panel lo explique.
      return { ok: false, error: data.error || null, codigo: data.codigo || null, canales: data.canales || [], permisos: data.permisos || [], detalle: data.detalle || '' };
    } catch (error) {
      console.error(`Error ${etiqueta}:`, error);
      return { ok: false, error: error?.name === 'TimeoutError' ? 'tiempo' : null };
    }
  };
  const crearCategoriaCanal = ({ nombre, overwrites }) => guardarCanales('/categorias', 'POST', { nombre, overwrites }, 'creando categoría');
  const editarCategoriaCanal = (categoriaId, cambios) => guardarCanales(`/categorias/${categoriaId}`, 'PATCH', cambios, 'editando categoría');

  const eliminarCategoriaCanal = async (categoriaId) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/canales/categorias/${categoriaId}`, { method: 'DELETE' });
      if (res.ok) { await cargarEstructuraCanales(); return true; }
    } catch (error) { console.error('Error eliminando categoría:', error); }
    return false;
  };

  const crearCanalServidor = (datos) => guardarCanales('', 'POST', datos, 'creando canal');
  const editarCanalServidor = (canalId, cambios) => guardarCanales(`/${canalId}`, 'PATCH', cambios, 'editando canal');
  // 2.9.8: permisos copiados de un canal a otros (uno a uno, con las mismas comprobaciones que al editar).
  // `destinos`: [{ id, overwrites }] con los permisos de rol ya juntados (CanalesView); los de miembro de cada
  // destino se quedan como estaban. Se recarga una vez al final. Devuelve { hechos, fallidos: [ids] }.
  const copiarPermisosCanales = async (destinos) => {
    if (!gidActivo()) return { hechos: 0, fallidos: destinos.map((d) => d.id) };
    let hechos = 0; const fallidos = [];
    for (const { id, overwrites } of destinos) {
      try {
        const res = await apiFetch(`/api/config/${gidActivo()}/canales/${id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ overwrites }),
          signal: AbortSignal.timeout?.(30000),
        });
        const data = await res.json().catch(() => ({}));
        if (data.success) hechos++; else fallidos.push(id);
      } catch { fallidos.push(id); }
    }
    await cargarEstructuraCanales();
    return { hechos, fallidos };
  };

  // Guarda de una vez el orden hecho arrastrando: categorías y, en orden, cada
  // canal con su categoría. Devuelve { ok, aviso, ignorados } o { ok: false, codigo,
  // canales, detalle } para que el panel diga exactamente qué ha pasado.
  const reordenarCanales = async ({ categorias, canales }) => {
    if (!gidActivo()) return { ok: false };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/canales/orden`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ categorias, canales }),
        signal: AbortSignal.timeout?.(30000),
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        await cargarEstructuraCanales();
        // Discord lo está aplicando con retraso: se vuelve a mirar en unos segundos.
        if (data.aviso === 'en_cola') [8000, 25000].forEach((ms) => setTimeout(() => cargarEstructuraCanales(), ms));
        // ignorados: canales que ya no existían en Discord (se saltan al guardar).
        // noMovidos: lo que el bot no ha podido mover (permisos); el resto sí se ha guardado.
        return {
          ok: true, aviso: data.aviso || null, ignorados: Number(data.ignorados) || 0,
          noMovidos: Array.isArray(data.noMovidos) ? data.noMovidos : [], segundos: Number(data.segundos) || 0,
        };
      }
      return {
        ok: false,
        codigo: data.codigo || (res.status === 403 ? 'acceso' : null),
        canales: Array.isArray(data.canales) ? data.canales : [],
        detalle: data.detalle || (data.codigo ? '' : data.error || ''),
        segundos: Number(data.segundos) || 0,
      };
    } catch (error) {
      console.error('Error reordenando canales:', error);
      return { ok: false, codigo: error?.name === 'TimeoutError' ? 'tiempo' : 'red' };
    }
  };

  // «Mi cuenta de los miembros»: publica (o actualiza) en un canal el mensaje
  // con el botón «Abrir mi cuenta». Devuelve { ok, actualizado, url } o { ok: false, codigo }.
  // Mensaje de «Mi cuenta» personalizable (1.9.12): lo de fábrica y guardar cómo es.
  const cargarMensajeCuentaDefecto = async () => {
    if (!gidActivo()) return null;
    try { const res = await apiFetch(`/api/cuenta/${gidActivo()}/mensaje-defecto`); return res.ok ? await res.json() : null; } catch { return null; }
  };
  const guardarMensajeCuenta = async (datos) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/cuenta/${gidActivo()}/mensaje`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
      const data = await res.json().catch(() => ({}));
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando el mensaje de Mi cuenta:', error); }
    return false;
  };
  const publicarPanelCuenta = async (canalId) => {
    if (!gidActivo()) return { ok: false };
    try {
      const res = await apiFetch(`/api/cuenta/${gidActivo()}/panel`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ canalId }),
        signal: AbortSignal.timeout?.(30000),
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        // Solo lo del panel publicado: recargar toda la config pisaba los motivos y urgencias sin guardar.
        // 2.9.3: la ruta devuelve dónde ha quedado el mensaje de Mi cuenta (no `panelTickets`): sin esto el bloque
        // seguía diciendo «Sin publicar» y ofrecía publicarlo otra vez.
        if (data.canalId && data.mensajeId) setConfigServidor((c) => (c ? marcarEco({ ...c, panelCuenta: { ...(c.panelCuenta || {}), canalId: data.canalId, mensajeId: data.mensajeId } }) : c));
        return { ok: true, actualizado: !!data.actualizado, url: data.url || null };
      }
      return { ok: false, codigo: data.codigo || (res.status === 403 ? 'acceso' : 'error') };
    } catch (error) {
      console.error('Error publicando el botón de Mi cuenta:', error);
      return { ok: false, codigo: 'red' };
    }
  };

  // Presentación de Sokyo (mensaje fijo): dónde está, si sigue ahí, y publicarla.
  const cargarPresentacionSokyo = async () => {
    if (!gidActivo()) return null;
    try { const res = await apiFetch(`/api/cuenta/${gidActivo()}/presentacion`); return res.ok ? await res.json() : null; } catch { return null; }
  };
  const publicarPresentacionSokyo = async (canalId) => {
    if (!gidActivo()) return { ok: false };
    try {
      const res = await apiFetch(`/api/cuenta/${gidActivo()}/presentacion`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ canalId }),
        signal: AbortSignal.timeout?.(30000),
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) return { ok: true, actualizado: !!data.actualizado, canalId: data.canalId, mensajeId: data.mensajeId, url: data.url || null };
      return { ok: false, codigo: data.codigo || (res.status === 403 ? 'acceso' : 'error') };
    } catch (error) {
      console.error('Error publicando la presentación de Sokyo:', error);
      return { ok: false, codigo: 'red' };
    }
  };

  const eliminarCanalServidor = async (canalId) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/canales/${canalId}`, { method: 'DELETE' });
      if (res.ok) { await cargarEstructuraCanales(); return true; }
    } catch (error) { console.error('Error eliminando canal:', error); }
    return false;
  };

  // Guarda el autorol al entrar (personas + bots) y refresca la config.
  const guardarAutoRoles = async ({ autoRoles, autoRolesBots }) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/autoroles`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoRoles, autoRolesBots }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando autoroles:', error); }
    return false;
  };

  // --- Paneles de autoasignación de roles ---
  const cargarPaneles = () => apiFetch(`/api/paneles${gp()}`).then(procesarRespuesta).then((datos) => setPaneles(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando paneles'));
  const cargarCanales = () => apiFetch(`/api/servidor/canales${gp()}`).then(procesarRespuesta).then((datos) => setCanales(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando canales'));
  const cargarEmojisServidor = () => apiFetch(`/api/servidor/emojis${gp()}`).then(procesarRespuesta).then((datos) => setEmojisServidor(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando emojis'));
  const cargarStickers = () => apiFetch(`/api/servidor/stickers${gp()}`).then(procesarRespuesta).then((datos) => setStickers(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando stickers'));

  // Crea un emoji desde una imagen (dataURL). Refresca la lista. Devuelve {error} si falla.
  const crearEmoji = async ({ nombre, datos }) => {
    try {
      const res = await apiFetch('/api/servidor/emojis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, nombre, datos }) });
      const data = await res.json();
      if (data.success) { await cargarEmojisServidor(); return data; }
      return { error: data.error || 'No se pudo crear' };
    } catch (error) { console.error('Error creando emoji:', error); return { error: 'Fallo de conexión' }; }
  };
  // Cambia el nombre de un emoji (no ocupa hueco). Devuelve {error} si Discord no lo acepta.
  const renombrarEmoji = async (emojiId, nombre) => {
    try {
      const res = await apiFetch(`/api/servidor/emojis/${emojiId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, nombre }) });
      const data = await res.json().catch(() => ({}));
      if (data.success) { await cargarEmojisServidor(); return data; }
      return { error: data.error || 'No se pudo renombrar' };
    } catch (error) { console.error('Error renombrando emoji:', error); return { error: 'Fallo de conexión' }; }
  };
  // Cuántos emojis caben de cada tipo (estáticos / animados) con el nivel de mejoras.
  const cargarLimiteEmojis = () => apiFetch(`/api/servidor/emojis/limite${gp()}`).then(procesarRespuesta).catch(() => null);
  // 2.8.3: { recargar: false } para borrar varios seguidos y recargar una sola vez al final.
  const eliminarEmoji = async (emojiId, { recargar = true } = {}) => {
    try { const res = await apiFetch(`/api/servidor/emojis/${emojiId}${gp()}`, { method: 'DELETE' }); if (res.ok) { if (recargar) await cargarEmojisServidor(); return true; } }
    catch (error) { console.error('Error eliminando emoji:', error); }
    return false;
  };
  const crearSticker = async ({ nombre, datos }) => {
    try {
      const res = await apiFetch('/api/servidor/stickers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, nombre, datos }) });
      const data = await res.json();
      if (data.success) { await cargarStickers(); return data; }
      return { error: data.error || 'No se pudo crear' };
    } catch (error) { console.error('Error creando sticker:', error); return { error: 'Fallo de conexión' }; }
  };
  const eliminarSticker = async (stickerId) => {
    try { const res = await apiFetch(`/api/servidor/stickers/${stickerId}${gp()}`, { method: 'DELETE' }); if (res.ok) { await cargarStickers(); return true; } }
    catch (error) { console.error('Error eliminando sticker:', error); }
    return false;
  };

  // --- Niveles / XP ---
  const cargarRanking = () => apiFetch(`/api/niveles/ranking${gp()}`).then(procesarRespuesta).then((datos) => setRanking(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando ranking'));
  // Catálogo GLOBAL de presets de tarjeta (no depende del servidor).
  const cargarCatalogoPresets = () => apiFetch('/api/presets-tarjeta').then(procesarRespuesta).then((datos) => setCatalogoPresets({ ocultos: datos?.ocultos || [], personalizados: datos?.personalizados || [] })).catch(reportarError('cargando catálogo de presets'));
  const guardarCatalogoPresets = async (datos) => {
    try {
      const res = await apiFetch('/api/presets-tarjeta', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
      });
      const data = await res.json();
      if (data.success) { setCatalogoPresets({ ocultos: data.ocultos || [], personalizados: data.personalizados || [] }); return true; }
    } catch (error) { console.error('Error guardando catálogo de presets:', error); }
    return false;
  };
  const guardarNiveles = async (cambios) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/niveles`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando niveles:', error); }
    return false;
  };

  // Guarda la configuración de música del servidor.
  const guardarMusica = async (cambios) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/musica`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando música:', error); }
    return false;
  };

  // --- VOZ TEMPORAL (canales de voz Join-to-Create) ---
  // conEscenarios: también los canales de escenario (para los eventos de Discord).
  const cargarCanalesVoz = (conEscenarios = false) => apiFetch(`/api/servidor/canales-voz${gp()}${conEscenarios === true ? `${gp() ? '&' : '?'}escenarios=1` : ''}`).then(procesarRespuesta).then((datos) => setCanalesVoz(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando canales de voz'));
  const cargarVozActivos = () => { if (!guildId) return; apiFetch(`/api/config/${guildId}/voztemporal/activos`).then(procesarRespuesta).then((datos) => setVozActivos(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando salas activas')); };

  // Guarda la configuración de voz temporal.
  const guardarVozTemporal = async (cambios) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/voztemporal`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando voz temporal:', error); }
    return false;
  };

  // Publica/reedita el panel de control en Discord.
  const publicarPanelVoz = async () => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/voztemporal/panel`, { method: 'POST' });
      return await res.json();
    } catch (error) { console.error('Error publicando panel de voz:', error); return { error: 'Error de conexión' }; }
  };

  // Cierra (borra) una sala temporal concreta.
  const cerrarSalaVoz = async (canalId) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/voztemporal/activos/${canalId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) { await cargarVozActivos(); return true; }
    } catch (error) { console.error('Error cerrando sala:', error); }
    return false;
  };

  // SOLO PROPIETARIO (OWNER_IDS): cambia el plan del servidor seleccionado.
  // El backend rechaza a cualquiera que no sea owner (403).
  // Revisión (CAL-0027): devuelve { ok, aviso, codigo, error }. Si el servidor paga en Stripe, la API responde 409
  // (`codigo` suscripcion_stripe / suscripcion_stripe_dias) hasta que se confirme con `cancelarStripe`.
  const pedirPlanOwner = async (body) => {
    try {
      const res = await apiFetch('/api/owner/premium', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) return { ok: true, aviso: data.aviso || '', config: data.config || null };
      return { ok: false, codigo: data.codigo || '', error: data.error || '' };
    } catch (error) { console.error('Error cambiando plan (owner):', error); return { ok: false, error: '' }; }
  };
  const ownerCambiarPlan = async (plan, { cancelarStripe = false } = {}) => {
    if (!gidActivo()) return { ok: false, error: '' };
    const r = await pedirPlanOwner({ guildId: gidActivo(), plan, ...(cancelarStripe ? { cancelarStripe: true } : {}) });
    if (r.ok && r.config) setConfigServidor(marcarEco(r.config));
    return r;
  };

  // (Owner) Lista de todos los servidores con su suscripción.
  const cargarOwnerServidores = () => apiFetch('/api/owner/servidores').then(procesarRespuesta).then((datos) => setOwnerServidores(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando suscripciones'));

  // (Owner) Cambia el plan de CUALQUIER servidor con duración opcional (días; 0 = de por vida).
  const ownerSetPlan = async (targetGuildId, plan, dias = 0, { cancelarStripe = false } = {}) => {
    const r = await pedirPlanOwner({ guildId: targetGuildId, plan, dias, ...(cancelarStripe ? { cancelarStripe: true } : {}) });
    if (r.ok) await cargarOwnerServidores();
    return r;
  };

  // Crea un panel (el backend lo publica si trae canal). Refresca la lista.
  const crearPanel = async (datos) => {
    try {
      const res = await apiFetch('/api/paneles', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, ...datos }),
      });
      const data = await res.json();
      if (data.success) { await cargarPaneles(); return data; }
    } catch (error) { console.error('Error creando panel:', error); }
    return null;
  };

  // Edita un panel existente y lo republica. Refresca la lista.
  const editarPanel = async (id, datos) => {
    try {
      const res = await apiFetch(`/api/paneles/${id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      const data = await res.json();
      if (data.success) { await cargarPaneles(); return data; }
    } catch (error) { console.error('Error editando panel:', error); }
    return null;
  };

  // Publica / republica un panel (opcionalmente con un canal nuevo).
  const publicarPanel = async (id, channelId) => {
    try {
      const res = await apiFetch(`/api/paneles/${id}/publicar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId }),
      });
      const data = await res.json();
      if (data.success) { await cargarPaneles(); return true; }
      return data;
    } catch (error) { console.error('Error publicando panel:', error); }
    return null;
  };

  // Sube una imagen/gif (dataURL base64) para un panel. Devuelve { archivo, url } o { error }.
  const subirImagenPanel = async (dataUrl) => {
    try {
      const res = await apiFetch('/api/paneles/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ datos: dataUrl }),
      });
      const data = await res.json();
      return data.success ? data : { error: data.error || 'Fallo al subir' };
    } catch (error) { console.error('Error subiendo imagen:', error); return { error: 'Fallo al subir' }; }
  };

  // Elimina un panel (y su mensaje publicado). Refresca la lista.
  const eliminarPanel = async (id) => {
    try {
      const res = await apiFetch(`/api/paneles/${id}`, { method: 'DELETE' });
      if (res.ok) { await cargarPaneles(); return true; }
    } catch (error) { console.error('Error eliminando panel:', error); }
    return false;
  };

  // --- MODERACIÓN (Centro de Mando) ---
  const cargarTiposSancion = () => apiFetch(`/api/sanciones/tipos${gp()}`).then(procesarRespuesta).then((datos) => { setTiposSancion(Array.isArray(datos) ? datos : []); setTiposSancionCargados(true); }).catch(reportarError('cargando tipos de sanción'));
  const cargarSanciones = () => apiFetch(`/api/sanciones${gp()}`).then(procesarRespuesta).then((datos) => setSanciones(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando registro'));
  const cargarStatsSancion = () => apiFetch(`/api/sanciones/stats${gp()}`).then(procesarRespuesta).then((datos) => setStatsSancion(datos)).catch(reportarError('cargando estadísticas'));

  // CRUD de tipos de sanción.
  const crearTipoSancion = async (datos) => {
    try {
      const res = await apiFetch('/api/sanciones/tipos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...datos }) });
      const data = await res.json();
      if (data.success) { await cargarTiposSancion(); return true; }
    } catch (error) { console.error('Error creando tipo de sanción:', error); }
    return false;
  };
  const editarTipoSancion = async (id, datos) => {
    try {
      const res = await apiFetch(`/api/sanciones/tipos/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
      const data = await res.json();
      if (data.success) { await cargarTiposSancion(); return true; }
    } catch (error) { console.error('Error editando tipo de sanción:', error); }
    return false;
  };
  const eliminarTipoSancion = async (id) => {
    try {
      const res = await apiFetch(`/api/sanciones/tipos/${id}`, { method: 'DELETE' });
      if (res.ok) { await cargarTiposSancion(); return true; }
    } catch (error) { console.error('Error eliminando tipo de sanción:', error); }
    return false;
  };

  // Ficha de un miembro (para el Centro de Mando). Devuelve el objeto o null.
  const cargarMiembro = async (userId) => {
    try {
      const res = await apiFetch(`/api/servidor/miembro/${userId}${gp()}`);
      if (!res.ok) return null;
      return await res.json();
    } catch (error) { console.error('Error cargando miembro:', error); return null; }
  };

  // Resumen de actividad de un usuario (último mensaje, voz, conteo).
  const cargarActividad = async (userId) => {
    try {
      const res = await apiFetch(`/api/servidor/actividad/${userId}${gp()}`);
      if (!res.ok) return null;
      return await res.json();
    } catch (error) { console.error('Error cargando actividad:', error); return null; }
  };

  // Registro de mensajes recientes de un usuario. Devuelve un array.
  const cargarMensajesUsuario = async (userId) => {
    try {
      const res = await apiFetch(`/api/servidor/mensajes/${userId}${gp()}`);
      const datos = await res.json();
      return Array.isArray(datos) ? datos : [];
    } catch (error) { console.error('Error cargando mensajes del usuario:', error); return []; }
  };

  // Aplica una sanción a un usuario (por tipoId guardado o por acción rápida).
  // Devuelve { success, sancion } o { error }.
  const aplicarSancion = async (payload) => {
    try {
      const res = await apiFetch('/api/sanciones/aplicar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json();
      if (data.success) { cargarStatsSancion(); return data; }
      return { error: data.error || 'No se pudo aplicar' };
    } catch (error) { console.error('Error aplicando sanción:', error); return { error: 'Fallo de conexión' }; }
  };

  // Aplica la misma sanción a varios usuarios (lista de IDs). Devuelve el resumen.
  const aplicarSancionMasiva = async (payload) => {
    try {
      const res = await apiFetch('/api/sanciones/aplicar-masiva', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json();
      if (data.success) { cargarStatsSancion(); cargarSanciones(); return data; }
      return { error: data.error || 'No se pudo aplicar' };
    } catch (error) { console.error('Error en sanción masiva:', error); return { error: 'Fallo de conexión' }; }
  };

  // Revoca una sanción (desbanea / quita aislamiento).
  const revocarSancion = async (id) => {
    try {
      const res = await apiFetch(`/api/sanciones/${id}/revocar`, { method: 'POST' });
      const data = await res.json();
      if (data.success) { await cargarSanciones(); cargarStatsSancion(); return true; }
    } catch (error) { console.error('Error revocando sanción:', error); }
    return false;
  };

  // Guarda los ajustes de moderación (canal de registro + aviso por MD) y refresca la config.
  const guardarModLog = async (cambios) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/modlog`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando ajustes de moderación:', error); }
    return false;
  };

  // Guarda la configuración del automoderador y refresca la config.
  const guardarAutomod = async (automod) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/automod`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ automod }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando automod:', error); }
    return false;
  };

  // --- SEGURIDAD: verificación ---
  const guardarVerificacion = async (verificacion) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/verificacion`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ verificacion }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando verificación:', error); }
    return false;
  };
  const publicarVerificacion = async () => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/seguridad/${gidActivo()}/verificacion/publicar`, { method: 'POST' });
      const data = await res.json();
      return data.success ? data : { error: data.error || 'No se pudo publicar' };
    } catch (error) { console.error('Error publicando verificación:', error); return { error: 'Network error' }; }
  };

  // --- DOBLE BIENVENIDA (Test A/B, Pro) — usa el motor embudoAB del backend ---
  // Preguntas al entrar y «Cerrar el servidor» (1.9.12).
  const guardarPreguntasEntrada = async (datos) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/seguridad/${gidActivo()}/preguntas`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
      const data = await res.json().catch(() => ({}));
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
      return { ok: false, error: data.error || null };
    } catch (error) { console.error('Error guardando las preguntas al entrar:', error); }
    return false;
  };
  // Verificaciones pendientes de aprobar (1.9.13) y revisarlas.
  const cargarVerificaciones = async () => {
    if (!gidActivo()) return null;
    try { const res = await apiFetch(`/api/seguridad/${gidActivo()}/verificaciones`); return res.ok ? await res.json() : null; } catch { return null; }
  };
  const revisarVerificacion = async (id, aceptar, motivo = '') => {
    if (!gidActivo()) return { error: true };
    try {
      const res = await apiFetch(`/api/seguridad/${gidActivo()}/verificaciones/${id}/revisar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aceptar, motivo }) });
      const data = await res.json().catch(() => ({}));
      return data.success ? { ok: true, aviso: data.aviso, fallo: data.fallo } : { error: data.error || true, codigo: data.codigo || null };
    } catch { return { error: true }; }
  };
  // Opciones de la verificación (1.9.15): requisitos, normas, captcha, al verificarse…
  const guardarOpcionesEntrada = async (datos) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/seguridad/${gidActivo()}/opciones`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
      const data = await res.json().catch(() => ({}));
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
      return { ok: false, error: data.error || null, codigo: data.codigo || null };
    } catch (error) { console.error('Error guardando las opciones de la verificación:', error); }
    return false;
  };
  // Registro de la verificación y cifras de la semana.
  const cargarRegistroVerificacion = async () => {
    if (!gidActivo()) return null;
    try { const res = await apiFetch(`/api/seguridad/${gidActivo()}/verificaciones/registro`); return res.ok ? await res.json() : null; } catch { return null; }
  };
  // Verificar a alguien a mano (ID o @mención). Devuelve { ok, fallo, usuario } o { ok: false, codigo }.
  const verificarAMano = async (usuario) => {
    if (!gidActivo()) return { ok: false };
    try {
      const res = await apiFetch(`/api/seguridad/${gidActivo()}/verificar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario }) });
      const data = await res.json().catch(() => ({}));
      return data.success ? { ok: true, fallo: !!data.fallo, usuario: data.usuario } : { ok: false, codigo: data.codigo || (res.status === 403 ? 'jerarquia' : 'error'), error: data.error || '' };
    } catch { return { ok: false, codigo: 'red' }; }
  };
  const estadoCierre = async () => {
    if (!gidActivo()) return null;
    try { const res = await apiFetch(`/api/seguridad/${gidActivo()}/cierre`); return res.ok ? await res.json() : null; } catch { return null; }
  };
  const cambiarCierre = async (accion) => {
    if (!gidActivo()) return { error: true };
    try {
      const res = await apiFetch(`/api/seguridad/${gidActivo()}/cierre`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion }) });
      const data = await res.json().catch(() => ({}));
      return data.success ? data : { error: data.error || true, codigo: data.codigo || null };
    } catch { return { error: true }; }
  };
  const guardarEmbudo = async (embudoAB) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/embudo`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ embudoAB }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando doble bienvenida:', error); }
    return false;
  };
  const publicarEmbudo = async () => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/embudo/${gidActivo()}/publicar`, { method: 'POST' });
      const data = await res.json();
      return data.success ? data : { error: data.error || 'No se pudo publicar' };
    } catch (error) { console.error('Error publicando doble bienvenida:', error); return { error: 'Network error' }; }
  };

  // --- COMUNIDAD: mensajes de bienvenida / despedida ---
  // `extras`: bienvenidas extra (una por juego…); si no se pasa, se dejan como están.
  const guardarBienvenidas = async (bienvenida, despedida, extras) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/bienvenidas`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bienvenida, despedida, ...(Array.isArray(extras) ? { extras } : {}) }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando bienvenidas:', error); }
    return false;
  };
  // `extraId`: probar una bienvenida extra concreta.
  const probarBienvenida = async (tipo, extraId) => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/bienvenidas/${gidActivo()}/probar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, ...(extraId ? { extraId } : {}) }),
      });
      const data = await res.json();
      return data.success ? data : { error: data.error || 'No se pudo enviar la prueba' };
    } catch (error) { console.error('Error probando bienvenida:', error); return { error: 'Network error' }; }
  };

  // --- SEGURIDAD: reportes ---
  const guardarReportes = async (reportesCfg) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/reportes`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reportes: reportesCfg }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando reportes:', error); }
    return false;
  };
  const cargarReportes = () => apiFetch(`/api/reportes${gp()}`).then(procesarRespuesta).then((d) => setReportes(Array.isArray(d) ? d : [])).catch(reportarError('cargando reportes'));
  const actualizarReporte = async (id, estado) => {
    try {
      const res = await apiFetch(`/api/reportes/${id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado }),
      });
      const data = await res.json();
      if (data.success && data.reporte) { setReportes((prev) => prev.map((r) => r._id === id ? data.reporte : r)); return true; }
    } catch (error) { console.error('Error actualizando reporte:', error); }
    return false;
  };
  const abrirTicketReporte = async (id) => {
    try {
      const res = await apiFetch(`/api/reportes/${id}/ticket`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        if (data.reporte) setReportes((prev) => prev.map((r) => r._id === id ? data.reporte : r));
        return data;
      }
      return { error: data.error || 'No se pudo abrir el ticket' };
    } catch (error) { console.error('Error abriendo ticket desde reporte:', error); return { error: 'Network error' }; }
  };

  // --- SEGURIDAD: backup (exportar / importar config) ---
  const exportarConfig = async () => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/export`);
      // Si la API falla (sin acceso, sin configuración, sin Pro…), no se descarga un archivo con el error (CAL-0023).
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.config) return { ok: false, error: data?.error || '' };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `sokyo-config-${gidActivo()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return { ok: true };
    } catch (error) { console.error('Error exportando config:', error); return { ok: false }; }
  };
  // 2.9.0: qué cambiaría al importar (cuántos ajustes por sección), sin guardar nada.
  const verImportacion = async (objeto) => {
    if (!gidActivo()) return { error: '' };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/import/previa`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(objeto) });
      const data = await res.json().catch(() => ({}));
      return res.ok ? data : { error: data.error || '' };
    } catch { return { error: '' }; }
  };
  const importarConfig = async (objeto) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/import`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(objeto),
      });
      const data = await res.json().catch(() => ({}));
      // `omitidas` = áreas del panel que no tienes: esas secciones no se han importado.
      if (res.ok && data.success && data.config) { setConfigServidor(marcarEco(data.config)); return { ok: true, omitidas: data.omitidas || [], rolesQuitados: data.rolesQuitados || [] }; }
      return { ok: false, error: data.error || '', omitidas: data.omitidas || [] };
    } catch (error) { console.error('Error importando config:', error); }
    return false;
  };

  // --- PAGOS: estado del plan + subir / gestionar suscripción (Stripe) ---
  const [billing, setBilling] = useState(null);
  const cargarEstadoBilling = () =>
    apiFetch(`/api/billing/estado${gp()}`).then(procesarRespuesta)
      .then((d) => setBilling(d))
      .catch(reportarError('cargando estado de pago'));
  const irACheckout = async (plan, intervalo) => {
    const gid = gidActivo();
    if (!gid) return { error: 'Selecciona un servidor' };
    try {
      const res = await apiFetch('/api/billing/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId: gid, plan, intervalo }),
      });
      const data = await res.json();
      if (data.url) { window.location.href = data.url; return { ok: true }; }
      return { error: data.error || 'No se pudo iniciar el pago' };
    } catch (error) { console.error('Error en checkout:', error); return { error: 'Network error' }; }
  };
  const abrirPortalPago = async () => {
    const gid = gidActivo();
    if (!gid) return { error: 'Selecciona un servidor' };
    try {
      const res = await apiFetch('/api/billing/portal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId: gid }),
      });
      const data = await res.json();
      if (data.url) { window.location.href = data.url; return { ok: true }; }
      return { error: data.error || 'No se pudo abrir el portal' };
    } catch (error) { console.error('Error abriendo portal:', error); return { error: 'Network error' }; }
  };

  // --- IA en tickets (Pro): resumen / respuesta sugerida ---
  const iaTicket = async (canalId, accion) => {
    try {
      const res = await apiFetch(`/api/tickets/${canalId}/ia/${accion}`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.texto) return { texto: data.texto, iaUsos: data.iaUsos, iaCuota: data.iaCuota };
      return { error: data.error || 'The AI didn’t respond', iaUsos: data.iaUsos, iaCuota: data.iaCuota };
    } catch (error) { console.error('Error IA:', error); return { error: 'Network error' }; }
  };
  // Informe del servidor con IA (a partir de la analítica).
  const informeIA = async (dias = 30) => {
    const sep = gp() ? '&' : '?';
    try {
      const res = await apiFetch(`/api/stats/analitica/informe${gp()}${sep}dias=${dias}`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.texto) return { texto: data.texto, iaUsos: data.iaUsos, iaCuota: data.iaCuota };
      return { error: data.error || 'No se pudo generar el informe' };
    } catch (error) { console.error('Error informe IA:', error); return { error: 'Network error' }; }
  };
  // Descarga el transcript del ticket (Pro). format: 'html' | 'pdf'.
  const descargarTranscript = async (canalId, format = 'html') => {
    try {
      const query = format === 'pdf' ? '?format=pdf' : '';
      const res = await apiFetch(`/api/tickets/${canalId}/transcript${query}`);
      if (!res.ok) { const d = await res.json().catch(() => ({})); return { error: d.error || 'No disponible' }; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `transcript-${canalId}.${format === 'pdf' ? 'pdf' : 'html'}`;
      a.click();
      URL.revokeObjectURL(url);
      return { ok: true };
    } catch (error) { console.error('Error transcript:', error); return { error: 'Network error' }; }
  };

  // --- RESUMEN DIARIO (Pro) ---
  const guardarResumen = async (datos) => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/resumen`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return { ok: true }; }
      return { error: data.error || 'No se pudo guardar' };
    } catch (error) { console.error('Error guardando resumen:', error); return { error: 'Network error' }; }
  };
  const probarResumen = async () => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/resumen/${gidActivo()}/probar`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) return { ok: true };
      return { error: data.error || 'No se pudo enviar' };
    } catch (error) { console.error('Error probando resumen:', error); return { error: 'Network error' }; }
  };

  // --- CRECIMIENTO (invitaciones, bump, página pública, directos) ---
  // Cada vista guarda su propio estado; aquí solo las llamadas. Devuelven los
  // datos de la API o { error }. Al guardar se recarga la configuración para que
  // el menú marque bien qué módulos están activos.
  const crecimientoFetch = async (ruta, opciones = {}) => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/crecimiento/${ruta}`, opciones);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { error: data.error || `HTTP ${res.status}` };
      return data;
    } catch (error) {
      console.error('Error en Crecimiento:', error);
      return { error: 'Network error' };
    }
  };
  const conJson = (method, datos) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos || {}) });
  const cargarCrecimiento = (seccion) => crecimientoFetch(seccion);
  const guardarCrecimiento = async (seccion, datos) => {
    const r = await crecimientoFetch(seccion, conJson('PUT', datos));
    if (!r.error) cargarConfiguracion();
    return r;
  };
  const anadirFuenteDirecto = (tipo, entrada) => crecimientoFetch('directos/fuentes', conJson('POST', { tipo, entrada }));

  // --- 1.9.0: cumpleaños, salón de la fama, grupos, clanes, confesiones, solicitudes,
  // ausente, mensajes fijos y contadores (api/routes/modulos.js). Igual que Crecimiento:
  // cada vista guarda su estado; aquí solo las llamadas, que devuelven los datos o { error }.
  const moduloFetch = async (ruta, opciones = {}) => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/modulos/${ruta}`, opciones);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { error: data.error || `HTTP ${res.status}` };
      return data;
    } catch (error) {
      console.error('Error en el módulo:', error);
      return { error: 'Network error' };
    }
  };
  const cargarModulo = (ruta) => moduloFetch(ruta);
  const guardarModulo = async (ruta, datos) => {
    const r = await moduloFetch(ruta, conJson('PUT', datos));
    if (!r.error) cargarConfiguracion();
    return r;
  };
  const accionModulo = (ruta, metodo = 'POST', datos) => moduloFetch(ruta, metodo === 'DELETE' ? { method: 'DELETE' } : conJson(metodo, datos));
  const eliminarFuenteDirecto = (id) => crecimientoFetch(`directos/fuentes/${id}`, { method: 'DELETE' });
  const probarFuenteDirecto = (id) => crecimientoFetch(`directos/fuentes/${id}/probar`, { method: 'POST' });
  // 2.9.0: «Probar aviso» de bump y votos (lo manda al canal, marcado como prueba).
  const probarAvisoCrecimiento = (seccion) => crecimientoFetch(`${seccion}/probar`, { method: 'POST' });

  // --- ANALÍTICA (Pro) ---
  const [analitica, setAnalitica] = useState(null);
  const cargarAnalitica = (dias = 30) => {
    const sep = gp() ? '&' : '?';
    return apiFetch(`/api/stats/analitica${gp()}${sep}dias=${dias}`).then(procesarRespuesta)
      .then(setAnalitica)
      .catch(reportarError('cargando analítica'));
  };

  // --- PRODUCTIVIDAD: auto-respuestas / triggers ---
  const guardarAutoRespuestas = async (autoRespuestas) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/autorespuestas`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ autoRespuestas }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando auto-respuestas:', error); }
    return false;
  };

  // --- PRODUCTIVIDAD: constructor de embeds (enviar ahora) ---
  const enviarEmbed = async ({ canalId, contenido, embed }) => {
    if (!gidActivo()) return { error: 'Sin servidor' };
    try {
      const res = await apiFetch(`/api/embed/${gidActivo()}/enviar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ canalId, contenido, embed }),
      });
      const data = await res.json();
      return data.success ? data : { error: data.error || 'No se pudo enviar' };
    } catch (error) { console.error('Error enviando embed:', error); return { error: 'Network error' }; }
  };

  // --- PRODUCTIVIDAD: anuncios programados ---
  // Borrar con «Deshacer» (lib/borrarConDeshacer.js): sale de la lista al momento y se borra de
  // verdad a los pocos segundos; si falla, vuelve a la lista y se avisa en rojo.
  const borrarDiferido = (ruta, id, setLista, cargar, que) => borrarConDeshacer({
    clave: id,
    texto: i18nPanel.t(`dashboard.borrado.que.${que}`),
    ocultar: () => setLista((l) => (Array.isArray(l) ? l.filter((x) => x._id !== id) : l)),
    restaurar: () => cargar(),
    borrar: async ({ keepalive } = {}) => {
      const res = await apiFetch(`/api/${ruta}/${id}`, { method: 'DELETE', keepalive });
      return res.ok || res.status === 404; // ya no estaba: no hay nada que avisar
    },
  });
  const cargarAnuncios = () => apiFetch(`/api/anuncios${gp()}`).then(procesarRespuesta).then((d) => setAnuncios(Array.isArray(d) ? sinPendientes(d) : [])).catch(reportarError('cargando anuncios'));
  const crearAnuncio = async (payload) => {
    try {
      const res = await apiFetch('/api/anuncios', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json();
      if (data.success) { await cargarAnuncios(); return data; }
      return { error: data.error || 'No se pudo crear' };
    } catch (error) { console.error('Error creando anuncio:', error); return { error: 'Network error' }; }
  };
  const eliminarAnuncio = (id) => borrarDiferido('anuncios', id, setAnuncios, cargarAnuncios, 'anuncio');

  // --- COMUNIDAD: sorteos ---
  const cargarSorteos = () => apiFetch(`/api/sorteos${gp()}`).then(procesarRespuesta).then((d) => setSorteos(Array.isArray(d) ? sinPendientes(d) : [])).catch(reportarError('cargando sorteos'));
  // Editar algo ya creado (1.9.12): anuncios programados, sorteos, eventos y encuestas.
  // `tipo` = la ruta de la API. Devuelve { ok, enDiscord } o { error }.
  const editarCreado = async (tipo, id, payload) => {
    try {
      const res = await apiFetch(`/api/${tipo}/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      const recargar = { anuncios: cargarAnuncios, sorteos: cargarSorteos, eventos: cargarEventos, encuestas: cargarEncuestas }[tipo];
      if (data.success) { if (recargar) await recargar(); return { ok: true, enDiscord: data.enDiscord, errorDiscord: data.errorDiscord || null }; }
      return { error: data.error || 'No se pudo guardar' };
    } catch (error) { console.error(`Error editando ${tipo}:`, error); return { error: 'Network error' }; }
  };
  const crearSorteo = async (payload) => {
    try {
      const res = await apiFetch('/api/sorteos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json();
      if (data.success) { await cargarSorteos(); return data; }
      return { error: data.error || 'No se pudo crear' };
    } catch (error) { console.error('Error creando sorteo:', error); return { error: 'Network error' }; }
  };
  const terminarSorteo = async (id) => {
    try { const res = await apiFetch(`/api/sorteos/${id}/terminar`, { method: 'POST' }); if (res.ok) await cargarSorteos(); }
    catch (error) { console.error('Error terminando sorteo:', error); }
  };
  // Devuelve { ok, ganadores } o { error } (CAL-0041: p. ej. si ya han ganado todos).
  const rerollSorteo = async (id) => {
    try {
      const res = await apiFetch(`/api/sorteos/${id}/reroll`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { await cargarSorteos(); return { ok: true, ganadores: data.ganadores || [] }; }
      return { error: data.error || 'No se pudo repetir' };
    } catch (error) { console.error('Error haciendo reroll:', error); return { error: 'Network error' }; }
  };
  const eliminarSorteo = (id) => borrarDiferido('sorteos', id, setSorteos, cargarSorteos, 'sorteo');
  const cargarParticipantesSorteo = async (id) => {
    try { const res = await apiFetch(`/api/sorteos/${id}/participantes`); return res.ok ? await res.json() : []; }
    catch (error) { console.error('Error cargando participantes:', error); return []; }
  };

  // --- COMUNIDAD: eventos ---
  const cargarEventos = () => apiFetch(`/api/eventos${gp()}`).then(procesarRespuesta).then((d) => setEventos(Array.isArray(d) ? sinPendientes(d) : [])).catch(reportarError('cargando eventos'));
  const crearEvento = async (payload) => {
    try {
      const res = await apiFetch('/api/eventos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json();
      if (data.success) { await cargarEventos(); return data; }
      return { error: data.error || 'No se pudo crear' };
    } catch (error) { console.error('Error creando evento:', error); return { error: 'Network error' }; }
  };
  const eliminarEvento = (id) => borrarDiferido('eventos', id, setEventos, cargarEventos, 'evento');

  // --- COMUNIDAD: encuestas ---
  const cargarEncuestas = () => apiFetch(`/api/encuestas${gp()}`).then(procesarRespuesta).then((d) => setEncuestas(Array.isArray(d) ? sinPendientes(d) : [])).catch(reportarError('cargando encuestas'));
  const crearEncuesta = async (payload) => {
    try {
      const res = await apiFetch('/api/encuestas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json();
      if (data.success) { await cargarEncuestas(); return data; }
      return { error: data.error || 'No se pudo crear' };
    } catch (error) { console.error('Error creando encuesta:', error); return { error: 'Network error' }; }
  };
  const eliminarEncuesta = (id) => borrarDiferido('encuestas', id, setEncuestas, cargarEncuestas, 'encuesta');

  // --- COMUNIDAD: dinámicas (config) + banco de trivia ---
  const guardarDinamicas = async (cambios) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/dinamicas`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
      });
      const data = await res.json().catch(() => ({}));
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
      return { ok: false, error: data.error || null }; // el motivo (p. ej. el emoji de la gota) sale en la sección
    } catch (error) { console.error('Error guardando dinámicas:', error); }
    return false;
  };
  const cargarTrivia = () => apiFetch(`/api/trivia${gp()}`).then(procesarRespuesta).then((d) => setTrivia(Array.isArray(d) ? sinPendientes(d) : [])).catch(reportarError('cargando trivia'));
  const crearTrivia = async (payload) => {
    try {
      const res = await apiFetch('/api/trivia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json();
      if (data.success) { await cargarTrivia(); return data; }
      return { error: data.error || 'No se pudo crear' };
    } catch (error) { console.error('Error creando pregunta de trivia:', error); return { error: 'Network error' }; }
  };
  const eliminarTrivia = (id) => borrarDiferido('trivia', id, setTrivia, cargarTrivia, 'trivia');

  // --- COMUNIDAD: sugerencias ---
  const cargarSugerencias = () => apiFetch(`/api/sugerencias${gp()}`).then(procesarRespuesta).then((d) => setSugerencias(Array.isArray(d) ? sinPendientes(d) : [])).catch(reportarError('cargando sugerencias'));
  // 2.8.3: devuelve si ha ido bien; { recargar: false } para cambiar varias y recargar una vez.
  const actualizarSugerencia = async (id, datos, { recargar = true } = {}) => {
    try {
      const res = await apiFetch(`/api/sugerencias/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
      if (res.ok && recargar) await cargarSugerencias();
      return res.ok;
    } catch (error) { console.error('Error actualizando sugerencia:', error); return false; }
  };
  const eliminarSugerencia = (id) => borrarDiferido('sugerencias', id, setSugerencias, cargarSugerencias, 'sugerencia');
  const guardarConfigSugerencias = async (datos) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/sugerencias`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando config sugerencias:', error); }
    return false;
  };

  // --- COMUNIDAD: presentaciones ---
  const cargarPresentaciones = () => apiFetch(`/api/presentaciones${gp()}`).then(procesarRespuesta).then((d) => setPresentaciones(Array.isArray(d) ? sinPendientes(d) : [])).catch(reportarError('cargando presentaciones'));
  const eliminarPresentacion = (id) => borrarDiferido('presentaciones', id, setPresentaciones, cargarPresentaciones, 'presentacion');
  // Aceptar / rechazar una presentación (como los botones de Discord). Devuelve { ok, aviso } o { error, codigo }.
  const revisarPresentacion = async (id, aceptar, motivo = '') => {
    try {
      const res = await apiFetch(`/api/presentaciones/${id}/revisar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aceptar, motivo }) });
      const data = await res.json().catch(() => ({}));
      await cargarPresentaciones();
      return data.success ? { ok: true, aviso: data.aviso } : { error: data.error || true, codigo: data.codigo || null };
    } catch { return { error: true }; }
  };
  const guardarConfigPresentaciones = async (datos) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/presentaciones`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando config presentaciones:', error); }
    return false;
  };

  // --- PRODUCTIVIDAD: presets de anuncio (mensajes guardados) ---
  const cargarPresetsAnuncio = () => apiFetch(`/api/anuncios/presets${gp()}`).then(procesarRespuesta).then((d) => setPresetsAnuncio(Array.isArray(d) ? d : [])).catch(reportarError('cargando presets'));
  const guardarPresetAnuncio = async (payload) => {
    try {
      const res = await apiFetch('/api/anuncios/presets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json();
      if (data.success) { await cargarPresetsAnuncio(); return data; }
      return { error: data.error || 'No se pudo guardar' };
    } catch (error) { console.error('Error guardando preset:', error); return { error: 'Network error' }; }
  };
  // Guarda los cambios en un mensaje guardado que ya existe.
  const actualizarPresetAnuncio = async (id, payload) => {
    try {
      const res = await apiFetch(`/api/anuncios/presets/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, ...payload }) });
      const data = await res.json().catch(() => ({}));
      if (data.success) { await cargarPresetsAnuncio(); return data; }
      // 404: lo han borrado (en otra pestaña o lo ha hecho otra persona del staff).
      return { error: data.error || 'No se pudo guardar', noExiste: res.status === 404 };
    } catch (error) { console.error('Error actualizando preset:', error); return { error: 'Network error' }; }
  };
  const eliminarPresetAnuncio = async (id) => {
    try { const res = await apiFetch(`/api/anuncios/presets/${id}`, { method: 'DELETE' }); if (res.ok) { await cargarPresetsAnuncio(); return true; } }
    catch (error) { console.error('Error borrando preset:', error); }
    return false;
  };

  // --- PRODUCTIVIDAD: difusión (solo IDs autorizadas en BROADCAST_IDS) ---
  const cargarBroadcast = () => apiFetch('/api/broadcast/permitido').then(procesarRespuesta)
    .then((d) => { setEsBroadcaster(!!(d && d.permitido)); setServidoresBot((d && d.servidores) || 0); })
    .catch(() => { setEsBroadcaster(false); });
  const difundir = async ({ alcance, guildId: gid, canalId, contenido, embed }) => {
    try {
      const res = await apiFetch('/api/broadcast/enviar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alcance, guildId: gid, canalId, contenido, embed }),
      });
      const data = await res.json();
      return data.success ? data : { error: data.error || 'No se pudo difundir' };
    } catch (error) { console.error('Error difundiendo:', error); return { error: 'Network error' }; }
  };

  // Carga qué secciones puede ver el usuario actual en el servidor seleccionado.
  const cargarMisPermisos = () => apiFetch(`/api/mis-permisos${gp()}`).then(procesarRespuesta).then((d) => {
    setMisPermisos(d && d.areas ? d.areas : null);
    setEsAdmin(d && typeof d.admin === 'boolean' ? d.admin : null);
  }).catch(() => { setMisPermisos(null); setEsAdmin(null); });

  // Guarda acceso al panel + roles de moderación + distribución de secciones.
  const guardarAcceso = async ({ rolesPanelAcceso, rolesModeracion, accesoAreas }) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/acceso`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rolesPanelAcceso, rolesModeracion, accesoAreas }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); cargarMisPermisos(); return true; }
    } catch (error) { console.error('Error guardando acceso:', error); }
    return false;
  };


  // Sube una imagen de prueba (dataURL). Devuelve { archivo, url } o { error }.
  const subirPrueba = async (dataUrl) => {
    try {
      const res = await apiFetch('/api/sanciones/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datos: dataUrl }) });
      const data = await res.json();
      return data.success ? data : { error: data.error || 'Fallo al subir' };
    } catch (error) { console.error('Error subiendo prueba:', error); return { error: 'Fallo al subir' }; }
  };

  // Guarda las etiquetas de un ticket y refresca la lista + el ticket abierto.
  const guardarEtiquetas = async (canalId, etiquetas) => {
    try {
      const res = await apiFetch(`/api/tickets/${canalId}/etiquetas`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ etiquetas }),
      });
      const data = await res.json();
      if (data.success && data.ticket) {
        setTicketsReales(ticketsReales.map((t) => t.canalId === canalId ? data.ticket : t));
        if (ticketSeleccionado?.canalId === canalId) setTicketSeleccionado(data.ticket);
      }
    } catch (error) { console.error('Error guardando etiquetas:', error); }
  };

  // Guarda las respuestas rápidas (macros) y refresca la config.
  const guardarMacros = async (respuestasRapidas) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/macros`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ respuestasRapidas }),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando macros:', error); }
    return false;
  };

  // Guarda reglas (rol staff, categoría, límite, auto-cierre) y refresca la config.
  const guardarReglas = async (cambios) => {
    if (!gidActivo()) return;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/reglas`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
      // P. ej. el rol de soporte solo lo cambia un administrador: la vista enseña el motivo.
      if (data.error) return { ok: false, error: data.error };
    } catch (error) { console.error('Error guardando reglas:', error); }
    return false;
  };

  // «Ordenar tickets»: mueve cada ticket a su categoría (abiertos / cerrados).
  const ordenarTickets = async () => {
    if (!gidActivo()) return { error: true };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/tickets/ordenar`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data.success) { if (data.config) setConfigServidor(marcarEco(data.config)); cargarCategorias(); return data; }
      return { error: data.error || true };
    } catch { return { error: true }; }
  };

  // Guarda los ajustes de comportamiento y refresca la config en memoria.
  const guardarComportamiento = async (cambios) => {
    if (!gidActivo()) return;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/comportamiento`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
      });
      const data = await res.json();
      if (data.success && data.config) { setConfigServidor(marcarEco(data.config)); return true; }
    } catch (error) { console.error('Error guardando comportamiento:', error); }
    return false;
  };

  const cargarServidores = () => apiFetch(`/api/guilds`).then(procesarRespuesta).then((datos) => setServidores(Array.isArray(datos) ? datos : [])).catch(reportarError('cargando servidores'));
  const cargarTickets = () => apiFetch(`/api/tickets${gp()}`).then(procesarRespuesta).then((datos) => { setTicketsReales(datos); setErrorConexion(''); }).catch(reportarError('cargando tickets'));
  const cargarUsuariosStats = () => apiFetch(`/api/usuarios/stats${gp()}`).then(procesarRespuesta).then((datos) => { setUsuariosStats(datos); setErrorConexion(''); }).catch(reportarError('cargando usuarios'));

  const cargarLogs = () => {
    apiFetch(`/api/logs${gp()}`)
      .then(procesarRespuesta)
      .then((datos) => {
        setLogsRegistrados(datos.logs || []);
        setLimiteLogs(datos.limite || 50);
        setEsPremium(datos.esPremium || false);
        setErrorConexion('');
      })
      .catch(reportarError('cargando logs'));
  };

  const verMensajes = (ticket) => {
    apiFetch(`/api/mensajes/${ticket.canalId}`).then((res) => res.json()).then((datos) => { setMensajes(datos); setTicketSeleccionado(ticket); });
  };

  const cerrarMensajes = () => { setTicketSeleccionado(null); setMensajes([]); setErrorEnvio(null); cargarTickets(); };

  // La caja se vacía al enviar (lo que escribas mientras tanto no se pierde) y la
  // respuesta sale en el chat al llegar, sin esperar al refresco de cada 3 s. Si no
  // se ha podido enviar, el texto vuelve a la caja y se avisa. Un doble Enter no
  // la manda dos veces.
  const enviarMensaje = () => {
    const texto = nuevoMensaje.trim();
    if (!texto || !ticketSeleccionado || enviandoMensaje.current) return;
    const canalId = ticketSeleccionado.canalId;
    enviandoMensaje.current = true;
    setErrorEnvio(null);
    setNuevoMensaje('');
    apiFetch(`/api/mensajes/${canalId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'Sokyo', contenido: texto }) })
      .then(async (res) => {
        if (res.status === 401) return procesarRespuesta(res); // sesión caducada: lanza el error con su código
        const datos = await res.json().catch(() => ({}));
        if (!res.ok || !datos.success) throw new Error(datos.error || `HTTP ${res.status}`);
        return datos;
      })
      .then((datos) => {
        ultimoEnvio.current = Date.now();
        const nuevo = datos.mensaje;
        if (nuevo && ticketAbierto.current === canalId) setMensajes((lista) => (Array.isArray(lista) && !lista.some((m) => m._id === nuevo._id) ? [...lista, nuevo] : lista));
      })
      .catch((err) => {
        if (ticketAbierto.current === canalId) setNuevoMensaje((actual) => actual || texto);
        if (err && err.code === 'session_invalid') { reportarError('enviando mensaje')(err); return; }
        console.error('Error enviando mensaje:', err);
        setErrorEnvio({ canalId });
      })
      .finally(() => { enviandoMensaje.current = false; });
  };

  const agregarNotaInterna = async () => {
    if (nuevaNota.trim() === '') return;
    try {
      const res = await apiFetch(`/api/tickets/${ticketSeleccionado.canalId}/notas`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contenido: nuevaNota, autor: 'Admin' }) });
      const data = await res.json();
      if (data.success) { setTicketSeleccionado(data.ticket); setTicketsReales(ticketsReales.map((t) => t.canalId === data.ticket.canalId ? data.ticket : t)); setNuevaNota(''); }
    } catch (error) { console.error(error); }
  };

  const handleCerrarTicket = async (canalId, e) => {
    if (e) e.stopPropagation();
    if (!await preguntar(i18nPanel.t('dashboard.tickets_v.confirmClose'))) return;
    const res = await apiFetch(`/api/tickets/${canalId}/cerrar`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ autor: 'Admin' }) });
    // 409 = ya estaba cerrado (p. ej. desde Discord): igualmente se sincroniza la vista.
    if (res.ok || res.status === 409) {
      setTicketsReales(ticketsReales.map((t) => t.canalId === canalId ? { ...t, estado: 'Cerrado' } : t));
      if (ticketSeleccionado?.canalId === canalId) setTicketSeleccionado({ ...ticketSeleccionado, estado: 'Cerrado' });
    }
  };

  const handleReabrirTicket = async (canalId, e) => {
    if (e) e.stopPropagation();
    if (!await preguntar(i18nPanel.t('dashboard.tickets_v.confirmReopen'))) return;
    const res = await apiFetch(`/api/tickets/${canalId}/reabrir`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ autor: 'Admin' }) });
    // 409 = ya estaba abierto (p. ej. desde Discord): igualmente se sincroniza la vista.
    if (res.ok || res.status === 409) {
      setTicketsReales(ticketsReales.map((t) => t.canalId === canalId ? { ...t, estado: 'Abierto' } : t));
      if (ticketSeleccionado?.canalId === canalId) setTicketSeleccionado({ ...ticketSeleccionado, estado: 'Abierto' });
    }
  };

  const handleOcultarTicket = async (canalId, e) => {
    if (e) e.stopPropagation();
    if (!await preguntar(i18nPanel.t('dashboard.tickets_v.confirmHide'))) return;
    const res = await apiFetch(`/api/tickets/${canalId}/ocultar`, { method: 'PUT' });
    if (res.ok) { setTicketsReales(ticketsReales.filter((t) => t.canalId !== canalId)); if (ticketSeleccionado?.canalId === canalId) cerrarMensajes(); }
  };

  // 2.8.3: cerrar u ocultar varios tickets de una vez (una sola pregunta). Devuelve cuántos han fallado.
  const ticketsEnLote = async (canalIds, accion) => {
    const ids = [...new Set(canalIds)].filter(Boolean);
    if (!ids.length) return 0;
    if (!await preguntar(i18nPanel.t(accion === 'cerrar' ? 'dashboard.tickets_v.confirmarCerrarVarios' : 'dashboard.tickets_v.confirmarOcultarVarios', { count: ids.length }))) return null;
    const hechos = []; let fallos = 0;
    for (const id of ids) {
      try {
        const res = accion === 'cerrar'
          ? await apiFetch(`/api/tickets/${id}/cerrar`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ autor: 'Admin' }) })
          : await apiFetch(`/api/tickets/${id}/ocultar`, { method: 'PUT' });
        if (res.ok || (accion === 'cerrar' && res.status === 409)) hechos.push(id); else fallos += 1;
      } catch { fallos += 1; }
    }
    const listos = new Set(hechos);
    setTicketsReales((prev) => (accion === 'cerrar'
      ? prev.map((tk) => (listos.has(tk.canalId) ? { ...tk, estado: 'Cerrado' } : tk))
      : prev.filter((tk) => !listos.has(tk.canalId))));
    if (ticketSeleccionado && listos.has(ticketSeleccionado.canalId)) {
      if (accion === 'cerrar') setTicketSeleccionado({ ...ticketSeleccionado, estado: 'Cerrado' }); else cerrarMensajes();
    }
    return fallos;
  };

  const cargarConfiguracion = () => {
    return apiFetch(`/api/servidores${gp()}`).then(procesarRespuesta).then((datos) => {
      setErrorConexion('');
      if (datos && datos.length > 0) {
        setConfigServidor(datos[0]); setMotivos(datos[0].motivos || []);
        setUrgencias(datos[0].urgencias || [{ nombre: 'Urgent', color: '#e74c3c', nivel: 4 }, { nombre: 'High', color: '#e67e22', nivel: 3 }, { nombre: 'Normal', color: '#3498db', nivel: 2 }, { nombre: 'Low', color: '#95a5a6', nivel: 1 }]);
        setTituloMensaje(datos[0].mensajeSoporteTitulo || '🎫 Support is open'); setDescripcionMensaje(datos[0].mensajeSoporteDescripcion || 'Click the button below to open a support ticket.'); setFooterMensaje(datos[0].footerPersonalizado || 'Made with Sokyo');
        setColorEmbed(datos[0].colorEmbed || '#5865F2');
        setTextoBoton(datos[0].textoBoton || '📩 Open a ticket');
        setMensajeBienvenida(datos[0].mensajeBienvenida || 'A team member will review it shortly.');
        setPrefijo(datos[0].prefijo || '!');
        setIdioma(datos[0].idioma || 'en');
        setCategoriaArchivados(datos[0].categoriaArchivados || '🗄️ Archived Tickets');
      }
    }).catch(reportarError('cargando configuración'));
  };

  const agregarUrgencia = () => { if (nuevaUrgNombre.trim() !== '' && !urgencias.some((u) => u.nombre.toLowerCase() === nuevaUrgNombre.trim().toLowerCase())) { setUrgencias([...urgencias, { nombre: nuevaUrgNombre.trim(), color: nuevaUrgColor, nivel: Number(nuevaUrgNivel) }]); setNuevaUrgNombre(''); setNuevaUrgNivel(1); } };
  const eliminarUrgencia = (nombreUrg) => setUrgencias(urgencias.filter((u) => u.nombre !== nombreUrg));
  const agregarMotivo = () => { if (nuevoMotivo.trim() !== '' && !motivos.some((m) => (typeof m === 'string' ? m : m.nombre).toLowerCase() === nuevoMotivo.trim().toLowerCase())) { setMotivos([...motivos, { nombre: nuevoMotivo.trim(), urgencia: nuevaUrgencia }]); setNuevoMotivo(''); } };
  // Editar un motivo en su sitio (1.9.12): nombre y urgencia, sin borrarlo y volverlo a crear.
  const editarMotivo = (indice, nombre, urgencia) => {
    const limpio = String(nombre || '').trim();
    if (!limpio) return false;
    if (motivos.some((m, i) => i !== indice && (typeof m === 'string' ? m : m.nombre).toLowerCase() === limpio.toLowerCase())) return false;
    setMotivos(motivos.map((m, i) => (i === indice ? { nombre: limpio, urgencia: urgencia || (typeof m === 'string' ? 'Normal' : m.urgencia) } : m)));
    return true;
  };
  // 2.8.5: añadir varios motivos de una vez (plantillas) y guardarlos ya. Se parte de lo GUARDADO en el servidor (lo que
  // aún no se ha guardado aquí no se manda); en el formulario se añaden sin tocar lo demás. Devuelve cuántos, o false.
  const anadirMotivos = async (nuevos) => {
    if (!formularioDelServidor()) return false;
    const plano = (m) => (typeof m === 'string' ? { nombre: m, urgencia: 'Normal' } : m);
    const guardados = (configServidor?.motivos || []).map(plano);
    const hay = (lista, n) => lista.some((m) => plano(m).nombre.toLowerCase() === n.toLowerCase());
    const extra = nuevos.filter((m) => m.nombre && !hay(guardados, m.nombre) && !hay(motivos, m.nombre));
    if (!extra.length) return 0;
    const lista = [...guardados, ...extra];
    try {
      const r = await apiFetch(`/api/config/${gidActivo()}/motivos`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motivos: lista }) });
      if (!r.ok) return false;
      setMotivos((actuales) => [...actuales, ...extra]);
      setConfigServidor((c) => (c ? { ...c, motivos: lista } : c));
      return extra.length;
    } catch { return false; }
  };
  const eliminarMotivo = (motivoABorrar) => setMotivos(motivos.filter((m) => (typeof m === 'string' ? m : m.nombre) !== (typeof motivoABorrar === 'string' ? motivoABorrar : motivoABorrar.nombre)));

  // Devuelve true/false: el botón (BotonGuardar) dice si ha ido bien (antes, un alert en inglés).
  const guardarCambiosConfig = async () => {
    if (!formularioDelServidor()) return false;
    const motivosFormateados = motivos.map((m) => typeof m === 'string' ? { nombre: m, urgencia: 'Normal' } : m);
    try {
      const r1 = await apiFetch(`/api/config/${gidActivo()}/motivos`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motivos: motivosFormateados }) });
      const r2 = await apiFetch(`/api/config/${gidActivo()}/urgencias`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urgencias: urgencias }) });
      setMotivos(motivosFormateados);
      return r1.ok && r2.ok;
    } catch { return false; }
  };

  const guardarTextosConfig = async () => {
    if (!formularioDelServidor()) return false;
    const res = await apiFetch(`/api/config/${gidActivo()}/textos`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: tituloMensaje, descripcion: descripcionMensaje, footer: footerMensaje,
        colorEmbed, textoBoton, mensajeBienvenida, prefijo, categoriaArchivados, idioma,
      }),
    });
    // Sin alert (salía en inglés): lo dice el botón (BotonGuardar), con el motivo si la API lo da (CAL-0090).
    const data = await res.json().catch(() => null);
    if (res.ok) { if (data?.config) setConfigServidor(marcarEco(data.config)); return true; }
    return { ok: false, error: data?.error || '' };
  };
  // Cambia solo el idioma en el que escribe el bot en Discord (1.9.14, aviso «El bot
  // escribe en inglés…»). El bot pasa al idioma nuevo los textos de fábrica y reescribe
  // los paneles ya publicados; aquí se recarga la config para ver los textos nuevos.
  const cambiarIdiomaBot = async (nuevo) => {
    if (!gidActivo()) return false;
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/textos`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idioma: nuevo === 'es' ? 'es' : 'en' }),
      });
      if (!res.ok) return false;
      await cargarConfiguracion();
      return true;
    } catch { return false; }
  };
  // Lo de fábrica de un mensaje con botón (presentaciones, sugerencias), en el idioma del bot.
  const cargarPanelDefecto = async (tipo) => {
    if (!gidActivo()) return null;
    try { const res = await apiFetch(`/api/config/${gidActivo()}/paneles/${tipo}/defecto`); return res.ok ? await res.json() : null; } catch { return null; }
  };
  // Publicar (o actualizar) el panel de tickets en un canal (1.9.13), sin !sokyo. Guarda antes los textos.
  const publicarPanelTickets = async (canalId) => {
    if (!gidActivo()) return { ok: false };
    if (!(await guardarTextosConfig())) return { ok: false, codigo: 'guardar' };
    try {
      const res = await apiFetch(`/api/config/${gidActivo()}/tickets/panel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ canalId }) });
      const data = await res.json().catch(() => ({}));
      if (data.success) { cargarConfiguracion(); return { ok: true, actualizado: !!data.actualizado, url: data.url || null }; }
      return { ok: false, codigo: data.codigo || (res.status === 403 ? 'acceso' : 'error') };
    } catch { return { ok: false, codigo: 'red' }; }
  };

  const getTicketsOrdenados = () => [...ticketsReales].sort((a, b) => (urgencias.find((u) => u.nombre === b.prioridad)?.nivel || 0) - (urgencias.find((u) => u.nombre === a.prioridad)?.nivel || 0));
  const getColorUrgencia = (nombreUrgencia) => urgencias.find((u) => u.nombre === nombreUrgencia)?.color || '#34495e';

  const obtenerParticipantes = (ticket) => {
    if (ticket.participantes && ticket.participantes.length > 0) return ticket.participantes;
    // Sin foto, `Avatar` enseña las iniciales (sin mandar el nombre a una web de fuera). `rol` es
    // una clave: ChatView la traduce (antes salía «Creador» con el panel en inglés).
    const implicados = [{ id: '1', username: ticket.creadorNombre, avatar: ticket.creadorAvatar || null, rol: 'creador' }];
    if (ticket.asignadoNombre) {
      implicados.push({ id: '2', username: ticket.asignadoNombre, avatar: null, rol: 'staff' });
    }
    return implicados;
  };

  const obtenerLogsFiltrados = () => {
    if (activeTab === 'logs-todos') return logsRegistrados;
    if (activeTab === 'logs-tickets') return logsRegistrados.filter((log) => log.categoria === 'Tickets');
    if (activeTab === 'logs-borrados') return logsRegistrados.filter((log) => log.categoria === 'Mensajes Borrados');
    if (activeTab === 'logs-editados') return logsRegistrados.filter((log) => log.categoria === 'Mensajes Editados');
    if (activeTab === 'logs-entradas') return logsRegistrados.filter((log) => log.categoria === 'Entradas');
    if (activeTab === 'logs-salidas') return logsRegistrados.filter((log) => log.categoria === 'Salidas');
    if (activeTab === 'logs-seguridad') return logsRegistrados.filter((log) => log.categoria === 'Seguridad');
    if (activeTab === 'logs-moderacion') return logsRegistrados.filter((log) => log.categoria === 'Moderación');
    if (activeTab === 'logs-config') return logsRegistrados.filter((log) => log.categoria === 'Configuración' || log.categoria === 'General');
    return logsRegistrados;
  };

  // --- Efectos (declarados tras las funciones que utilizan) ---
  // Con «seguir al sistema», claro u oscuro según el equipo (y cambia solo al anochecer).
  useEffect(() => {
    const aplicar = () => document.documentElement.setAttribute('data-theme', temaEfectivo(theme));
    aplicar();
    return suscribirAspecto(aplicar);
  }, [theme]);

  // Carga la lista de servidores del bot una vez al montar.
  useEffect(() => {
    cargarServidores();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Si el tema guardado es premium y el plan es Free (ya sabido, no mientras
  // carga: si no, se perdía el tema cada vez que se abría el panel), vuelve a 'lima'.
  // Si aún no hay servidor elegido, selecciona el primero disponible.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (isPremiumTheme(theme) && !temasPremium) {
      setThemeState('lima');
      localStorage.setItem('sokyoTheme', 'lima');
    }
  }, [temasPremium, theme]);

  useEffect(() => {
    if (servidores.length === 0) return;
    // Un servidor guardado (o pedido por enlace) al que ya no tiene acceso: se vuelve a elegir.
    if (guildId && !servidores.some((s) => s.id === guildId)) { setGuildId(''); return; }
    if (guildId) return;
    // Un solo servidor: entrar directo. Varios: preguntar cuál gestionar.
    if (servidores.length === 1) setGuildId(servidores[0].id);
    else setMostrarSelectorServidor(true);
  }, [servidores, guildId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Al cambiar de servidor se descarta la configuración del anterior (cada pestaña
  // recarga la suya) y se recarga qué secciones puede ver el usuario. El plan y el
  // nombre del servidor también: si se entra directo a otra sección que no es
  // Inicio (enlace, recarga, app), sin esto se quedaba en «Plan Free».
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- descarte intencionado al cambiar de servidor
    setConfigServidor((c) => (c && guildId && c.guildId !== guildId ? null : c));
    // El plan es de cada servidor: «cargando» hasta saber el del nuevo.
    setEsPremium(null);
    if (guildId) { cargarMisPermisos(); if (activeTab !== 'inicio') cargarUso(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  // Recarga los datos de la pestaña activa (también al cambiar de servidor).
  useEffect(() => {
    if (activeTab === 'inicio') { cargarUso(); cargarTickets(); cargarLogs(); cargarUsuariosStats(); cargarConfiguracion(); cargarPing(); }
    else if (activeTab === 'tickets-gestion') { cargarTickets(); cargarConfiguracion(); }
    else if (activeTab === 'config-acceso') { cargarConfiguracion(); cargarRoles(); }
    else if (activeTab === 'config-expresiones') { cargarEmojisServidor(); cargarStickers(); }
    else if (activeTab === 'config-niveles') { cargarConfiguracion(); cargarCanales(); cargarRoles(); cargarRanking(); cargarCatalogoPresets(); }
    else if (activeTab === 'roles-gestion') { cargarRolesDetalle(); cargarPermisosCatalogo(); cargarFuncionesRol(); }
    else if (activeTab === 'config-canales') { cargarEstructuraCanales(); cargarPermisosCanalCatalogo(); cargarRoles(); }
    else if (activeTab === 'com-micuenta') { cargarConfiguracion(); cargarCanales(); cargarPresetsAnuncio(); }
    else if (activeTab === 'funciones') { cargarCanales(); }
    else if (activeTab === 'roles-autorol') { cargarConfiguracion(); cargarRolesDetalle(); }
    else if (activeTab === 'roles-paneles') { cargarRolesDetalle(); cargarPaneles(); cargarCanales(); cargarEmojisServidor(); }
    else if (activeTab === 'mod-centro') { cargarTiposSancion(); cargarStatsSancion(); cargarSanciones(); }
    else if (activeTab === 'mod-tipos') { cargarTiposSancion(); }
    else if (activeTab === 'mod-automod') { cargarConfiguracion(); cargarRoles(); cargarCanales(); }
    else if (activeTab === 'seg-verificacion') { cargarConfiguracion(); cargarRoles(); cargarCanales(); cargarCategorias(); cargarPresetsAnuncio(); }
    else if (activeTab === 'prod-bienvenidas') { cargarConfiguracion(); cargarCanales(); cargarRoles(); cargarPresetsAnuncio(); }
    else if (activeTab === 'seg-reportes' || activeTab === 'mod-reportes') { cargarConfiguracion(); cargarCanales(); cargarRoles(); cargarReportes(); }
    else if (activeTab === 'seg-backup') { cargarConfiguracion(); }
    else if (activeTab === 'cuenta-plan') { cargarConfiguracion(); cargarEstadoBilling(); }
    else if (activeTab === 'owner-subs') { if (getStaffSession()?.owner) cargarOwnerServidores(); } // solo el propietario (a los demás la ruta responde 403)
    else if (activeTab === 'datos-analitica') { cargarConfiguracion(); cargarAnalitica(); }
    else if (activeTab === 'datos-resumen') { cargarConfiguracion(); cargarCanales(); }
    else if (activeTab === 'com-sorteos') { cargarSorteos(); cargarCanales(); cargarRoles(); cargarConfiguracion(); }
    else if (activeTab === 'com-eventos') { cargarEventos(); cargarCanales(); cargarCanalesVoz(true); }
    else if (activeTab === 'com-encuestas') { cargarEncuestas(); cargarCanales(); }
    else if (activeTab === 'com-sugerencias') { cargarSugerencias(); cargarCanales(); cargarConfiguracion(); }
    else if (activeTab === 'com-presentaciones') { cargarPresentaciones(); cargarCanales(); cargarRoles(); cargarConfiguracion(); }
    else if (activeTab === 'com-dinamicas') { cargarConfiguracion(); cargarCanales(); cargarRoles(); cargarTrivia(); }
    else if (activeTab === 'musica') { cargarConfiguracion(); cargarCanales(); cargarRoles(); }
    else if (activeTab === 'crec-contadores') { cargarConfiguracion(); cargarCategorias(); }
    else if (activeTab.startsWith('crec-')) { cargarConfiguracion(); cargarCanales(); cargarRoles(); }
    // 1.9.0: las secciones nuevas eligen canales, roles o categorías del servidor.
    // PRB-0048: temporadas, bromas, casino, mascota y mascotas de los miembros también (si se entraba directo, sin canales ni roles).
    else if (['com-cumpleanos', 'com-solicitudes', 'com-salon', 'com-clanes', 'com-confesiones', 'com-tienda', 'roles-colores', 'com-temporadas', 'com-bromas', 'com-casino', 'com-mascota', 'com-compis'].includes(activeTab)) { cargarConfiguracion(); cargarCanales(); cargarRoles(); }
    else if (activeTab === 'com-grupos') { cargarConfiguracion(); cargarCanales(); cargarCategorias(); }
    else if (activeTab === 'prod-ausente' || activeTab === 'prod-fijos') { cargarConfiguracion(); cargarCanales(); }
    else if (activeTab === 'voz-hablada') { cargarConfiguracion(); cargarCanalesVoz(); cargarRoles(); }
    else if (activeTab === 'voz-temporal') { cargarConfiguracion(); cargarCanales(); cargarCanalesVoz(); cargarCategorias(); cargarVozActivos(); }
    else if (activeTab === 'prod-autorespuestas') { cargarConfiguracion(); }
    else if (activeTab === 'prod-embeds') { cargarConfiguracion(); cargarCanales(); cargarPresetsAnuncio(); cargarBroadcast(); }
    else if (activeTab === 'prod-anuncios') { cargarConfiguracion(); cargarCanales(); cargarAnuncios(); cargarPresetsAnuncio(); }
    else if (activeTab === 'mod-registro') { cargarSanciones(); cargarTiposSancion(); cargarConfiguracion(); cargarCanales(); }
    else if (activeTab === 'tickets-config') { cargarConfiguracion(); cargarRoles(); cargarCategorias(); cargarCanales(); }
    else if (activeTab === 'config-textos') cargarConfiguracion();
    else if (activeTab === 'tickets-usuarios') cargarUsuariosStats();
    else if (activeTab === 'logs-todos') { cargarLogs(); cargarConfiguracion(); cargarCanales(); }
    else if (activeTab.startsWith('logs-')) cargarLogs();
    else if (activeTab === 'config-cambios') { cargarCanales(); cargarRoles(); }
    else if (activeTab === 'mod-miembros') cargarRoles(); // filtro por rol y «Dar rol» en grupo
    // `idiomaPanel`: al cambiar de idioma se vuelve a pedir lo de la sección abierta, porque la
    // API genera algunos textos en el idioma del panel (recomendaciones, informes…).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, guildId, recarga, idiomaPanel]);

  // Vuelve a traer la configuración y monta de nuevo la sección abierta (con
  // { soloDatos: true }, solo los datos: la vista que lo pide se queda como está).
  const recargarSeccion = async ({ soloDatos = false } = {}) => {
    await cargarConfiguracion(); // ya lleva su .catch
    if (!soloDatos) setRecarga((n) => n + 1);
  };

  // Notificaciones generales (campanita del header): mantiene tickets,
  // reportes y sugerencias frescos aunque no estés en su pestaña, para que
  // la campanita avise desde cualquier sitio del panel, no solo en tickets.
  useEffect(() => {
    if (!guildId) return;
    const cargarPendientes = () => apiFetch(`/api/pendientes/${guildId}`).then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && Array.isArray(d.items)) setPendientes({ g: guildId, items: d.items }); }).catch(() => {});
    const cargarNotificaciones = () => { cargarTickets(); cargarReportes(); cargarSugerencias(); cargarPendientes(); };
    cargarNotificaciones();
    const intervalo = setInterval(cargarNotificaciones, 30000);
    return () => clearInterval(intervalo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  useEffect(() => {
    ticketAbierto.current = ticketSeleccionado ? ticketSeleccionado.canalId : null;
    let intervalo;
    if (ticketSeleccionado && activeTab === 'tickets-gestion') {
      intervalo = setInterval(() => {
        const pedido = Date.now();
        apiFetch(`/api/mensajes/${ticketSeleccionado.canalId}`)
          .then((res) => res.json())
          // Un refresco que salió antes de que llegara una respuesta no la borra.
          .then((datos) => { if (pedido >= ultimoEnvio.current) setMensajes(datos); })
          .catch((err) => console.error(err));
      }, 3000);
    }
    return () => clearInterval(intervalo);
  }, [ticketSeleccionado, activeTab]);

  // Estado on/off de los módulos activables, para el indicador del menú lateral.
  // Solo incluye las pestañas que tienen interruptor; el Sidebar pinta un punto
  // verde (activo) o gris (configurable pero apagado). Vacío hasta cargar config.
  const estadoModulos = (() => {
    const c = configServidor;
    if (!c) return {};
    const b = (v) => !!v;
    return {
      'seg-verificacion': b((c.verificacion && c.verificacion.activo) || (c.embudoAB && c.embudoAB.activo)),
      'prod-bienvenidas': b((c.bienvenida && c.bienvenida.activo) || (c.despedida && c.despedida.activo) || (c.bienvenidasExtra || []).some((m) => m && m.activo)),
      'config-niveles': b(c.nivelesActivo),
      'mod-automod': b(c.automod && c.automod.activo),
      'mod-reportes': b(c.reportes && c.reportes.activo),
      'seg-reportes': b(c.reportes && c.reportes.activo),
      'voz-temporal': b(c.vozTemporal && c.vozTemporal.activo),
      'voz-hablada': b(c.vozHablada && c.vozHablada.activo),
      'datos-resumen': b(c.resumenDiario && c.resumenDiario.activo),
      'com-sugerencias': b(c.canalSugerencias),
      'crec-invitaciones': b(c.crecimiento && c.crecimiento.invitaciones && c.crecimiento.invitaciones.activo),
      'crec-bump': b(c.crecimiento && c.crecimiento.bump && c.crecimiento.bump.activo),
      'crec-pagina': b(c.crecimiento && c.crecimiento.pagina && c.crecimiento.pagina.activo),
      'crec-directos': b(c.crecimiento && c.crecimiento.directos && c.crecimiento.directos.activo),
      'com-micuenta': b(c.panelCuenta && c.panelCuenta.mensajeId),
      'com-cumpleanos': b(c.cumpleanos && c.cumpleanos.activo),
      'com-solicitudes': b(c.solicitudes && c.solicitudes.activo),
      'com-salon': b(c.salonFama && c.salonFama.activo),
      'com-grupos': b(!c.grupos || c.grupos.activo !== false),
      'com-clanes': b(c.clanes && c.clanes.activo),
      'com-confesiones': b(c.confesiones && c.confesiones.activo),
      'prod-ausente': b(!c.ausente || c.ausente.activo !== false),
      'crec-contadores': b(c.contadoresCanal && c.contadoresCanal.length),
      // 1.17.0: para la lista del Inicio y sus botones «Activar».
      'com-temporadas': b(c.temporadas && c.temporadas.activo),
      'crec-votos': b(c.crecimiento && c.crecimiento.votos && c.crecimiento.votos.activo),
      'com-mascota': b(c.mascota && c.mascota.activo),
      'com-casino': b(c.casino && c.casino.activo),
      'com-tienda': b(c.tienda && c.tienda.activo),
      'roles-colores': b(c.coloresNombre && c.coloresNombre.activo),
      'com-compis': b(c.casino && c.casino.activo && c.casino.cofres !== false),
      'com-bromas': b(c.bromas && c.bromas.activo),
      'crec-liga': b(c.liga && c.liga.activo),
      'logs-todos': b(c.canalLogsId),
      'tickets-config': b(c.categoriaTicketsId),
    };
  })();

  return {
    estadoModulos, recarga, recargarSeccion,
    // listas de Discord (también para «Crear canal/rol nuevo» desde un desplegable)
    cargarCanales, cargarRoles, cargarCategorias,
    // estado tema / navegación
    theme, setTheme, temasPremium, activeTab, setActiveTab,
    // multi-servidor
    guildId, setGuildId, servidores, mostrarSelectorServidor, setMostrarSelectorServidor,
    // buscador
    query, setQuery,
    // uso de memoria / servidor
    usoStats, servidorInfo,
    // comportamiento (Fase 1)
    roles, guardarComportamiento,
    // reglas (Fase 3)
    categorias, guardarReglas,
    // gestión de roles (panel mejorado)
    rolesDetalle, permisosCatalogo, funcionesRol, crearRol, editarRol, eliminarRol,
    listarMiembrosRol, buscarMiembros, asignarRolMiembro, quitarRolMiembro,
    // gestión de categorías y canales (texto/voz/anuncios/foro/escenario, con permisos)
    estructuraCanales, permisosCanalCatalogo,
    crearCategoriaCanal, editarCategoriaCanal, eliminarCategoriaCanal,
    crearCanalServidor, editarCanalServidor, copiarPermisosCanales, eliminarCanalServidor, reordenarCanales, publicarPanelCuenta, cargarPresentacionSokyo, publicarPresentacionSokyo,
    // sistema de roles: autorol + paneles
    guardarAutoRoles,
    paneles, canales, emojisServidor, crearPanel, editarPanel, publicarPanel, eliminarPanel, subirImagenPanel,
    // moderación (Centro de Mando)
    tiposSancion, tiposSancionCargados, sanciones, statsSancion, objetivoMod, setObjetivoMod,
    cargarTiposSancion, cargarSanciones, cargarStatsSancion,
    crearTipoSancion, editarTipoSancion, eliminarTipoSancion,
    cargarMiembro, cargarActividad, cargarMensajesUsuario, aplicarSancion, aplicarSancionMasiva, revocarSancion, subirPrueba, guardarModLog,
    // automoderador
    guardarAutomod,
    // seguridad
    guardarVerificacion, publicarVerificacion,
    guardarEmbudo, publicarEmbudo,
    guardarBienvenidas, probarBienvenida,
    reportes, guardarReportes, cargarReportes, actualizarReporte, abrirTicketReporte,
    exportarConfig, importarConfig, verImportacion,
    // pagos / suscripción (Stripe)
    billing, cargarEstadoBilling, irACheckout, abrirPortalPago,
    // IA en tickets + transcript + analítica (Pro)
    iaTicket, informeIA, descargarTranscript, analitica, cargarAnalitica,
    guardarResumen, probarResumen,
    // crecimiento
    cargarCrecimiento, guardarCrecimiento, anadirFuenteDirecto, eliminarFuenteDirecto, probarFuenteDirecto, probarAvisoCrecimiento,
    cargarModulo, guardarModulo, accionModulo,
    // comunidad: sorteos, eventos, encuestas, sugerencias, presentaciones
    sorteos, crearSorteo, terminarSorteo, rerollSorteo, eliminarSorteo, cargarSorteos, cargarParticipantesSorteo,
    eventos, crearEvento, eliminarEvento, cargarEventos,
    encuestas, crearEncuesta, eliminarEncuesta, cargarEncuestas,
    sugerencias, actualizarSugerencia, eliminarSugerencia, guardarConfigSugerencias, cargarSugerencias, pendientes: pendientesDe.g === guildId ? pendientesDe.items : SIN_PENDIENTES,
    presentaciones, eliminarPresentacion, guardarConfigPresentaciones, revisarPresentacion,
    // comunidad: dinámicas (config + banco de trivia)
    guardarDinamicas, trivia, cargarTrivia, crearTrivia, eliminarTrivia,
    // productividad: auto-respuestas, embeds, anuncios programados
    guardarAutoRespuestas, enviarEmbed,
    anuncios, cargarAnuncios, crearAnuncio, eliminarAnuncio,
    presetsAnuncio, cargarPresetsAnuncio, guardarPresetAnuncio, actualizarPresetAnuncio, eliminarPresetAnuncio,
    esBroadcaster, servidoresBot, difundir,
    subirImagen: subirImagenPanel, // subida genérica de imágenes a /uploads
    // acceso y permisos
    guardarAcceso, misPermisos: verComo ? verComo.areas : misPermisos, misPermisosReales: misPermisos, esAdmin, verComo, setVerComo, ordenarTickets, editarCreado, publicarPanelTickets, cargarMensajeCuentaDefecto, guardarMensajeCuenta,
    guardarPreguntasEntrada, estadoCierre, cambiarCierre, cargarVerificaciones, revisarVerificacion, guardarOpcionesEntrada, cargarRegistroVerificacion, verificarAMano,
    // emojis y stickers
    stickers, crearEmoji, eliminarEmoji, renombrarEmoji, cargarLimiteEmojis, crearSticker, eliminarSticker,
    // niveles
    ranking, guardarNiveles,
    guardarMusica,
    ownerCambiarPlan, ownerServidores, cargarOwnerServidores, ownerSetPlan,
    // voz temporal (canales Join-to-Create)
    canalesVoz, vozActivos, cargarCanalesVoz, cargarVozActivos, guardarVozTemporal, publicarPanelVoz, cerrarSalaVoz,
    catalogoPresets, guardarCatalogoPresets,
    // productividad: macros + etiquetas
    guardarMacros, guardarEtiquetas,
    // tickets
    ticketsReales, ticketSeleccionado, setTicketSeleccionado, cargarTickets,
    // chat / notas
    mensajes, nuevoMensaje, setNuevoMensaje, nuevaNota, setNuevaNota,
    // config textos
    configServidor, tituloMensaje, setTituloMensaje, descripcionMensaje, setDescripcionMensaje, footerMensaje, setFooterMensaje,
    // personalización (Fase 2)
    colorEmbed, setColorEmbed, textoBoton, setTextoBoton, mensajeBienvenida, setMensajeBienvenida, prefijo, setPrefijo, idioma, setIdioma, categoriaArchivados, setCategoriaArchivados,
    // incidencias
    motivos, setMotivos, setUrgencias, nuevoMotivo, setNuevoMotivo, nuevaUrgencia, setNuevaUrgencia, editarMotivo,
    urgencias, nuevaUrgNombre, setNuevaUrgNombre, nuevaUrgColor, setNuevaUrgColor, nuevaUrgNivel, setNuevaUrgNivel,
    // usuarios
    usuariosStats,
    // logs
    logsRegistrados, limiteLogs, esPremium,
    // errores
    errorConexion, sesionCaducada, ping,
    // acciones
    verMensajes, cerrarMensajes, enviarMensaje, errorEnvio, agregarNotaInterna,
    handleCerrarTicket, handleReabrirTicket, handleOcultarTicket, ticketsEnLote,
    agregarUrgencia, eliminarUrgencia, agregarMotivo, eliminarMotivo, anadirMotivos,
    guardarCambiosConfig, guardarTextosConfig, cambiarIdiomaBot, cargarPanelDefecto,
    // helpers
    getTicketsOrdenados, getColorUrgencia, obtenerParticipantes, obtenerLogsFiltrados, cargarEmojisServidor, cargarRolesDetalle,
  };
}

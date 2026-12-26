// 2.9.5: una sola frase para «no puedes usar esto» (antes había cuatro o cinco maneras de decirlo).
//   faltaPermiso(cfg o idioma, 'ManageGuild')                    → «❌ Necesitas el permiso **Gestionar servidor**.»
//   faltaPermiso(cfg, 'BanMembers', { rolModeracion: true })     → «… o un rol de moderación del bot.» (miembroPuedeModerar)
// Comando nuevo que mire permisos del autor → usa esto.
const { t } = require('./i18n.js');

const NOMBRES = {
    Administrator: ['Administrador', 'Administrator'],
    ManageGuild: ['Gestionar servidor', 'Manage Server'],
    ManageRoles: ['Gestionar roles', 'Manage Roles'],
    ManageMessages: ['Gestionar mensajes', 'Manage Messages'],
    ManageGuildExpressions: ['Gestionar expresiones', 'Manage Expressions'],
    BanMembers: ['Banear miembros', 'Ban Members'],
    KickMembers: ['Expulsar miembros', 'Kick Members'],
    ModerateMembers: ['Aislar temporalmente a miembros', 'Timeout Members'],
};

function faltaPermiso(quien, permiso, { rolModeracion = false } = {}) {
    const [es, en] = NOMBRES[permiso] || [permiso, permiso];
    return rolModeracion
        ? t(quien, `❌ Necesitas el permiso **${es}** o un rol de moderación del bot.`, `❌ You need the **${en}** permission or one of the bot’s moderation roles.`)
        : t(quien, `❌ Necesitas el permiso **${es}**.`, `❌ You need the **${en}** permission.`);
}

module.exports = { faltaPermiso, NOMBRES };

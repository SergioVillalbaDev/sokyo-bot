// «!voice» / «/voz» (2.9.22): el bot que lee en voz alta el chat de la llamada (utils/vozHablada.js).
//   entrar · salir · saltar (la frase que se está leyendo) · estado
const { t } = require('../utils/i18n.js');
const V = require('../utils/vozHablada.js');

const SUB = {
    join: 'entrar', entrar: 'entrar', unir: 'entrar',
    leave: 'salir', salir: 'salir', fuera: 'salir',
    skip: 'saltar', saltar: 'saltar',
    status: 'estado', estado: 'estado',
};

function textoError(cfg, motivo) {
    const panel = t(cfg, 'panel → Música y voz → «Bot que habla»', 'panel → Music and voice → “Talking bot”');
    return {
        apagado: t(cfg, `🔇 El bot que habla está apagado en este servidor. Se enciende en el ${panel}.`, `🔇 The talking bot is off on this server. Turn it on in the ${panel}.`),
        sinVoz: t(cfg, '🔊 Entra primero en un canal de voz.', '🔊 Join a voice channel first.'),
        canal: t(cfg, `🔇 En este canal de voz no se lee. Se elige dónde en el ${panel}.`, `🔇 This voice channel isn’t read aloud. Choose where in the ${panel}.`),
        rol: t(cfg, '🔒 Aquí solo pueden usar el bot que habla quienes tengan el rol elegido.', '🔒 Only people with the chosen role can use the talking bot here.'),
        musica: t(cfg, '🎵 Estoy poniendo música en esta llamada y no hay ninguna voz ayudante libre. No corto la música.', '🎵 I’m playing music in this call and there’s no free helper voice. I won’t stop the music.'),
        ocupadas: t(cfg, '🔇 Todas las voces están ocupadas en otras llamadas. Un propietario del bot puede añadir más voces ayudantes.', '🔇 All voices are busy in other calls. A bot owner can add more helper voices.'),
        error: t(cfg, '🔌 No he podido entrar en la llamada. Prueba otra vez en un momento.', '🔌 I couldn’t join the call. Try again in a moment.'),
    }[motivo] || t(cfg, '🔇 Ahora no puedo leer en esa llamada.', '🔇 I can’t read in that call right now.');
}

module.exports = {
    name: 'voice',
    aliases: ['voz', 'tts'],
    description: 'Talking bot: reads the voice channel chat aloud',

    async execute(message, args, client, cfg) {
        const sub = SUB[String(args[0] || '').toLowerCase()] || 'estado';
        const miembro = message.member;
        const responder = (content) => message.reply({ content, allowedMentions: { parse: [] } }).catch(() => {});
        if (!message.guild || !miembro) return responder(t(cfg, 'Esto solo funciona en un servidor.', 'This only works in a server.'));

        if (sub === 'entrar') {
            const r = await V.entrar(miembro, cfg);
            if (r.error) return responder(textoError(cfg, r.error));
            const quien = r.sesion.principal ? client.user?.username : (V.voces().find((v) => v.id === r.sesion.vozId)?.cliente?.user?.username || 'Sokyo');
            return responder(t(cfg,
                `🗣️ **${quien}** está en <#${r.canal.id}>. Escribe en el chat de la llamada y lo leo en voz alta.`,
                `🗣️ **${quien}** is in <#${r.canal.id}>. Write in the call’s chat and I’ll read it aloud.`));
        }
        if (sub === 'salir' || sub === 'saltar') {
            const r = sub === 'salir' ? await V.salir(miembro, cfg) : V.saltar(miembro, cfg);
            if (r.ok) {
                return responder(sub === 'salir'
                    ? t(cfg, '👋 Salgo de la llamada. Vuelvo en cuanto alguien escriba en su chat.', '👋 Leaving the call. I’ll be back as soon as someone writes in its chat.')
                    : t(cfg, '⏭️ Salto lo que estaba leyendo.', '⏭️ Skipped what I was reading.'));
            }
            if (r.error === 'noEsta') return responder(t(cfg, 'No estoy leyendo en tu llamada.', 'I’m not reading in your call.'));
            if (r.error === 'callado') return responder(t(cfg, 'Ahora no estoy leyendo nada en tu llamada.', 'I’m not reading anything in your call right now.'));
            return responder(textoError(cfg, r.error));
        }

        // estado
        const vc = V.normalizarConfig(cfg?.vozHablada);
        const enCurso = V.estadoServidor(message.guild.id);
        const nombreVoz = (id) => (id === client.user?.id ? client.user.username : V.voces().find((v) => v.id === id)?.cliente?.user?.username || '?');
        const libres = V.voces().filter((v) => v.cliente?.guilds?.cache?.has(message.guild.id)).length;
        const lineas = [
            vc.activo ? t(cfg, '🗣️ **Bot que habla**: encendido.', '🗣️ **Talking bot**: on.') : textoError(cfg, 'apagado'),
            t(cfg, `Voces en este servidor: **${libres}** (Sokyo y sus ayudantes).`, `Voices on this server: **${libres}** (Sokyo and its helpers).`),
            ...(enCurso.length
                ? enCurso.map((s) => t(cfg, `· <#${s.canalId}>: **${nombreVoz(s.vozId)}** · ${s.enCola} por leer`, `· <#${s.canalId}>: **${nombreVoz(s.vozId)}** · ${s.enCola} to read`))
                : [t(cfg, 'Ahora no estoy leyendo en ninguna llamada.', 'I’m not reading in any call right now.')]),
        ];
        if (vc.activo) lineas.push(t(cfg, '-# Escribe en el chat de tu llamada y entro solo. `/voz salir` para que me vaya.', '-# Write in your call’s chat and I join by myself. `/voice leave` to make me go.'));
        return responder(lineas.join('\n'));
    },
};

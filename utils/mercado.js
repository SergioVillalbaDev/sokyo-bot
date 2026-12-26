// Mercado de cartas entre miembros (1.32.0). /jugar mercado vender · ver · mias. Lo que se vende es UNA copia
// (si tenías varias estrellas, bajas una). La casa se queda una COMISION (sale oro de la economía).
// Botones: mkt_comprar:<id> (desde el menú mkt_ver), mkt_quitar:<id>. Ofertas en models/OfertaMercado.js.
// 2.8.7: vender con botones (mkt_vender[:<carta>] → desplegable mkt_elegir → ventana mkt_precio:<carta> con el precio
// sugerido ya puesto), buscar (mkt_buscar → mkt_buscarm) y mkt_mias.
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const ColeccionMascotas = require('../models/ColeccionMascotas.js');
const OfertaMercado = require('../models/OfertaMercado.js');
const K = require('./cofresNucleo.js');
const S = require('./cartasNucleo.js');
const C = require('./combateNucleo.js');
const { t } = require('./i18n.js');

const COMISION = 0.07;
const MAX_OFERTAS = 10;
const CADUCA_DIAS = 7;
const PRECIO_MIN = 10;
// 2.6.5 (CAL-0039): el mercado no sirve para pasar oro entre cuentas (una común a 1.000.000 que compra tu otra cuenta).
// Precio máximo según la rareza (×2 si es holográfica) y, entre las mismas dos personas, pocas ventas al día.
const PRECIO_MAX_RAREZA = { comun: 300, rara: 1000, epica: 3000, legendaria: 10000, mitica: 30000, divina: 100000 };
const VENTAS_PAREJA_DIA = 3;
const precioMax = (carta, holo = false) => (PRECIO_MAX_RAREZA[K.def(carta)?.rareza] || PRECIO_MAX_RAREZA.comun) * (holo ? 2 : 1);
// 2.6.6 (CAL-0139): y un precio mínimo (la cuarta parte del máximo): una carta cara ya no «vuelve» por 🪙 10. Además,
// quien te ha comprado algo hace menos de DIAS_VUELTA días no te puede vender a ti (la carta no va y viene entre dos cuentas).
const precioMin = (carta, holo = false) => Math.max(PRECIO_MIN, Math.floor(precioMax(carta, holo) / 4));
const DIAS_VUELTA = 7;
const esVuelta = (guildId, comprador, vendedor, ahora = Date.now()) => OfertaMercado.exists({
    guildId, estado: 'vendida', vendedor: comprador, comprador: vendedor, cerrada: { $gte: new Date(ahora - DIAS_VUELTA * 86400000) },
});
const diaDe = (ahora = Date.now()) => new Date(ahora).toISOString().slice(0, 10);
// Reserva una compra a ese vendedor hoy (de una vez: dos compras a la vez no pasan del tope). false si ya no quedan.
async function reservarPareja(guildId, comprador, vendedor, ahora = Date.now()) {
    const dia = diaDe(ahora);
    await ColeccionMascotas.updateOne({ guildId, userId: comprador }, { $setOnInsert: { guildId, userId: comprador } }, { upsert: true }).catch(() => {});
    await ColeccionMascotas.updateOne({ guildId, userId: comprador, 'mercadoHoy.dia': { $ne: dia } }, { $set: { mercadoHoy: { dia, por: {} } } });
    const campo = `mercadoHoy.por.${vendedor}`;
    const r = await ColeccionMascotas.updateOne({ guildId, userId: comprador, 'mercadoHoy.dia': dia, [campo]: { $not: { $gte: VENTAS_PAREJA_DIA } } }, { $inc: { [campo]: 1 } });
    return r.modifiedCount > 0;
}
const soltarPareja = (guildId, comprador, vendedor, ahora = Date.now()) =>
    ColeccionMascotas.updateOne({ guildId, userId: comprador, 'mercadoHoy.dia': diaDe(ahora), [`mercadoHoy.por.${vendedor}`]: { $gte: 1 } }, { $inc: { [`mercadoHoy.por.${vendedor}`]: -1 } }).catch(() => {});
const fmt = (n, idioma) => Math.round(n || 0).toLocaleString(t(idioma, 'es-ES', 'en-US'));
const rz = (id) => K.RAREZAS[K.def(id).rareza];
const nombreCarta = (id, idioma) => { const d = K.def(id); return t(idioma, d.es, d.en || d.es); };

// Precio sugerido: la mediana de las últimas ventas de esa carta en el servidor (dentro de su margen) o, si no hay,
// la mitad del máximo de su rareza. Redondeado a 10.
async function precioSugerido(guildId, carta, holo = false) {
    const min = precioMin(carta, holo); const max = precioMax(carta, holo);
    const ventas = await OfertaMercado.find({ guildId, carta, holo: !!holo, estado: 'vendida' }).sort({ cerrada: -1 }).limit(9).select('precio').lean().catch(() => []);
    let base = Math.floor(max / 2);
    if (ventas.length) { const ps = ventas.map((v) => v.precio).sort((a, b) => a - b); base = ps[Math.floor(ps.length / 2)]; }
    return Math.min(max, Math.max(min, Math.round(base / 10) * 10));
}
const textoMargen = (idioma, min, max, sug) => t(idioma, `entre 🪙 ${fmt(min, idioma)} y 🪙 ${fmt(max, idioma)}; sugerido 🪙 ${fmt(sug, idioma)}`, `between 🪙 ${fmt(min, idioma)} and 🪙 ${fmt(max, idioma)}; suggested 🪙 ${fmt(sug, idioma)}`);
const botonVender = (idioma, carta = '') => new ButtonBuilder().setCustomId(`mkt_vender${carta ? `:${carta}` : ''}`).setEmoji('🏷️').setStyle(ButtonStyle.Secondary).setLabel(t(idioma, carta ? 'Vender en el mercado' : 'Vender una carta', carta ? 'Sell on the market' : 'Sell a card'));
// Desplegable con tus cartas para elegir cuál vender (las más raras primero).
async function elegirParaVender(guildId, userId, idioma, aviso = '') {
    const col = await ColeccionMascotas.findOne({ guildId, userId }).select('cartas holos').lean();
    const cartas = col?.cartas || [];
    if (!cartas.length) return { content: t(idioma, '🃏 Aún no tienes cartas que vender. Tienes una gratis cada día:', '🃏 You don’t have any cards to sell yet. You get a free one every day:'), components: [require('./cartas.js').botonesCartas(idioma, { sobre: true, guia: false })], flags: 64 };
    const mejores = [...cartas].sort((a, b) => rz(b.id).orden - rz(a.id).orden || (b.estrellas || 1) - (a.estrellas || 1)).slice(0, 25);
    return {
        content: `${aviso ? `${aviso}
` : ''}${t(idioma, `¿Qué carta quieres vender?${cartas.length > 25 ? ' Salen las 25 más raras; para otra, escribe su nombre en `/jugar mercado vender`.' : ''}`, `Which card do you want to sell?${cartas.length > 25 ? ' The 25 rarest are shown; for another one, type its name in `/games market sell`.' : ''}`)}`,
        components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('mkt_elegir').setPlaceholder(t(idioma, 'Elige la carta…', 'Pick the card…'))
            .addOptions(mejores.map((c) => {
                const holo = (c.estrellas || 1) <= 1 && (col.holos || []).includes(c.id);
                return { value: c.id, emoji: rz(c.id).emoji, label: `${nombreCarta(c.id, idioma)} ${'★'.repeat(c.estrellas || 1)}`.slice(0, 100), description: `${K.def(c.id).serie} · 🪙 ${fmt(precioMin(c.id, holo), idioma)}-${fmt(precioMax(c.id, holo), idioma)}`.slice(0, 100) };
            })))],
        flags: 64,
    };
}
async function ventanaPrecio(guildId, userId, carta, idioma) {
    const col = await ColeccionMascotas.findOne({ guildId, userId }).select('cartas holos').lean();
    const c = (col?.cartas || []).find((x) => x.id === carta);
    if (!c) return null;
    const holo = (c.estrellas || 1) <= 1 && (col.holos || []).includes(carta);
    const min = precioMin(carta, holo); const max = precioMax(carta, holo);
    // La ventana tiene que salir en menos de 3 s: si las ventas tardan, se sugiere la mitad del máximo.
    const sug = await Promise.race([precioSugerido(guildId, carta, holo), new Promise((r) => setTimeout(() => r(Math.min(max, Math.max(min, Math.round(max / 20) * 10))), 700))]);
    return new ModalBuilder().setCustomId(`mkt_precio:${carta}`).setTitle(t(idioma, `Vender ${nombreCarta(carta, idioma)}`, `Sell ${nombreCarta(carta, idioma)}`).slice(0, 45))
        .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('precio').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(7)
            .setLabel(t(idioma, `Precio (🪙 ${fmt(min, idioma)} a ${fmt(max, idioma)})`, `Price (🪙 ${fmt(min, idioma)} to ${fmt(max, idioma)})`).slice(0, 45)).setValue(String(sug))));
}

// Pone una copia de una carta a la venta.
async function vender(guildId, userId, carta, precio, idioma) {
    precio = Math.floor(Number(precio) || 0);
    if (precio < PRECIO_MIN) return { error: t(idioma, `El precio mínimo es 🪙 ${fmt(PRECIO_MIN, idioma)}.`, `The minimum price is 🪙 ${fmt(PRECIO_MIN, idioma)}.`), carta };
    const activas = await OfertaMercado.countDocuments({ guildId, vendedor: userId, estado: 'activa' });
    if (activas >= MAX_OFERTAS) return { error: t(idioma, `Como mucho ${MAX_OFERTAS} cartas a la venta a la vez.`, `At most ${MAX_OFERTAS} cards on sale at once.`) };
    const col = await ColeccionMascotas.findOne({ guildId, userId }).lean();
    const c = (col?.cartas || []).find((x) => x.id === carta);
    if (!c) return { error: t(idioma, 'No tienes esa carta.', 'You don’t have that card.'), elegir: true };
    const holoAntes = (c.estrellas || 1) <= 1 && (col.holos || []).includes(carta);
    const max = precioMax(carta, holoAntes);
    const min = precioMin(carta, holoAntes);
    if (precio < min || precio > max) {
        const sug = await precioSugerido(guildId, carta, holoAntes);
        return { carta, error: t(idioma, `Una carta ${rz(carta).es.toLowerCase()}${holoAntes ? ' holográfica' : ''} se vende ${textoMargen(idioma, min, max, sug)}.`, `A ${rz(carta).en.toLowerCase()}${holoAntes ? ' holo' : ''} card sells ${textoMargen(idioma, min, max, sug)}.`) };
    }
    // La copia sale del álbum (como al desencantar, pero sin polvo). Solo si el álbum no ha cambiado a la vez.
    const r = S.desencantar(col.cartas, carta);
    const holo = r.ultima && (col.holos || []).includes(carta);
    const ok = await ColeccionMascotas.updateOne({ _id: col._id, cartas: col.cartas }, { $set: { cartas: r.cartas, ...(r.ultima ? { mazo: (col.mazo || []).filter((x) => x !== carta), holos: (col.holos || []).filter((x) => x !== carta) } : {}) } });
    if (!ok.modifiedCount) return { error: t(idioma, 'Prueba otra vez.', 'Try again.') };
    const o = await OfertaMercado.create({ guildId, vendedor: userId, carta, holo, precio });
    const d = K.def(carta);
    return { ok: true, oferta: o, texto: t(idioma, `🏷️ Has puesto a la venta **${holo ? '🌈 ' : ''}${d.es}** (${rz(carta).emoji} ${rz(carta).es}) por **🪙 ${fmt(precio, idioma)}**. Cobrarás 🪙 ${fmt(Math.floor(precio * (1 - COMISION)), idioma)} (comisión del ${Math.round(COMISION * 100)} %). Caduca en ${CADUCA_DIAS} días.`, `🏷️ You put **${holo ? '🌈 ' : ''}${d.en}** (${rz(carta).emoji} ${rz(carta).en}) up for **🪙 ${fmt(precio, idioma)}**. You’ll get 🪙 ${fmt(Math.floor(precio * (1 - COMISION)), idioma)} (${Math.round(COMISION * 100)}% fee). Expires in ${CADUCA_DIAS} days.`) };
}
// Devuelve una copia al álbum de alguien (al quitarla, caducar o venderla al comprador).
async function darCarta(guildId, userId, carta, holo = false) {
    for (let i = 0; i < 5; i++) {
        const col = await ColeccionMascotas.findOneAndUpdate({ guildId, userId }, { $setOnInsert: { guildId, userId } }, { upsert: true, returnDocument: 'after' }).lean();
        const ya = (col.cartas || []).find((c) => c.id === carta);
        let cartas; let polvo = 0;
        if (!ya) cartas = [...(col.cartas || []), { id: carta, estrellas: 1, primera: new Date() }];
        else if ((ya.estrellas || 1) >= S.MAX_ESTRELLAS) { cartas = col.cartas; polvo = S.POLVO[K.def(carta).rareza] || 0; }
        else cartas = col.cartas.map((c) => (c.id === carta ? { ...c, estrellas: (c.estrellas || 1) + 1 } : c));
        const nuevas = S.nuevasSeries(cartas, col.seriesCompletas || []);
        const r = await ColeccionMascotas.updateOne({ _id: col._id, cartas: col.cartas || [] }, { $set: { cartas, seriesCompletas: [...(col.seriesCompletas || []), ...nuevas.map((n) => n.serie)] }, ...(polvo ? { $inc: { polvo } } : {}), ...(holo ? { $addToSet: { holos: carta } } : {}) });
        if (r.modifiedCount || (polvo && r.matchedCount)) {
            const oro = nuevas.reduce((a, n) => a + n.oro, 0);
            if (oro) await require('./economia.js').en(guildId).darOro(userId, oro);
            return { nueva: !ya, polvo, series: nuevas };
        }
    }
    return null;
}
async function comprar(guildId, userId, ofertaId, idioma) {
    const o = await OfertaMercado.findOne({ _id: ofertaId, guildId }).lean().catch(() => null);
    if (!o || o.estado !== 'activa') return { error: t(idioma, '⌛ Esa carta ya no está a la venta.', '⌛ That card is no longer for sale.') };
    if (o.vendedor === userId) return { error: t(idioma, 'Es tuya: quítala con `/jugar mercado mias`.', 'It’s yours: remove it with `/games market mine`.') };
    // Ofertas de antes del tope (2.6.5): por encima del máximo de su rareza ya no se venden.
    if (o.precio > precioMax(o.carta, o.holo)) return { error: t(idioma, 'Esa oferta pide más de lo que vale una carta de su rareza y ya no se puede comprar.', 'That listing asks more than a card of its rarity is worth and can no longer be bought.') };
    if (await esVuelta(guildId, userId, o.vendedor)) return { error: t(idioma, `Esta persona te ha comprado una carta hace poco: no le puedes comprar a ella hasta dentro de ${DIAS_VUELTA} días.`, `This person bought a card from you recently: you can’t buy from them for ${DIAS_VUELTA} days.`) };
    // Se reserva (nadie más la puede comprar), se cobra y se entrega. Si no llega el oro, vuelve a estar a la venta.
    const reservada = await OfertaMercado.findOneAndUpdate({ _id: o._id, estado: 'activa' }, { $set: { estado: 'vendida', comprador: userId, cerrada: new Date() } });
    if (!reservada) return { error: t(idioma, '⌛ Alguien se te ha adelantado.', '⌛ Someone beat you to it.') };
    const reabrir = () => OfertaMercado.updateOne({ _id: o._id, estado: 'vendida', comprador: userId }, { $set: { estado: 'activa', comprador: null, cerrada: null } });
    // Tope de compras a la misma persona al día.
    if (!(await reservarPareja(guildId, userId, o.vendedor))) {
        await reabrir();
        return { error: t(idioma, `Hoy ya le has comprado ${VENTAS_PAREJA_DIA} cartas a esta persona. Vuelve mañana.`, `You’ve already bought ${VENTAS_PAREJA_DIA} cards from this person today. Come back tomorrow.`) };
    }
    const eco = require('./economia.js').en(guildId);
    const saldo = await eco.cobrar(userId, o.precio);
    if (saldo === null) {
        await reabrir();
        await soltarPareja(guildId, userId, o.vendedor);
        return { error: t(idioma, `No tienes 🪙 ${fmt(o.precio, idioma)}.`, `You don’t have 🪙 ${fmt(o.precio, idioma)}.`) };
    }
    const r = await darCarta(guildId, userId, o.carta, o.holo);
    if (!r) { // no se pudo guardar en su álbum: se le devuelve el oro y la carta vuelve a la venta
        await eco.darOro(userId, o.precio);
        await reabrir();
        await soltarPareja(guildId, userId, o.vendedor);
        return { error: t(idioma, 'Prueba otra vez.', 'Try again.') };
    }
    await eco.darOro(o.vendedor, Math.floor(o.precio * (1 - COMISION)));
    const d = K.def(o.carta);
    return { ok: true, oferta: o, texto: [
        t(idioma, `🛒 ¡Comprada! **${o.holo ? '🌈 ' : ''}${d.es}** por 🪙 ${fmt(o.precio, idioma)}.${r?.nueva ? ' 🆕' : r?.polvo ? ` (ya la tenías al máximo: ✨ +${r.polvo} de polvo)` : ' Sube una estrella.'}`, `🛒 Bought! **${o.holo ? '🌈 ' : ''}${d.en}** for 🪙 ${fmt(o.precio, idioma)}.${r?.nueva ? ' 🆕' : r?.polvo ? ` (already maxed: ✨ +${r.polvo} dust)` : ' It gains a star.'}`),
        ...(r?.series || []).map((n) => t(idioma, `📚 ¡Colección de **${n.serie}** completa! +🪙 ${fmt(n.oro, idioma)}`, `📚 **${n.serie}** collection complete! +🪙 ${fmt(n.oro, idioma)}`)),
    ].join('\n') };
}
async function quitar(guildId, userId, ofertaId, idioma) {
    const o = await OfertaMercado.findOneAndUpdate({ _id: ofertaId, guildId, vendedor: userId, estado: 'activa' }, { $set: { estado: 'retirada', cerrada: new Date() } }).lean().catch(() => null);
    if (!o) return { error: t(idioma, 'Esa oferta ya no está activa.', 'That listing is no longer active.') };
    await darCarta(guildId, userId, o.carta, o.holo);
    return { ok: true, texto: t(idioma, `↩️ **${K.def(o.carta).es}** vuelve a tu álbum.`, `↩️ **${K.def(o.carta).en}** is back in your album.`) };
}
// Lo que hay a la venta (lo más barato de lo más raro primero), con un menú para comprar.
async function vista(guildId, userId, idioma, { buscar = '' } = {}) {
    let ofertas = await OfertaMercado.find({ guildId, estado: 'activa' }).sort({ creada: -1 }).limit(200).lean();
    const q = String(buscar || '').toLowerCase();
    if (q) ofertas = ofertas.filter((o) => `${K.def(o.carta).es} ${K.def(o.carta).en || ''} ${K.def(o.carta).serie}`.toLowerCase().includes(q));
    ofertas.sort((a, b) => rz(b.carta).orden - rz(a.carta).orden || a.precio - b.precio);
    const lista = ofertas.slice(0, 25);
    const e = new EmbedBuilder().setColor('#0ea5e9').setTitle(t(idioma, '🏪 Mercado de cartas', '🏪 Card market'))
        .setDescription(lista.length ? lista.slice(0, 15).map((o) => {
            const d = K.def(o.carta); const tec = C.tecnicaDe(o.carta);
            return `${rz(o.carta).emoji} **${nombreCarta(o.carta, idioma)}**${o.holo ? t(idioma, ' (holográfica)', ' (holographic)') : ''} · ${d.serie} · ⚔ ${t(idioma, tec.es, tec.en)} · **🪙 ${fmt(o.precio, idioma)}** · <@${o.vendedor}>`;
        }).join('\n') + (ofertas.length > 15 ? t(idioma, `\n…y ${ofertas.length - 15} más (búscalas por nombre).`, `\n…and ${ofertas.length - 15} more (search by name).`) : '')
            : t(idioma, q ? 'No hay nada con ese nombre a la venta.' : 'No hay nada a la venta todavía. Pulsa «Vender una carta» para poner una tuya: cuando alguien la compre, el oro te llega solo.', q ? 'Nothing with that name is for sale.' : 'Nothing for sale yet. Press “Sell a card” to list one of yours: when someone buys it, the gold comes to you automatically.'))
        .setFooter({ text: t(idioma, `Comisión del ${Math.round(COMISION * 100)} % para quien vende · las ofertas caducan en ${CADUCA_DIAS} días`, `${Math.round(COMISION * 100)}% fee for the seller · listings expire in ${CADUCA_DIAS} days`) });
    // Vuelta 5: qué es cada color (la rareza) y el 🌈, a la vista.
    if (lista.length) e.setDescription(`${e.data.description}\n${t(idioma, `-# Rareza: ${require('./glosario.js').leyendaRarezas(idioma)} · «holográfica» = brilla y vale más`, `-# Rarity: ${require('./glosario.js').leyendaRarezas(idioma)} · “holographic” = shiny, worth more`)}`.slice(0, 4096));
    const comps = [];
    const compr = lista.filter((o) => o.vendedor !== userId);
    if (compr.length) {
        comps.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('mkt_ver').setPlaceholder(t(idioma, '🛒 Comprar una carta…', '🛒 Buy a card…'))
            .addOptions(compr.map((o) => ({ value: String(o._id), emoji: rz(o.carta).emoji, label: `${nombreCarta(o.carta, idioma)}${o.holo ? t(idioma, ' (holo)', ' (holo)') : ''} · 🪙 ${fmt(o.precio, idioma)}`.slice(0, 100), description: `${K.def(o.carta).serie}`.slice(0, 100) })))));
    }
    comps.push(new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('mkt_buscar').setEmoji('🔍').setStyle(ButtonStyle.Secondary).setLabel(q ? t(idioma, 'Buscar otra', 'Search again') : t(idioma, 'Buscar por nombre o serie', 'Search by name or series')),
        botonVender(idioma),
        new ButtonBuilder().setCustomId('mkt_mias').setEmoji('📋').setStyle(ButtonStyle.Secondary).setLabel(t(idioma, 'Mis ventas', 'My listings'))));
    return { embeds: [e], components: comps, allowedMentions: { parse: [] } };
}
async function mias(guildId, userId, idioma) {
    const ofertas = await OfertaMercado.find({ guildId, vendedor: userId, estado: 'activa' }).sort({ creada: -1 }).lean();
    const vendidas = await OfertaMercado.find({ guildId, vendedor: userId, estado: 'vendida' }).sort({ cerrada: -1 }).limit(5).lean();
    const e = new EmbedBuilder().setColor('#0ea5e9').setTitle(t(idioma, '🏷️ Tus cartas a la venta', '🏷️ Your cards for sale'))
        .setDescription([
            ofertas.length ? ofertas.map((o) => `${rz(o.carta).emoji} **${nombreCarta(o.carta, idioma)}** · 🪙 ${fmt(o.precio, idioma)} · ${t(idioma, 'caduca', 'expires')} <t:${Math.floor((new Date(o.creada).getTime() + CADUCA_DIAS * 86400000) / 1000)}:R>`).join('\n') : t(idioma, 'No tienes nada a la venta.', 'You have nothing for sale.'),
            vendidas.length ? `\n${t(idioma, '**Últimas vendidas:**', '**Recently sold:**')}\n${vendidas.map((o) => `✅ ${nombreCarta(o.carta, idioma)} → <@${o.comprador}> · 🪙 ${fmt(Math.floor(o.precio * (1 - COMISION)), idioma)}`).join('\n')}` : '',
        ].join('\n'));
    const comps = ofertas.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('mkt_quitar').setPlaceholder(t(idioma, '↩️ Quitar una del mercado…', '↩️ Remove one from the market…'))
        .addOptions(ofertas.slice(0, 25).map((o) => ({ value: String(o._id), label: `${nombreCarta(o.carta, idioma)} · 🪙 ${fmt(o.precio, idioma)}`.slice(0, 100) }))))] : [];
    if (ofertas.length < MAX_OFERTAS) comps.push(new ActionRowBuilder().addComponents(botonVender(idioma)));
    return { embeds: [e], components: comps, flags: 64, allowedMentions: { parse: [] } };
}
// Programador: las ofertas de más de CADUCA_DIAS vuelven a su dueño.
async function barrerMercado() {
    const limite = new Date(Date.now() - CADUCA_DIAS * 86400000);
    const viejas = await OfertaMercado.find({ estado: 'activa', creada: { $lt: limite } }).limit(100).lean();
    for (const o of viejas) {
        const r = await OfertaMercado.updateOne({ _id: o._id, estado: 'activa' }, { $set: { estado: 'caducada', cerrada: new Date() } });
        if (r.modifiedCount) await darCarta(o.guildId, o.vendedor, o.carta, o.holo).catch(() => {});
    }
}
async function manejar(interaction) {
    const id = interaction.customId || '';
    if (!id.startsWith('mkt_')) return false;
    const { getConfigCached } = require('./config.js');
    const { idiomaInteraccion } = require('./preferencias.js');
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const idioma = await idiomaInteraccion(interaction, cfg);
    const g = interaction.guildId; const u = interaction.user.id;
    // Vender y buscar, solo con las cartas encendidas (quitar y ver lo tuyo siguen: tus cartas no se quedan atrapadas).
    if (/^mkt_(vender|elegir|precio|buscar)/.test(id) && !cfg?.compis?.anime) { await interaction.reply({ content: t(idioma, '🃏 Las cartas de anime no están activadas en este servidor.', '🃏 Anime cards aren’t turned on on this server.'), flags: 64 }); return true; }
    if (interaction.isButton() && (id === 'mkt_vender' || id.startsWith('mkt_vender:'))) {
        const carta = id.split(':').slice(1).join(':'); // 2.9.0: los ids de carta llevan «:» (a:127691); antes se cortaba en «a»
        const modal = carta ? await ventanaPrecio(g, u, carta, idioma) : null;
        if (modal) { await interaction.showModal(modal); return true; }
        await interaction.reply(await elegirParaVender(g, u, idioma));
        return true;
    }
    if (interaction.isStringSelectMenu() && id === 'mkt_elegir') {
        const modal = await ventanaPrecio(g, u, interaction.values[0], idioma);
        if (modal) await interaction.showModal(modal);
        else await interaction.update({ ...(await elegirParaVender(g, u, idioma, t(idioma, 'Esa carta ya no está en tu álbum.', 'That card is no longer in your album.'))), flags: undefined });
        return true;
    }
    if (interaction.isModalSubmit() && id.startsWith('mkt_precio:')) {
        const carta = id.split(':').slice(1).join(':');
        const precio = parseInt(String(interaction.fields.getTextInputValue('precio') || '').replace(/[^\d]/g, ''), 10);
        const r = await vender(g, u, carta, precio, idioma);
        const otra = new ActionRowBuilder().addComponents(r.error && r.carta ? botonVender(idioma, carta) : botonVender(idioma),
            new ButtonBuilder().setCustomId('mkt_mias').setEmoji('📋').setStyle(ButtonStyle.Secondary).setLabel(t(idioma, 'Mis ventas', 'My listings')));
        await interaction.reply({ content: r.error ? `❌ ${r.error}` : r.texto, components: [otra], flags: 64, allowedMentions: { parse: [] } });
        return true;
    }
    if (interaction.isButton() && id === 'mkt_mias') { await interaction.reply(await mias(g, u, idioma)); return true; }
    if (interaction.isButton() && id === 'mkt_buscar') {
        await interaction.showModal(new ModalBuilder().setCustomId('mkt_buscarm').setTitle(t(idioma, 'Buscar en el mercado', 'Search the market'))
            .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('q').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(60)
                .setLabel(t(idioma, 'Carta o serie (vacío = todo)', 'Card or series (empty = everything)')))));
        return true;
    }
    if (interaction.isModalSubmit() && id === 'mkt_buscarm') {
        await interaction.reply({ ...(await vista(g, u, idioma, { buscar: interaction.fields.getTextInputValue('q') || '' })), flags: 64 });
        return true;
    }
    if (interaction.isStringSelectMenu() && id === 'mkt_ver') {
        const o = await OfertaMercado.findById(interaction.values[0]).lean().catch(() => null);
        if (!o || o.estado !== 'activa') { await interaction.reply({ content: t(idioma, '⌛ Esa carta ya no está a la venta.', '⌛ That card is no longer for sale.'), flags: 64 }); return true; }
        const v = await require('./cartas.js').verCarta(o.guildId, o.vendedor, o.carta, idioma).catch(() => null);
        const d = K.def(o.carta);
        const e = new EmbedBuilder().setColor(rz(o.carta).color).setTitle(t(idioma, `🛒 ${d.es} · 🪙 ${fmt(o.precio, idioma)}`, `🛒 ${d.en} · 🪙 ${fmt(o.precio, idioma)}`))
            .setDescription(t(idioma, `La vende <@${o.vendedor}>. ¿La compras?`, `Sold by <@${o.vendedor}>. Buy it?`));
        if (v?.files?.length) e.setImage('attachment://carta.png');
        await interaction.reply({ embeds: [e], files: v?.files || [], flags: 64, allowedMentions: { parse: [] }, components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`mkt_comprar:${o._id}`).setEmoji('🛒').setStyle(ButtonStyle.Success).setLabel(t(idioma, `Comprar por 🪙 ${fmt(o.precio, idioma)}`, `Buy for 🪙 ${fmt(o.precio, idioma)}`)))] });
        return true;
    }
    if (interaction.isButton() && id.startsWith('mkt_comprar:')) {
        const r = await comprar(interaction.guildId, interaction.user.id, id.split(':')[1], idioma);
        await interaction.update({ content: r.error ? `❌ ${r.error}` : r.texto, embeds: [], components: [], attachments: [] });
        if (r.ok) {
            const comprador = interaction.member?.displayName || interaction.user.username;
            const P = require('./preferencias.js');
            const v = await P.quiereDM(r.oferta.vendedor, 'anuncios') ? await interaction.client.users.fetch(r.oferta.vendedor).catch(() => null) : null;
            const iv = v ? await P.idiomaMiembro(r.oferta.vendedor, { cfg }).catch(() => 'es') : 'es';
            if (v) v.send({ content: t(iv, `💰 **${comprador}** ha comprado tu carta **${K.def(r.oferta.carta).es}** en ${interaction.guild?.name || 'el servidor'}: +🪙 ${fmt(Math.floor(r.oferta.precio * (1 - COMISION)), iv)}.`, `💰 **${comprador}** bought your card **${K.def(r.oferta.carta).en}** in ${interaction.guild?.name || 'the server'}: +🪙 ${fmt(Math.floor(r.oferta.precio * (1 - COMISION)), iv)}.`) }).catch(() => {});
        }
        return true;
    }
    if (interaction.isStringSelectMenu() && id === 'mkt_quitar') {
        const r = await quitar(interaction.guildId, interaction.user.id, interaction.values[0], idioma);
        const v = await mias(interaction.guildId, interaction.user.id, idioma);
        await interaction.update({ ...v, content: r.error ? `❌ ${r.error}` : r.texto, flags: undefined });
        return true;
    }
    return false;
}

module.exports = { precioSugerido, elegirParaVender, botonVender, COMISION, MAX_OFERTAS, CADUCA_DIAS, PRECIO_MAX_RAREZA, VENTAS_PAREJA_DIA, DIAS_VUELTA, precioMax, precioMin, esVuelta, vender, comprar, quitar, vista, mias, barrerMercado, manejar, darCarta };

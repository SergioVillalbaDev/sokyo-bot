// 2.9.8: el tiempo de respuesta que se le dice a quien abre un ticket.
const test = require('node:test');
const assert = require('node:assert');
const { medianaPrimeraRespuesta, textoEspera } = require('../utils/tiempoRespuesta.js');

const ID = (n) => `1000000000000000${String(n).padStart(2, '0')}`;
const base = new Date('2026-12-01T10:00:00Z').getTime();
const ticket = (n) => ({ canalId: `c${n}`, creadorId: ID(1), fechaCreacion: new Date(base), participantes: [{ id: ID(9), rol: 'Invitado' }] });
const msg = (n, quien, min) => ({ ticketId: `c${n}`, usuarioId: quien, fecha: new Date(base + min * 60000) });

test('mediana de la primera respuesta del staff (sin contar a quien abre ni a sus invitados)', () => {
    const tickets = [ticket(1), ticket(2), ticket(3)];
    const mensajes = [
        msg(1, ID(1), 1), msg(1, ID(9), 2), msg(1, ID(5), 10), msg(1, ID(5), 50),
        msg(2, ID(6), 20),
        msg(3, ID(5), 30),
    ];
    assert.strictEqual(medianaPrimeraRespuesta(tickets, mensajes), 20);
});

test('los abiertos sin respuesta cuentan lo que llevan esperando; los cerrados sin respuesta no', () => {
    const tickets = [ticket(1), ticket(2), ticket(3), ticket(4), ticket(5), ticket(6), ticket(7), { ...ticket(8), estado: 'Cerrado' }];
    const mensajes = [msg(1, ID(5), 5), msg(2, ID(5), 5), msg(3, ID(5), 5)];
    const ahora = base + 600 * 60000; // 10 h después
    // 3 respondidos a los 5 min y 4 abiertos que llevan 10 h: la mediana es 10 h (el cerrado no cuenta).
    assert.strictEqual(medianaPrimeraRespuesta(tickets, mensajes, ahora), 600);
});

test('con menos de 3 tickets respondidos no se dice nada', () => {
    assert.strictEqual(medianaPrimeraRespuesta([ticket(1), ticket(2)], [msg(1, ID(5), 5), msg(2, ID(5), 5)]), null);
    assert.strictEqual(textoEspera(null, 'es'), null);
});

test('frases: minutos redondeados, horas y nada si pasa de 2 días', () => {
    assert.match(textoEspera(2, 'es'), /pocos minutos/);
    assert.match(textoEspera(22, 'es'), /unos 20 min/);
    assert.match(textoEspera(70, 'en'), /about 1 hour/);
    assert.match(textoEspera(300, 'es'), /unas 5 horas/);
    assert.strictEqual(textoEspera(3000, 'es'), null);
});

test('2.9.9: el ticket que se acaba de abrir no cuenta (no baja la cifra)', () => {
    const ahora = base + 30 * 60000;
    const tickets = [ticket(1), ticket(2), ticket(3), { ...ticket(4), fechaCreacion: new Date(ahora) }];
    const mensajes = [msg(1, ID(5), 10), msg(2, ID(5), 20), msg(3, ID(5), 30)];
    // Contándolo (0 min esperando) saldría 15; sin él, 20.
    assert.strictEqual(medianaPrimeraRespuesta(tickets, mensajes, ahora), 15);
    assert.strictEqual(medianaPrimeraRespuesta(tickets, mensajes, ahora, 'c4'), 20);
});

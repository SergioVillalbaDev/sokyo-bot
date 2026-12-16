// MongoDB de pruebas SIN Docker (para el simulador de los agentes de la revisión).
// Uso: node mongo.js   (deja esta ventana abierta; Ctrl+C lo para). Puerto 27017, replica set rs0.
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const PUERTO = Number(process.env.PUERTO || 27017);
(async () => {
    const rs = await MongoMemoryReplSet.create({
        binary: { version: '7.0.14' },
        replSet: { count: 1, name: 'rs0' },
        instanceOpts: [{ port: PUERTO, ip: '127.0.0.1' }],
    });
    console.log(`MongoDB de pruebas listo en 127.0.0.1:${PUERTO} (replica set rs0). Deja esta ventana abierta.`);
    const parar = async () => { await rs.stop(); process.exit(0); };
    process.on('SIGINT', parar); process.on('SIGTERM', parar);
    setInterval(() => {}, 1 << 30);
})().catch(e => { console.error('No se pudo arrancar MongoDB:', e.message); process.exit(1); });

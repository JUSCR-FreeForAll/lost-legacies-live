// Explicit, read-only public transport observation. Never called by the app,
// recovery code or offline tests. No certificates/keys/tokens are persisted.
import tls from 'node:tls';
const hosts = ['lostlegacieslive.com', 'phoenix-fortress.replit.app', 'vercel.com', 'github.com'];
const rows = [];
for (const host of hosts) {
  for (const profile of ['default', 'hybrid-only']) {
    const row = await new Promise(resolve => {
      let settled = false;
      const finish = value => { if (!settled) { settled = true; resolve(value); } };
      const common = {host, profile, observedAt: new Date().toISOString(),
        client: process.version, openssl: process.versions.openssl};
      let socket;
      try {
        socket = tls.connect({host, port: 443, servername: host,
          minVersion: 'TLSv1.3', rejectUnauthorized: true,
          ...(profile === 'hybrid-only' ? {ecdhCurve: 'X25519MLKEM768'} : {})}, () => {
          finish({...common, status:'verified', certificateValidated:socket.authorized,
            protocol:socket.getProtocol(), cipher:socket.getCipher().standardName,
            group:socket.getEphemeralKeyInfo()?.name ?? 'unavailable'});
          socket.end();
        });
        socket.setTimeout(12000, () => socket.destroy(new Error('TIMEOUT')));
        socket.on('error', e => finish({...common, status:'failed', error:e.code ?? 'CONNECTION_FAILED'}));
      } catch {
        finish({...common, status:'unavailable', error:'CLIENT_PROFILE_UNSUPPORTED'});
        socket?.destroy();
      }
    });
    rows.push(row);
  }
}
console.log(JSON.stringify({scope:'Sampled client-to-edge connections only; no upstream or recovery guarantees',rows}, null, 2));

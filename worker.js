// AXXA License Online — Cloudflare Worker (gratis, tanpa kartu)
// Database: Upstash Redis via REST API.
// Env wajib (Settings > Variables): ADMIN_TOKEN, UPSTASH_REDIS_REST_URL,
// UPSTASH_REDIS_REST_TOKEN. Endpoint sama dengan server Node v2.
const HASH_KEY = 'axxa:licenses';
const PREFIX = { GYM: 'GYM', BREW: 'BREW', VO: 'VO', TEAM: 'TEAM', COPAS: 'COPAS', RESI: 'RESI' };
const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PANEL_HTML = "<!DOCTYPE html><html lang=\"id\"><head><meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>AXXA License \u2014 Panel Admin</title><style>\n*{box-sizing:border-box}body{margin:0;background:#0b1420;color:#f2f5f8;font-family:system-ui,sans-serif;padding:20px 16px 40px}\n.wrap{max-width:760px;margin:0 auto}h1{margin:0;font-size:25px}.sub{color:#93a4b5;margin:6px 0 18px}\n.card{background:#142236;border:1px solid #263d57;border-radius:18px;padding:18px;margin-bottom:16px}\nlabel{color:#93a4b5;font-size:13px;font-weight:700}\ninput,select{width:100%;padding:13px;border-radius:12px;border:1px solid #263d57;background:#0e1a29;color:#fff;font-size:15px;margin:8px 0 14px}\nbutton{border:0;border-radius:12px;padding:13px 16px;font-weight:800;font-size:15px;cursor:pointer}\n.primary{width:100%;background:#f59e0b;color:#1a1205}\ntable{width:100%;border-collapse:collapse;font-size:14px}th{color:#93a4b5;text-align:left;padding:8px 6px}\ntd{white-space:pre-line;padding:8px 6px;border-top:1px solid #263d57;vertical-align:top}\ncode{font-family:monospace}.badge{padding:2px 8px;border-radius:99px;font-size:12px;font-weight:700}\n.on{background:#14532d;color:#86efac}.off{background:#4c0519;color:#fda4af}.wait{background:#3f3005;color:#fcd34d}\n.small{padding:7px 10px;font-size:13px;background:#1e3a56;color:#fff}\n#msg{min-height:22px;color:#fca5a5}#newCode{font-family:monospace;font-size:20px;text-align:center;\nborder:1px dashed #f59e0b;border-radius:14px;padding:16px;margin-top:14px;display:none;word-break:break-all}\n</style></head><body><div class=\"wrap\">\n<h1>\ud83d\udd11 AXXA License</h1><p class=\"sub\">Panel admin lisensi online. Khusus penjual, jangan bagikan token admin.</p>\n<div class=\"card\"><label>TOKEN ADMIN</label>\n<input id=\"token\" type=\"password\" placeholder=\"Token admin (ADMIN_TOKEN)\">\n<button class=\"primary\" onclick=\"saveToken()\">Simpan Token &amp; Muat Daftar</button>\n<p id=\"msg\"></p></div>\n<div class=\"card\"><label>APLIKASI</label>\n<select id=\"app\"><option>GYM</option><option>BREW</option><option>VO</option><option>TEAM</option><option>COPAS</option><option>RESI</option></select>\n<label>NAMA PEMBELI</label><input id=\"buyer\" placeholder=\"Nama pembeli\">\n<label>NO WA PEMBELI</label><input id=\"wa\" type=\"tel\" placeholder=\"08xxxxxxxxxx\">\n<label>MASA BERLAKU (HARI, KOSONG/0 = SELAMANYA)</label>\n<input id=\"days\" type=\"number\" min=\"0\" placeholder=\"0\">\n<button class=\"primary\" onclick=\"createCode()\">Buat Kode Lisensi</button>\n<div id=\"newCode\"></div></div>\n<div class=\"card\"><label>DAFTAR KODE</label>\n<div style=\"display:flex;gap:6px;margin:10px 0;flex-wrap:wrap\">\n<button class=\"small\" onclick=\"setFilter('semua')\">Semua</button>\n<button class=\"small\" onclick=\"setFilter('belum')\">Belum Dipakai</button>\n<button class=\"small\" onclick=\"setFilter('aktif')\">Aktif</button>\n<button class=\"small\" onclick=\"setFilter('nonaktif')\">Nonaktif</button>\n</div>\n<div style=\"overflow-x:auto\"><table><thead><tr>\n<th>Kode</th><th>App</th><th>Pembeli</th><th>Status</th><th>Aksi</th></tr></thead>\n<tbody id=\"list\"></tbody></table></div></div>\n</div><script>\nfunction token(){return sessionStorage.getItem('axxa_admin_token')||'';}\nfunction headers(){return {'Content-Type':'application/json','x-admin-token':token()};}\nfunction msg(t){document.getElementById('msg').textContent=t||'';}\nfunction saveToken(){\n  sessionStorage.setItem('axxa_admin_token',document.getElementById('token').value.trim());\n  load();\n}\nvar filterMode='semua';var allCodes=[];\nfunction setFilter(f){filterMode=f;render();}\nfunction statusOf(c){return c.revoked||(c.expiresAt&&Date.now()>c.expiresAt)?'nonaktif':c.deviceId?'aktif':'belum';}\nfunction render(){\n  const codes=allCodes.filter(function(c){return filterMode==='semua'||statusOf(c)===filterMode;});\n  document.getElementById('list').innerHTML=codes.map(function(c){\n    const st=statusOf(c)==='nonaktif'?'<span class=\"badge off\">Nonaktif</span>':statusOf(c)==='aktif'?'<span class=\"badge on\">Aktif</span>':'<span class=\"badge wait\">Belum Dipakai</span>';\n    return '<tr><td><code>'+c.code+'</code></td><td>'+c.app+'</td><td></td><td>'+st+'</td>'\n      +'<td><button class=\"small\" onclick=\"revoke(\\''+c.code+'\\')\">Matikan</button> '\n      +'<button class=\"small\" onclick=\"unbind(\\''+c.code+'\\')\">Lepas HP</button> '\n      +'<button class=\"small\" style=\"background:#7f1d1d\" onclick=\"delCode(\\''+c.code+'\\')\">Hapus</button></td></tr>';\n  }).join('')||'<tr><td colspan=\"5\">Tidak ada kode di kategori ini.</td></tr>';\n  const rows=document.querySelectorAll('#list tr');\n  codes.forEach(function(c,i){if(rows[i])rows[i].children[2].textContent=c.buyer+(c.wa?'\\nNomor WA :\\n'+c.wa:'');});\n}\nasync function delCode(code){if(!confirm('Hapus permanen kode '+code+'?'))return;await fetch('/api/admin/delete',{method:'POST',headers:headers(),body:JSON.stringify({code:code})});load();}\nasync function load(){\n  msg('');\n  try{\n    const r=await fetch('/api/admin/codes',{headers:headers()});\n    const d=await r.json();\n    if(!d.ok)throw new Error(d.error||'Gagal memuat');\n    allCodes=d.codes;render();\n  }catch(e){msg(e.message);}\n}\nasync function createCode(){\n  msg('');\n  try{\n    const r=await fetch('/api/admin/codes',{method:'POST',headers:headers(),body:JSON.stringify({\n      app:document.getElementById('app').value,\n      buyer:document.getElementById('buyer').value,wa:document.getElementById('wa').value,\n      days:parseInt(document.getElementById('days').value,10)||0})});\n    const d=await r.json();\n    if(!d.ok)throw new Error(d.error||'Gagal membuat kode');\n    const el=document.getElementById('newCode');\n    el.style.display='block';el.textContent=d.code;\n    load();\n  }catch(e){msg(e.message);}\n}\nasync function revoke(code){\n  if(!confirm('Matikan kode '+code+'?'))return;\n  await fetch('/api/admin/revoke',{method:'POST',headers:headers(),body:JSON.stringify({code:code})});\n  load();\n}\nasync function unbind(code){\n  if(!confirm('Lepas ikatan HP untuk kode '+code+'? Pembeli bisa aktivasi di HP baru.'))return;\n  await fetch('/api/admin/unbind',{method:'POST',headers:headers(),body:JSON.stringify({code:code})});\n  load();\n}\nif(token())load();\n</script></body></html>\n";

function json(status, obj) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, x-admin-token',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
    }
  });
}

async function redis(env, ...args) {
  const clean=(v)=>(v||'').trim().replace(/^["']|["']$/g,'');
  const url = clean(env.UPSTASH_REDIS_REST_URL).replace(/\/+$/, '');
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + clean(env.UPSTASH_REDIS_REST_TOKEN),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(args)
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.error)
    throw new Error('Upstash error: ' + (data.error || resp.status));
  return data.result;
}
const upstashReady = (env) =>
  !!(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN);

async function getRec(env, code) {
  const raw = await redis(env, 'HGET', HASH_KEY, code);
  return raw ? JSON.parse(raw) : null;
}
async function putRec(env, rec) {
  await redis(env, 'HSET', HASH_KEY, rec.code, JSON.stringify(rec));
}
async function listRecs(env) {
  const flat = (await redis(env, 'HGETALL', HASH_KEY)) || [];
  const out = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i + 1])); } catch (e) { /* lewati data rusak */ }
  }
  return out;
}
async function tryBind(env, rec, deviceId) {
  const key = 'axxa:bind:' + rec.code;
  const set = await redis(env, 'SET', key, deviceId, 'NX');
  if (set === 'OK') return { ok: true, isNew: true };
  const bound = await redis(env, 'GET', key);
  if (bound === deviceId) return { ok: true, isNew: false };
  if (!bound && rec.deviceId === deviceId) {
    await redis(env, 'SET', key, deviceId, 'NX');
    return { ok: true, isNew: false };
  }
  return { ok: false };
}

function checksum(body) {
  let s = 0;
  for (let i = 0; i < body.length; i++) s += (i + 3) * CH.indexOf(body[i]);
  return CH[s % CH.length] + CH[Math.floor(s / CH.length) % CH.length];
}
function makeCode(app) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let body = '';
  for (let i = 0; i < 8; i++) body += CH[bytes[i] % CH.length];
  return PREFIX[app] + '-' + body.slice(0, 4) + '-' + body.slice(4) + '-' + checksum(body);
}

async function sha256(str) {
  return new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)));
}
async function isAdmin(request, env) {
  if (!env.ADMIN_TOKEN) return false;
  const t = request.headers.get('x-admin-token') || '';
  const a = await sha256(String(t));
  const b = await sha256(env.ADMIN_TOKEN);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function validateRec(rec, app) {
  if (!rec) return { status: 404, error: 'Kode lisensi tidak ditemukan' };
  if (rec.app !== app)
    return { status: 400, error: 'Kode ini untuk aplikasi ' + rec.app + ', bukan ' + app };
  if (rec.revoked) return { status: 403, error: 'Kode lisensi sudah dimatikan penjual' };
  if (rec.expiresAt && Date.now() > rec.expiresAt)
    return { status: 403, error: 'Kode lisensi sudah kedaluwarsa' };
  return null;
}
async function readBody(request) {
  try { return await request.json(); } catch (e) { return {}; }
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (request.method === 'OPTIONS') return json(200, { ok: true });

      if (request.method === 'GET' &&
          (url.pathname === '/' || url.pathname === '/index.html'))
        return new Response(PANEL_HTML,
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

      if (request.method === 'GET' && url.pathname === '/health') {
        let db = 'belum-terhubung';
        if (upstashReady(env)) {
          try { await redis(env, 'PING'); db = 'ok'; }
          catch (e) { db = String(e.message || e).slice(0, 160); }
        }
        return json(200, {
          ok: true, service: 'axxa-license-worker',
          storage: upstashReady(env) ? 'upstash' : 'belum-terhubung',
          persistent: upstashReady(env), db
        });
      }

      if (request.method === 'POST' &&
          (url.pathname === '/api/activate' || url.pathname === '/api/verify')) {
        const { code, app, deviceId } = await readBody(request);
        if (!code || !app || !deviceId)
          return json(400, { ok: false, error: 'code, app, dan deviceId wajib diisi' });
        const key = String(code).trim().toUpperCase();
        const appKey = String(app).trim().toUpperCase();
        const dev = String(deviceId);
        const rec = await getRec(env, key);
        const bad = validateRec(rec, appKey);
        if (bad) return json(bad.status, { ok: false, error: bad.error });

        if (url.pathname === '/api/activate') {
          const bind = await tryBind(env, rec, dev);
          if (!bind.ok)
            return json(409, { ok: false, error: 'Kode sudah terikat ke HP lain' });
          if (bind.isNew || rec.deviceId !== dev) {
            rec.deviceId = dev;
            if (!rec.activatedAt) rec.activatedAt = new Date().toISOString();
            await putRec(env, rec);
          }
        } else {
          const bound = (await redis(env, 'GET', 'axxa:bind:' + rec.code)) ||
            rec.deviceId || null;
          if (!bound)
            return json(409, { ok: false, error: 'Kode belum diaktivasi' });
          if (bound !== dev)
            return json(409, { ok: false, error: 'Kode sudah terikat ke HP lain' });
        }
        return json(200, { ok: true, app: rec.app, buyer: rec.buyer,
          expiresAt: rec.expiresAt || null, activatedAt: rec.activatedAt || null });
      }


      if (request.method === 'POST' && url.pathname === '/api/mayar/webhook') {
        const secret = cleanEnv(env.MAYAR_WEBHOOK_SECRET);
        if (!secret) return json(503, { ok: false, error: 'MAYAR_WEBHOOK_SECRET belum diisi' });
        const given = url.searchParams.get('key') || request.headers.get('x-webhook-secret') || '';
        if (given !== secret) return json(401, { ok: false, error: 'Webhook secret salah' });
        if (!upstashReady(env)) return json(503, { ok: false, error: 'Database belum terhubung' });
        const payload = await readBody(request);
        const event = payload.event || payload['event.received'] || '';
        const d = payload.data || {};
        if (event !== 'payment.received')
          return json(200, { ok: true, ignored: event || 'tanpa-event' });
        const txId = String(d.id || '');
        if (!txId) return json(400, { ok: false, error: 'id transaksi kosong' });
        const existing = await redis(env, 'GET', 'axxa:mayar:' + txId);
        if (existing) return json(200, { ok: true, duplicate: true, code: existing });
        const product = String(d.productName || '').toUpperCase();
        const appKey = product.includes('BREW') ? 'BREW'
          : product.includes('GYM') ? 'GYM' : null;
        if (!appKey) return json(200, { ok: true, ignored: 'produk-bukan-axxa' });
        let code = makeCode(appKey);
        while (await getRec(env, code)) code = makeCode(appKey);
        const rec = {
          code, app: appKey,
          buyer: d.customerName || '-', wa: d.customerMobile || '',
          email: d.customerEmail || '', source: 'mayar', mayarTxId: txId,
          deviceId: null, revoked: false, expiresAt: null,
          createdAt: new Date().toISOString(), activatedAt: null
        };
        await putRec(env, rec);
        await redis(env, 'SET', 'axxa:mayar:' + txId, code);
        let emailed = false;
        const resendKey = cleanEnv(env.RESEND_API_KEY);
        const emailFrom = cleanEnv(env.EMAIL_FROM);
        if (resendKey && emailFrom && rec.email) {
          try {
            const er = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: { 'Authorization': 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                from: emailFrom, to: [rec.email],
                subject: 'Kode Lisensi ' + (appKey === 'GYM' ? 'AXXA GYM' : 'AXXA Brew') + ' Kamu',
                text: 'Halo ' + rec.buyer + ',\n\nTerima kasih sudah membeli ' +
                  (appKey === 'GYM' ? 'AXXA GYM' : 'AXXA Brew') +
                  '.\n\nKode lisensi kamu: ' + code +
                  '\n\nCara aktivasi: download dan install file APK dari Mayar, buka aplikasinya, lalu masukkan kode lisensi di atas. Satu kode berlaku untuk 1 HP.\n\nAXXA Digital'
              })
            });
            emailed = er.ok;
          } catch (e) { emailed = false; }
        }
        return json(201, { ok: true, code, app: appKey, emailed });
      }

      if (url.pathname.startsWith('/api/admin/')) {
        if (!(await isAdmin(request, env)))
          return json(401, { ok: false, error: 'Token admin salah' });

        if (request.method === 'POST' && url.pathname === '/api/admin/codes') {
          if (!upstashReady(env))
            return json(503, { ok: false, error: 'Database persisten (Upstash) belum terhubung. Isi UPSTASH_REDIS_REST_URL dan UPSTASH_REDIS_REST_TOKEN di Settings > Variables Worker dulu.' });
          const { app, buyer, wa, days } = await readBody(request);
          const appKey = String(app || '').trim().toUpperCase();
          if (!PREFIX[appKey])
            return json(400, { ok: false, error: 'app harus GYM, BREW, VO, TEAM, COPAS, atau RESI' });
          let code;
          do { code = makeCode(appKey); } while (await getRec(env, code));
          const d = parseInt(days, 10);
          const rec = {
            code, app: appKey, buyer: buyer || '-', wa: wa || '', deviceId: null,
            createdAt: new Date().toISOString(), activatedAt: null, revoked: false,
            expiresAt: d > 0 ? Date.now() + d * 86400000 : null
          };
          await putRec(env, rec);
          return json(201, { ok: true, code, app: appKey, buyer: rec.buyer,
            expiresAt: rec.expiresAt });
        }
        if (request.method === 'GET' && url.pathname === '/api/admin/codes') {
          const list = (await listRecs(env))
            .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
          return json(200, { ok: true, codes: list });
        }
        if (request.method === 'POST' && url.pathname === '/api/admin/delete') {
        if (!await isAdmin(request, env)) return json(401, { ok: false, error: 'Token admin salah' });
        const { code } = await readBody(request);
        const key = String(code || '').trim().toUpperCase();
        await redis(env, 'HDEL', HASH_KEY, key);
        await redis(env, 'DEL', 'axxa:bind:' + key);
        return json(200, { ok: true, code: key, deleted: true });
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/revoke') {
          const { code } = await readBody(request);
          const key = String(code || '').trim().toUpperCase();
          const rec = await getRec(env, key);
          if (!rec) return json(404, { ok: false, error: 'Kode tidak ditemukan' });
          rec.revoked = true;
          await putRec(env, rec);
          return json(200, { ok: true, code: key, revoked: true });
        }
        if (request.method === 'POST' && url.pathname === '/api/admin/unbind') {
          const { code } = await readBody(request);
          const key = String(code || '').trim().toUpperCase();
          const rec = await getRec(env, key);
          if (!rec) return json(404, { ok: false, error: 'Kode tidak ditemukan' });
          await redis(env, 'DEL', 'axxa:bind:' + rec.code);
          rec.deviceId = null;
          rec.activatedAt = null;
          await putRec(env, rec);
          return json(200, { ok: true, code: key, unbound: true });
        }
      }
      return json(404, { ok: false, error: 'Endpoint tidak ditemukan' });
    } catch (e) {
      console.error(e);
      return json(500, { ok: false, error: 'Server error, coba lagi sebentar' });
    }
  }
};

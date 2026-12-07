// Amigo Secreto da Família — API em Cloudflare Worker + D1.
// Rotas públicas:  GET /api/status, POST /api/cadastro, POST /api/entrar, POST /api/sugestoes
// Rotas do admin:  /api/admin/* (cabeçalho X-Admin-Senha = segredo ADMIN_SENHA)

const MAX_TENTATIVAS = 8;
const ITERACOES_PIN = 50000;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS participantes (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     nome TEXT NOT NULL,
     chave TEXT NOT NULL UNIQUE,
     pin_hash TEXT NOT NULL,
     salt TEXT NOT NULL,
     sugestao1 TEXT NOT NULL DEFAULT '',
     sugestao2 TEXT NOT NULL DEFAULT '',
     sugestao3 TEXT NOT NULL DEFAULT '',
     tentativas INTEGER NOT NULL DEFAULT 0,
     amigo_id INTEGER,
     criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
   )`,
  `CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT)`,
];

let schemaPronto = false;
async function garantirSchema(db) {
  if (schemaPronto) return;
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  schemaPronto = true;
}

// ---------- utilidades ----------

const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const erro = (mensagem, status = 400) => json({ erro: mensagem }, status);

function limparNome(nome) {
  return String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

function chaveDoNome(nome) {
  return limparNome(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function limparSugestoes(lista) {
  const arr = Array.isArray(lista) ? lista : [];
  return [0, 1, 2].map((i) => String(arr[i] || '').replace(/\s+/g, ' ').trim().slice(0, 120));
}

const pinValido = (pin) => /^\d{4}$/.test(String(pin || ''));

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function hashPin(pin, saltHex) {
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERACOES_PIN }, chave, 256);
  return hex(bits);
}

function novoSalt() {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}

function iguais(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

async function lerJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function sorteado(db) {
  const row = await db.prepare(`SELECT valor FROM config WHERE chave = 'sorteado_em'`).first();
  return row ? row.valor : null;
}

const sugestoesDe = (p) => [p.sugestao1, p.sugestao2, p.sugestao3].filter(Boolean);

// Confere nome + PIN. Devolve { participante } ou { resposta } com o erro.
async function autenticar(db, nome, pin) {
  if (!limparNome(nome) || !pinValido(pin)) return { resposta: erro('Informe seu nome e o PIN de 4 números.') };
  const p = await db.prepare('SELECT * FROM participantes WHERE chave = ?').bind(chaveDoNome(nome)).first();
  if (!p) return { resposta: erro('Não encontramos esse nome. Você já se cadastrou?', 404) };
  if (p.tentativas >= MAX_TENTATIVAS)
    return { resposta: erro('Muitas tentativas erradas. Peça para o organizador criar um PIN novo para você.', 423) };
  if (!iguais(await hashPin(pin, p.salt), p.pin_hash)) {
    await db.prepare('UPDATE participantes SET tentativas = tentativas + 1 WHERE id = ?').bind(p.id).run();
    const restam = MAX_TENTATIVAS - p.tentativas - 1;
    return { resposta: erro(restam > 0 ? `PIN errado. Restam ${restam} tentativas.` : 'PIN errado. Peça para o organizador criar um PIN novo para você.', 401) };
  }
  if (p.tentativas) await db.prepare('UPDATE participantes SET tentativas = 0 WHERE id = ?').bind(p.id).run();
  return { participante: p };
}

// Embaralha (Fisher–Yates com números criptográficos) e forma um único círculo:
// cada pessoa presenteia a próxima, então ninguém tira a si mesmo.
function sortear(ids) {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const r = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[r]] = [a[r], a[i]];
  }
  return a.map((id, i) => [id, a[(i + 1) % a.length]]);
}

// ---------- rotas ----------

async function rotaPublica(caminho, request, db) {
  if (caminho === '/api/status' && request.method === 'GET') {
    const { results } = await db.prepare('SELECT nome FROM participantes ORDER BY nome COLLATE NOCASE').all();
    return json({ nomes: results.map((r) => r.nome), sorteado: Boolean(await sorteado(db)) });
  }

  if (request.method !== 'POST') return null;
  const corpo = await lerJson(request);

  if (caminho === '/api/cadastro') {
    if (await sorteado(db)) return erro('O sorteio já foi feito, as inscrições estão fechadas.', 409);
    const nome = limparNome(corpo.nome);
    if (nome.length < 2) return erro('Escreva seu nome.');
    if (!pinValido(corpo.pin)) return erro('O PIN precisa ter exatamente 4 números.');
    const s = limparSugestoes(corpo.sugestoes);
    if (!s.some(Boolean)) return erro('Coloque pelo menos uma sugestão de presente.');
    const salt = novoSalt();
    try {
      await db
        .prepare('INSERT INTO participantes (nome, chave, pin_hash, salt, sugestao1, sugestao2, sugestao3) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(nome, chaveDoNome(nome), await hashPin(corpo.pin, salt), salt, s[0], s[1], s[2])
        .run();
    } catch (e) {
      if (String(e).includes('UNIQUE')) return erro('Já existe alguém com esse nome. Se for você, use "Já participo". Se não, acrescente o sobrenome.', 409);
      throw e;
    }
    return json({ ok: true, nome });
  }

  if (caminho === '/api/entrar') {
    const { participante: p, resposta } = await autenticar(db, corpo.nome, corpo.pin);
    if (resposta) return resposta;
    const dados = { nome: p.nome, sugestoes: [p.sugestao1, p.sugestao2, p.sugestao3], sorteado: false, amigo: null };
    if (p.amigo_id && (await sorteado(db))) {
      const amigo = await db.prepare('SELECT nome, sugestao1, sugestao2, sugestao3 FROM participantes WHERE id = ?').bind(p.amigo_id).first();
      dados.sorteado = true;
      dados.amigo = amigo ? { nome: amigo.nome, sugestoes: sugestoesDe(amigo) } : null;
    }
    return json(dados);
  }

  if (caminho === '/api/sugestoes') {
    const { participante: p, resposta } = await autenticar(db, corpo.nome, corpo.pin);
    if (resposta) return resposta;
    const s = limparSugestoes(corpo.sugestoes);
    if (!s.some(Boolean)) return erro('Coloque pelo menos uma sugestão de presente.');
    await db.prepare('UPDATE participantes SET sugestao1 = ?, sugestao2 = ?, sugestao3 = ? WHERE id = ?').bind(s[0], s[1], s[2], p.id).run();
    return json({ ok: true, sugestoes: s });
  }

  return null;
}

async function rotaAdmin(caminho, request, db, env) {
  if (!env.ADMIN_SENHA) return erro('A senha do organizador ainda não foi configurada no Cloudflare (segredo ADMIN_SENHA).', 503);
  if (!iguais(request.headers.get('x-admin-senha') || '', env.ADMIN_SENHA)) return erro('Senha do organizador incorreta.', 401);

  if (caminho === '/api/admin/participantes' && request.method === 'GET') {
    const { results } = await db
      .prepare('SELECT id, nome, tentativas, criado_em, (sugestao1 <> \'\' OR sugestao2 <> \'\' OR sugestao3 <> \'\') AS tem_sugestoes FROM participantes ORDER BY nome COLLATE NOCASE')
      .all();
    return json({
      sorteado_em: await sorteado(db),
      participantes: results.map((r) => ({ id: r.id, nome: r.nome, criado_em: r.criado_em, bloqueado: r.tentativas >= MAX_TENTATIVAS })),
    });
  }

  if (request.method !== 'POST') return null;
  const corpo = await lerJson(request);

  if (caminho === '/api/admin/sortear') {
    if (await sorteado(db)) return erro('O sorteio já foi feito. Desfaça antes de sortear de novo.', 409);
    const { results } = await db.prepare('SELECT id FROM participantes').all();
    if (results.length < 3) return erro('São necessárias pelo menos 3 pessoas para o sorteio.');
    const pares = sortear(results.map((r) => r.id));
    await db.batch([
      ...pares.map(([de, para]) => db.prepare('UPDATE participantes SET amigo_id = ? WHERE id = ?').bind(para, de)),
      db.prepare(`INSERT OR REPLACE INTO config (chave, valor) VALUES ('sorteado_em', ?)`).bind(new Date().toISOString()),
    ]);
    return json({ ok: true, total: pares.length });
  }

  if (caminho === '/api/admin/desfazer') {
    await db.batch([
      db.prepare('UPDATE participantes SET amigo_id = NULL'),
      db.prepare(`DELETE FROM config WHERE chave = 'sorteado_em'`),
    ]);
    return json({ ok: true });
  }

  if (caminho === '/api/admin/remover') {
    if (await sorteado(db)) return erro('Desfaça o sorteio antes de remover alguém.', 409);
    await db.prepare('DELETE FROM participantes WHERE id = ?').bind(Number(corpo.id)).run();
    return json({ ok: true });
  }

  if (caminho === '/api/admin/novo-pin') {
    if (!pinValido(corpo.pin)) return erro('O PIN precisa ter exatamente 4 números.');
    const salt = novoSalt();
    await db
      .prepare('UPDATE participantes SET pin_hash = ?, salt = ?, tentativas = 0 WHERE id = ?')
      .bind(await hashPin(corpo.pin, salt), salt, Number(corpo.id))
      .run();
    return json({ ok: true });
  }

  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      await garantirSchema(env.DB);
      const resposta = url.pathname.startsWith('/api/admin/')
        ? await rotaAdmin(url.pathname, request, env.DB, env)
        : await rotaPublica(url.pathname, request, env.DB);
      return resposta || erro('Rota não encontrada.', 404);
    } catch (e) {
      console.error(e);
      return erro('Algo deu errado no servidor. Tente de novo em instantes.', 500);
    }
  },
};

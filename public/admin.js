// Área do organizador: ver inscritos, sortear, desfazer, remover e trocar PIN.
(() => {
  const $ = (s) => document.querySelector(s);
  const CHAVE = 'amigo-secreto-admin';
  let senha = '';
  try { senha = sessionStorage.getItem(CHAVE) || ''; } catch {}

  async function api(caminho, dados) {
    const r = await fetch(caminho, {
      method: dados ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', 'x-admin-senha': senha },
      body: dados ? JSON.stringify(dados) : undefined,
    });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(corpo.erro || 'Algo deu errado.');
      e.status = r.status;
      throw e;
    }
    return corpo;
  }

  const erroPainel = (msg) => ($('#erro-painel').textContent = msg || '');

  function desenhar({ participantes, sorteado_em }) {
    const n = participantes.length;
    $('#status').innerHTML = sorteado_em
      ? `✅ <b>Sorteio feito</b> em ${new Date(sorteado_em).toLocaleString('pt-BR')} com <b>${n}</b> pessoas.<br>Avise no grupo da família para cada um entrar e ver quem tirou. Nem você consegue ver os pares por aqui.`
      : `📝 <b>${n}</b> ${n === 1 ? 'pessoa inscrita' : 'pessoas inscritas'}. Quando todo mundo entrar, toque em <b>Fazer o sorteio</b>. As inscrições fecham na hora.`;

    const ul = $('#lista');
    ul.innerHTML = '';
    for (const p of participantes) {
      const li = document.createElement('li');
      const quem = document.createElement('span');
      quem.className = 'quem';
      quem.textContent = p.nome;
      if (p.bloqueado) {
        const s = document.createElement('small');
        s.textContent = 'Bloqueado por errar o PIN';
        quem.appendChild(s);
      }
      const pin = document.createElement('button');
      pin.className = 'mini';
      pin.textContent = 'Novo PIN';
      pin.onclick = async () => {
        const novo = prompt(`Novo PIN de 4 números para ${p.nome}:`);
        if (novo === null) return;
        if (!/^\d{4}$/.test(novo)) return alert('O PIN precisa ter exatamente 4 números.');
        try {
          await api('/api/admin/novo-pin', { id: p.id, pin: novo });
          alert(`Pronto! O novo PIN de ${p.nome} é ${novo}.`);
          carregar();
        } catch (e) { erroPainel(e.message); }
      };
      li.append(quem, pin);
      if (!sorteado_em) {
        const rm = document.createElement('button');
        rm.className = 'mini perigo';
        rm.textContent = 'Remover';
        rm.onclick = async () => {
          if (!confirm(`Remover ${p.nome} do amigo secreto?`)) return;
          try { await api('/api/admin/remover', { id: p.id }); carregar(); } catch (e) { erroPainel(e.message); }
        };
        li.append(rm);
      }
      ul.appendChild(li);
    }
    if (!n) ul.innerHTML = '<li>Ninguém se inscreveu ainda.</li>';

    $('#sortear').hidden = Boolean(sorteado_em);
    $('#desfazer').hidden = !sorteado_em;
  }

  async function carregar() {
    erroPainel('');
    try {
      desenhar(await api('/api/admin/participantes'));
      $('#form-login').hidden = true;
      $('#painel').hidden = false;
      return true;
    } catch (e) {
      if (e.status === 401 || e.status === 503) {
        try { sessionStorage.removeItem(CHAVE); } catch {}
        $('#painel').hidden = true;
        $('#form-login').hidden = false;
        $('#form-login .erro').textContent = senha ? e.message : '';
      } else erroPainel(e.message);
      return false;
    }
  }

  $('#form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    senha = ev.currentTarget.elements.senha.value;
    if (await carregar()) {
      try { sessionStorage.setItem(CHAVE, senha); } catch {}
      ev.currentTarget.reset();
    }
  });

  $('#sortear').onclick = async () => {
    if (!confirm('Fazer o sorteio agora? Depois disso ninguém mais consegue se inscrever.')) return;
    try {
      await api('/api/admin/sortear', {});
      window.soltarFogos && window.soltarFogos(4000);
      carregar();
    } catch (e) { erroPainel(e.message); }
  };

  $('#desfazer').onclick = async () => {
    if (!confirm('Desfazer o sorteio? Os pares somem e as inscrições reabrem. Se alguém já viu quem tirou, vai precisar ver de novo depois do novo sorteio.')) return;
    try { await api('/api/admin/desfazer', {}); carregar(); } catch (e) { erroPainel(e.message); }
  };

  $('#atualizar').onclick = carregar;
  $('#sair').onclick = () => {
    try { sessionStorage.removeItem(CHAVE); } catch {}
    senha = '';
    $('#painel').hidden = true;
    $('#form-login').hidden = false;
  };

  if (senha) carregar();
})();

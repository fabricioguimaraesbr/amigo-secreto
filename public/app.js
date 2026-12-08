// Amigo Secreto da Família — telas de cadastro, entrada e revelação.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const CHAVE = 'amigo-secreto-sessao';

  const paineis = ['participar', 'entrar', 'aguardando', 'revelar'];
  let status = { nomes: [], sorteado: false };

  // ---------- armazenamento local (lembra a pessoa neste celular) ----------
  const lerSessao = () => {
    try { return JSON.parse(localStorage.getItem(CHAVE)) || null; } catch { return null; }
  };
  const salvarSessao = (s) => { try { localStorage.setItem(CHAVE, JSON.stringify(s)); } catch {} };
  const limparSessao = () => { try { localStorage.removeItem(CHAVE); } catch {} };

  // ---------- API ----------
  async function api(caminho, dados) {
    const opcoes = dados
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dados) }
      : {};
    let r;
    try {
      r = await fetch(caminho, opcoes);
    } catch {
      throw new Error('Sem conexão com a internet. Confira o Wi-Fi ou os dados móveis e tente de novo.');
    }
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(corpo.erro || 'Algo deu errado. Tente de novo.');
    return corpo;
  }

  // ---------- telas ----------
  function mostrar(nome) {
    for (const p of paineis) $(`#painel-${p}`).hidden = p !== nome;
    const emAbas = nome === 'participar' || nome === 'entrar';
    $('.abas').hidden = !emAbas;
    $('#bloco-ideias').hidden = emAbas;
    $$('.aba').forEach((b) => {
      const ativa = b.dataset.aba === nome;
      b.classList.toggle('ativa', ativa);
      b.setAttribute('aria-selected', String(ativa));
    });
  }

  function rolarAteCartao() {
    $('.cartao').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function escreverNome(nome) {
    $$('[data-nome]').forEach((el) => (el.textContent = nome));
  }

  function definirErro(form, msg) {
    $('.erro', form).textContent = msg || '';
  }

  function ocupado(form, sim, texto) {
    const b = $('button[type=submit]', form);
    if (sim) { b.dataset.texto = b.textContent; b.textContent = texto || 'Aguarde…'; }
    else if (b.dataset.texto) b.textContent = b.dataset.texto;
    b.disabled = sim;
  }

  // ---------- status geral ----------
  function desenharStatus() {
    const ul = $('#nomes');
    ul.innerHTML = '';
    if (!status.nomes.length) {
      const li = document.createElement('li');
      li.className = 'vazio';
      li.textContent = 'Ninguém ainda. Seja o primeiro!';
      ul.appendChild(li);
    }
    status.nomes.forEach((n, i) => {
      const li = document.createElement('li');
      li.textContent = n;
      li.style.animationDelay = `${Math.min(i * 40, 800)}ms`;
      ul.appendChild(li);
    });
    $('#contador').textContent = status.nomes.length;

    const select = $('#form-entrar select');
    const atual = select.value;
    select.length = 1;
    for (const n of status.nomes) select.add(new Option(n, n));
    select.value = atual;

    const aviso = $('#aviso');
    aviso.hidden = !status.sorteado;
    aviso.textContent = '🎉 O sorteio já foi feito! Toque em "Já participo" para descobrir quem você tirou e completar suas ideias de presente.';
    $('#form-cadastro').hidden = status.sorteado;
    $('#cadastro-fechado').hidden = !status.sorteado;
  }

  async function carregarStatus() {
    try {
      status = await api('/api/status');
      desenharStatus();
    } catch (e) {
      $('#nomes').innerHTML = `<li class="vazio">${e.message}</li>`;
    }
  }

  // ---------- depois de entrar ----------
  function preencherSugestoes(sugestoes) {
    const f = $('#form-sugestoes');
    ['s1', 's2', 's3'].forEach((n, i) => (f.elements[n].value = sugestoes[i] || ''));
  }

  function abrirResultado(dados, pinNovo) {
    escreverNome(dados.nome);
    preencherSugestoes(dados.sugestoes || []);
    $('#form-sugestoes .ok').textContent = '';
    $('#form-sugestoes .erro').textContent = '';
    const faltam = (dados.sugestoes || []).filter(Boolean).length < 3;
    $('#ideias-explica').textContent = dados.sorteado
      ? (faltam
          ? 'Faltou alguma ideia? Ainda dá tempo de completar. Escreva aqui embaixo e toque em "Salvar minhas ideias". Quem tirou você vai ver.'
          : 'Quer mudar alguma ideia? Ainda dá tempo. Quem tirou você vai ver a versão nova.')
      : 'Quer mudar ou completar suas ideias? Escreva aqui embaixo e toque em "Salvar minhas ideias".';
    if (dados.sorteado && dados.amigo) {
      $('#presente').classList.remove('aberto');
      $('#presente').hidden = false;
      $('#toque-abrir').hidden = false;
      $('#resultado').hidden = true;
      $('#amigo-nome').textContent = dados.amigo.nome;
      const ideias = $('#amigo-ideias');
      ideias.innerHTML = '';
      if (dados.amigo.sugestoes.length) {
        const t = document.createElement('p');
        t.className = 'titulo';
        t.textContent = `Ideias de presente de ${dados.amigo.nome}:`;
        ideias.appendChild(t);
        for (const s of dados.amigo.sugestoes) {
          const p = document.createElement('p');
          p.textContent = s;
          ideias.appendChild(p);
        }
      }
      mostrar('revelar');
    } else {
      $('#lembrete-pin').hidden = !pinNovo;
      $('#pin-mostrado').textContent = pinNovo || '';
      mostrar('aguardando');
    }
  }

  async function entrar(nome, pin, pinNovo, rolar = true) {
    const dados = await api('/api/entrar', { nome, pin });
    salvarSessao({ nome: dados.nome, pin });
    abrirResultado(dados, pinNovo);
    if (rolar) rolarAteCartao();
  }

  // ---------- eventos ----------
  $$('.aba').forEach((b) =>
    b.addEventListener('click', () => {
      mostrar(b.dataset.aba);
      if (b.dataset.aba === 'entrar') carregarStatus();
    })
  );

  // campos de PIN aceitam só números
  $$('.pin').forEach((inp) =>
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 4); })
  );

  $('#form-cadastro').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    const nome = f.elements.nome.value.trim();
    const pin = f.elements.pin.value;
    const sugestoes = ['s1', 's2', 's3'].map((n) => f.elements[n].value.trim());
    if (nome.length < 2) return definirErro(f, 'Escreva seu nome no primeiro campo.');
    if (!/^\d{4}$/.test(pin)) return definirErro(f, 'Invente exatamente 4 números para a sua senha.');
    if (!sugestoes.some(Boolean)) return definirErro(f, 'Escreva pelo menos uma ideia de presente.');
    definirErro(f, '');
    ocupado(f, true, 'Cadastrando…');
    try {
      await api('/api/cadastro', { nome, pin, sugestoes });
      f.reset();
      await carregarStatus();
      await entrar(nome, pin, pin);
      window.soltarFogos && window.soltarFogos(1800);
    } catch (e) {
      definirErro(f, e.message);
    } finally {
      ocupado(f, false);
    }
  });

  $('#form-entrar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    const nome = f.elements.nome.value;
    const pin = f.elements.pin.value;
    if (!nome) return definirErro(f, 'Escolha seu nome na lista.');
    if (!/^\d{4}$/.test(pin)) return definirErro(f, 'Digite os seus 4 números.');
    definirErro(f, '');
    ocupado(f, true, 'Entrando…');
    try {
      await entrar(nome, pin);
      f.reset();
    } catch (e) {
      definirErro(f, e.message);
    } finally {
      ocupado(f, false);
    }
  });

  $('#form-sugestoes').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    const sessao = lerSessao();
    const sugestoes = ['s1', 's2', 's3'].map((n) => f.elements[n].value.trim());
    definirErro(f, '');
    $('.ok', f).textContent = '';
    if (!sessao) return definirErro(f, 'Entre de novo com seu nome e seus 4 números.');
    ocupado(f, true, 'Salvando…');
    try {
      await api('/api/sugestoes', { ...sessao, sugestoes });
      $('.ok', f).textContent = '✅ Pronto, suas ideias foram salvas!';
    } catch (e) {
      definirErro(f, e.message);
    } finally {
      ocupado(f, false);
    }
  });

  $('#presente').addEventListener('click', () => {
    const presente = $('#presente');
    if (presente.classList.contains('aberto')) return;
    presente.classList.add('aberto');
    $('#toque-abrir').hidden = true;
    window.soltarFogos && window.soltarFogos(5000);
    setTimeout(() => {
      presente.hidden = true;
      $('#resultado').hidden = false;
    }, 650);
  });

  $$('[data-sair]').forEach((b) =>
    b.addEventListener('click', () => {
      limparSessao();
      mostrar(status.sorteado ? 'entrar' : 'participar');
      rolarAteCartao();
    })
  );

  // ---------- início ----------
  (async () => {
    await carregarStatus();
    const sessao = lerSessao();
    if (sessao) {
      try {
        await entrar(sessao.nome, sessao.pin, undefined, false);
        return;
      } catch {
        limparSessao();
      }
    }
    mostrar(status.sorteado ? 'entrar' : 'participar');
  })();
})();

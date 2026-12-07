// Efeitos visuais: varal de luzes, neve, contagem regressiva e fogos de artifício.
(() => {
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- varal de luzes ----
  const luzes = document.querySelector('.luzes');
  if (luzes) {
    const cores = ['#ff4d5e', '#ffd36b', '#4fe08a', '#5fb8ff', '#ff9a3c'];
    const qtd = Math.max(10, Math.round(innerWidth / 42));
    for (let i = 0; i < qtd; i++) {
      const b = document.createElement('i');
      const t = i / (qtd - 1);
      b.style.setProperty('--c', cores[i % cores.length]);
      b.style.setProperty('--y', `${10 + Math.sin(t * Math.PI) * 18}px`);
      b.style.setProperty('--a', `${(i % 5) * 0.37}s`);
      b.style.setProperty('--d', `${1.8 + (i % 3) * 0.6}s`);
      luzes.appendChild(b);
    }
  }

  // ---- contagem regressiva ----
  const contagem = document.getElementById('contagem');
  if (contagem) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const ano = hoje.getFullYear();
    const dias = (d) => Math.round((d - hoje) / 86400000);
    let natal = new Date(ano, 11, 25);
    if (dias(natal) < 0) natal = new Date(ano + 1, 11, 25);
    const anoNovo = new Date(ano + 1, 0, 1);
    const dn = dias(natal);
    const da = dias(anoNovo);
    const txtN = dn === 0 ? '🎄 <b>Feliz Natal!</b>' : `🎄 <b>${dn}</b> ${dn === 1 ? 'dia' : 'dias'} para o Natal`;
    const txtA = da === 0 || (hoje.getMonth() === 0 && hoje.getDate() === 1)
      ? `🥂 <b>Feliz ${ano}!</b>`
      : `🥂 <b>${da}</b> ${da === 1 ? 'dia' : 'dias'} para ${ano + 1}`;
    contagem.innerHTML = `<span>${txtN}</span><span>${txtA}</span>`;
  }

  // ---- neve ----
  const neve = document.getElementById('neve');
  if (neve && !reduzir) {
    const ctx = neve.getContext('2d');
    let w, h, flocos;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const iniciar = () => {
      w = neve.width = innerWidth * dpr;
      h = neve.height = innerHeight * dpr;
      const n = Math.round(Math.min(140, (innerWidth * innerHeight) / 9000));
      flocos = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        r: (Math.random() * 2.2 + 0.6) * dpr,
        v: (Math.random() * 0.6 + 0.3) * dpr,
        o: Math.random() * Math.PI * 2,
        a: Math.random() * 0.5 + 0.35,
      }));
    };
    iniciar();
    addEventListener('resize', iniciar);
    const passo = () => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flocos) {
        f.y += f.v;
        f.o += 0.012;
        f.x += Math.sin(f.o) * 0.4 * dpr;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        ctx.beginPath();
        ctx.fillStyle = `rgba(255,255,255,${f.a})`;
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  // ---- fogos de artifício (usados na revelação) ----
  const fogos = document.getElementById('fogos');
  window.soltarFogos = (duracaoMs = 4500) => {
    if (!fogos || reduzir) return;
    const ctx = fogos.getContext('2d');
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = (fogos.width = innerWidth * dpr);
    const h = (fogos.height = innerHeight * dpr);
    const cores = ['#ffd36b', '#ff4d5e', '#ffffff', '#4fe08a', '#ffe6a8', '#ff9a3c', '#5fb8ff'];
    const parts = [];
    const fim = performance.now() + duracaoMs;
    let proximo = 0;

    const explodir = (x, y) => {
      const cor = cores[Math.floor(Math.random() * cores.length)];
      const n = 70 + Math.floor(Math.random() * 40);
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n;
        const vel = (Math.random() * 3 + 2) * dpr;
        parts.push({ x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, vida: 1, cor, r: (Math.random() * 1.6 + 1.2) * dpr });
      }
      // confete dourado
      for (let i = 0; i < 18; i++) {
        parts.push({ x, y, vx: (Math.random() - 0.5) * 6 * dpr, vy: (Math.random() - 1) * 5 * dpr, vida: 1.4, cor: '#f2c46d', r: 2.4 * dpr, confete: true });
      }
    };

    const quadro = (t) => {
      if (t < fim && t > proximo) {
        explodir(w * (0.15 + Math.random() * 0.7), h * (0.12 + Math.random() * 0.35));
        proximo = t + 280 + Math.random() * 380;
      }
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.06 * dpr;
        p.x += p.vx;
        p.y += p.vy;
        p.vida -= p.confete ? 0.008 : 0.014;
        if (p.vida <= 0) { parts.splice(i, 1); continue; }
        ctx.globalAlpha = Math.min(1, p.vida);
        ctx.fillStyle = p.cor;
        ctx.beginPath();
        if (p.confete) ctx.rect(p.x, p.y, p.r * 1.6, p.r);
        else ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (t < fim || parts.length) requestAnimationFrame(quadro);
      else ctx.clearRect(0, 0, w, h);
    };
    requestAnimationFrame(quadro);
  };
})();

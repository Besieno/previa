/* Prévia de barbearia: estado ao vivo + movimento (GSAP, ScrollTrigger, SplitText, Lenis).
   Padrões portados de ~/hra-site (src/scripts/remoto/movimento.ts): gsap.matchMedia com movimento/reduzido, Lenis ligado ao ticker do GSAP,
   texto revelado com SplitText + máscara, parallax com scrub, laços que pausam fora da tela e toque do dedo com anel (clicar()).
   O HTML e o CSS já trazem o estado final de tudo; este script só anima a partir dele. Com movimento reduzido: sem GSAP, sem Lenis. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var dadosEl = document.getElementById('dados');
  var D = dadosEl ? JSON.parse(dadosEl.textContent) : null;
  var REDUZ = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Altura real da faixa do topo (pode quebrar em 2 linhas no celular) ---------- */
  var faixa = $('.faixa');
  function medirFaixa() { if (faixa) document.documentElement.style.setProperty('--faixa', faixa.offsetHeight + 'px'); }
  medirFaixa();
  window.addEventListener('resize', medirFaixa);

  /* ---------- Aberto agora / Fechado agora (fuso de Brasília) ---------- */
  var DIAS = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var hhmm = function (m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  function agoraSP() {
    // Para teste: ?agora=2026-12-14T10:30 (hora de Brasília)
    var q = new URLSearchParams(location.search).get('agora');
    var m = q && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(q);
    if (m) {
      var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
      return { dia: (d.getUTCDay() + 6) % 7, min: +m[4] * 60 + +m[5] };
    }
    var partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    var o = {};
    partes.forEach(function (p) { o[p.type] = p.value; });
    return { dia: { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }[o.weekday], min: +o.hour * 60 + +o.minute };
  }
  function intervalos(txt) {
    var r = [], re = /(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/g, m;
    while ((m = re.exec(txt || ''))) r.push([+m[1] * 60 + +m[2], +m[3] * 60 + +m[4]]);
    return r;
  }
  function calcularEstado(a) {
    var hoje = intervalos(D.horarios[DIAS[a.dia]]), i;
    for (i = 0; i < hoje.length; i++) if (a.min >= hoje[i][0] && a.min < hoje[i][1]) return { aberto: true, texto: 'Aberto agora, fecha às ' + hhmm(hoje[i][1]) };
    for (i = 0; i < hoje.length; i++) if (hoje[i][0] > a.min) return { aberto: false, texto: 'Fechado agora, abre hoje às ' + hhmm(hoje[i][0]) };
    for (var k = 1; k <= 7; k++) {
      var di = (a.dia + k) % 7, iv = intervalos(D.horarios[DIAS[di]]);
      if (iv.length) return { aberto: false, texto: 'Fechado agora, abre ' + (k === 1 ? 'amanhã' : DIAS[di]) + ' às ' + hhmm(iv[0][0]) };
    }
    return { aberto: false, texto: 'Fechado agora' };
  }
  function pintarEstado() {
    if (!D) return;
    var a = agoraSP(), e = calcularEstado(a);
    $$('[data-estado]').forEach(function (el) {
      el.setAttribute('data-aberto', e.aberto ? 'sim' : 'nao');
      var t = $('[data-estado-texto]', el);
      if (t && t.textContent !== e.texto) t.textContent = e.texto;
    });
    $$('.horas tr').forEach(function (tr) {
      if (tr.getAttribute('data-dia') === DIAS[a.dia]) tr.setAttribute('aria-current', 'date');
      else tr.removeAttribute('aria-current');
    });
  }
  pintarEstado();
  setInterval(pintarEstado, 30000);

  /* ---------- Barra do celular: aparece quando o botão da abertura sai da tela (não repete o botão no 1º quadro) ---------- */
  var barra = $('.barra-wa'), botaoHero = $('.hero .btn--cobre');
  if (barra && botaoHero && 'IntersectionObserver' in window) {
    /* some enquanto um botão de agendar já está na tela (herói ou rodapé) */
    var vistos = new Set();
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) vistos.add(x.target); else vistos.delete(x.target); });
      barra.classList.toggle('oculta', vistos.size > 0);
    }, { rootMargin: '0px 0px -72px 0px' });
    io.observe(botaoHero);
    var botaoRodape = $('.rodape .btn');
    if (botaoRodape) io.observe(botaoRodape);
  } else if (barra) barra.classList.remove('oculta');

  /* ---------- Mapa: só captura o mouse/dedo depois de um toque (não prende a rolagem) ---------- */
  var mapa = $('.onde__mapa');
  if (mapa) {
    var fr = $('iframe', mapa);
    // Visualização isolada (ex.: criação da Mesa, sandbox sem origem): o mapa do Google não carrega e ficaria em branco.
    // Nesse caso sai o iframe e entra um cartão com o link do mapa. No site publicado o iframe carrega normalmente.
    if (fr && window.origin === 'null') {
      var lk = document.querySelector('.onde a[href*="google.com/maps"], .onde a[href*="maps.app"]');
      var cartao = document.createElement('a');
      cartao.href = lk ? lk.href : fr.src; cartao.target = '_blank'; cartao.rel = 'noopener'; cartao.className = 'onde__semmapa';
      cartao.style.cssText = 'position:absolute;inset:0;display:grid;place-content:center;gap:.5rem;padding:1.5rem;text-align:center;font-weight:800;color:inherit;text-decoration:none';
      cartao.innerHTML = '<span style="font-size:1.15rem">Abrir o mapa no Google Maps</span><span style="font-weight:500;opacity:.75;font-size:.9rem">Nesta pré-visualização o mapa não carrega. No site publicado ele aparece aqui.</span>';
      fr.remove(); mapa.appendChild(cartao);
    }
    fr.style.pointerEvents = 'none';
    mapa.addEventListener('click', function () { fr.style.pointerEvents = 'auto'; });
    mapa.addEventListener('mouseleave', function () { fr.style.pointerEvents = 'none'; });
  }

  if (REDUZ || !window.gsap || !window.ScrollTrigger) return;
  window.__ok = true;

  /* =====================  MOVIMENTO  ===================== */
  var gsap = window.gsap, ScrollTrigger = window.ScrollTrigger, SplitText = window.SplitText;
  gsap.registerPlugin(ScrollTrigger, SplitText);
  ScrollTrigger.config({ ignoreMobileResize: true });

  var faixaPx = function () { return faixa ? faixa.offsetHeight : 40; };

  function iniciar() {
    var mm = gsap.matchMedia();
    mm.add({ movimento: '(prefers-reduced-motion: no-preference)', largo: '(min-width: 820px)' }, function (ctx) {
      var largo = ctx.conditions.largo;
      var limpar = [];
      if (!ctx.conditions.movimento) return;

      /* Rolagem suave (só em tela larga, como no hra-site) */
      if (largo) {
        var lenis = new window.Lenis({ lerp: 0.1, anchors: { offset: -faixaPx() } });
        var passo = function (t) { lenis.raf(t * 1000); };
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(passo);
        gsap.ticker.lagSmoothing(0);
        limpar.push(function () { gsap.ticker.remove(passo); lenis.destroy(); });
      }

      barraDeProgresso();
      abertura();
      titulos(limpar);
      entradas();
      fitas(limpar);
      servicos();
      historia(largo);
      avaliacoes();
      galeria(largo);
      ondeFica();
      pontes();
      rodape();
      imas();

      return function () { limpar.reverse().forEach(function (f) { f(); }); };
    });
    document.fonts && document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
    window.addEventListener('load', function () { ScrollTrigger.refresh(); });
  }

  /* Progresso da página: linha cobre no topo */
  function barraDeProgresso() {
    gsap.to('.progresso i', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 0.2 } });
  }

  /* 1. Abertura: o texto e a entrada são CSS (não esperam o JS); aqui entram os efeitos de rolagem */
  function abertura() {
    var hero = $('[data-hero]');
    if (!hero) return;
    var st = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };
    gsap.to('[data-hero-foto] img', { yPercent: 14, scale: 1.14, ease: 'none', scrollTrigger: st });
    gsap.to('[data-hero-conteudo]', { yPercent: -14, opacity: 0.15, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: '85% top', scrub: true } });
    gsap.to('[data-selo]', { y: -140, ease: 'none', scrollTrigger: st });
  }

  /* Texto revelado: palavras sobem por trás de uma máscara (padrão do hra-site, SplitText mask) */
  function titulos(limpar) {
    $$('[data-dividir]').forEach(function (h) {
      var s = SplitText.create(h, { type: 'words', mask: 'words', wordsClass: 'pal' });
      limpar.push(function () { s.revert(); });
      gsap.set(h, { opacity: 1 });
      gsap.from(s.words, { yPercent: 118, duration: 1.1, ease: 'power4.out', stagger: 0.07, scrollTrigger: { trigger: h, start: 'top 86%', once: true } });
    });
  }

  /* Entrada de cada bloco, escalonada pela posição entre os irmãos */
  function entradas() {
    $$('[data-rev]').forEach(function (el) {
      var tipo = el.getAttribute('data-rev');
      var idx = Array.prototype.indexOf.call(el.parentNode.children, el);
      var de = { opacity: 0, y: 46 };
      var para = { opacity: 1, y: 0, duration: 1, ease: 'power3.out', delay: Math.min(idx, 5) * 0.09, clearProps: 'transform', scrollTrigger: { trigger: el, start: 'top 90%', once: true } };
      if (tipo === 'clip') {
        de = { opacity: 1, y: 0, clipPath: 'inset(0% 0% 100% 0% round 26px)' };
        para = { opacity: 1, clipPath: 'inset(0% 0% 0% 0% round 26px)', duration: 1.3, ease: 'power4.inOut', scrollTrigger: { trigger: el, start: 'top 88%', once: true }, clearProps: 'clipPath' };
      }
      gsap.fromTo(el, de, para);
    });
  }

  /* 2. Fitas: correm sem parar e aceleram com a rolagem; pausam fora da tela */
  function fitas(limpar) {
    var area = $('[data-fitas]');
    if (!area) return;
    var itens = $$('[data-fita]').map(function (tr) {
      var dir = +tr.getAttribute('data-fita');
      var tw = gsap.fromTo(tr, { xPercent: dir < 0 ? 0 : -50 }, { xPercent: dir < 0 ? -50 : 0, duration: 38, ease: 'none', repeat: -1 });
      return tw;
    });
    var forca = 0;
    ScrollTrigger.create({ trigger: area, start: 'top bottom', end: 'bottom top', onUpdate: function (s) { forca = Math.min(6, Math.abs(s.getVelocity()) / 260); },
      onToggle: function (s) { itens.forEach(function (t) { s.isActive ? t.play() : t.pause(); }); } });
    var tick = function () { forca *= 0.93; itens.forEach(function (t) { t.timeScale(1 + forca); }); };
    gsap.ticker.add(tick);
    limpar.push(function () { gsap.ticker.remove(tick); });
  }

  /* 3. Serviços: ícone se desenha ao entrar */
  function servicos() {
    /* Sem mouse não existe hover: o cartão que passa pelo meio da tela enche de carvão sozinho */
    if (window.matchMedia('(hover: none)').matches) {
      $$('.serv').forEach(function (a) {
        ScrollTrigger.create({ trigger: a, start: 'top 62%', end: 'bottom 42%', onToggle: function (s) { a.classList.toggle('serv--ativo', s.isActive); } });
      });
    }
    $$('.serv').forEach(function (a) {
      var tracos = $$('.serv__icone path', a);
      if (!tracos.length) return;
      gsap.fromTo(tracos, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut', stagger: 0.12, delay: 0.25, clearProps: 'strokeDasharray,strokeDashoffset',
        scrollTrigger: { trigger: a, start: 'top 88%', once: true } });
    });
  }

  /* 4. História na rolagem: seção fixa com scrub; o celular conta os 3 toques e o texto do passo fica colado nele */
  function historia(largo) {
    var sec = $('[data-hist]');
    if (!sec) return;
    sec.classList.add('hist--anim');
    var telaBox = $('.cel__tela', sec), cel = $('[data-cel]', sec);
    var t1 = $('[data-tela="1"]', sec), t2 = $('[data-tela="2"]', sec), t3 = $('[data-tela="3"]', sec);
    var dedo = $('[data-dedo]', sec), botao = $('[data-botao]', sec), alvo = $('[data-alvo]', sec);
    var campo = $('[data-digita]', sec), eu = $('[data-msg-eu]', sec), ela = $('[data-msg-ela]', sec), digitando = $('[data-digitando]', sec);
    var enviar = $('[data-enviar]', sec), okAlvo = $('.l-ok', alvo);
    var passos = $$('[data-passo]', sec), barras = $$('.hist__barra i', sec);
    var texto = campo.textContent;

    // Posição do centro de um elemento dentro da tela do celular, pelo layout (ignora transform)
    function ponto(el) {
      var x = el.offsetWidth / 2, y = el.offsetHeight / 2, no = el;
      while (no && no !== telaBox) { x += no.offsetLeft; y += no.offsetTop; no = no.offsetParent; }
      return { x: x, y: y };
    }
    function montar() {
      var W = telaBox.offsetWidth, H = telaBox.offsetHeight;
      var pb = ponto(botao), pa = ponto(alvo), pe = ponto(enviar);
      var cont = { n: 0 };
      var escreve = function () { campo.textContent = texto.slice(0, Math.round(cont.n)); };
      var batida = function (tl, pos) {
        tl.to(dedo, { scale: 0.78, duration: 0.14, yoyo: true, repeat: 1, ease: 'power1.inOut' }, pos);
      };

      gsap.set([t2, t3], { xPercent: 100 });
      gsap.set(t1, { xPercent: 0, opacity: 1 });
      gsap.set(dedo, { x: W * 0.8, y: H * 1.05, opacity: 0, scale: 1 });
      gsap.set([eu, ela], { opacity: 0 });
      gsap.set(digitando, { opacity: 0 });
      gsap.set(alvo, { backgroundColor: '#FBF5EA', borderColor: 'rgba(23,20,15,.14)' });
      gsap.set(okAlvo, { opacity: 0, scale: 0.4 });
      gsap.set(passos, { opacity: 0, y: 24 });
      gsap.set(passos[0], { opacity: 1, y: 0 });
      gsap.set(barras, { '--f': 0 });
      campo.textContent = '';

      var tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: sec, start: 'top 60%', end: 'bottom top', toggleActions: 'play pause resume reset', onEnter: function (s) { var a = s.animation; a.timeScale(a.duration() / 8); } } });

      // fundo e celular se movem durante todo o pin
      tl.fromTo('[data-hist-fundo]', { xPercent: 8 }, { xPercent: -14, ease: 'none', duration: 10.5 }, 0)
        .fromTo(cel, { rotation: -3.5, y: 36, transformPerspective: 900 }, { rotation: 2.5, y: -12, ease: 'none', duration: 10.5 }, 0);

      // passo 1: o dedo chega e toca no botão
      tl.to(barras[0], { '--f': 1, ease: 'none', duration: 2.6 }, 0)
        .to(dedo, { opacity: 1, x: pb.x, y: pb.y, duration: 1.1 }, 0.25);
      batida(tl, 1.45);
      tl.fromTo(botao, { boxShadow: '0 0 0 0 rgba(201,115,58,.75)' }, { boxShadow: '0 0 0 1.5em rgba(201,115,58,0)', duration: 0.7, ease: 'power2.out' }, 1.45);

      // passo 1 -> 2: a lista de serviços entra
      tl.to(passos[0], { opacity: 0, y: -20, duration: 0.45 }, 2.55)
        .to(passos[1], { opacity: 1, y: 0, duration: 0.55 }, 2.9)
        .to(t1, { xPercent: -28, opacity: 0, duration: 0.9 }, 2.7)
        .to(t2, { xPercent: 0, duration: 0.9 }, 2.7)
        .to(barras[1], { '--f': 1, ease: 'none', duration: 2.7 }, 2.7)
        .to(dedo, { x: pa.x, y: pa.y, duration: 1.0 }, 3.6);
      batida(tl, 4.7);
      tl.to(alvo, { backgroundColor: '#C9733A', borderColor: '#C9733A', duration: 0.3 }, 4.75)
        .to(okAlvo, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(3)' }, 4.8);

      // passo 2 -> 3: a conversa abre e o texto vai sendo escrito
      tl.to(passos[1], { opacity: 0, y: -20, duration: 0.45 }, 5.5)
        .to(passos[2], { opacity: 1, y: 0, duration: 0.55 }, 5.85)
        .to(t2, { xPercent: -28, duration: 0.9 }, 5.65)
        .to(t3, { xPercent: 0, duration: 0.9 }, 5.65)
        .to(dedo, { opacity: 0, duration: 0.3 }, 5.6)
        .to(barras[2], { '--f': 1, ease: 'none', duration: 4.9 }, 5.6)
        .to(cont, { n: texto.length, ease: 'none', duration: 1.5, onUpdate: escreve }, 6.7)
        .fromTo(dedo, { x: pe.x + W * 0.25, y: pe.y + H * 0.2, opacity: 0, scale: 1 }, { x: pe.x, y: pe.y, opacity: 1, duration: 0.8 }, 8.3);
      batida(tl, 9.15);
      tl.to(enviar, { scale: 1.15, duration: 0.14, yoyo: true, repeat: 1 }, 9.2)
        .to(cont, { n: 0, ease: 'none', duration: 0.2, onUpdate: escreve }, 9.3)
        .fromTo(eu, { opacity: 0, y: 30, scale: 0.8, transformOrigin: '100% 100%' }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(2)' }, 9.35)
        .to(dedo, { opacity: 0, duration: 0.25 }, 9.5)
        .to(digitando, { opacity: 1, duration: 0.2 }, 9.9)
        .to(digitando, { opacity: 0, duration: 0.15 }, 10.7)
        .fromTo(ela, { opacity: 0, y: 24, scale: 0.85, transformOrigin: '0% 100%' }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(2)' }, 10.7)
        .to({}, { duration: 1.1 }, 11.1);
      return tl;
    }
    montar();
  }

  /* 5. Avaliações: número conta, anel e estrelas se enchem */
  function avaliacoes() {
    var val = $('[data-conta]');
    if (!val) return;
    var alvoN = +val.getAttribute('data-conta');
    var o = { n: 0 };
    val.textContent = '0';
    gsap.to(o, { n: alvoN, duration: 2.4, ease: 'power2.out', onUpdate: function () { val.textContent = Math.round(o.n); }, scrollTrigger: { trigger: val, start: 'top 82%', once: true } });
    var b = $('[data-nota]');
    var nota = b ? +b.getAttribute('data-nota') : 0;
    var ob = { n: 0 };
    if (b) gsap.to(ob, { n: nota, duration: 2.2, ease: 'power2.out', onUpdate: function () { b.textContent = ob.n.toFixed(1).replace('.', ','); }, scrollTrigger: { trigger: '.anel', start: 'top 85%', once: true } });
    var anel = $('.anel__valor');
    if (anel) {
      var v = parseFloat(getComputedStyle(anel).getPropertyValue('--v')) || 0;
      gsap.fromTo(anel, { strokeDashoffset: 100 }, { strokeDashoffset: 100 - v, duration: 2.2, ease: 'power3.out', clearProps: 'strokeDashoffset', scrollTrigger: { trigger: '.anel', start: 'top 85%', once: true } });
    }
    $$('.aval .estrelas__cheia').forEach(function (el) {
      var p = el.parentNode.style.getPropertyValue('--p') || '100%';
      gsap.fromTo(el, { width: '0%' }, { width: p, duration: 1.6, ease: 'power3.out', delay: 0.3, clearProps: 'width', scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
    });
  }

  /* 6. Galeria: foto abre com máscara, zoom na entrada, parallax por foto e colunas em velocidades diferentes */
  function galeria(largo) {
    $$('[data-foto]').forEach(function (f, i) {
      var img = $('img', f);
      gsap.fromTo(f, { opacity: 1, clipPath: 'inset(16% 10% 16% 10% round 18px)', scale: 0.93 }, { clipPath: 'inset(0% 0% 0% 0% round 18px)', scale: 1, duration: 1.3, ease: 'power3.out', clearProps: 'clipPath,scale', scrollTrigger: { trigger: f, start: 'top 90%', once: true } });
      gsap.fromTo(img, { scale: 1.28 }, { scale: 1.02, duration: 1.8, ease: 'power3.out', scrollTrigger: { trigger: f, start: 'top 90%', once: true } });
      gsap.fromTo(img, { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: f, start: 'top bottom', end: 'bottom top', scrub: true } });
      if (!largo) gsap.fromTo(f, { y: i % 2 ? 26 : -8 }, { y: i % 2 ? -26 : 8, ease: 'none', scrollTrigger: { trigger: f, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    if (largo) {
      $$('.gal__col').forEach(function (col) {
        var v = +col.getAttribute('data-col') || 0;
        gsap.fromTo(col, { y: -v * 70 }, { y: v * 70, ease: 'none', scrollTrigger: { trigger: '.gal__grade', start: 'top bottom', end: 'bottom top', scrub: true } });
      });
    }
  }

  /* 7. Onde fica: mapa abre por máscara, horários entram em fila */
  function ondeFica() {
    var f = $('.onde__mapa iframe');
    if (f) gsap.fromTo(f, { scale: 1.2 }, { scale: 1, duration: 1.8, ease: 'power3.out', scrollTrigger: { trigger: '.onde__mapa', start: 'top 88%', once: true } });
    gsap.from('.horas tr', { opacity: 0, x: -28, duration: 0.7, ease: 'power3.out', stagger: 0.07, scrollTrigger: { trigger: '.horas', start: 'top 88%', once: true } });
  }

  /* Pontes entre claro e escuro: a hachura desliza com a rolagem */
  function pontes() {
    $$('.ponte').forEach(function (p) {
      gsap.fromTo(p, { '--hx': '0px' }, { '--hx': '180px', ease: 'none', scrollTrigger: { trigger: p, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  }

  /* 8. Rodapé: o nome se enche de cobre com a rolagem */
  function rodape() {
    var n = $('[data-rodape-nome]');
    if (!n) return;
    gsap.fromTo(n, { backgroundPositionY: '0%' }, { backgroundPositionY: '100%', ease: 'none', scrollTrigger: { trigger: n, start: 'top 98%', end: 'top 62%', scrub: true } });
    gsap.from(n, { yPercent: 18, ease: 'none', scrollTrigger: { trigger: n, start: 'top bottom', end: 'top 70%', scrub: true } });
  }

  /* Botão "magnético": segue o ponteiro de leve (só mouse) */
  function imas() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    $$('[data-magnetico], .rodape .btn').forEach(function (b) {
      var x = gsap.quickTo(b, 'x', { duration: 0.5, ease: 'power3' }), y = gsap.quickTo(b, 'y', { duration: 0.5, ease: 'power3' });
      b.addEventListener('pointermove', function (e) {
        var r = b.getBoundingClientRect();
        x((e.clientX - (r.left + r.width / 2)) * 0.22);
        y((e.clientY - (r.top + r.height / 2)) * 0.32);
      });
      b.addEventListener('pointerleave', function () { x(0); y(0); });
    });
  }

  // Depois da primeira pintura (o celular não espera o GSAP medir a página inteira; ideia do hra-site)
  requestAnimationFrame(function () { setTimeout(iniciar, 0); });
})();

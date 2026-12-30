/* Dream Art — a interface (a da proposta A): o cabeçalho que encolhe ao rolar, a gaveta do menu, a
   procura e a folha (dialog nativo: o foco fica lá dentro e o Esc fecha), a capa que roda as
   coleções, o aparecer ao rolar, as pastilhas da loja, a galeria da ficha e os passos (+ / −). */
(function () {
  'use strict';
  const { $, $$, menosMovimento } = window.DA;

  /* ---------- Cabeçalho: encolhe ao rolar ---------- */
  const topo = $('#topo');
  if (topo) {
    let compacto = false;
    let pedido = false;
    const ver = () => {
      pedido = false;
      const agora = window.scrollY > 24;
      if (agora !== compacto) { compacto = agora; topo.classList.toggle('is-compacto', agora); }
    };
    window.addEventListener('scroll', () => { if (!pedido) { pedido = true; window.requestAnimationFrame(ver); } }, { passive: true });
    ver();
  }

  /* ---------- O botão flutuante do WhatsApp sai da frente dos campos da ficha ---------- */
  // No telemóvel, o botão fixo em baixo à direita tapava a ponta dos campos da personalização: sai
  // enquanto o formulário «Juntar à encomenda» está no ecrã, e volta quando se rola para fora dele.
  const whats = $('.whats');
  const formFicha = $('form.juntar');
  if (whats && formFicha && 'IntersectionObserver' in window) {
    const estreito = window.matchMedia('(max-width: 1023px)');
    let visivel = false;
    const aplicar = () => whats.classList.toggle('whats--fora', visivel && estreito.matches);
    new IntersectionObserver((entradas) => { visivel = entradas.some((e) => e.isIntersecting); aplicar(); }).observe(formFicha);
    estreito.addEventListener('change', aplicar);
  }

  /* ---------- O aviso do topo com data: sai sozinho no dia seguinte ---------- */
  $$('.aviso[data-ate]').forEach((a) => { if (window.DA.hojeLisboa() > a.dataset.ate) a.hidden = true; });

  /* ---------- Os painéis: gaveta, procura e folha ---------- */
  // Desliza ao abrir e ao fechar; o fundo escurece; um clique no fundo fecha; o foco volta ao botão
  // que o abriu. O Chrome repõe um <dialog> aberto ao voltar atrás: fecha-se à chegada.
  const origens = new WeakMap();
  const tempos = new WeakMap();
  function abrir(dialogo, origem) {
    if (!dialogo) return;
    window.clearTimeout(tempos.get(dialogo));
    if (origem) origens.set(dialogo, origem);
    if (!dialogo.open) dialogo.showModal();
    const botao = origem && origem.getAttribute('aria-controls') === dialogo.id ? origem : null;
    if (botao) botao.setAttribute('aria-expanded', 'true');
    // deixa pintar fechado e só depois desliza
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => dialogo.classList.add('is-aberta')));
    dialogo.dispatchEvent(new CustomEvent('da:aberto'));
  }
  function fechar(dialogo) {
    if (!dialogo || !dialogo.open) return;
    dialogo.classList.remove('is-aberta');
    const espera = menosMovimento.matches ? 0 : 420;
    tempos.set(dialogo, window.setTimeout(() => { if (dialogo.open) dialogo.close(); }, espera));
  }
  $$('dialog').forEach((d) => {
    if (d.open) d.close();
    d.addEventListener('cancel', (ev) => { ev.preventDefault(); fechar(d); });
    d.addEventListener('click', (ev) => {
      if (ev.target === d) { fechar(d); return; }
      if (ev.target.closest('[data-fechar]')) fechar(d);
    });
    d.addEventListener('close', () => {
      d.classList.remove('is-aberta');
      $$(`[aria-controls="${d.id}"]`).forEach((b) => b.setAttribute('aria-expanded', 'false'));
      const o = origens.get(d);
      if (o && document.contains(o)) o.focus({ preventScroll: true });
      d.dispatchEvent(new CustomEvent('da:fechado'));
    });
  });
  window.addEventListener('pageshow', (ev) => { if (ev.persisted) $$('dialog[open]').forEach((d) => d.close()); });
  const gaveta = $('#gaveta');
  const procura = $('#procura');
  const botaoMenu = $('#abrir-menu');
  const botaoProcura = $('#abrir-procura');
  if (botaoMenu) botaoMenu.addEventListener('click', () => abrir(gaveta, botaoMenu));
  if (botaoProcura) botaoProcura.addEventListener('click', () => abrir(procura, botaoProcura));
  window.DA.paineis = { abrir, fechar };

  /* ---------- Capa: as coleções que rodam ---------- */
  const capa = $('.capa');
  const slides = capa ? $$('.capa__slide', capa) : [];
  if (capa && slides.length > 1) {
    const abas = $$('.capa__aba', capa);
    const pausa = $('.capa__pausa', capa);
    const PASSO = 5500; // um pouco mais rápido do que os 7 s de antes (o Renato, 9 nov 2026)
    let atual = 0;
    let relogio = 0;
    let resta = PASSO; // o que falta ao diapositivo de agora: parar e retomar não volta a contar do zero
    let desde = 0; // quando o relógio arrancou
    let comecou = false; // a barra só anda depois de a passagem ter arrancado uma vez
    let parado = menosMovimento.matches; // com movimento reduzido não roda sozinha
    let suspenso = false;
    capa.style.setProperty('--passo', `${PASSO}ms`);

    const mostrar = (i, porToque) => {
      window.clearTimeout(relogio); relogio = 0; resta = PASSO;
      atual = (i + slides.length) % slides.length;
      slides.forEach((s, n) => {
        const ativo = n === atual;
        s.classList.toggle('is-ativo', ativo);
        if (ativo) s.removeAttribute('inert'); else s.setAttribute('inert', '');
      });
      abas.forEach((a, n) => a.setAttribute('aria-current', n === atual ? 'true' : 'false'));
      // reinicia a barra de progresso
      const barra = $('.capa__barra i', abas[atual]);
      if (barra) { barra.style.animation = 'none'; void barra.offsetWidth; barra.style.animation = ''; }
      if (porToque) programar();
    };
    /* Pára e retoma no ponto onde estava: guarda o que falta, e a barra fica parada (is-suspensa) em vez
       de voltar ao princípio. */
    const programar = () => {
      const agora = performance.now();
      if (relogio) { window.clearTimeout(relogio); relogio = 0; resta = Math.max(0, resta - (agora - desde)); }
      // também não roda por trás de um painel aberto
      const vai = !parado && !suspenso && !$('dialog[open]');
      if (vai) comecou = true;
      capa.classList.toggle('is-a-passar', comecou);
      capa.classList.toggle('is-suspensa', comecou && !vai);
      if (vai) { desde = agora; relogio = window.setTimeout(() => { relogio = 0; mostrar(atual + 1); programar(); }, resta); }
    };
    const desenharPausa = () => {
      pausa.setAttribute('aria-pressed', parado ? 'true' : 'false');
      pausa.setAttribute('aria-label', parado ? 'Retomar a passagem das coleções' : 'Parar a passagem das coleções');
    };
    abas.forEach((a, n) => a.addEventListener('click', () => mostrar(n, true)));
    pausa.addEventListener('click', () => { parado = !parado; if (!parado) suspenso = false; desenharPausa(); programar(); });
    desenharPausa();
    /* Pára enquanto o rato está na capa (no botão de pausa também), ou o foco do teclado (:focus-visible),
       e quando o separador está escondido; ao sair, continua de onde estava. Só o rato: no telemóvel, um toque dava «mouseenter» sem o «mouseleave», e a capa
       ficava parada de vez. */
    capa.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') { suspenso = true; programar(); } });
    capa.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') { suspenso = false; programar(); } });
    const peloTeclado = (el) => { try { return el.matches(':focus-visible'); } catch (_) { return true; } }; // Safari < 15.4
    capa.addEventListener('focusin', (ev) => { if (peloTeclado(ev.target)) { suspenso = true; programar(); } });
    capa.addEventListener('focusout', (ev) => { if (!capa.contains(ev.relatedTarget)) { suspenso = false; programar(); } });
    document.addEventListener('visibilitychange', () => { suspenso = document.hidden; programar(); });
    $$('dialog').forEach((d) => { d.addEventListener('close', programar); d.addEventListener('da:aberto', () => window.setTimeout(programar, 0)); });
    if (menosMovimento.addEventListener) menosMovimento.addEventListener('change', (ev) => { parado = ev.matches; desenharPausa(); programar(); });
    programar();
  }

  /* ---------- Aparecer ao rolar (só o que começa abaixo do primeiro ecrã) ---------- */
  if ('IntersectionObserver' in window && !menosMovimento.matches) {
    const alto = window.innerHeight;
    const porVer = $$('.revela').filter((el) => el.getBoundingClientRect().top > alto);
    const observador = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('revelado');
        en.target.classList.remove('por-revelar');
        observador.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    porVer.forEach((el) => { el.classList.add('por-revelar'); observador.observe(el); });
  }

  /* ---------- Loja: no telemóvel, a pastilha do separador aberto fica à vista ---------- */
  const fila = $('.pastilhas ul');
  const aberta = fila && $('[aria-current="page"]', fila);
  if (aberta && fila.scrollWidth > fila.clientWidth) {
    const li = aberta.parentElement;
    fila.scrollLeft = li.offsetLeft - (fila.clientWidth - li.offsetWidth) / 2;
  }

  /* ---------- Galeria da ficha: as miniaturas escolhem a fotografia ---------- */
  $$('[data-galeria]').forEach((g) => {
    const pista = $('.galeria__pista', g);
    const minis = $$('[data-foto]', g);
    if (!minis.length) return;
    minis.forEach((b) => b.addEventListener('click', () => {
      pista.scrollTo({ left: Number(b.dataset.foto) * pista.clientWidth, behavior: menosMovimento.matches ? 'auto' : 'smooth' });
    }));
    pista.addEventListener('scroll', () => {
      const i = Math.round(pista.scrollLeft / pista.clientWidth);
      minis.forEach((b, n) => (n === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    }, { passive: true });
  });

  /* ---------- Os passos (+ / −) dos formulários de juntar ---------- */
  // Os das linhas da encomenda são do carrinho (data-linha).
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-passo] [data-mais], [data-passo] [data-menos]');
    if (!b) return;
    const input = $('input', b.closest('[data-passo]'));
    const minimo = Number(input.min) || 1;
    const n = Math.min(999, Math.max(minimo, (parseInt(input.value, 10) || minimo) + (b.hasAttribute('data-mais') ? 1 : -1)));
    input.value = n;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  /* ---------- A data da celebração: escreve-se dd/mm/aaaa, ou escolhe-se no calendário ---------- */
  // O campo é de texto: a data aparece sempre como em Portugal, seja qual for a língua do browser (o
  // <input type="date"> mostrava «mm/dd/yyyy» no Chrome em inglês, e no Safari o dia de hoje a cinzento,
  // como se já estivesse escolhido). O calendário é o do telemóvel ou do computador: um <input
  // type="date"> invisível por cima do ícone, sem os dias que já passaram.
  function ligarDatas(raiz = document) {
    $$('[data-data]', raiz).forEach((caixa) => {
      if (caixa.dataset.ligada) return;
      caixa.dataset.ligada = '1';
      const { hojeLisboa, isoDe, dataCurta } = window.DA;
      const texto = $('input[type="text"]', caixa);
      const nativa = $('input[type="date"]', caixa);
      // a barra entra sozinha depois do dia e do mês (só a escrever no fim)
      texto.addEventListener('input', (ev) => {
        if (ev.inputType !== 'insertText' || texto.selectionStart !== texto.value.length) return;
        let v = texto.value.replace(/\/{2,}/g, '/');
        if (/^\d{2}$|^\d{1,2}\/\d{2}$/.test(v)) v += '/';
        if (v !== texto.value) texto.value = v;
      });
      texto.addEventListener('blur', () => { const iso = isoDe(texto.value); if (iso) texto.value = dataCurta(iso); });
      const preparar = () => { nativa.min = hojeLisboa(); nativa.value = isoDe(texto.value) || ''; };
      nativa.addEventListener('pointerdown', (ev) => {
        preparar();
        // sem showPicker, o rato só punha o cursor no campo invisível: vai para o de texto
        if (typeof nativa.showPicker !== 'function' && ev.pointerType === 'mouse') { ev.preventDefault(); texto.focus(); }
      });
      nativa.addEventListener('focus', preparar);
      nativa.addEventListener('click', () => {
        if (typeof nativa.showPicker === 'function') { try { nativa.showPicker(); } catch (_) { /* o browser abre-o sozinho */ } }
      });
      const escolhida = () => {
        if (!nativa.value) return;
        texto.value = dataCurta(nativa.value);
        texto.dispatchEvent(new Event('input', { bubbles: true }));
      };
      nativa.addEventListener('input', escolhida);
      nativa.addEventListener('change', escolhida);
    });
  }
  ligarDatas();
  window.DA.ligarDatas = ligarDatas;
})();

/* ——— assinatura-r-digital 1.5.0: vem de ~/Websites/_ferramentas/assinatura-r-digital; atualiza-se com o instalar.mjs de lá ——— */
/* No iPhone, por trás da barra do Safari vê-se a página até ao fundo do ecrã; por baixo do fim dela, só a cor de fundo da página: a faixa parecia cortada.
   Ao chegar devagar, o fundo da página passa a ser o da faixa, e a cor de sempre fica por cima dele, numa imagem lisa: à vista não muda nada, e por baixo
   da faixa a cor segue. Mas o Safari mostra o fundo em tudo o que ainda não pintou, e mudá-lo obriga-o a pintar tudo: num impulso, o ecrã ficava escuro 0,1 s.
   Por isso, num impulso até ao fim, e com a página parada nele, a cor vem de uma tira fixa de 12 px, que o Safari estica até ao fundo do ecrã.
   Nos outros programas do iPhone, e com ele deitado, em que os lados também mostram o fundo, há só a tira, que entra quando a faixa a tapa. Por baixo da
   faixa vai mais um bocado da mesma cor, que só se vê no ressalto. Num rodapé em cartão não faz nada.
   Em todos os aparelhos, o <html> tem a classe assinatura-rd-rodape enquanto o rodapé está no ecrã, e assinatura-rd-vista enquanto está a faixa: com a
   primeira sai a barra de compra, com a segunda desviam-se os botões. O ponto e vírgula do princípio separa-o do que o site tiver antes. */
;(function () {
  var html = document.documentElement, body = document.body, faixa = document.querySelector('.assinatura-rd'), rodape, safari, tira, cauda, cimo, pagina = '', escrito, fechada = false, posta = false, dentro = false,
    suja = false, olhou = -1e3, prazo = 0, vez, desce = false, calmo = true, pressa = 0, sobe = 0, toques, andou, dedo, passos = [[0, 0]], seguidas = 0, impulso = 0, partida = 0, tocou = 0, entrada = 0, vem, calma,
    capa, menu, corDoMenu, atento, quadro, espera;
  if (!faixa || !window.IntersectionObserver) return;
  rodape = faixa.closest('footer') || faixa;
  function diz(quem, classe) { new IntersectionObserver(function (es) { html.classList.toggle(classe, es[es.length - 1].isIntersecting); }).observe(quem); }
  diz(faixa, 'assinatura-rd-vista');
  if (!window.CSS || !CSS.supports('-webkit-touch-callout', 'none')) return diz(rodape, 'assinatura-rd-rodape'); // no iPhone é o ver() que a põe
  safari = /iPhone.+Version\/(2[6-9]|[3-9]\d)\./.test(navigator.userAgent); // o Safari com a barra por cima da página: desde o iOS 26
  // a cor de um elemento tal como se vê: o véu dele por cima do que tiver atrás
  function cor(e) {
    var soma = [0, 0, 0], falta = 1, c, n, k, i;
    for (; falta > .001; e = e && e.parentElement) {
      c = e === body && pagina || (e ? getComputedStyle(e).backgroundColor : 'rgb(255, 255, 255)');
      n = (c.match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number); k = /^rgb/.test(c) ? 1 : /^color\(srgb /.test(c) ? 255 : 0;
      if (!k || n.length < 3) return '';
      if (n.length < 4) n[3] = 1;
      for (i = 0; i < 3; i++) soma[i] += n[i] * k * n[3] * falta;
      falta *= 1 - n[3];
    }
    return 'rgb(' + soma.map(Math.round).join(', ') + ')';
  }
  // o que está preso a uma altura do ecrã, de lado a lado: é a meio dela que o Safari lê
  function largo(e) { return e.offsetWidth >= innerWidth * .9; }
  function preso(e) { return largo(e) && /fixed|sticky/.test(getComputedStyle(e).position); }
  function presoEm(y) { for (var e = document.elementFromPoint(innerWidth / 2, y); e; e = e.parentElement) if (e !== tira && preso(e)) return e; }
  // A faixa da hora é ele que a pinta, com a cor do que estiver preso no cimo. Mas se essa cor for meio transparente, ou se houver desfoque, entra nela a do
  // fundo da página: enquanto essa for a da faixa, uma peça que não se vê, por cima do cabeçalho, dá-lhe a cor que lá estava. Por baixo de um menu aberto, não.
  // Num cabeçalho sem cor nenhuma ele não a pinta (vê-se a página a passar), e a peça não entra
  function doCimo() {
    var e = document.elementFromPoint(innerWidth / 2, 4), z = 'auto', turva, c, s;
    if (!presoEm(4)) e = [].find.call(document.querySelectorAll('header'), function (h) { var r = h.getBoundingClientRect(); return preso(h) && r.top < 4 && r.bottom > 4; }); // não se deixa tocar
    for (;; e = e.parentElement) {
      if (!e || e === body) return;
      s = getComputedStyle(e);
      if ((s.backdropFilter || s.webkitBackdropFilter || 'none') !== 'none') turva = true;
      else if (!c && largo(e) && !/, 0\)$/.test(s.backgroundColor)) c = e;
      if ((turva || c) && preso(e)) break;
    }
    if (!turva && /^rgb\(/.test(getComputedStyle(c).backgroundColor)) return;
    cimo.style.backgroundColor = cor(turva ? body : c);
    for (; e; e = e.parentElement) if ((s = getComputedStyle(e).zIndex) !== 'auto') z = s;
    cimo.style.zIndex = z; cimo.style.display = 'block';
  }
  // Por baixo do fim da página o Safari mostra a cor do <body> por cima da do <html>, e às imagens não liga: por isso a cor de sempre passa a imagem, no
  // <html>, que fica atrás de tudo
  function fundo(c) {
    var i = getComputedStyle(html).backgroundImage, d = c && cor(body), h = html.style, b = body.style;
    if (!c === !pagina || c && !d) return;
    cimo.style.display = 'none';
    if (c) { doCimo(); escrito = [h.backgroundColor, h.backgroundImage, b.backgroundColor]; }
    pagina = d;
    h.backgroundColor = c || escrito[0]; b.backgroundColor = c ? 'transparent' : escrito[2];
    h.backgroundImage = c ? (i === 'none' ? '' : i + ', ') + 'linear-gradient(' + d + ', ' + d + ')' : escrito[1];
  }
  // A tira entra na página e sai dela (display), e não só da vista: o Safari só torna a ler o que está fixo na borda de baixo quando uma peça fixa entra ou sai
  function por(c) {
    tira.style.display = 'none';
    if (!c) return;
    tira.getBoundingClientRect(); tira.style.backgroundColor = c; tira.style.display = 'block';
  }
  function presa() { return !!presoEm(innerHeight - 4); }
  // Uma barra de compra ou um aviso que saem a deslizar continuam a existir, e o Safari guardava a cor deles por trás da barra dele. Com o sítio livre, e fora
  // do ressalto (onde não lê), a tira entra um instante com a cor do que lá está a passar e sai: ele larga a cor, e torna a ver-se a página. Se ela for a
  // caminho do fim num impulso, espera: a tira vai entrar para ficar, e faz o mesmo
  function larga() {
    cancelAnimationFrame(vez); if (!posta) por(''); prazo = performance.now() + 2000;
    vez = requestAnimationFrame(function tenta() {
      if (!dentro || posta) return;
      if (presa() || pressa > 4 && entrada < 1 / 0 || scrollY > html.scrollHeight - innerHeight + .5) { if (performance.now() < prazo) vez = requestAnimationFrame(tenta); return; }
      por(cor([faixa, rodape].filter(function (e) { return e.getBoundingClientRect().top < innerHeight + 30; })[0] || body));
      vez = requestAnimationFrame(function () { if (posta) return; por(''); suja = presa(); if (suja) vez = requestAnimationFrame(tenta); });
    });
  }
  // De pé, no Safari, de onde vem a cor: 1 do fundo da página, 2 da tira, 0 de lado nenhum. Até 4 px por ms é o fundo, que só muda com o rodapé a entrar (ou
  // um pouco antes, se ele for baixo): o que aparece por pintar enquanto o Safari pinta tudo outra vez já é o rodapé, e não a página clara
  function sitio(falta, vista, ressalta) {
    var ja = posta ? 2 : pagina ? 1 : 0, livre = scrollY > 0 || !scrollY && (calmo || desce); // em cima, ao puxar a página para baixo, também se vê o fundo
    if (ressalta) return ja || 1; // aqui o Safari não lê a tira: não se troca nada
    if (calmo) return falta > 160 ? 0 : falta > 1 && livre ? 1 : 2;
    if (desce) return ja || (pressa > 4 ? performance.now() > entrada ? 2 : 0 : vista || falta < pressa * 150 + 130 ? 1 : 0);
    // a subir devagar, já é o fundo; num impulso, é a tira até o fim da página sair de trás da barra
    return !ja || falta > 160 ? 0 : livre && sobe < (posta ? .5 : 2) ? 1 : falta < 120 ? 2 : 0;
  }
  function ver() {
    var f = faixa.getBoundingClientRect(), topo = rodape.getBoundingClientRect().top, alto = html.scrollHeight, dePe = safari && innerHeight > innerWidth, t = performance.now(), tapada = f.top <= innerHeight - 11.5, c,
      fecha = f.bottom + scrollY >= alto - 1 && f.width >= html.clientWidth - 1, // a faixa tem de fechar a página, de lado a lado
      lugar = !fecha ? 0 : dePe ? sitio(f.bottom - innerHeight, topo - pressa * 40 < innerHeight, scrollY > alto - innerHeight + .5) : tapada ? 2 : 0, quer = lugar > 1,
      entra = dePe && quer || topo - pressa * 120 < innerHeight && (dentro || !dePe || pressa <= 4 || entrada === 1 / 0); // com a tira a caminho, é quando ela entrar
    if (safari && !suja && (entra !== dentro || t - olhou > 250)) { olhou = t; suja = presa(); }
    if (entra !== dentro) { // já, e não quando o observador avisar: a barra de compra tem de largar o sítio antes de o Safari ler
      html.classList.toggle('assinatura-rd-rodape', dentro = entra);
      if (suja && entra) larga();
    }
    c = fecha ? cor(faixa) : '';
    fundo(lugar === 1 ? c : '');
    if (fecha !== fechada || quer !== posta) { cauda.style.color = c; cauda.style.display = c ? 'block' : 'none'; } // a cauda está sempre posta: a meio de um impulso, o Safari já não a mostrava a tempo
    fechada = fecha;
    if (quer === posta) return;
    posta = quer; por(quer ? c : '');
    if (safari && !quer) { suja = presa(); if (suja && dentro) larga(); }
  }
  function peca(nome, onde) { var e = document.createElement('i'); e.className = 'assinatura-rd__' + nome; e.setAttribute('aria-hidden', 'true'); e.style.display = 'none'; return onde.appendChild(e); }
  tira = peca('tira', faixa); cauda = peca('cauda', faixa); cimo = peca('cimo', body);
  new IntersectionObserver(ver, { threshold: [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1] }).observe(rodape);
  addEventListener('resize', ver);
  // Num impulso forte, o Safari só diz por onde vai a página de 100 em 100 ms, ou menos vezes ainda: a primeira notícia já vinha do fim. Por isso conta-se com a
  // pressa e faz-se a conta às horas: um impulso a tantos px por ms ainda anda 499 vezes isso, sempre a abrandar. A tira entra com o rodapé, mas nunca mais de
  // 0,2 s nem menos de 0,11 s antes de a página chegar ao fim. Se afinal ela parar antes, volta tudo atrás; acabado de largar o dedo espera-se mais, que com o
  // telemóvel ocupado ela pode demorar a mexer-se
  function corre(v, largou) {
    var t = performance.now(), x, fim;
    function hora(d) { return d <= 0 ? t : d < x ? t + Math.log(x / (x - d)) * 499 : 1 / 0; } // a que horas já terá andado d px
    calmo = false; pressa = Math.max(0, Math.min(v, 12)); sobe = Math.max(0, -v); x = pressa * 499; fim = hora(faixa.getBoundingClientRect().bottom - innerHeight);
    entrada = Math.max(fim - 200, Math.min(fim - 110, hora(rodape.getBoundingClientRect().top - innerHeight)));
    ver(); clearTimeout(vem); clearTimeout(calma);
    if (entrada > t && entrada < t + 300) vem = setTimeout(ver, entrada - t + 5); // mais do que isto sem notícias é a página que ainda não arrancou
    calma = setTimeout(function () { clearTimeout(vem); calmo = true; pressa = sobe = 0; ver(); }, Math.abs(v) > 1 ? largou ? 1000 : 400 : 200);
  }
  // Sem dedo há pouco tempo, é a própria página que anda: ao deslizar, com um link do menu, avisa a cada desenho; um salto de uma vez só não tem pressa.
  // A pressa mede-se em 60 ms, ou na última notícia se vier de mais longe: entre duas seguidas, um atraso do telemóvel fazia-a parecer metade, ou o dobro.
  // Depois de um impulso do dedo há uma conta mais segura, que não depende das horas: por cada 499 px andados perdeu 1 px por ms. Vale a maior das duas
  addEventListener('scroll', function () {
    var t = performance.now(), u = passos[passos.length - 1], d = scrollY - u[1], w = impulso - (scrollY - partida) / 499, a, v;
    passos = passos.filter(function (x) { return x === u || t - x[0] < 60 && (u[1] - x[1]) * d > 0; }).concat([[t, scrollY]]);
    a = passos[0]; v = (scrollY - a[1]) / Math.max(16, Math.min(t - a[0], calmo ? 100 : 400)); // parada, não se sabe quando arrancou
    if (d && !toques && u[1] >= 0 && u[1] <= html.scrollHeight - innerHeight) desce = d > 0; // o regresso de um ressalto não conta
    if (!toques && t - Math.max(u[0], tocou) > 1500) dedo = false;
    seguidas = t - u[0] < 40 ? seguidas + 1 : 0;
    if (d && (dedo || seguidas > 1)) corre(w * impulso > 0 && w / v > 1 ? w : v); else ver();
  }, { passive: true });
  if (safari) ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (nome, i) {
    addEventListener(nome, function (e) {
      var y = i < 2 ? e.touches[0].clientY : 0, d, a; // o clientY, que é a posição do dedo no ecrã: o pageY e o screenY andam com a página
      if (i < 1) { toques = []; andou = false; dedo = true; impulso = 0; }
      if (i < 2) {
        toques = (toques || []).concat([[e.timeStamp, y]]).slice(-6); d = toques[0][1] - y;
        if (Math.abs(d) <= 10) return; // um dedo a tremer
        andou = true; desce = d > 0;
      }
      a = (toques || []).filter(function (x) { return e.timeStamp - x[0] < 100; }); if (i > 1) toques = null; tocou = performance.now(); partida = scrollY;
      dedo = i < 2 || i < 3 && andou; // um toque num link não é impulso: o salto que se segue é da própria página
      impulso = dedo && a[1] ? (a[0][1] - a[a.length - 1][1]) / Math.max(16, e.timeStamp - a[0][0]) : 0;
      if (andou) corre(impulso, i > 1);
    }, { passive: true });
  });
  // Um menu que vai de cima a baixo do ecrã fica com a cor que o Safari já tiver para a borda de baixo, em vez de lhe dar a dele: aberto no fim da página, ficava
  // por baixo dele uma barra da cor da faixa. E se só mudar de sítio ou de opacidade, sem entrar na página nem sair dela, o Safari nem torna a ler. Por isso,
  // depois de cada toque olha-se para a borda e, no desenho em que o menu lá chega, entra por cima dele uma peça da cor dele, que não se vê nem se deixa tocar:
  // a essa o Safari lê-a sempre. Quando o menu já não se vê, a peça sai, e ele torna a ler o que lá estava.
  // O visto() diz se um menu chega à borda, a meio dela, e se tem mais do que tanto de opacidade. O elementFromPoint não chega para isso: num <dialog>, também dá
  // com o véu que ele põe à volta, e não dá com um menu que, ao fechar, já não se deixa tocar
  function visto(e, tanto) {
    var r = e.getBoundingClientRect(), s = getComputedStyle(e), x = innerWidth / 2, y = innerHeight - 4;
    if (r.left > x || r.right < x || r.top > y || r.bottom < y || s.visibility !== 'visible') return;
    if (s.clipPath !== 'none' && s.pointerEvents !== 'none' && !e.contains(document.elementFromPoint(x, y))) return; // um que se feche em círculo larga a borda antes de sair
    for (y = 1; e; e = e.parentElement) y *= getComputedStyle(e).opacity;
    return y > tanto;
  }
  function alto(e) { return e.offsetHeight > innerHeight * .8; }
  function tapa() {
    for (var e = document.elementFromPoint(innerWidth / 2, innerHeight - 4), c, s; e; e = e.parentElement) {
      s = getComputedStyle(e);
      if (!c && e.offsetWidth > innerWidth / 2 && /^rgb\(|^color\([^/]+$|[,/] 0?\.9\d*\)$/.test(s.backgroundColor)) c = e; // um véu, que deixa ver a página, não conta
      // preso ao ecrã, ou pendurado de um cabeçalho que o está; uma secção que pare a meio da página (sticky, da altura do ecrã) não é um menu
      if (c && (s.position === 'fixed' || s.position === 'sticky' && !alto(e) && alto(c))) return (alto(e) || alto(c)) && visto(c, .5) && { menu: c, cor: cor(c) };
    }
  }
  // Por cima de um <dialog> só fica o que está dentro dele (um popover também ficaria, mas o Safari não o lê). O estilo vai aqui, para o do menu não lhe chegar
  function cobre(c) {
    corDoMenu = c;
    if (capa) capa.remove();
    if (!c) return;
    capa = peca('capa', menu.closest('dialog') || body);
    capa.style.cssText = ['all:initial', 'position:fixed', 'inset:auto 0 0', 'z-index:2147483647', 'height:12px', 'pointer-events:none', '-webkit-background-clip:text', 'background-clip:text', 'background-color:' + c, ''].join('!important;');
  }
  function olha() {
    var t = tapa();
    if (t && t.cor) { if (t.menu !== menu || t.cor !== corDoMenu) { menu = t.menu; cobre(t.cor); } } else if (menu && !visto(menu, .05)) { menu = null; cobre(''); }
    clearTimeout(espera); cancelAnimationFrame(quadro);
    if (performance.now() < atento) quadro = requestAnimationFrame(olha); else if (menu) espera = setTimeout(olha, 150); // com ele aberto, para o caso de se fechar sem um toque
  }
  if (safari) addEventListener('click', function () { atento = performance.now() + 1500; cancelAnimationFrame(quadro); quadro = requestAnimationFrame(olha); }, true);
  // acabou de sair o que estava fixo por cima: o Safari tem de tornar a ler
  addEventListener('transitionend', function (e) {
    var q = e.target;
    if (q.nodeType !== 1 || getComputedStyle(q).position !== 'fixed') return;
    if (posta) por(cor(faixa));
    else if (safari && q.offsetWidth >= innerWidth * .9 && q.getBoundingClientRect().top > innerHeight / 2) { suja = true; larga(); }
  });
})();
/* ——— fim da assinatura-r-digital ——— */

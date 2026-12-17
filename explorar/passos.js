/* ============================================================
   passos.js  ·  motor do bloco em passos, um por tela

   Vanilla, zero dependência. Entra com defer no _passos.html.

   Nomenclatura: a SALA é o conjunto grande (sala 1, o terreno;
   sala 2, por trás da tela); cada página é um BLOCO dela.

   O conteúdo mora todo no HTML: cada <section class="passo"
   data-tipo="..."> é um passo, na ordem em que aparece. O motor
   só conta os passos, mostra um por vez, enche a barra e cuida do
   botão de avançar. Montar bloco novo é escrever passos, não mexer
   aqui.

   Tipos de passo e o que cada um faz com o "avançar":
     entrada   só apresenta; o botão vira "começar"
     texto     prosa; avançar sempre livre
     pergunta  opções; avançar TRAVA até responder
     revelar   dúvida + resposta escondida; avançar TRAVA até abrir
     tarefa    faça agora com botão "fiz"; avançar livre (a pessoa
               pode não ter como fazer agora)
     decisao   e aí, o que você faz; avançar TRAVA até escolher
     golpe     ache o golpe; avançar TRAVA até achar todos os sinais
               (também serve pras "pistas" do bloco da coincidência)
     catraca   sites que deixam crachás no navegador; TRAVA até
               visitar todos
     feed      mini-feed que se rearruma; data-modo="parei" TRAVA até
               parar em 2 posts, data-modo="dias" TRAVA até avançar
               30 dias
     leilao    leilão relâmpago animado; TRAVA até ver uma vez
     painel    checklist que acende luzes; avançar livre
     medidor   medidor de senha, tudo local; avançar livre
     pedido    ida e volta de um pedido ao servidor (200 ou 404);
               TRAVA até ver um dos dois
     palpite   a próxima palavra; TRAVA até tocar numa palavra ou
               ver como a IA faria
     vitoria   tela final: grava a conclusão, acende a estrela e
               troca o avançar pelos botões de saída

   Progresso: mesma chave e mesmo formato da HUB (textos.trilha.v1,
   {s1:true,...}). A identidade vem do data-sala do <body>: s1 a s9
   são os blocos da sala 1 (ids antigos, não mudam), s2b1 a s2b6 os
   da sala 2, s3b1 a s3b10 os da sala 3, s4b1 a s4b8 e s5b1 a s5b8 os
   das salas 4 e 5.
   ============================================================ */
(function(){
  'use strict';

  /* ---------- idioma ----------
     Os textos que o script escreve na tela ficam aqui, por idioma. Quem
     escolhe é o lang do <html>: "en" nas páginas de /en/, português no
     resto. O progresso (localStorage) é o mesmo nos dois. */
  var TXT = {
    pt: {
      passo: 'passo {i} de {n}', comecar: 'começar', avancar: 'avançar',
      lugar: '1 lugar', lugares: '{n} lugares',
      parei: '✓ parei', subiu: 'Subiu: {tema}.',
      tempos: ['menos de um segundo', 'alguns segundos', 'alguns minutos', 'algumas horas', 'alguns dias', 'alguns meses', 'alguns anos', 'séculos', 'milhares de anos ou mais'],
      digite: 'digite pra ver', caractere: '1 caractere', caracteres: '{n} caracteres',
      comum: 'Está na lista das senhas mais usadas: é das primeiras que um golpista tenta.',
      curta: 'Tem menos de 15 caracteres, o mínimo que o NIST pede quando a senha é a única proteção.',
      voz: '{n} caracteres, pra adivinhar: {t}. ',
      embreve: 'em breve'
    },
    en: {
      passo: 'step {i} of {n}', comecar: 'start', avancar: 'next',
      lugar: '1 place', lugares: '{n} places',
      parei: '✓ stopped', subiu: 'Moved up: {tema}.',
      tempos: ['less than a second', 'a few seconds', 'a few minutes', 'a few hours', 'a few days', 'a few months', 'a few years', 'centuries', 'thousands of years or more'],
      digite: 'type to see', caractere: '1 character', caracteres: '{n} characters',
      comum: "It's on the list of most-used passwords: it's one of the first a scammer tries.",
      curta: 'It has fewer than 15 characters, the minimum NIST asks for when the password is the only protection.',
      voz: '{n} characters, to guess: {t}. ',
      embreve: 'coming soon'
    }
  };
  var L = TXT[(document.documentElement.lang || '').toLowerCase().indexOf('en') === 0 ? 'en' : 'pt'];
  function diz(molde, dados){
    return molde.replace(/\{(\w+)\}/g, function(m, k){ return dados[k]; });
  }

  /* com JS ligado, o CSS esconde tudo que não é o passo ativo.
     Sem JS, a sala aparece inteira, empilhada, e ainda se lê. */
  document.documentElement.classList.add('js');

  var passos = [].slice.call(document.querySelectorAll('.passo'));
  if(!passos.length) return;
  var n = passos.length;

  var barra = document.querySelector('.barra');
  var barraFill = barra ? barra.querySelector('i') : null;
  var contagem = document.querySelector('.contagem');
  var avancar = document.querySelector('[data-avancar]');
  var voltar = document.querySelector('[data-voltar]');
  var fim = document.querySelector('.fim');
  if(!avancar) return;

  var atual = -1;
  var liberado = Object.create(null);   /* índice -> true quando o passo travado foi cumprido */
  var TRAVA = {pergunta:1, revelar:1, decisao:1, golpe:1, catraca:1, feed:1, leilao:1, pedido:1, palpite:1};
  var reduzMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function tipo(p){ return p.getAttribute('data-tipo') || 'texto'; }
  function travado(i){ return !!TRAVA[tipo(passos[i])] && !liberado[i]; }
  function libera(p){ liberado[passos.indexOf(p)] = true; pintaAvancar(); }
  function pintaAvancar(){ avancar.disabled = travado(atual); }

  /* ---------- trocar de passo ---------- */
  function mostra(i, sentido){
    if(i < 0 || i >= n) return;
    fechaAberto();
    var anterior = atual;
    atual = i;
    passos.forEach(function(p, k){
      p.classList.remove('entra', 'entra-volta');
      p.classList.toggle('ativo', k === i);
    });
    var p = passos[i];
    var t = tipo(p);

    if(!reduzMovimento && anterior !== -1){
      p.classList.add(sentido < 0 ? 'entra-volta' : 'entra');
      p.addEventListener('animationend', function(){ p.classList.remove('entra', 'entra-volta'); }, {once:true});
    }

    /* barra: entrada vazia, vitória cheia */
    var pct = n > 1 ? (i / (n - 1) * 100) : 100;
    if(barraFill) barraFill.style.width = pct + '%';
    if(barra){
      barra.setAttribute('aria-valuenow', i + 1);
      barra.setAttribute('aria-valuetext', diz(L.passo, {i: i + 1, n: n}));
    }
    if(contagem) contagem.textContent = (i + 1) + ' / ' + n;

    /* rodapé: o que aparece embaixo */
    var ultimo = t === 'vitoria';
    avancar.hidden = ultimo;
    if(voltar) voltar.hidden = (i === 0) || ultimo;
    if(fim) fim.hidden = !ultimo;
    avancar.textContent = p.getAttribute('data-rotulo') || (t === 'entrada' ? L.comecar : L.avancar);
    pintaAvancar();
    pulsaPrimeira(p);

    /* leitor de tela e teclado começam no passo, não perdidos na página */
    p.setAttribute('tabindex', '-1');
    p.focus({preventScroll:true});
    var palco = p.parentElement;
    if(palco) palco.scrollTop = 0;

    if(ultimo) conclui();
  }

  /* ---------- termo clicável e ponto de toque ----------
     Os dois são botões com aria-expanded e aria-controls. Um aberto por
     vez; tocar de novo ou Esc fecha. O balão do ponto também fecha ao
     tocar fora, e nunca sai da tela nem cobre ponto ou rótulo. */
  var aberto = null;
  function caixaDe(b){ return document.getElementById(b.getAttribute('aria-controls')); }
  function fechaAberto(){
    if(!aberto) return;
    caixaDe(aberto).hidden = true;
    aberto.setAttribute('aria-expanded', 'false');
    aberto = null;
  }
  function posiciona(b){
    var balao = caixaDe(b);
    var base = b.parentElement;
    balao.style.left = '0px'; balao.style.top = '0px';
    var area = (b.closest('.palco') || document.documentElement).getBoundingClientRect();
    var cb = base.getBoundingClientRect();
    var esq = Math.max(area.left, 0) + 12;
    var dir = Math.min(area.right, document.documentElement.clientWidth) - 12;
    function caixas(raiz, sel){ return Array.prototype.map.call(raiz.querySelectorAll(sel), function(e){ return e.getBoundingClientRect(); }).filter(function(r){ return r.width && r.height; }); }
    /* o "+" visível tem 22px no meio de um alvo de 44px */
    function mais(p){ var r = p.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return {left: x - 11, right: x + 11, top: y - 11, bottom: y + 11}; }
    var proprio = mais(b), cx = proprio.left + 11, cy = proprio.top + 11;
    var proibido = caixas(base, '.ilustra text').concat(Array.prototype.filter.call(base.querySelectorAll('.ponto'), function(p){ return p !== b; }).map(mais));
    var passo = b.closest('.passo') || base;
    var textos = Array.prototype.filter.call(passo.querySelectorAll('h1,h2,h3,p,button'), function(e){ return !base.contains(e) && !e.querySelector('.com-pontos'); })
      .map(function(e){ return e.getBoundingClientRect(); }).filter(function(r){ return r.width && r.height; });
    var melhor = null;
    /* nunca cobre rótulo, nem outro "+", nem o próprio. Tenta primeiro ao lado
       do ponto; se for cobrir, sobe pro espaço vazio acima do desenho */
    [240, 160, 130].forEach(function(larg, estreito){
      larg = Math.min(larg, dir - esq);
      balao.style.maxWidth = larg + 'px';
      var w = balao.offsetWidth, h = balao.offsetHeight;
      var cima = cy - 16 - h, baixo = cy + 16, ladoE = cx - 16 - w, ladoD = cx + 16;
      function preso(x){ return Math.max(esq, Math.min(x, dir - w)); }
      function cobre(r, x, y, folga){ return r.right > x - folga && r.left < x + w + folga && r.bottom > y - folga && r.top < y + h + folga; }
      var lugares = [[cx - w / 2, cima], [cx - w + 24, cima], [cx - 24, cima], [cx - w / 2, baixo], [cx - w + 24, baixo], [cx - 24, baixo],
        [ladoD, cy - h / 2], [ladoE, cy - h / 2], [ladoD, cy - h + 12], [ladoE, cy - h + 12], [ladoD, cy - 12], [ladoE, cy - 12]];
      [cx - w / 2, cx - w + 24, cx - 24, cb.left, cb.right - w].forEach(function(x){
        var nele = proibido.concat(proprio).filter(function(r){ return cobre(r, preso(x), r.top, 4); });
        lugares.push([x, Math.min.apply(null, nele.map(function(r){ return r.top; })) - 6 - h, 40]);
        lugares.push([x, Math.max.apply(null, nele.map(function(r){ return r.bottom; })) + 6, 70]);
      });
      lugares.forEach(function(lugar, k){
        var x = preso(lugar[0]), y = lugar[1];
        /* dos lados e embaixo quase sempre tapa o desenho: só se em cima não couber */
        var nota = k + estreito * 12 + (lugar[2] || (k > 2 ? 60 : 0));
        if(cobre(proprio, x, y, 3)) nota += 10000;
        if(y < area.top + 4 || y + h > area.bottom - 4) nota += 1000;
        proibido.forEach(function(r){ if(cobre(r, x, y, 3)) nota += 300; });
        textos.forEach(function(r){ if(cobre(r, x, y, 0)) nota += 30; });
        if(!melhor || nota < melhor.nota) melhor = {x: x, y: y, nota: nota, larg: larg};
      });
    });
    balao.style.maxWidth = melhor.larg + 'px';
    balao.style.left = (melhor.x - cb.left) + 'px';
    balao.style.top = (melhor.y - cb.top) + 'px';
    if(melhor.nota >= 1000) balao.scrollIntoView({block: 'nearest'});
  }

  var CHAVE_PONTOS = 'textos.pontos.v1';
  var jaTocou = false;
  try { jaTocou = localStorage.getItem(CHAVE_PONTOS) === '1'; } catch(e){}
  /* o "+" pulsa só no primeiro desenho com pontos que a pessoa vê */
  function pulsaPrimeira(p){
    var d = !jaTocou && p.querySelector('.com-pontos');
    if(!d || !d.getClientRects().length) return;
    jaTocou = true;
    d.classList.add('primeira');
    try { localStorage.setItem(CHAVE_PONTOS, '1'); } catch(e){}
  }

  document.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('.termo, .ponto');
    if(!b){
      if(aberto && aberto.classList.contains('ponto') && !caixaDe(aberto).contains(e.target)) fechaAberto();
      return;
    }
    var fechar = b === aberto;
    fechaAberto();
    if(fechar) return;
    aberto = b;
    b.setAttribute('aria-expanded', 'true');
    caixaDe(b).hidden = false;
    if(b.classList.contains('ponto')){
      posiciona(b);
    } else {
      caixaDe(b).scrollIntoView({block: 'nearest'});
    }
  });
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Escape' || !aberto) return;
    var b = aberto;
    fechaAberto();
    b.focus({preventScroll: true});
  });
  window.addEventListener('resize', function(){
    if(aberto && aberto.classList.contains('ponto')) posiciona(aberto);
  });

  avancar.addEventListener('click', function(){
    if(travado(atual)) return;
    mostra(atual + 1, 1);
  });
  if(voltar) voltar.addEventListener('click', function(){ mostra(atual - 1, -1); });

  /* ---------- pergunta ----------
     Responde uma vez. A certa acende sempre; errar mostra a certa e
     explica leve, sem punir. A explicação pode ser uma só (.exp) ou
     uma por caso (.exp[data-quando="certo"|"errado"]). */
  passos.forEach(function(p){
    if(tipo(p) !== 'pergunta') return;
    var opcoes = p.querySelectorAll('.opt');
    var exps = p.querySelectorAll('.exp');
    var respondido = false;
    opcoes.forEach(function(o){
      o.addEventListener('click', function(){
        if(respondido) return;
        respondido = true;
        var certa = o.getAttribute('data-correct') === '1';
        o.classList.add(certa ? 'right' : 'wrong');
        if(!certa){
          var gabarito = p.querySelector('.opt[data-correct="1"]');
          if(gabarito) gabarito.classList.add('right');
        }
        exps.forEach(function(e){
          var quando = e.getAttribute('data-quando');
          var mostraEsta = !quando || quando === (certa ? 'certo' : 'errado');
          e.classList.toggle('show', mostraEsta);
          if(mostraEsta && !certa) e.classList.add('suave');
        });
        opcoes.forEach(function(x){ x.disabled = true; });
        libera(p);
      });
    });
  });

  /* ---------- revelar ----------
     A dúvida fica à mostra; a resposta abre ao tocar e o botão some.
     Abrir é o que libera o avançar: a resposta é o conteúdo do passo. */
  passos.forEach(function(p){
    if(tipo(p) !== 'revelar') return;
    var btn = p.querySelector('[data-reveal]');
    if(!btn) return;
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', function(){
      p.classList.add('open');
      pulsaPrimeira(p); /* desenho que só aparece na resposta */
      btn.setAttribute('aria-expanded', 'true');
      libera(p);
      avancar.focus({preventScroll:true});
    });
  });

  /* ---------- tarefa (faça agora) ----------
     O botão "fiz" alterna, igual à caixa do molde antigo. Não trava
     o avançar: a pessoa pode não ter como fazer agora. */
  passos.forEach(function(p){
    if(tipo(p) !== 'tarefa') return;
    var btn = p.querySelector('[data-feito]');
    if(!btn) return;
    var rotulo = btn.textContent;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function(){
      var feito = !p.classList.contains('done');
      p.classList.toggle('done', feito);
      btn.setAttribute('aria-pressed', feito ? 'true' : 'false');
      btn.textContent = feito ? '✓ ' + rotulo : rotulo;
    });
  });

  /* ---------- decisão (e aí, o que você faz?) ----------
     Cada botão data-opt casa com o desfecho data-out de mesmo valor.
     Dá pra trocar de escolha; a primeira escolha já libera o avançar. */
  passos.forEach(function(p){
    if(tipo(p) !== 'decisao') return;
    var botoes = p.querySelectorAll('.opt[data-opt]');
    var saidas = p.querySelectorAll('[data-out]');
    botoes.forEach(function(b){
      b.addEventListener('click', function(){
        botoes.forEach(function(x){ x.classList.remove('picked'); });
        b.classList.add('picked');
        saidas.forEach(function(o){
          o.classList.toggle('show', o.getAttribute('data-out') === b.getAttribute('data-opt'));
        });
        libera(p);
      });
    });
  });

  /* ---------- ache o golpe ----------
     Igual ao sala.js: os sinais vivem na marcação (.sinais), o total
     sai da contagem. Achar todos libera o avançar. */
  passos.forEach(function(p){
    if(tipo(p) !== 'golpe') return;
    var bloco = p.querySelector('[data-golpe]') || p;
    var sinais = {};
    var total = 0;
    bloco.querySelectorAll('.sinais [data-sinal-id]').forEach(function(s){
      sinais[s.getAttribute('data-sinal-id')] = {
        titulo: s.getAttribute('data-sinal-titulo') || '',
        texto: s.textContent.trim()
      };
      total++;
    });
    var flags = bloco.querySelectorAll('.flag[data-sinal]');
    var listaEl = bloco.querySelector('.finds');
    var nEl = bloco.querySelector('[data-golpe-n]');
    var totalEl = bloco.querySelector('[data-golpe-total]');
    var fill = bloco.querySelector('.track i');
    var done = bloco.querySelector('.done');
    var reset = bloco.querySelector('[data-golpe-reset]');
    var achados = Object.create(null);
    var quantos = 0;
    if(totalEl) totalEl.textContent = total;

    function pinta(){
      if(nEl) nEl.textContent = quantos;
      if(fill) fill.style.width = (total ? (quantos / total * 100) : 0) + '%';
      var completo = total > 0 && quantos === total;
      if(done) done.classList.toggle('show', completo);
      if(completo) libera(p);
    }
    flags.forEach(function(f){
      f.setAttribute('aria-pressed', 'false');
      f.addEventListener('click', function(){
        var id = f.getAttribute('data-sinal');
        if(achados[id]) return;
        var dado = sinais[id];
        if(!dado) return;
        achados[id] = true;
        quantos++;
        f.classList.add('got');
        f.setAttribute('aria-pressed', 'true');
        if(listaEl){
          var card = document.createElement('div');
          card.className = 'find';
          var t = document.createElement('b');
          t.textContent = dado.titulo + '.';
          card.appendChild(t);
          card.appendChild(document.createTextNode(' ' + dado.texto));
          listaEl.appendChild(card);
        }
        pinta();
      });
    });
    if(reset){
      reset.addEventListener('click', function(){
        achados = Object.create(null);
        quantos = 0;
        if(listaEl) listaEl.textContent = '';
        flags.forEach(function(f){ f.classList.remove('got'); f.setAttribute('aria-pressed', 'false'); });
        pinta();
      });
    }
    /* se não há sinal nenhum na marcação, não trava a sala por engano */
    if(total === 0) libera(p);
    pinta();
  });

  /* ---------- catraca ----------
     Sites tocáveis ([data-site]). Cada visita copia pro "navegador" os
     crachás daquele site ([data-crachas="<site>"], escondido na marcação).
     O rastreador de data-catraca-alvo está em todos: a partir da segunda
     visita ele ganha destaque, e o contador diz por quantos lugares você
     passou. Visitar todos libera o avançar. */
  passos.forEach(function(p){
    if(tipo(p) !== 'catraca') return;
    var bloco = p.querySelector('[data-catraca]') || p;
    var alvo = bloco.getAttribute('data-catraca-alvo');
    var sites = [].slice.call(bloco.querySelectorAll('[data-site]'));
    var nav = bloco.querySelector('[data-catraca-navegador]');
    var vazio = bloco.querySelector('[data-catraca-vazio]');
    var conta = bloco.querySelector('[data-catraca-conta]');
    var done = bloco.querySelector('.done');
    var visitados = [];
    function lugares(n){ return n === 1 ? L.lugar : diz(L.lugares, {n: n}); }
    sites.forEach(function(b){
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function(){
        var site = b.getAttribute('data-site');
        if(visitados.indexOf(site) >= 0) return;
        visitados.push(site);
        b.setAttribute('aria-pressed', 'true');
        b.classList.add('visto');
        var molde = bloco.querySelector('[data-crachas="' + site + '"]');
        if(molde && nav){
          var grupo = molde.cloneNode(true);
          grupo.removeAttribute('hidden');
          grupo.removeAttribute('data-crachas');
          if(!reduzMovimento) grupo.classList.add('chega');
          nav.appendChild(grupo);
        }
        if(vazio) vazio.hidden = true;
        var n = visitados.length;
        if(alvo && nav && n > 1){
          nav.querySelectorAll('[data-rastreador="' + alvo + '"]').forEach(function(c){ c.classList.add('repete'); });
        }
        if(conta){
          conta.hidden = false;
          var b2 = conta.querySelector('[data-catraca-n]');
          if(b2) b2.textContent = lugares(n);
        }
        if(n === sites.length){
          if(done) done.classList.add('show');
          libera(p);
        }
      });
    });
  });

  /* ---------- feed ----------
     Mini-feed: cada .post tem um botão "parei aqui" ([data-parei]). Parar
     num post sobe o tema dele pro topo, e a linha [data-feed-linha] explica
     o que subiu e por quê (texto em data-linha, com {tema}).
       data-modo="parei"  libera o avançar depois de 2 paradas.
       data-modo="dias"   depois da primeira parada, o botão
                          [data-feed-dias] avança 30 dias: só os temas
                          escolhidos ficam, os .post.extra deles aparecem,
                          o resto some. Avançar os dias libera.
     Até 3 paradas por vez. A reordenação anima (FLIP), menos pra quem
     pediu menos movimento. */
  passos.forEach(function(p){
    if(tipo(p) !== 'feed') return;
    var bloco = p.querySelector('[data-feed]') || p;
    var modo = bloco.getAttribute('data-modo') || 'parei';
    var lista = bloco.querySelector('.feed-lista');
    if(!lista) return;
    var linha = bloco.querySelector('[data-feed-linha]');
    var botaoDias = bloco.querySelector('[data-feed-dias]');
    var done = bloco.querySelector('.done');
    var MAX = 3, MIN = modo === 'dias' ? 1 : 2;
    var ordem = [].slice.call(lista.querySelectorAll('.post:not(.extra)'));
    var escolhidos = [];
    var passou = false;

    function posicoes(els){
      var m = [];
      els.forEach(function(e){ m.push(e.getBoundingClientRect().top); });
      return m;
    }
    function anima(els, antes){
      if(reduzMovimento) return;
      els.forEach(function(e, i){
        var d = antes[i] - e.getBoundingClientRect().top;
        if(!d) return;
        e.style.transition = 'none';
        e.style.transform = 'translateY(' + d + 'px)';
        requestAnimationFrame(function(){ requestAnimationFrame(function(){
          e.style.transition = 'transform .45s cubic-bezier(.65,0,.35,1)';
          e.style.transform = '';
        }); });
      });
    }
    /* o tema escolhido por último vai pro topo; o resto mantém a ordem original */
    function peso(c){
      var i = escolhidos.indexOf(c.getAttribute('data-tema'));
      return i >= 0 ? -100 - i : ordem.indexOf(c);
    }
    function reordena(){
      var cards = [].slice.call(lista.querySelectorAll('.post:not([hidden])'));
      var antes = posicoes(cards);
      var ordenados = cards.slice().sort(function(a, b){ return peso(a) - peso(b); });
      ordenados.forEach(function(c){ lista.appendChild(c); });
      anima(cards, antes);
    }
    function nome(tema){
      var c = lista.querySelector('.post[data-tema="' + tema + '"]');
      return (c && c.getAttribute('data-tema-nome')) || tema;
    }
    function escreve(texto){ if(linha) linha.textContent = texto; }

    lista.querySelectorAll('[data-parei]').forEach(function(b){
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function(){
        if(passou) return;
        var post = b.closest('.post');
        var tema = post.getAttribute('data-tema');
        if(escolhidos.indexOf(tema) >= 0 || escolhidos.length >= MAX) return;
        escolhidos.push(tema);
        b.setAttribute('aria-pressed', 'true');
        b.textContent = L.parei;
        post.classList.add('subiu');
        reordena();
        var molde = bloco.getAttribute('data-linha') || L.subiu;
        escreve(molde.split('{tema}').join(nome(tema)));
        if(escolhidos.length >= MAX){
          lista.querySelectorAll('[data-parei][aria-pressed="false"]').forEach(function(x){ x.disabled = true; });
        }
        if(escolhidos.length >= MIN){
          if(modo === 'dias'){ if(botaoDias) botaoDias.disabled = false; }
          else { if(done) done.classList.add('show'); libera(p); }
        }
      });
    });

    if(modo === 'dias' && botaoDias){
      botaoDias.disabled = true;
      botaoDias.addEventListener('click', function(){
        if(passou || !escolhidos.length) return;
        passou = true;
        botaoDias.disabled = true;
        botaoDias.textContent = botaoDias.getAttribute('data-depois') || botaoDias.textContent;
        lista.querySelectorAll('.post').forEach(function(c){
          var fica = escolhidos.indexOf(c.getAttribute('data-tema')) >= 0;
          c.hidden = !fica;
          if(fica && c.classList.contains('extra') && !reduzMovimento) c.classList.add('chega');
        });
        lista.querySelectorAll('[data-parei]').forEach(function(x){ x.disabled = true; });
        /* os temas escolhidos se intercalam, como num feed de verdade */
        var visiveis = [].slice.call(lista.querySelectorAll('.post:not([hidden])'));
        var porTema = {};
        visiveis.forEach(function(c){ (porTema[c.getAttribute('data-tema')] = porTema[c.getAttribute('data-tema')] || []).push(c); });
        var mistura = [], resta = true;
        while(resta){
          resta = false;
          escolhidos.forEach(function(t){ var l = porTema[t]; if(l && l.length){ mistura.push(l.shift()); resta = true; } });
        }
        mistura.forEach(function(c){ lista.appendChild(c); });
        escreve(bloco.getAttribute('data-linha-dias') || '');
        if(done) done.classList.add('show');
        libera(p);
      });
    }
  });

  /* ---------- leilão ----------
     Um botão ([data-leilao-play]) abre a página: a descrição da visita vai
     pra todos os .lance, cada um dá o seu lance, e ganha o .lance[data-ganha].
     O espaço do anúncio ([data-leilao-espaco]) mostra quem ganhou. Ver uma
     vez libera; o botão vira "repetir". Com menos movimento, o resultado
     aparece direto. */
  passos.forEach(function(p){
    if(tipo(p) !== 'leilao') return;
    var bloco = p.querySelector('[data-leilao]') || p;
    var botao = bloco.querySelector('[data-leilao-play]');
    if(!botao) return;
    var lances = [].slice.call(bloco.querySelectorAll('.lance'));
    var espaco = bloco.querySelector('[data-leilao-espaco]');
    var done = bloco.querySelector('.done');
    var rotuloRepetir = botao.getAttribute('data-repetir') || botao.textContent;
    var timers = [];
    function zera(){
      timers.forEach(clearTimeout); timers = [];
      bloco.classList.remove('rodando', 'fim');
      lances.forEach(function(l){ l.classList.remove('recebeu', 'deu', 'ganhou'); });
      if(espaco) espaco.textContent = espaco.getAttribute('data-vazio') || '';
      if(done) done.classList.remove('show');
    }
    function fim(){
      bloco.classList.remove('rodando');
      bloco.classList.add('fim');
      var vencedor = bloco.querySelector('.lance[data-ganha]');
      if(vencedor){
        vencedor.classList.add('ganhou');
        var quem = vencedor.querySelector('.quem');
        if(espaco && quem) espaco.textContent = quem.textContent;
      }
      if(done) done.classList.add('show');
      botao.disabled = false;
      botao.textContent = rotuloRepetir;
      libera(p);
    }
    botao.addEventListener('click', function(){
      zera();
      if(reduzMovimento){
        lances.forEach(function(l){ l.classList.add('recebeu', 'deu'); });
        fim();
        return;
      }
      botao.disabled = true;
      bloco.classList.add('rodando');
      lances.forEach(function(l, i){ timers.push(setTimeout(function(){ l.classList.add('recebeu'); }, 250 + i * 200)); });
      lances.forEach(function(l, i){ timers.push(setTimeout(function(){ l.classList.add('deu'); }, 1500 + i * 160)); });
      timers.push(setTimeout(fim, 2600));
    });
  });

  /* ---------- painel ----------
     Checklist: cada [data-luz] é um botão que acende e apaga. Não trava o
     avançar: não precisa marcar tudo pra concluir. O que foi marcado fica
     salvo neste navegador (textos.painel.v1), separado do progresso. */
  passos.forEach(function(p){
    if(tipo(p) !== 'painel') return;
    var itens = [].slice.call(p.querySelectorAll('[data-luz]'));
    var nEl = p.querySelector('[data-painel-n]');
    var totalEl = p.querySelector('[data-painel-total]');
    var KEYP = 'textos.painel.v1';
    var marcados = {};
    try{ marcados = JSON.parse(localStorage.getItem(KEYP) || '{}') || {}; }catch(e){ marcados = {}; }
    function pinta(){
      var n = 0;
      itens.forEach(function(b){
        var on = !!marcados[b.getAttribute('data-luz')];
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if(on) n++;
      });
      if(nEl) nEl.textContent = n;
      if(totalEl) totalEl.textContent = itens.length;
    }
    itens.forEach(function(b){
      b.addEventListener('click', function(){
        var k = b.getAttribute('data-luz');
        marcados[k] = !marcados[k];
        if(!marcados[k]) delete marcados[k];
        try{ localStorage.setItem(KEYP, JSON.stringify(marcados)); }catch(e){}
        pinta();
      });
    });
    pinta();
  });

  /* ---------- o pedido (sala 4) ----------
     Ida e volta de um pedido: cada .etapa acende na ordem e mostra o texto
     do caminho escolhido (data-200 ou data-404 no .st). Dois botões
     ([data-pedido-play="200"|"404"]); no fim, a telinha [data-pedido-tela]
     mostra a página ou o erro. Ver um dos dois libera. Mesma lógica do
     leilão; com menos movimento, o resultado aparece direto. */
  passos.forEach(function(p){
    if(tipo(p) !== 'pedido') return;
    var bloco = p.querySelector('[data-pedido]') || p;
    var botoes = [].slice.call(bloco.querySelectorAll('[data-pedido-play]'));
    var etapas = [].slice.call(bloco.querySelectorAll('.etapa'));
    var telas = [].slice.call(bloco.querySelectorAll('[data-tela]'));
    var timers = [];
    function tela(qual){ telas.forEach(function(t){ t.hidden = t.getAttribute('data-tela') !== qual; }); }
    function acende(e, codigo){
      e.classList.add('foi');
      var st = e.querySelector('.st');
      if(st) st.textContent = st.getAttribute('data-' + codigo) || '';
    }
    function roda(codigo){
      timers.forEach(clearTimeout); timers = [];
      bloco.classList.remove('ok', 'erro');
      etapas.forEach(function(e){ e.classList.remove('foi'); var st = e.querySelector('.st'); if(st) st.textContent = ''; });
      tela('vazia');
      function fim(){
        bloco.classList.add(codigo === '200' ? 'ok' : 'erro');
        tela(codigo);
        botoes.forEach(function(b){ b.disabled = false; });
        /* no celular a resposta fica abaixo da dobra: traz pra vista */
        var caixa = bloco.querySelector("[data-pedido-tela]");
        if(caixa && caixa.scrollIntoView) caixa.scrollIntoView({ block: "nearest", behavior: reduzMovimento ? "auto" : "smooth" });
        libera(p);
      }
      if(reduzMovimento){ etapas.forEach(function(e){ acende(e, codigo); }); fim(); return; }
      botoes.forEach(function(b){ b.disabled = true; });
      etapas.forEach(function(e, i){ timers.push(setTimeout(function(){ acende(e, codigo); }, 200 + i * 550)); });
      timers.push(setTimeout(fim, 200 + etapas.length * 550));
    }
    botoes.forEach(function(b){
      b.addEventListener('click', function(){ roda(b.getAttribute('data-pedido-play')); });
    });
  });

  /* ---------- a próxima palavra (sala 5) ----------
     Uma frase com lacuna ([data-palpite-texto]) e rodadas de três palavras
     com barrinha de chance (.chance[data-palavra][data-nivel]). Na primeira
     rodada a pessoa toca e completa a frase. O botão [data-palpite-ia]
     mostra "como a IA faria": a cada rodada marca a palavra de
     data-escolha e junta na frase. Texto fixo na marcação: sem IA de
     verdade, sem rede. Tocar numa palavra ou ver a IA libera. */
  passos.forEach(function(p){
    if(tipo(p) !== 'palpite') return;
    var bloco = p.querySelector('[data-palpite]') || p;
    var texto = bloco.querySelector('[data-palpite-texto]');
    var rodadas = [].slice.call(bloco.querySelectorAll('[data-rodada]'));
    var botaoIA = bloco.querySelector('[data-palpite-ia]');
    var done = bloco.querySelector('.done');
    if(!texto || !rodadas.length) return;
    var vazio = texto.getAttribute('data-vazio') || '';
    var timers = [];
    function limpa(){
      timers.forEach(clearTimeout); timers = [];
      rodadas.forEach(function(r, i){
        r.hidden = i > 0;
        r.querySelectorAll('.chance').forEach(function(c){ c.classList.remove('escolhida'); c.setAttribute('aria-pressed', 'false'); });
      });
      texto.textContent = vazio;
      texto.classList.remove('cheia');
      if(done) done.classList.remove('show');
    }
    function marca(r, palavra){
      r.querySelectorAll('.chance').forEach(function(c){
        var on = c.getAttribute('data-palavra') === palavra;
        c.classList.toggle('escolhida', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    /* a pessoa completa a frase na primeira rodada */
    rodadas[0].querySelectorAll('.chance').forEach(function(c){
      c.setAttribute('aria-pressed', 'false');
      c.addEventListener('click', function(){
        limpa();
        marca(rodadas[0], c.getAttribute('data-palavra'));
        texto.textContent = c.getAttribute('data-palavra') + '.';
        texto.classList.add('cheia');
        libera(p);
      });
    });
    if(botaoIA){
      botaoIA.addEventListener('click', function(){
        limpa();
        var palavras = [];
        function passo(i){
          var r = rodadas[i];
          r.hidden = false;
          var palavra = r.getAttribute('data-escolha');
          marca(r, palavra);
          palavras.push(palavra);
          var ultima = i === rodadas.length - 1;
          texto.textContent = palavras.join(' ') + (ultima ? '.' : ' ' + vazio);
          texto.classList.add('cheia');
          if(ultima){
            if(done) done.classList.add('show');
            botaoIA.disabled = false;
            botaoIA.textContent = botaoIA.getAttribute('data-repetir') || botaoIA.textContent;
            libera(p);
          }
        }
        if(reduzMovimento){ rodadas.forEach(function(r, i){ passo(i); }); return; }
        botaoIA.disabled = true;
        rodadas.forEach(function(r, i){ timers.push(setTimeout(function(){ passo(i); }, 350 + i * 1100)); });
      });
    }
  });

  /* ---------- medidor de senha ----------
     Tudo aqui dentro: nada do que se digita é salvo, enviado ou registrado.
     A conta é uma estimativa grosseira, de propósito em faixas:
       - quebra a senha em pedaços (letras, números, símbolos, espaços);
       - palavra que parece palavra vale ~14 bits (um dicionário de ~20 mil),
         não o tamanho dela; ano (19xx/20xx) e sequência (123, 4321) valem pouco;
       - senha ou palavra da lista das mais usadas vale quase nada;
       - tempo = 2^bits tentativas a 10 mil por segundo (um site que guarda
         senha do jeito certo; um site que guarda mal é bem mais rápido).
     Não trava o avançar. */
  var COMUNS = ('123456 123456789 12345678 1234567 12345 1234567890 123123 111111 000000 '+
    '654321 102030 112233 121212 123321 senha senha123 senha1234 mudar mudar123 admin '+
    'administrador qwerty abc123 abcd1234 password iloveyou teamo amor deus jesus brasil '+
    'flamengo corinthians palmeiras saopaulo gremio internacional vasco cruzeiro santos '+
    'batata familia welcome qwe123 asdfgh 1q2w3e4r q1w2e3r4 a1b2c3d4 102030405060 '+
    /* as mais comuns em inglês */
    'password1 letmein monkey dragon football baseball sunshine princess admin123').split(' ');
  function bitsDaSenha(s){
    var info = {bits: 0, comum: false};
    if(!s) return info;
    var limpo = s.toLowerCase().replace(/\s+/g, '');
    if(COMUNS.indexOf(limpo) >= 0){ info.comum = true; info.bits = 4; return info; }
    var pedacos = s.match(/\p{L}+|\d+|\s+|[^\p{L}\d\s]+/gu) || [];
    pedacos.forEach(function(p){
      if(/^\s+$/.test(p)) return;
      if(/^\d+$/.test(p)){
        var seq = true, d1 = +p[1] - +p[0];
        for(var i = 1; i < p.length; i++){ if(+p[i] - +p[i-1] !== d1 || Math.abs(d1) > 1) seq = false; }
        if(p.length > 1 && seq) info.bits += 3 + Math.log2(p.length);
        else if(/^(19|20)\d\d$/.test(p)) info.bits += 7;
        else info.bits += p.length * 3.32;
        return;
      }
      if(/^\p{L}+$/u.test(p)){
        var baixo = p.toLowerCase();
        if(COMUNS.indexOf(baixo) >= 0){ info.comum = true; info.bits += 4; return; }
        if(/^(.)\1*$/.test(baixo)){ info.bits += 3; return; }
        var maiusc = p !== baixo ? 1 : 0;
        if(p.length > 3 && p.length <= 14 && /[aeiouáéíóúâêôãõ]/i.test(p)) info.bits += Math.min(p.length * 4.7, 14.3) + maiusc;
        else info.bits += p.length * 4.7 + maiusc;
        return;
      }
      info.bits += p.length * 5;
    });
    return info;
  }
  function faixa(bits){
    var seg = Math.pow(2, bits) / 1e4, ano = 31557600;
    var T = L.tempos;
    if(seg < 1) return T[0];
    if(seg < 60) return T[1];
    if(seg < 3600) return T[2];
    if(seg < 86400) return T[3];
    if(seg < 30 * 86400) return T[4];
    if(seg < ano) return T[5];
    if(seg < 100 * ano) return T[6];
    if(seg < 10000 * ano) return T[7];
    return T[8];
  }
  passos.forEach(function(p){
    if(tipo(p) !== 'medidor') return;
    var campo = p.querySelector('[data-medidor-campo]');
    if(!campo) return;
    var barraM = p.querySelector('[data-medidor-barra]');
    var tam = p.querySelector('[data-medidor-tam]');
    var tempo = p.querySelector('[data-medidor-tempo]');
    var aviso = p.querySelector('[data-medidor-aviso]');
    var voz = p.querySelector('[data-medidor-voz]');
    var espera;
    function mede(){
      var s = campo.value;
      var n = [].slice.call(s).length;
      var r = bitsDaSenha(s);
      var t = n ? faixa(r.bits) : L.digite;
      if(tam) tam.textContent = n === 1 ? L.caractere : diz(L.caracteres, {n: n});
      if(tempo) tempo.textContent = t;
      if(barraM){
        barraM.style.width = (n ? Math.max(4, Math.min(100, r.bits / 70 * 100)) : 0) + '%';
        barraM.className = r.bits < 30 ? 'fraca' : (r.bits < 50 ? 'media' : 'forte');
      }
      var msgs = [];
      if(r.comum) msgs.push(L.comum);
      if(n && n < 15) msgs.push(L.curta);
      if(aviso){ aviso.hidden = !msgs.length; aviso.textContent = msgs.join(' '); }
      /* leitor de tela: fala o resultado quando a pessoa para de digitar */
      clearTimeout(espera);
      if(voz) espera = setTimeout(function(){ voz.textContent = n ? (diz(L.voz, {n: n, t: t}) + msgs.join(' ')) : ''; }, 700);
    }
    campo.addEventListener('input', mede);
    p.querySelectorAll('[data-exemplo]').forEach(function(b){
      b.addEventListener('click', function(){ campo.value = b.getAttribute('data-exemplo'); mede(); campo.focus(); });
    });
    mede();
  });

  /* ---------- conclusão ----------
     Chegar na vitória é concluir. Grava {id:true} na mesma chave que
     a HUB lê, pinta o body e acende a estrela. Uma vez por visita. */
  var KEY = 'textos.trilha.v1';
  var id = document.body.getAttribute('data-sala');
  /* s1 a s9 (sala 1) ou s<sala>b<bloco> (s2b1...). Qualquer outra coisa
     desliga o progresso e avisa, pra um id errado não passar em silêncio. */
  var idOk = !!id && /^s\d+(b\d+)?$/.test(id);
  if(!idOk && window.console){
    console.warn('passos.js: data-sala do <body> precisa ser s1...s9 ou s2b1, s2b2... (veio "' + id + '"). Progresso desligado nesta página.');
  }
  function le(){
    try{ return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }catch(e){ return {}; }
  }
  function grava(obj){
    try{ localStorage.setItem(KEY, JSON.stringify(obj)); }catch(e){}
  }
  var acendeu = false;
  function conclui(){
    if(acendeu) return;
    acendeu = true;
    if(idOk){
      var lidos = le();
      lidos[id] = true;
      grava(lidos);
    }
    document.body.classList.add('concluida');
    var estrela = document.querySelector('.estrela');
    if(estrela && !reduzMovimento){
      estrela.classList.add('ignite');
      estrela.addEventListener('animationend', function(){ estrela.classList.remove('ignite'); }, {once:true});
    }
  }

  /* ---------- próximo bloco ----------
     O link aponta pro bloco seguinte. Se o arquivo ainda não existe
     (404), o botão vira "em breve" e não leva a lugar nenhum. Se a
     checagem falhar por rede, o link fica como está. */
  var prox = document.querySelector('[data-proxima]');
  if(prox && prox.getAttribute('href') && window.fetch){
    fetch(prox.getAttribute('href'), {method:'HEAD'}).then(function(r){
      if(r.status !== 404) return;
      prox.setAttribute('aria-disabled', 'true');
      prox.removeAttribute('href');
      var tag = prox.querySelector('.tag');
      if(tag) tag.textContent = L.embreve;
    }).catch(function(){});
  }

  mostra(0, 1);
})();

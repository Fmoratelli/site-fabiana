/* índice das salas da HUB. Lê o mesmo progresso (textos.trilha.v1), sem chave nova;
   a escolha expandido/minimizado fica em "trilha.indice". */
(function(){
  var EN = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  var T = EN
    ? {nav:'Trail rooms', min:'Collapse index', max:'Expand index', tit:'the trail', de:'of', sala:'room'}
    : {nav:'Salas da trilha', min:'Minimizar índice', max:'Expandir índice', tit:'a trilha', de:'de', sala:'sala'};
  var KEY = 'textos.trilha.v1', KEY_IX = 'trilha.indice';
  var calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mods = Array.prototype.slice.call(document.querySelectorAll('.module[data-mod]'));
  if (!mods.length) return;
  var lidos = {}; try { lidos = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}

  var salas = mods.map(function(m){
    var n = m.dataset.mod, ids = Array.prototype.map.call(m.querySelectorAll('.room[data-id]'), function(r){ return r.dataset.id; });
    return {el:m, n:n, num:String(n).padStart(2, '0'), nome:m.querySelector('.mhead h3').textContent.trim(), ids:ids};
  });

  function itens(cls){
    var ol = document.createElement('ol'); ol.className = cls;
    salas.forEach(function(s){
      var li = document.createElement('li'); li.className = 'ix-item'; li.dataset.mod = s.n;
      var a = document.createElement('a'); a.className = 'ix-link'; a.href = '#' + s.el.id;
      a.innerHTML = '<span class="ix-no" aria-hidden="true"></span>' +
        '<span class="ix-txt"><span class="ix-nome"><span class="ix-num">' + s.num + '</span><span class="ix-sala"></span></span>' +
        '<span class="ix-luzes" aria-hidden="true"></span></span>' +
        '<span class="ix-dica" aria-hidden="true"><b>' + s.num + '</b></span>';
      a.querySelector('.ix-sala').textContent = s.nome;
      a.querySelector('.ix-dica').appendChild(document.createTextNode(s.nome));
      li.appendChild(a); ol.appendChild(li);
    });
    return ol;
  }

  var nav = document.createElement('nav');
  nav.className = 'indice'; nav.setAttribute('aria-label', T.nav);
  nav.innerHTML = '<div class="ix-topo"><button type="button" class="ix-btn" aria-controls="ix-lista"></button><span class="ix-tit">// ' + T.tit + '</span></div>' +
    '<button type="button" class="ix-barra" aria-expanded="false" aria-controls="ix-painel"><span class="ix-pos"></span><span>·</span><span class="ix-sala"></span><span class="ix-seta" aria-hidden="true">▾</span></button>' +
    '<div class="ix-painel-fundo" hidden></div><div class="ix-painel" id="ix-painel" hidden></div>';
  var lateral = itens('ix-lista ix-lista-lateral'); lateral.id = 'ix-lista';
  nav.insertBefore(lateral, nav.querySelector('.ix-barra'));
  var painel = nav.querySelector('.ix-painel'); painel.appendChild(itens('ix-lista-painel'));
  var fundo = nav.querySelector('.ix-painel-fundo'), barra = nav.querySelector('.ix-barra'), btn = nav.querySelector('.ix-btn');
  document.body.appendChild(nav);

  /* luzes de cada sala, do mesmo progresso */
  function luzes(){
    salas.forEach(function(s){
      var acesas = s.ids.filter(function(id){ return !!lidos[id]; }).length;
      nav.querySelectorAll('.ix-item[data-mod="' + s.n + '"]').forEach(function(li){
        li.classList.toggle('completa', s.ids.length > 0 && acesas === s.ids.length);
        li.classList.toggle('parcial', acesas > 0 && acesas < s.ids.length);
        li.querySelector('.ix-luzes').innerHTML = s.ids.map(function(id){ return '<i' + (lidos[id] ? ' class="on"' : '') + '></i>'; }).join('');
        li.querySelector('.ix-link').setAttribute('aria-label', s.num + ' ' + s.nome + ', ' + acesas + ' ' + T.de + ' ' + s.ids.length);
      });
    });
  }

  /* expandido (padrão) ou minimizado */
  var mini = false; try { mini = localStorage.getItem(KEY_IX) === 'mini'; } catch (e) {}
  function aplicaMini(){
    nav.classList.toggle('mini', mini);
    btn.setAttribute('aria-expanded', mini ? 'false' : 'true');
    btn.setAttribute('aria-label', mini ? T.max : T.min);
    btn.textContent = mini ? '»' : '«';
    linha();
  }
  btn.addEventListener('click', function(){
    mini = !mini; try { localStorage.setItem(KEY_IX, mini ? 'mini' : 'aberto'); } catch (e) {}
    aplicaMini();
  });

  /* sala visível: destaque e trecho percorrido da linha */
  var atual = 0;
  function linha(){
    var nos = lateral.querySelectorAll('.ix-no'); if (!nos.length) return;
    var topo = lateral.getBoundingClientRect().top;
    function meio(i){ var r = nos[i].getBoundingClientRect(); return r.top + r.height / 2 - topo; }
    lateral.style.setProperty('--ix-total', (meio(nos.length - 1) - 9) + 'px');
    lateral.style.setProperty('--ix-feito', Math.max(0, meio(atual) - 9) + 'px');
  }
  function marca(i){
    atual = i;
    nav.querySelectorAll('.ix-link').forEach(function(a){
      if (a.closest('.ix-item').dataset.mod === salas[i].n) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
    barra.querySelector('.ix-pos').textContent = T.sala + ' ' + (i + 1) + ' ' + T.de + ' ' + salas.length;
    barra.querySelector('.ix-sala').textContent = salas[i].nome;
    linha();
  }
  var vis = {};
  var io = new IntersectionObserver(function(es){
    es.forEach(function(e){ vis[e.target.dataset.mod] = e.isIntersecting; });
    for (var i = 0; i < salas.length; i++) if (vis[salas[i].n]) { marca(i); return; }
  }, {rootMargin: '-35% 0px -60% 0px'});
  salas.forEach(function(s){ io.observe(s.el); });

  /* barra do topo: abre e fecha a lista */
  function abre(sim){
    barra.setAttribute('aria-expanded', sim ? 'true' : 'false');
    painel.hidden = !sim; fundo.hidden = !sim;
    if (sim) { var a = painel.querySelector('[aria-current]') || painel.querySelector('a'); a.focus(); }
  }
  barra.addEventListener('click', function(){ abre(painel.hidden); });
  fundo.addEventListener('click', function(){ abre(false); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && !painel.hidden) { abre(false); barra.focus(); } });
  document.addEventListener('click', function(e){ if (!painel.hidden && !nav.contains(e.target)) abre(false); });

  /* clique num ponto: rola suave até a sala */
  nav.addEventListener('click', function(e){
    var a = e.target.closest('.ix-link'); if (!a) return;
    e.preventDefault();
    var alvo = document.getElementById(a.getAttribute('href').slice(1));
    abre(false);
    var y = alvo.getBoundingClientRect().top + scrollY - (topoFixo() + 16);
    window.scrollTo({top: y, behavior: calmo ? 'auto' : 'smooth'});
    history.replaceState(null, '', '#' + alvo.id);
  });

  /* altura do menu fixo do site, pra barra ficar logo abaixo */
  function topoFixo(){
    var m = document.querySelector('body > nav:not(.indice)');
    var h = m ? m.getBoundingClientRect().bottom : 0;
    if (window.innerWidth < 1200) h += 44;
    return h;
  }
  function ajusta(){
    var m = document.querySelector('body > nav:not(.indice)');
    nav.style.setProperty('--ix-top', (m ? Math.round(m.getBoundingClientRect().bottom) : 0) + 'px');
    linha();
  }
  window.addEventListener('resize', ajusta);

  /* só na aba da trilha */
  var pane = document.getElementById('pane-trilha');
  function aba(){ nav.hidden = !!(pane && pane.classList.contains('hidden')); }
  if (pane) new MutationObserver(aba).observe(pane, {attributes: true, attributeFilter: ['class']});

  /* o progresso muda pelo "marcar lido" e por outra aba */
  document.addEventListener('click', function(e){ if (e.target.closest('.mark')) setTimeout(function(){ try { lidos = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (x) {} luzes(); }, 0); });
  window.addEventListener('storage', function(e){ if (e.key === KEY) { try { lidos = JSON.parse(e.newValue || '{}'); } catch (x) {} luzes(); } });

  luzes(); aplicaMini(); ajusta(); aba(); marca(0);
})();

(() => {
  'use strict';
  if (window.top !== window || location.hostname !== 'x.com') return;
  const marker = Symbol.for('spectraal.guardados.directo');
  // Misma marca que «Guardados · X»: evita cifras dobles si las dos están activas.
  if (window[marker]) return;
  window[marker] = true;

  const table = new Map(), feed = new Map();
  // Memoria de la pestaña: última cifra explícita y texto de cada post, por ID. Sobrevive al cambio
  // de fechas y a la navegación, porque X reutiliza listas ya cargadas sin volver a pedirlas.
  const spare = new Map();
  // Posts de cada rango de fechas ya visto, para rehacer la tabla al volver a él.
  const ranges = new Map();
  const labels = new Map(), owners = new WeakMap();
  const TEXT = {
    es: {
      saves:'Guardados', open:'Buscar y ordenar por guardados', dialog:'Filtrar publicaciones por guardados',
      close:'Cerrar', reset:'Restablecer', search:'Buscar en tus posts y respuestas', filter:'Filtrar', sort:'Ordenar',
      filters:{yes:'Con guardados',all:'Todos los posts',more:'Más que me gusta',empty:'Sin dato',zero:'Ceros confirmados'},
      sorts:{saves:'Más guardados',rate:'Mayor tasa',views:'Más impresiones',likes:'Más me gusta',recent:'Más recientes'},
      min:'Mín. guardados', minimum:'Mínimo de guardados', prev:'Anterior', next:'Siguiente',
      about:'Solo posts cargados en Contenido. El guion indica dato desconocido. La tasa divide guardados entre impresiones.',
      summary:(rows,all,sum)=>rows+' de '+all+' publicaciones · '+sum+' guardados confirmados',
      stats:(views,likes,rate)=>views+' impresiones · '+likes+' me gusta · '+rate+' de guardados',
      none:'Sin coincidencias. Prueba «Todos los posts» o cambia los filtros.', waiting:'Esperando los datos de Contenido…',
      page:(a,b,all)=>a+'–'+b+' de '+all, empty:'0 resultados',
      count:(text,n)=>text+(n===1?' guardado':' guardados'), ofViews:' sobre impresiones', matched:'Coincidencia de texto única',
      missing:'X no ha enviado una cifra para esta publicación.', diag:'Copiar diagnóstico', copied:'Copiado, sin posts ni cifras de guardados', sources:{}
    },
    en: {
      saves:'Bookmarks', open:'Search and sort by bookmarks', dialog:'Filter posts by bookmarks',
      close:'Close', reset:'Reset', search:'Search your posts and replies', filter:'Filter', sort:'Sort',
      filters:{yes:'With bookmarks',all:'All posts',more:'More than likes',empty:'No data',zero:'Confirmed zeros'},
      sorts:{saves:'Most bookmarks',rate:'Highest rate',views:'Most impressions',likes:'Most likes',recent:'Most recent'},
      min:'Min. bookmarks', minimum:'Minimum bookmarks', prev:'Previous', next:'Next',
      about:'Only posts loaded in Content. A dash means the number is unknown. Rate is bookmarks divided by impressions.',
      summary:(rows,all,sum)=>rows+' of '+all+' posts · '+sum+' confirmed bookmarks',
      stats:(views,likes,rate)=>views+' impressions · '+likes+' likes · '+rate+' bookmark rate',
      none:'No matches. Try “All posts” or change the filters.', waiting:'Waiting for Content data…',
      page:(a,b,all)=>a+'–'+b+' of '+all, empty:'0 results',
      count:(text,n)=>text+(n===1?' bookmark':' bookmarks'), ofViews:' of impressions', matched:'Unique text match',
      missing:'X has not sent a number for this post.', diag:'Copy diagnostics', copied:'Copied, without posts or bookmark counts', sources:{Detalle:'Detail'}
    }
  };
  let cfg = {feed:true,analytics:true,tone:'native',lang:'en'}, ready = false;
  let T, fmt, percent, short;
  function setLanguage() {
    const locale = cfg.lang==='es' ? 'es-ES' : 'en-US';
    T = TEXT[cfg.lang];
    fmt = new Intl.NumberFormat(locale, {useGrouping:'always'});
    percent = new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:2});
    short = new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:1});
  }
  setLanguage();
  const paused = () => !cfg.feed && !cfg.analytics;
  // Una tasa positiva muy pequeña no debe redondearse a 0 %.
  const ratio = n => n>0 && n<0.0001 ? '<'+percent.format(0.0001) : percent.format(n);
  function isLight() {
    for (const el of [document.body,document.documentElement]) {
      const c=getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number);
      if (c && (c.length<4 || c[3]>0.5)) return c[0]*.299+c[1]*.587+c[2]*.114>140;
    }
    return !/dark/.test(getComputedStyle(document.documentElement).colorScheme);
  }
  const isInt = Number.isSafeInteger;
  const isObj = x => x !== null && typeof x === 'object';
  const int = n => typeof n === 'string' && /^\d+$/.test(n.trim()) && isInt(+n) ? +n : isInt(n) && n >= 0 ? n : undefined;
  const validId = x => (typeof x === 'string' || isInt(x)) && /^[1-9]\d{0,19}$/.test(x) ? String(x) : '';
  const mine = '[data-sgx]';
  const article = '[data-testid="tweet"],article';
  const quote = '[data-testid="quoteTweet"],blockquote,[data-testid="tweetText"],[aria-hidden="true"]';
  const row = 'tr,[role="row"],[data-testid="analyticsRow"],[data-testid="cellInnerDiv"],[data-post-id],[data-tweet-id]';
  const status = /\/status\/([1-9]\d{0,19})(?:[/?#]|$)/;
  const analytics = () => /^\/i\/(?:account_analytics|analytics)\/content(?:\/|$)/i.test(location.pathname);
  const studio=()=>/^\/i\/(?:account_analytics|analytics)(?:\/|$)/.test(location.pathname);
  const detail = () => location.pathname.match(status)?.[1];
  function relevant() {
    const path = location.pathname;
    if (analytics() || /^\/(?:[a-z0-9_]{1,15}|i\/web)\/status\/\d+(?:\/|$)/i.test(path)) return true;
    if (/^\/(?:i|settings|messages|notifications|bookmarks|compose|chat|grok|account|privacy|login|logout|oauth|intent|jobs|premium|communities|lists|tos)(?:\/|$)/i.test(path)) return false;
    return /^\/(?:[\w]{1,15}(?:\/(?:with_replies|media|highlights|articles|likes))?)?\/?$/.test(path) || /^\/explore\//.test(path);
  }

  let tries = 0;
  let version = 0, pending, route = '', batch = 0, lastAccount = '';
  const signal = () => { if (!pending) pending = setTimeout(draw, 95); };
  function idOf(o) {
    if (!isObj(o)) return '';
    for (const k of ['tweet_id','tweetId','postId','post_id','rest_id','restId','id_str','statusId','id']) {
      const match = validId(o[k]);
      if (match) return match;
    }
    for (const relay of [o.__id,o.id]) {
      if (typeof relay !== 'string' || relay.length>=60 || !/^(?:VHdlZXQ6|UG9zdDo)/.test(relay)) continue;
      try {
        const id=validId(atob(relay).match(/^(?:Tweet|Post):(\d+)$/)?.[1]);
        if (id) return id;
      } catch {}
    }
    return '';
  }
  function metric(o, names) {
    for (const key of names) {
      const n = int(o?.[key]);
      if (n !== undefined) return n;
    }
  }
  const savedKey = /^(?:(?:tweet|post|organic)?bookmarks?(?:count|total)?|saves?(?:count)?)$/;
  const metricName = m => String(m?.metric_type ?? m?.metricType ?? m?.type ?? '');
  const strong = source => source==='Analytics' || source==='Detalle';
  function total(o) {
    const raw = o.organicMetricsTotal ?? o.organic_metrics_total ?? o.tweetMetricsTotal ?? o.tweet_metrics_total;
    if (!raw) return;
    const out = {};
    let any = false;
    function put(key, value) {
      const k = typeof key === 'string' && key.replace(/[_ -]/g,'').toLowerCase();
      const bucket = savedKey.test(k) ? 'saves' :
        /^(impressions?|impressions?count|views)$/.test(k) ? 'views' : /^(like|likes|likes?count|favorites)$/.test(k) ? 'likes' : '';
      const n = int(value) ?? (isObj(value) ? int(value.value ?? value.count) : undefined);
      if (bucket && n !== undefined) {out[bucket] = n; any = true;}
      else if (bucket==='saves' && (value===undefined || value===null)) out.named = true;
    }
    if (Array.isArray(raw)) {
      for (const m of raw) if (m) put(m.metric_type ?? m.metricType ?? m.type, m.metric_value ?? m.metricValue ?? m.value);
    } else if (isObj(raw)) {
      for (const k of Object.keys(raw)) put(k,raw[k]);
    }
    if (any) return out;
  }

  function postOf(o) {
    const id = idOf(o);
    if (!id) return;
    const stats = total(o) ?? (isObj(o.analytics) ? total(o.analytics) : undefined);
    let saves = stats?.saves, views = stats?.views, likes = stats?.likes;
    if (saves === undefined) {
      const keys = ['bookmark_count','bookmarkCount','bookmarks_count','bookmarksCount'];
      for (const counts of [o.counts,o.legacy,o.public_metrics,o.publicMetrics,o.details?.counts,o.details,o]) {
        const base = metric(counts,keys);
        if (base === undefined) continue;
        saves = int(base + (metric(o.previous_counts ?? o.previousCounts, keys) ?? 0));
        break;
      }
    }
    if (!stats && saves === undefined) return;
    if (stats?.saves === undefined && saves !== undefined) {
      views = int(o.views?.count) ?? int(o.view_count) ?? int(o.public_metrics?.impression_count) ?? int(o.publicMetrics?.impressionCount);
      likes = int(o.counts?.favorite_count) ?? int(o.legacy?.favorite_count) ?? int(o.public_metrics?.like_count) ?? int(o.publicMetrics?.likeCount);
    }
    const raw = o.details?.fullText ?? o.details?.full_text ?? o.legacy?.full_text ?? o.fullText ?? o.full_text ?? o.text;
    const text = typeof raw === 'string' ? raw.replace(/\s+/g,' ').trim().slice(0,200) : '';
    const author = idOf(o.core?.user_results?.result ?? o.core?.userResults?.result ?? o.author ?? o.user) || validId(o.legacy?.user_id_str ?? o.user_id_str);
    // Lista de métricas de Analytics con impresiones pero sin guardados. «named»: los nombra sin valor.
    const omitted = saves===undefined && isInt(views) ? (stats?.named ? 'named' : 'absent') : undefined;
    return {id,saves,views,likes,text,author,omitted,organic:Boolean(stats && (stats.saves!==undefined || saves===undefined))};
  }
  // X no manda los ceros en la lista de Contenido: quita la métrica o la deja sin valor, y él mismo pinta 0.
  // Solo se lee así si consta que esa lista trae guardados y nunca ha traído un 0 escrito.
  const habit = {counts:false,zeros:false};
  const zeroOf = p => Boolean(p?.omitted) && !isInt(p.saves) && !habit.zeros && (habit.counts || p.omitted==='named');
  function learn(p) {
    if (!p.organic || !isInt(p.saves)) return;
    if (p.saves>0 && !habit.counts) {habit.counts=true;version++;}
    if (p.saves===0 && !habit.zeros) {
      habit.zeros=true;version++;
      for (const map of [table,spare]) for (const q of map.values()) if (q.implied) {q.saves=undefined;q.implied=false;}
    }
  }
  function remember(map,p,order,source) {
    if (source==='Analytics') learn(p);
    const old = map.get(p.id);
    if (old && isInt(old.saves)) {
      // Analytics y su detalle mandan sobre las cifras públicas; entre iguales, la petición más reciente.
      // Un 0 de la lista no borra una cifra positiva recibida para el mismo post por otra vía.
      const late = old.order>order && (strong(old.source) || !strong(source));
      const lag = old.source==='Analytics' && old.saves===0 && p.saves>0;
      if (!isInt(p.saves) || (!lag && (late || (strong(old.source) && !strong(source)))) ||
          (source==='Analytics' && p.saves===0 && old.saves>0 && old.source!=='Analytics')) {
        if ((p.text && !old.text) || (p.author && !old.author)) {
          map.set(p.id,{...old,text:old.text || p.text || '',author:old.author || p.author || ''});
          version++;
        }
        return;
      }
    }
    const next = {id:p.id, text:p.text || old?.text || '', author:p.author || old?.author || '', saves:p.saves,
      views:p.views ?? old?.views, likes:p.likes ?? old?.likes, order,source,
      omitted:p.omitted ?? old?.omitted, implied:p.saves===0 && Boolean(p.implied)};
    if (old && old.text===next.text && old.author===next.author && old.saves===next.saves && old.views===next.views &&
        old.likes===next.likes && old.source===next.source && old.omitted===next.omitted && old.implied===next.implied) { old.order=Math.max(old.order,order); return; }
    map.set(p.id,next);
    if (map.size>3500) map.delete(map.keys().next().value);
    version++;
  }

  // Objeto con el ID del post y sus métricas en un campo aparte. Una serie de días no es un total.
  function sideOf(o) {
    const id = idOf(o);
    if (!id) return;
    for (const key of ['metrics','engagement','engagements','engagement_counts','engagementCounts','stats','analytics','organic_metrics','organicMetrics','non_public_metrics','nonPublicMetrics']) {
      const raw = o[key];
      if (!isObj(raw)) continue;
      if (Array.isArray(raw)) {
        const saved = raw.filter(m=>savedKey.test(metricName(m).replace(/[_ -]/g,'').toLowerCase()));
        if (saved.length!==1 || ['timestamp','date','day','time'].some(k=>k in saved[0])) continue;
      }
      const n = total({organicMetricsTotal:raw})?.saves;
      if (n!==undefined) return {id,saves:n};
    }
  }
  // La cifra explícita más reciente que se conoce de un post. Si no hay ninguna, no se supone nada.
  function recover(id) {
    const own=spare.get(id);
    if (own?.saves>0 && strong(own.source)) return own;
    const found=[feed.get(id),own].filter(p=>isInt(p?.saves));
    return found.sort((a,b)=>b.order-a.order)[0];
  }
  let reconciled = -1;
  function reconcile() {
    if (reconciled===version) return;
    for (const base of [...table.values()]) {
      if (base.source==='Analytics' && base.saves>0) continue;
      const p=recover(base.id);
      if (!p && zeroOf(base)) {remember(table,{...base,saves:0,implied:true},base.order,'Analytics');continue;}
      if (!p || p.saves===base.saves) continue;
      if (isInt(base.saves) && !(base.source==='Analytics' ? p.saves>0 : p.order>base.order)) continue;
      remember(table,{...base,saves:p.saves,implied:p.implied,views:base.views ?? p.views,likes:base.likes ?? p.likes},Math.max(base.order,p.order),p.source);
    }
    reconciled=version;
  }

  const rangeOf = url => {
    const q=new URL(url,location.origin).searchParams;
    return ['days','type','from','to','startTime','endTime','startDate','endDate'].map(k=>q.get(k)??'').join('|');
  };
  let activeRange = null, routeAt = 0, accountOrder = 0;
  function keepRange(key,ids) {
    const set=ranges.get(key) ?? new Set();
    for (const id of ids) set.add(id);
    ranges.set(key,set);
    if (ranges.size>12) ranges.delete(ranges.keys().next().value);
  }
  function archive() {
    if (!table.size) return;
    for (const p of table.values()) remember(spare,p,p.order,p.source);
    if (activeRange!==null) keepRange(activeRange,table.keys());
    table.clear();
    version++;
  }
  function restoreRange() {
    for (const id of ranges.get(activeRange) ?? []) {
      const p=spare.get(id);
      if (p) remember(table,p,p.order,p.source);
    }
  }
  function forget() {
    table.clear();feed.clear();spare.clear();ranges.clear();
    habit.counts=habit.zeros=false;
    clicked=null;lastAccount='';version++;
  }

  // Los totales de Analytics pertenecen al post, nunca a la cuenta ni a una serie de días.
  function readPayload(data, info) {
    const {order,content:fromContent}=info;
    const here = studio() || fromContent;
    // Lista pedida para otro rango: sus cifras se guardan por ID, pero no entra en la tabla actual.
    const late = Boolean(fromContent && info.where && analytics() && rangeOf(info.where)!==activeRange && info.at<routeAt-400);
    const note = record(info);
    const root = data?.data ?? data;
    const viewer=root?.viewerV2 ?? root?.viewer_v2 ?? root?.viewer;
    const owner=[viewer?.user_results?.result, viewer?.userResults?.result, viewer?.user?.result,
      viewer?.user, viewer, root?.user?.result, root?.user].find(u=>u?.tweets || u?.tweets_results || u?.tweetsResults);
    if (here && owner && (owner.tweets || owner.tweets_results || owner.tweetsResults)) {
      const acct = idOf(owner);
      if (acct && lastAccount && acct!==lastAccount) {
        if (order<accountOrder) return;
        forget();
      }
      if (acct) {lastAccount=acct;accountOrder=Math.max(accountOrder,order);}
    }
    const stack = [[root,false,0,false]], seen = new WeakSet();
    let nodes=0, found=0;
    const orphans=[];
    while (stack.length && nodes++<90000) {
      const [o,own,depth,excluded] = stack.pop();
      if (!isObj(o) || depth>55 || seen.has(o)) continue;
      seen.add(o);
      const isAccount=o===owner || o.__typename==='User' || o.__typename==='UserV2';
      const edge=own && !idOf(o) && isObj(o.node) && total(o);
      const p = !isAccount && postOf(edge?{...o.node,analytics:o}:o);
      if (note) inspect(note,o,p,isAccount);
      if (!p && !isAccount && !excluded && !idOf(o)) {
        const saves=total(o)?.saves;
        if (isInt(saves)) orphans.push(saves);
      }
      if (p) {
        found++;
        const fromTable = (analytics() || fromContent) && !excluded && (own || (fromContent && !owner &&
          (o.details || o.legacy || o.text || o.tweetId || o.postId) && p.organic));
        if (p.saves !== undefined && !p.organic) remember(feed,p,order,'Post');
        else if (here) remember(spare,p,order,'Analytics');
        if (fromTable && late) keepRange(rangeOf(info.where),[p.id]);
        else if (fromTable) remember(table,p,order,p.organic?'Analytics':'Post');
        else if (table.has(p.id) && isInt(p.saves) && (p.id===detail() || analytics())) {
          remember(table,p,order,p.organic?'Analytics':'Post');
        }
      }
      const side = !isAccount && !excluded && p?.saves===undefined && sideOf(o);
      if (side) remember(spare,side,order,'Post');
      for (const key of Object.keys(o)) {
        const child = o[key];
        if (!isObj(child) || /^(organicMetricsTotal|organic_metrics_total|organic_metrics_time_series|organicMetricsTimeSeries|entities|extended_entities|media_entities|mediaEntities|features|errors|extensions|user_legacy|legacy|public_metrics|counts|previous_counts|previousCounts)$/.test(key)) continue;
        const skip = excluded || Boolean(p) || /quoted|retweeted|inReply|reply_to|author|aggregat|summary|time_series|TimeSeries/.test(key);
        const collection = !skip && here && (o===owner || (fromContent && !owner)) &&
          /^(tweets_results|tweetsResults|tweets|posts|postResults|post_results)$/.test(key);
        stack.push([child,!skip && (collection || own),depth+1,skip]);
      }
    }
    // Detalle cuya respuesta no repite el ID: vale el del único post que pidió X, si solo hay un total.
    if (info.asked && !found && !owner && orphans.length===1) remember(spare,{id:info.asked,saves:orphans[0]},order,'Detalle');
  }
  // Diagnóstico: solo recuentos y nombres técnicos. Nunca IDs, textos, cifras, usuarios ni direcciones.
  const ops=new Map(), events=[], began=Date.now();
  function log(what,n) {
    events.push([Math.round((Date.now()-began)/1000),what,...(n===undefined?[]:[n])]);
    if (events.length>30) events.shift();
  }
  const word=t=>/^[A-Za-z]\w{1,39}$/.test(t) ? t : '?';
  function record({op,content}) {
    if (!studio() && !content) return;
    let note=ops.get(op);
    if (!note) {
      if (ops.size>40) return;
      ops.set(op,note={veces:0,posts:0,conGuardados:0,guardadosSinValor:0,totalesSinId:0,metricas:{}});
    }
    note.veces++;
    return note;
  }
  function inspect(note,o,p,isAccount) {
    if (p) {note.posts++;if (isInt(p.saves)) note.conGuardados++;}
    const raw=o.organicMetricsTotal ?? o.organic_metrics_total ?? o.tweetMetricsTotal ?? o.tweet_metrics_total;
    if (!isObj(raw) || isAccount) return;
    if (!p) note.totalesSinId++;
    for (const m of Array.isArray(raw) ? raw : Object.keys(raw).map(k=>({type:k,value:raw[k]}))) {
      const name=word(metricName(m)), value=m?.metric_value ?? m?.metricValue ?? m?.value;
      if (note.metricas[name] || Object.keys(note.metricas).length<30) note.metricas[name]=(note.metricas[name]||0)+1;
      if (savedKey.test(name.replace(/_/g,'').toLowerCase()) && (value===undefined || value===null)) note.guardadosSinValor++;
    }
  }
  function diagnostic() {
    const rows=[...labels].filter(([el,c])=>el.isConnected && c.classList.contains('sgx-analytics'));
    const count=(map,test)=>[...map.values()].filter(test).length;
    return JSON.stringify({
      speclens:'0.5.7',
      navegador:(navigator.userAgentData?.brands||[]).map(b=>b.brand+' '+b.version).filter(b=>!/not.?a/i.test(b)).join(', '),
      ruta:analytics()?'contenido':studio()?'analytics':'otra',parametros:[...new URLSearchParams(location.search).keys()].map(word),
      filas:{emparejadas:rows.length,conCifra:rows.filter(([,c])=>!c.classList.contains('sgx-empty')).length,
        conEnlace:rows.filter(([el])=>idsIn(el).size).length,sinEmparejar:gaps.filter(g=>g.style.display!=='none').length},
      datos:{tabla:table.size,tablaConCifra:count(table,p=>isInt(p.saves)),ceros:count(table,p=>p.saves===0),cerosOmitidos:count(table,p=>p.implied),listaTraeGuardados:habit.counts,listaTraeCeros:habit.zeros,
        memoria:spare.size,memoriaConCifra:count(spare,p=>isInt(p.saves)),feed:feed.size,rangos:ranges.size,cuenta:Boolean(lastAccount)},
      respuestas:Object.fromEntries([...ops].map(([k,v])=>[word(k),v])),eventos:events
    },null,1);
  }
  function decode(raw,info) {
    checkRoute();
    if (!relevant() && !studio() && !info.content) return;
    const before = version;
    if (typeof raw === 'string') {
      if (raw.length>16000000 || !/organic_metrics_total|organicMetricsTotal|tweetMetricsTotal|tweet_metrics_total|bookmarks?_count|bookmarks?Count|"(?:bookmarks?|saves)"/i.test(raw)) return;
      const clean = raw.replace(/^\s*(?:for\s*\(;;\);|\)\]\}',?)?\s*/, '');
      try { readPayload(JSON.parse(clean),info); }
      catch {
        for (const line of clean.split('\n')) {
          const index = line.indexOf('{');
          if (index!==-1) try { readPayload(JSON.parse(line.slice(index)),info); } catch {}
        }
      }
    } else if (isObj(raw)) readPayload(raw,info);
    if (before!==version) signal();
  }

  // Solo respuestas de publicaciones que X ya pidió. Nunca se inicia otra petición.
  function matches(url,body) {
    if (paused() || !url) return;
    let u;
    try { u=new URL(url,location.origin); } catch {return;}
    if (u.protocol!=='https:' || !['x.com','api.x.com'].includes(u.hostname)) return;
    const path=u.pathname;
    if (!/\/(?:graphql|i\/api\/2\/timeline)\//i.test(path)) return;
    const op=path.split('/').filter(Boolean).pop();
    // La lista de Contenido puede pedirse antes de que cambie la dirección.
    const content=/content.*query|contentanalytics|analytic.*content/i.test(op);
    if (!content && !relevant() && !studio()) return;
    if (/messages?|bookmarks?|settings|conversationinbox|grok|payments|dm(?:query|inbox|history)|notifications|accountoverview|communities|session|subscriptions|mutate|create|delete|favorite|unfavorite/i.test(op)) return;
    if (!/content|analytics|tweet|timeline|profile|post|search|usermedia|userhighlights|homelatest|userlikes|article|thread/i.test(op) && !analytics()) return;
    return {order:++batch,content,op,at:Date.now(),where:analytics()?location.pathname+location.search:'',asked:askedId(u,body)};
  }
  // ID del único post que X ha pedido, leído de su propia petición.
  function askedId(u,body) {
    if (!studio() && !detail()) return '';
    const text=(u.searchParams.get('variables')||'')+(typeof body==='string' && body.length<20000 ? body : '');
    const ids=new Set([...text.matchAll(/"(?:focal_?tweet_?id|tweet_?id|post_?id)"\s*:\s*"?([1-9]\d{4,19})(?!\d)/gi)].map(m=>m[1]));
    return ids.size===1 ? ids.values().next().value : '';
  }
  function accept(raw,info) {
    if (paused()) return;
    try { decode(raw,info); } catch {}
  }
  const nativeFetch=window.fetch;
  window.fetch=function(...args) {
    const result=Reflect.apply(nativeFetch,this,args);
    try {
      const input=args[0];
      const info=matches(typeof input==='string'?input:input?.url ?? input?.href,args[1]?.body);
      if (info) result.then(res=>{
        if (!res.ok || /stream|image|video|audio|font/i.test(res.headers.get('content-type')||'') ||
            Number(res.headers.get('content-length'))>16000000) return;
        return res.clone().text().then(text=>accept(text,info));
      }).catch(()=>{});
    } catch {}
    return result;
  };
  const nativeOpen=XMLHttpRequest.prototype.open, nativeSend=XMLHttpRequest.prototype.send;
  const seenXhr = new WeakSet(), opened = new WeakMap(), sent = new WeakMap();
  XMLHttpRequest.prototype.open=function(...args) {
    try { opened.set(this,String(args[1])); } catch {}
    return Reflect.apply(nativeOpen,this,args);
  };
  XMLHttpRequest.prototype.send=function(...args) {
    // El orden cuenta desde la petición: una respuesta lenta no debe pasar por nueva.
    try { sent.set(this,matches(opened.get(this),args[0])); } catch {}
    if (!seenXhr.has(this)) {
      seenXhr.add(this);
      this.addEventListener('load',function() {
        try {
          const info=sent.get(this);
          if (!info || this.status!==200) return;
          if (this.responseType==='json') accept(this.response,info);
          else if (!this.responseType || this.responseType==='text') accept(this.responseText,info);
        } catch {}
      });
    }
    return Reflect.apply(nativeSend,this,args);
  };

  function linkId(a) {
    try {
      const url = new URL(a.getAttribute('href'),location.origin);
      return url.origin===location.origin ? url.pathname.match(status)?.[1] : '';
    } catch {return '';}
  }
  function inside(node,root) {
    for(let cur=node;cur && cur!==root;cur=cur.parentElement) {
      if (cur.matches(quote+','+mine+','+article+',[role="link"]:not(a)')) return false;
    }
    return true;
  }
  function local(root,selector) {return Array.from(root.querySelectorAll(selector)).filter(el=>inside(el,root));}
  function idsIn(root) {
    const links=local(root,'a[href*="/status/"]');
    if (root.matches('a[href*="/status/"]')) links.unshift(root);
    const dated=links.filter(link=>link.querySelector('time')||link.id.endsWith('-time'));
    const ids=new Set((dated.length?dated:links).map(linkId).filter(Boolean));
    for (const attr of ['data-post-id','data-tweet-id']) {
      const id=validId(root.getAttribute(attr));
      if (id) ids.add(id);
    }
    return ids;
  }
  function spoken(root) {
    const values=new Set();
    for (const g of local(root,'[role="group"][aria-label],[data-testid*="ookmark"][aria-label],[data-engagement-action="bookmark"][aria-label]')) {
      const label=g.getAttribute('aria-label');
      const match=label.match(/(?:^|[\s,·:])(\d{1,3}(?:[., \u00a0\u202f]\d{3})+|\d+)\s+(?:bookmarks?|(?:elementos? )?guardados?|marcadores?)(?=[\s,.:;·]|$)/iu) ??
        label.match(/(?:bookmarks?|guardados?|marcadores?)\s*[:=]\s*(\d{1,3}(?:[., \u00a0\u202f]\d{3})+|\d+)(?![\d.,]\d|[KM])/iu);
      if (match) values.add(int(match[1].replace(/\D/g,'')));
    }
    if (values.size===1) return values.values().next().value;
  }
  function propsInfo(el,expected) {
    if (!el) return;
    const visited = new WeakSet();
    // Si se busca un post concreto, se sigue hasta dar con su cifra.
    let fallback;
    const usable = p => !expected || isInt(p.saves) || (fallback ??= p, false);
    function visit(o, level, named) {
      if (!isObj(o) || visited.has(o) || level>4) return;
      visited.add(o);
      const data=postOf(o);
      if (data && (!expected || expected===data.id) && usable(data)) return data;
      const direct=validId(o.postId ?? o.tweetId ?? o.post_id ?? o.tweet_id ?? o.statusId) || (named && idOf(o));
      if (direct && (!expected || expected===direct) && (table.has(direct)||feed.has(direct)||spare.has(direct)) && usable({id:direct})) return {id:direct};
      for (const key of ['tweet','post','tweetResult','tweet_results','postResult','node','result','item','row','data','props','children']) {
        const val=o[key];
        if (!isObj(val)) continue;
        const pool=Array.isArray(val)?val.slice(0,4):[val];
        for (const member of pool) {
          const info=visit(member,level+1,!['props','data','children'].includes(key));
          if (info) return info;
        }
      }
    }
    const keys=Object.keys(el);
    const key=keys.find(k=>k.startsWith('__reactProps$'));
    let found=key && visit(el[key],0,false);
    if (found) return found;
    const tag=keys.find(k=>k.startsWith('__reactFiber$'));
    let f=tag && el[tag];
    for (let i=0;f && i<15;i++,f=f.return) {
      if (i && f.stateNode instanceof Element && f.stateNode.matches('main,body,section,table,tbody,[role="list"],[role="table"],[role="rowgroup"]')) break;
      const k=validId(f.key);
      if (k && (!expected||expected===k) && (table.has(k)||feed.has(k)||spare.has(k)) && usable({id:k})) return {id:k};
      found=visit(f.memoizedProps,0,false);
      if (found) return found;
    }
    return fallback;
  }
  function textOf(root) {
    const item=root.querySelector('[data-testid="tweetText"],[data-testid="postText"],[dir="auto"][lang]') || root;
    return item.textContent.replace(/\s+/g,' ').trim();
  }
  // Texto tal como lo pinta X: sin emojis (son imágenes), sin menciones iniciales y hasta el primer enlace.
  const decoded = t => (t||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  const bareText = t => decoded(t).replace(/^(?:\s*@\w{1,15})+(?:\s+|$)/,'');
  const stemCache = new WeakMap();
  function stems(p) {
    let out=stemCache.get(p);
    if (out) return out;
    const plain=decoded(p.text), bare=bareText(p.text);
    out=[...new Set([plain,bare].flatMap(t=>[norm(t.replace(/https?:\/\/t\.co\/\w+\s*$/,'')),norm(t.split(/https?:\/\/t\.co\//)[0])]))].filter(t=>t.length>=12);
    stemCache.set(p,out);
    return out;
  }
  // Con un enlace en medio, X pinta otra dirección: deben aparecer todos los trozos de alrededor.
  const pieceCache = new WeakMap();
  function pieces(p) {
    let out=pieceCache.get(p);
    if (out) return out;
    out=/https?:\/\/t\.co\/\w+\s*\S/.test(p.text||'') ?
      bareText(p.text).split(/https?:\/\/t\.co\/\w+/).map(norm).filter(t=>t.length>=4) : [];
    if (out.join('').length<22) out=[];
    pieceCache.set(p,out);
    return out;
  }
  // Trozo del texto del post que aparece en la fila, o nada.
  function stemIn(p,text,least=12) {
    const stem=stems(p).find(t=>t.length>=Math.max(22,least) && text.includes(t.slice(0,48)));
    if (stem) return {t:stem,sure:true};
    const parts=pieces(p);
    if (parts.length>1 && parts.every(t=>text.includes(t.slice(0,48)))) return {t:parts.reduce((a,b)=>b.length>a.length?b:a),sure:true};
    const small=stems(p).find(t=>t.length>=least && text.includes(t));
    if (small) return {t:small,sure:false};
  }
  // Posts con los que se puede emparejar: los de la tabla, los recordados de esta cuenta y los propios del feed.
  let pool, pooled=-1;
  function matchable() {
    if (pooled===version) return pool;
    pooled=version;
    const own=new Map();
    if (lastAccount) for (const p of feed.values()) if (p.author===lastAccount) own.set(p.id,p);
    for (const p of spare.values()) if (p.text ? !p.author || !lastAccount || p.author===lastAccount : p.source==='Analytics') own.set(p.id,p);
    for (const p of table.values()) if (p.text || !own.has(p.id)) own.set(p.id,p);
    return pool=[...own.values()];
  }
  const MONTHS={ene:1,jan:1,feb:2,mar:3,abr:4,apr:4,may:5,jun:6,jul:7,ago:8,aug:8,sep:9,oct:10,nov:11,dic:12,dec:12};
  // Cifras y fecha que X pinta en la fila. Solo sirven para decidir entre posts parecidos.
  function facts(root) {
    const out={day:'',counts:[]};
    const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node=walk.currentNode, t=node.data.trim().replace(/^[·•.]\s*/,'');
      if (!t || t.length>24 || node.parentElement.closest(mine)) continue;
      const d=t.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]{3})[a-z.]*(?:$|[\s,])/i) || t.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,|$)/i);
      if (d) {
        const [num,name]=/^\d/.test(d[1])?[d[1],d[2]]:[d[2],d[1]], month=MONTHS[name.toLowerCase()];
        if (month) {out.day ||= +num+'-'+month;continue;}
      }
      const n=t.match(/^(\d+(?:[.,\u00a0\u202f ]\d+)*)\s*(mil|k|mill?\.?|m)?$/i);
      if (!n) continue;
      if (!n[2]) {out.counts.push([+n[1].replace(/\D/g,''),0]);continue;}
      const unit=/^(?:mil|k)$/i.test(n[2])?1e3:1e6;
      out.counts.push([parseFloat(n[1].replace(',','.'))*unit,unit/10**(n[1].split(/[.,]/)[1]?.length||0)]);
    }
    return out;
  }
  const shows=(f,n)=>isInt(n) && f.counts.some(([v,step])=>step?Math.abs(v-n)<=step:v===n);
  // El propio ID de X lleva dentro la fecha de publicación.
  const dayOf=id=>{const d=new Date(Number((BigInt(id)>>22n)+1288834974657n));return d.getDate()+'-'+(d.getMonth()+1);};
  const leafText=(root,t)=>Array.from(root.querySelectorAll('span,div,p,a')).some(el=>{
    const raw=el.textContent;
    return raw.length<400 && (norm(raw)===t || norm(bareText(raw))===t);
  });
  const longText=root=>Array.from(root.querySelectorAll('span,div,p,a')).some(el=>!el.children.length && el.textContent.trim().length>24);
  const shortCache = new WeakMap();
  function shortOf(p) {
    let t=shortCache.get(p);
    if (t===undefined) shortCache.set(p,t=norm(bareText(p.text).replace(/https?:\/\/t\.co\/\w+/g,'')));
    return t;
  }
  // Decide a qué post pertenece una fila. Si queda más de uno posible, no elige.
  function identify(root) {
    const text=norm(root.textContent);
    if (!text || text.length>2000) return;
    const hits=[];
    for (const p of matchable()) {
      const hit=stemIn(p,text);
      if (hit && (hit.sure || leafText(root,hit.t))) hits.push(p);
    }
    if (hits.length===1) return hits[0];
    const f=facts(root);
    if (hits.length) {
      const best=hits.map(p=>({p,n:(f.day===dayOf(p.id)?2:0)+(shows(f,p.views)?1:0)})).sort((a,b)=>b.n-a.n);
      if (best[0].n>best[1].n) return best[0].p;
      const listed=hits.filter(p=>table.has(p.id));
      return !best[0].n && listed.length===1 ? listed[0] : undefined;
    }
    // Texto muy corto o solo una imagen: hacen falta además la fecha y las cifras de la fila.
    if (!f.day || !f.counts.length) return;
    for (const p of matchable()) {
      const t=shortOf(p);
      if (t.length>=12 || f.day!==dayOf(p.id) || !shows(f,p.views)) continue;
      if (t ? leafText(root,t) : p.views>=50 && shows(f,p.likes) && !longText(root)) hits.push(p);
    }
    if (hits.length===1) return hits[0];
  }
  const textLookup = root => identify(root)?.id;
  // ID que React asocia a esta fila y a ninguna otra. Con más de un candidato no se elige.
  function ownId(row) {
    const ids=new Set(), visited=new WeakSet();
    function visit(o,level,named) {
      if (!isObj(o) || visited.has(o) || level>4 || o.__typename==='User') return;
      visited.add(o);
      const id=validId(o.postId ?? o.tweetId ?? o.post_id ?? o.tweet_id ?? o.statusId) || (named && idOf(o));
      if (id) {ids.add(id);return;}
      for (const key of ['tweet','post','tweetResult','tweet_results','postResult','node','result','item','row','data','props','children']) {
        const val=o[key];
        if (isObj(val)) for (const member of Array.isArray(val)?val.slice(0,8):[val]) visit(member,level+1,!['props','data','children','row','item'].includes(key));
      }
    }
    const tag=Object.keys(row).find(k=>k.startsWith('__reactFiber$'));
    let f=tag && row[tag];
    for (let i=0;f && i<8;i++,f=f.return) {
      if (i && f.stateNode instanceof Element) break;
      visit(f.memoizedProps,0,false);
      if (ids.size) break;
    }
    return ids.size===1 ? ids.values().next().value : undefined;
  }
  // Registro de un post para la columna, completado con una cifra explícita si la tabla no la trae.
  function resolved(id) {
    const base=table.get(id);
    if (!id || isInt(base?.saves)) return base;
    const p=recover(id);
    if (!p) {
      const plain=!base && spare.get(id);
      if (plain) remember(table,plain,plain.order,plain.source);
      const now=table.get(id);
      if (zeroOf(now)) remember(table,{...now,saves:0,implied:true},now.order,'Analytics');
      return table.get(id);
    }
    remember(table,{...p,...base,saves:p.saves,implied:p.implied,text:base?.text||p.text},p.order,p.source);
    return table.get(id);
  }
  function create(tag,cls,text) {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text!==undefined) el.textContent=text;
    return el;
  }
  function symbol() {
    const mark=create('span','sgx-mark');
    mark.setAttribute('aria-hidden','true');
    return mark;
  }
  function attach(root,parent,after,p,inTable,unsure) {
    if (!parent || !parent.isConnected) return;
    const n=p?.saves;
    const active=isInt(n);
    const number=active ? fmt.format(n) : '—';
    const hint=active ? T.count(number,n)+(p.views>0 ? ' · '+ratio(n/p.views)+T.ofViews:'')+
      ' · '+(T.sources[p.source]||p.source)+(unsure?' · '+T.matched:'') : T.missing;
    if (inTable && p?.id) {
      const text=norm(root.textContent);
      const prefix=(stemIn(p,text)?.t||'').slice(0,48);
      owners.set(root,{id:p.id,prefix,whole:prefix?'':text});
    } else owners.delete(root);
    let cell=labels.get(root);
    if (!cell) {
      cell=create('span',inTable?'sgx-badge sgx-analytics':'sgx-badge sgx-feed');
      cell.setAttribute('data-sgx','count');
      cell.setAttribute('role','img');
      cell.append(symbol(),create('span','sgx-num'));
      labels.set(root,cell);
    }
    cell.classList.toggle('sgx-empty',!active);
    const display=active && n>=10000 ? short.format(n) : number;
    if (cell.lastChild.textContent!==display) cell.lastChild.textContent=display;
    if (cell.title!==hint) {cell.title=hint;cell.setAttribute('aria-label',hint);}
    if(inTable){
      cell.className='sgx-col sgx-analytics'+(active?'':' sgx-empty');
      if(cell.parentNode!==stage())layer.append(cell);
      return;
    }
    if (after && after.parentNode===parent) {
      if (after.nextSibling!==cell) after.after(cell);
    } else if (cell.parentElement!==parent) parent.append(cell);
  }
  function fromDetail(id,number) {
    if (!id || !isInt(number)) return;
    if (spare.get(id)?.saves!==number) remember(spare,{id,saves:number},++batch,'Detalle');
    if (table.has(id) && table.get(id).saves!==number) remember(table,{id,saves:number},++batch,'Detalle');
  }
  // Cifra escrita junto a su nombre: «Guardados 3» o «3 guardados».
  const NAME='(?:bookmarks?|(?:elementos? )?guardados?|marcadores?)', COUNT='(\\d{1,3}(?:[., \\u00a0\\u202f]\\d{3})+|\\d+)';
  const together=new RegExp('^(?:'+NAME+'\\s*[:·]?\\s*'+COUNT+'|'+COUNT+'\\s*'+NAME+')$','i');
  const only=new RegExp('^'+COUNT+'$'), named=new RegExp('^'+NAME+'$','i');
  const figure=(t,re)=>{const m=t?.trim().match(re);return m ? int((m[1]||m[2]).replace(/\D/g,'')) : undefined;};
  // Fila pulsada: identifica un detalle que no lleva enlace ni texto del post.
  let clicked=null, clicks=0;
  const bound=new WeakMap();
  document.addEventListener('click',e=>{
    if (!analytics() || e.target.closest?.('[role="dialog"],dialog,'+mine)) return;
    clicks++;clicked=null;
    for (const node of e.composedPath()) {
      if (!labels.has(node)) continue;
      const owner=owners.get(node);
      if (owner && !recycled(node)) clicked={id:owner.id,at:Date.now()};
      break;
    }
  },true);
  function clickedFor(modal) {
    const known=bound.get(modal);
    if (known?.click===clicks) return known.id;
    if (!clicked || Date.now()-clicked.at>12000 || !/impresiones|impressions/i.test(modal.textContent)) return;
    bound.set(modal,{id:clicked.id,click:clicks});
    return clicked.id;
  }
  function detailLabels() {
    if (!analytics() && !detail()) return;
    const modals=[...document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]')].filter(el=>!el.closest(mine) && dialogVisible(el));
    if (!modals.length && detail() && /\/analytics\/?$/.test(location.pathname)) {
      const area=document.querySelector('main');
      if (area) modals.push(area);
    }
    for (const modal of modals) {
      const keys=idsIn(modal);
      if (detail()) keys.add(detail());
      if (!keys.size) {
        const known=textLookup(modal) || clickedFor(modal);
        if (known) keys.add(known);
      }
      if (keys.size!==1) continue;
      const id=keys.values().next().value;
      const matches=new Set();
      for (const label of modal.querySelectorAll('span,div,dt,dd,th,td,p,button,[aria-label]')) {
        if (label.closest(mine+',nav,[data-testid="tweetText"],blockquote,[data-testid="bookmark"],[data-testid="removeBookmark"]')) continue;
        const joined=figure(label.getAttribute('aria-label'),together) ?? (label.childElementCount<=3 ? figure(label.textContent,together) : undefined);
        if (isInt(joined)) matches.add(joined);
        if (label.children.length || !named.test(label.textContent.trim())) continue;
        let cur=label;
        for (let i=0;i<3 && cur && cur!==modal;i++,cur=cur.parentElement) {
          if (!cur.previousElementSibling && !cur.nextElementSibling) continue;
          const [before,after]=[cur.previousElementSibling,cur.nextElementSibling].map(el=>figure(el?.textContent,only));
          // En una lista seguida hay cifras a ambos lados: manda si la lista empieza por cifra o por nombre.
          const lead=[...cur.parentElement.children].map(el=>el.textContent.trim()).find(t=>only.test(t) || named.test(t) || /^impres/i.test(t));
          const n=isInt(before) && isInt(after) ? (only.test(lead) ? before : after) : before ?? after;
          if (isInt(n)) matches.add(n);
          break;
        }
      }
      if (matches.size===1) {
        const prev=version;
        fromDetail(id,matches.values().next().value);
        if (version!==prev) signal();
      }
    }
  }
  function timeline(seen,asTable) {
    for (const el of document.querySelectorAll(article)) {
      if (el.closest(quote+','+mine) || el.parentElement?.closest(article)) continue;
      const button=local(el,'[data-testid="bookmark"],[data-testid="removeBookmark"],[data-engagement-action="bookmark"]').pop();
      const like=local(el,'[data-testid="like"],[data-testid="unlike"],[data-engagement-action="like"]').pop();
      const bar=button?.closest('[role="group"]') || like?.closest('[role="group"]') || local(el,'[role="group"][aria-label]').pop();
      const target=button || like || bar;
      if (!target && !asTable) continue;
      const ids=idsIn(el);
      if (ids.size>1) continue;
      let id=ids.values().next().value;
      const fromProps=(!feed.has(id) && !table.has(id)) ? (propsInfo(target,id)||propsInfo(el,id)) : null;
      id ||= fromProps?.id;
      if (fromProps && fromProps.id===id && isInt(fromProps.saves)) remember(feed,fromProps,0,'Post');
      const saved=spoken(el);
      if (id && id===detail() && isInt(saved) && spare.get(id)?.saves!==saved) remember(spare,{id,saves:saved},batch,'X');
      if (!asTable && button && /\d/.test(button.textContent)) continue;
      if (!asTable && el.querySelector('[data-vk-views] [data-vk-more] path[d="M5 3h14v18l-7-5-7 5z"]')?.getClientRects().length) continue;
      if (id && isInt(saved) && spare.get(id)?.saves!==saved) remember(spare,{id,saves:saved},batch,'X');
      const post=feed.get(id) ?? table.get(id);
      const current=asTable && isInt(table.get(id)?.saves) ? table.get(id) :
                    isInt(saved) ? {...post,saves:saved,source:'X'} : post;
      if (!isInt(current?.saves) && (asTable || !button)) continue;
      if (asTable && id && !table.has(id)) remember(table,{...current,id,text:textOf(el).slice(0,170)},0,'Post');
      if (!target) {
        const date=el.querySelector('time');
        attach(el,date?.parentElement || el,date,current,true);
      } else if (button && button.parentElement===bar) {
        attach(el,bar,button,current,asTable);
      } else {
        const anchor=button || like || bar;
        attach(el,anchor.parentElement,anchor,current,asTable);
      }
      if(!asTable){
        const native=local(el,'[data-testid="reply"],[data-engagement-action="reply"],[data-testid="retweet"]').find(x=>x.textContent.trim()) || like || button;
        const style=native && getComputedStyle(native.querySelector('[data-testid="app-text-transition-container"] span,span')||native);
        const label=labels.get(el);
        if(label && style){
          const rgb=style.color.match(/[0-9]+/g)?.map(Number);
          label.style.setProperty('--tone',cfg.tone==='accent' && isInt(current?.saves)?(isLight()?'#0b7a55':'#59e3b1'):rgb && Math.max(...rgb.slice(0,3))<215 && Math.max(...rgb.slice(0,3))-Math.min(...rgb.slice(0,3))<65?style.color:'#8b98a5');
          label.style.setProperty('--face',style.fontFamily);
        }
      }
      seen.add(el);
    }
  }
  function candidates() {
    const out=new Set();
    const priority = 'tr,[role="row"],[data-testid="analyticsRow"]';
    for (const el of document.querySelectorAll(row+',a[href*="/status/"],[role="button"],[role="link"],time,[data-testid="tweetText"],[data-testid="Tweet-User-Avatar"],img[src*="profile_images"]')) {
      if (el.closest(mine+',[role="dialog"],'+article+',nav,header,aside,footer,thead,blockquote,[aria-hidden="true"]')) continue;
      let r=el.closest(priority) || el.closest(row) || el.closest('[role="button"],[role="link"]');
      if (!r && el.matches('a[href*="/status/"]')) r=el;
      if (!r && el.matches('time,[data-testid="tweetText"],img[src*="profile_images"]')) {
        r=el.closest('[tabindex="0"]');
        if (!r) {
          let cur=el.parentElement;
          for(let depth=0;cur && depth<9;depth++,cur=cur.parentElement) {
            if (cur.matches('main,body,section,html,[role="table"]') || cur.querySelectorAll('img[src*="profile_images"]').length>1) break;
            if (cur.querySelectorAll('svg').length>=2 && cur.textContent.length>=12) { r=cur;break; }
          }
        }
      }
      if (!r || r.querySelector('th,[role="columnheader"],'+article) || r.closest('nav,aside') || r.querySelectorAll('img[src*="profile_images"]').length>1) continue;
      if (!r.matches(row+',a[href*="/status/"]') && !r.querySelector('time,a[href*="/status/"],[data-testid="tweetText"],img[src*="profile_images"]')) continue;
      out.add(r);
    }
    return out;
  }
  // Algunas versiones de Contenido usan bloques de texto sin enlaces ni etiquetas de tabla.
  const datePattern = /^(?:[·•.]\s*)?(?:\d{1,2}\s+(?:ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic|jan|apr|aug|dec)[a-z.]*|[a-z]{3,9}\.?\s+\d{1,2})(?:,?\s+20\d\d)?$|^(?:[·•]\s*)?\d+\s*(?:min|h|s|d|m)$/i;
  function norm(s) {return s.normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200f\u2060\ufeff\ufe0e\ufe0f\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}]+/gu,'');}
  function byDate(seen,drawnIds) {
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const dates=[];
    while (walker.nextNode()) {
      const node=walker.currentNode;
      if (node.length>48 || !datePattern.test(node.data.trim())) continue;
      const el=node.parentElement;
      if (!el || el.closest(mine+',script,style,nav,aside,header,footer,[role="dialog"],[aria-hidden="true"]')) continue;
      dates.push(el);
    }
    for (const date of dates) {
      let block=date;
      for(let d=0;block && d<12;d++,block=block.parentElement) {
        if(block.matches('body,main,table,tbody,[role="table"]') || dates.some(x=>x!==date && block.contains(x))) break;
        if(seen.has(block)) break;
        const text=norm(block.textContent);
        if(text.length>1800) break;
        const p=identify(block);
        if(!p) {
          const r=block.getBoundingClientRect();
          if(r.width>490 && r.height>=40 && r.height<270 && block.querySelectorAll('svg').length>=3) {
            if(!block.querySelector('[data-sgx]') && ![...seen].some(el=>block.contains(el)||el.contains(block))){
              const id=ownId(block);
              attach(block,block,null,id && !drawnIds.has(id)?resolved(id):undefined,true,false);
              if(id)drawnIds.add(id);
              seen.add(block);
            }
            break;
          }
          continue;
        }
        if(drawnIds.has(p.id)) break;
        const target=date.closest('time')||date;
        if (!target.parentElement) break;
        if(!isInt(resolved(p.id)?.saves)) {
          const n=propsInfo(block,p.id)?.saves ?? spoken(block);
          if(isInt(n)) remember(table,{...p,saves:n},0,'X');
        }
        attach(block,target.parentElement,target,table.get(p.id)||p,true,true);
        seen.add(block);
        drawnIds.add(p.id);
        break;
      }
    }
  }
  function analyticsRows(seen) {
    const drawnIds=new Set();
    for (const el of candidates()) {
      const ids=idsIn(el);
      if (ids.size>1) continue;
      let id=ids.values().next().value;
      id ||= textLookup(el);
      const data=!isInt(table.get(id)?.saves) && propsInfo(el,id);
      id ||= data?.id;
      const matched=!ids.size && !data?.id;
      if (!id || drawnIds.has(id)) continue;
      const fresh=data?.saves ?? spoken(el);
      const base=resolved(id), other=recover(id);
      const value=base?.saves ?? fresh ?? other?.saves;
      if (!base || (base.saves===undefined && isInt(value))) {
        remember(table,{id,saves:value,text:base?.text || data?.text || other?.text || textOf(el).slice(0,160),
          organic:data?.organic, omitted:data?.omitted, implied:!isInt(fresh) && other?.implied,
          views:fresh!==undefined || data?.omitted?data?.views:other?.views, likes:fresh!==undefined?data?.likes:other?.likes},0,
          data?.organic?'Analytics':isInt(fresh)?'X':other?.source||'Post');
        resolved(id);
      }
      const cell=el.querySelector('td,[role="cell"],[role="gridcell"]') || el;
      const stamp=cell.querySelector('time') || Array.from(cell.querySelectorAll('span,div')).find(x=>!x.children.length && datePattern.test(x.textContent.trim()));
      const postTitle=cell.querySelector('[data-testid="User-Name"],[data-testid="analyticsPostHeader"]');
      const anchor=stamp?.closest('a') || stamp || postTitle;
      if (anchor && anchor!==cell && cell.contains(anchor)) attach(el,anchor.parentElement,anchor,table.get(id),true,matched);
      else {
        const text=cell.querySelector('[data-testid="tweetText"],[data-testid="postText"]');
        const head=text?.previousElementSibling;
        const line=head && !head.matches(mine+',img,svg,button,input')?head:cell;
        attach(el,line,null,table.get(id),true,matched);
      }
      seen.add(el);
      drawnIds.add(id);
    }
    byDate(seen,drawnIds);
  }
  let explorer, refreshExplorer;
  const FILTERS={query:'',filter:'yes',sort:'saves',min:''};
  let kept={...FILTERS};
  function explore(){
    if(explorer?.open)return;
    const modal=create('dialog','sgx-explorer');
    explorer=modal;
    modal.lang=cfg.lang;
    modal.setAttribute('data-sgx','filter');
    modal.setAttribute('aria-label',T.dialog);
    const top=create('div','sgx-top'), close=create('button','',T.close), reset=create('button','sgx-reset',T.reset), actions=create('div','sgx-actions');
    close.type=reset.type='button';
    close.onclick=()=>modal.close();
    actions.append(reset,close);
    top.append(create('strong','',T.saves),actions);
    const controls=create('div','sgx-controls');
    const search=create('input');
    search.type='search';search.placeholder=T.search;
    search.setAttribute('aria-label',search.placeholder);
    function select(name,choices){
      const el=create('select');
      el.setAttribute('aria-label',name);
      for(const [key,text] of Object.entries(choices))el.add(new Option(text,key));
      return el;
    }
    const filter=select(T.filter,T.filters);
    const sort=select(T.sort,T.sorts);
    const min=create('input');min.type='number';min.min='0';min.placeholder=T.min;min.setAttribute('aria-label',T.minimum);
    controls.append(search,filter,sort,min);
    function restore(){search.value=kept.query;filter.value=kept.filter;sort.value=kept.sort;min.value=kept.min;}
    restore();
    const info=create('p'), list=create('div','sgx-results');
    info.setAttribute('role','status');
    const footer=create('div','sgx-bottom'),prev=create('button','',T.prev),next=create('button','',T.next),page=create('span');
    prev.type=next.type='button';
    footer.append(prev,page,next);
    const about=create('small','',T.about+' '), diag=create('button','sgx-diag',T.diag), report=create('textarea','sgx-report');
    diag.type='button';
    report.readOnly=true;report.hidden=true;
    report.setAttribute('aria-label',T.diag);
    // Se copia aquí mismo y se enseña entero. No se envía a ningún sitio.
    diag.onclick=async()=>{
      report.value=diagnostic();report.hidden=false;report.focus();report.select();report.scrollTop=0;
      let done=false;
      try {await navigator.clipboard.writeText(report.value);done=true;}
      catch {try {done=document.execCommand('copy');} catch {}}
      diag.textContent=done?T.copied:T.diag;
    };
    about.append(diag);
    modal.append(top,controls,info,list,footer,about,report);
    let offset=0,stamp=-1;
    const rate=p=>p.views>0 && isInt(p.saves)?p.saves/p.views:-1;
    const plain=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const num=x=>isInt(x)?fmt.format(x):'—';
    function update(goTop=true){
      if(goTop)offset=0;
      stamp=version;
      kept={query:search.value,filter:filter.value,sort:sort.value,min:min.value};
      reset.hidden=Object.keys(FILTERS).every(k=>kept[k]===FILTERS[k]);
      const query=plain(search.value.trim());
      const rows=[...table.values()].filter(p=>{
        if(query && !plain(p.text).includes(query) && !p.id.includes(query))return false;
        if(min.value && !(p.saves>=Number(min.value)))return false;
        switch(filter.value){
          case 'yes':return p.saves>0;
          case 'more':return isInt(p.likes) && p.saves>p.likes;
          case 'empty':return !isInt(p.saves);
          case 'zero':return p.saves===0;
          default:return true;
        }
      });
      const value=p=>sort.value==='rate'?rate(p):p[sort.value]??-1;
      rows.sort((a,b)=>sort.value==='recent'?b.id.length-a.id.length||b.id.localeCompare(a.id):value(b)-value(a));
      if(offset>=rows.length)offset=0;
      const known=rows.filter(p=>isInt(p.saves));
      info.textContent=T.summary(fmt.format(rows.length),fmt.format(table.size),known.length?fmt.format(known.reduce((n,p)=>n+p.saves,0)):'—');
      const last=list.scrollTop;
      list.replaceChildren();
      for(const p of rows.slice(offset,offset+30)){
        const a=create('a');a.href='https://x.com/i/status/'+p.id;a.target='_blank';a.rel='noopener noreferrer';
        const copy=create('span','',p.text||'Post '+p.id);
        copy.append(create('small','',T.stats(num(p.views),num(p.likes),rate(p)<0?'—':ratio(rate(p)))));
        const badge=create('b');badge.append(symbol(),document.createTextNode(num(p.saves)));
        a.append(copy,badge);list.append(a);
      }
      if(!rows.length)list.append(create('p','',table.size?T.none:T.waiting));
      prev.disabled=!offset;next.disabled=offset+30>=rows.length;
      page.textContent=rows.length?T.page(offset+1,Math.min(offset+30,rows.length),rows.length):T.empty;
      list.scrollTop=goTop?0:last;
    }
    controls.oninput=()=>update();
    reset.onclick=()=>{kept={...FILTERS};restore();update();search.focus();};
    prev.onclick=()=>{offset-=30;update(false);list.scrollTop=0;};
    next.onclick=()=>{offset+=30;update(false);list.scrollTop=0;};
    refreshExplorer=()=>{if(version!==stamp)update(false);};
    modal.addEventListener('keydown',e=>e.stopPropagation());
    modal.onclose=()=>{modal.remove();if(explorer===modal){explorer=null;refreshExplorer=null;}};
    document.body.append(modal);update();modal.showModal();search.focus();
  }

  let heading, holder, title, layer, frame, ink=null, sticky=false;
  const gaps=[];
  // Las cifras cuelgan de una capa anclada al documento, así se desplazan con la página sin esperar al script.
  function stage() {
    if (!layer) {layer=create('div','sgx-layer');layer.setAttribute('data-sgx','layer');}
    if (!layer.isConnected) document.body.append(layer);
    return layer;
  }
  // Ancho que ocupa la columna dentro de la tabla.
  const WIDE=108;
  let scrollbar=null;
  function release() {
    holder?.removeAttribute('data-sgx-room');
    holder?.style.removeProperty('--sgx-pad');
    scrollbar?.removeAttribute('data-sgx-scroll');
    holder=null;scrollbar=null;
  }
  // El hueco se abre por dentro, con relleno, para que el borde de X siga siendo uno solo.
  // «shrink» queda para tablas sin borde propio: ahí la caja visible es la de fuera y no se toca.
  function reserve(el,row) {
    release();
    holder=el;
    const s=getComputedStyle(el);
    const painted=(s.borderRightStyle!=='none' && parseFloat(s.borderRightWidth)>0) || s.boxShadow!=='none' ||
      parseFloat(s.borderTopRightRadius)>0 || !/^(?:transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor);
    let mode='pad', pad=parseFloat(s.paddingRight)||0;
    if(/table/.test(s.display)){
      if(!painted)mode='shrink';
      else if(s.borderCollapse==='collapse'){mode='cells';pad=parseFloat(getComputedStyle(title.closest('th,td')||title).paddingRight)||0;}
    }else if(row && row.offsetParent===el && getComputedStyle(row).position==='absolute')mode='shrink';
    el.style.setProperty('--sgx-pad',pad+'px');
    el.setAttribute('data-sgx-room',mode);
  }
  const barOf=el=>{
    const s=getComputedStyle(el);
    return Math.max(0,Math.round(el.offsetWidth-el.clientWidth-(parseFloat(s.borderLeftWidth)||0)-(parseFloat(s.borderRightWidth)||0)));
  };
  function resetColumn() {
    for(const g of gaps.splice(0))g.remove();
    heading?.remove();
    layer?.remove();
    heading=null;title=null;
    sizes.disconnect();
    release();
  }
  function backdrop(el) {
    for(;el;el=el.parentElement){
      const c=getComputedStyle(el).backgroundColor;
      if(!/^(?:transparent|rgba\(.*, 0\))$/.test(c))return c;
    }
    return isLight()?'#fff':'#000';
  }
  // La tabla también puede cambiar de tamaño sin que cambie ningún nodo.
  const sizes=new ResizeObserver(()=>layout());
  // Tramo vertical realmente visible dentro de un elemento: la ventana recortada por cada ancestro.
  function windowOf(el,cache) {
    if (!el || el===document.body || el===document.documentElement) return {top:0,bottom:innerHeight};
    const known=cache.get(el);
    if (known) return known;
    const style=getComputedStyle(el);
    let up=el.parentElement;
    if (style.position==='fixed') up=null;
    else if (style.position==='absolute') {
      while (up && up!==document.body && getComputedStyle(up).position==='static') up=up.parentElement;
    }
    let {top,bottom}=windowOf(up,cache);
    if (style.overflowY!=='visible' || /paint|strict|content/.test(style.contain)) {
      const inner=el.getBoundingClientRect().top+el.clientTop;
      top=Math.max(top,inner);
      bottom=Math.min(bottom,inner+el.clientHeight);
    }
    const area={top,bottom};
    cache.set(el,area);
    return area;
  }
  function findTitle() {
    const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    while(walk.nextNode()){
      const node=walk.currentNode;
      if(node.length>24 || !/^reposts?$/i.test(node.data.trim()))continue;
      const el=node.parentElement;
      if(el.closest('[data-sgx],nav,aside,script'))continue;
      let group=el.parentElement;
      for(let j=0;group && j<10;j++,group=group.parentElement){
        if(/impresiones|impressions/i.test(group.textContent) && group.getBoundingClientRect().width>360)return el;
      }
    }
  }
  // Distancia de la línea de separación al final de la fila: por dentro (-1), en la fila siguiente (0) o sin línea.
  let rules=new WeakMap();
  function ruleOf(row) {
    if (rules.has(row)) return rules.get(row);
    const width=(el,side)=>{const s=getComputedStyle(el);return s['border'+side+'Style']==='none'?0:parseFloat(s['border'+side+'Width'])||0;};
    const end=row.getBoundingClientRect().bottom;
    let at=-1;
    for (let el=row;el && el!==holder && Math.abs(el.getBoundingClientRect().bottom-end)<1;el=el.parentElement) {
      const loose=el.tagName==='TR' && getComputedStyle(el).borderCollapse==='collapse';
      if (width(el,'Bottom')) {at=loose?0:-1;break;}
      const next=el.nextElementSibling;
      if (next && !next.matches(mine) && width(next,'Top')) {at=0;break;}
      if (!next && el.previousElementSibling && width(el,'Top')) {at=null;break;}
    }
    rules.set(row,at);
    return at;
  }
  // Recorre la página entera: solo al redibujar, nunca en cada fotograma de scroll.
  function locate(items) {
    rules=new WeakMap();
    title=findTitle();
    if(title){
      let common=title.closest('table,[role=table],[role=grid]') || title;
      if(items.length){
        while(common && !common.contains(items[0][0]))common=common.parentElement;
      }else{
        while(common && common.parentElement && !common.matches('body,main,table') && (common.getBoundingClientRect().width<530 || common.getBoundingClientRect().height<60))common=common.parentElement;
      }
      if(common && !common.matches('html,body,main') && common.getBoundingClientRect().width>530){
        if(holder!==common || !holder.hasAttribute('data-sgx-room'))reserve(common,items[0]?.[0]);
      }
    }
    // Si las filas tienen su propia barra de scroll, se queda pegada al borde, donde estaba.
    if(holder?.getAttribute('data-sgx-room')==='pad' && !scrollbar?.isConnected){
      scrollbar=null;
      for(let el=items[0]?.[0].parentElement;el && el!==holder;el=el.parentElement){
        if(/auto|scroll/.test(getComputedStyle(el).overflowY) && barOf(el)>2){scrollbar=el;el.setAttribute('data-sgx-scroll','');break;}
      }
    }
    sizes.disconnect();
    for(const el of [holder,document.body])if(el)sizes.observe(el);
    sticky=false;
    for(let el=title;el && el!==document.body;el=el.parentElement){
      if(/sticky|fixed/.test(getComputedStyle(el).position)){sticky=true;break;}
    }
    ink=null;
    const tr=title?.getBoundingClientRect(), first=items.find(([el])=>el.getBoundingClientRect().width)?.[0];
    if(tr && first){
      let best=60;
      for(const el of first.querySelectorAll('span,div,td')){
        if(el.children.length || !/^\d/.test(el.textContent.trim()))continue;
        const b=el.getBoundingClientRect(), off=Math.abs(b.left+b.width/2-tr.left-tr.width/2);
        if(b.width && off<best){best=off;const s=getComputedStyle(el);ink={color:s.color,weight:s.fontWeight,face:s.fontFamily};}
      }
    }
  }
  let slotIds = new WeakMap();
  function slotId(row) {
    const text=row.textContent, known=slotIds.get(row);
    if(known?.text===text)return known.id;
    const id=[...idsIn(row)][0] || textLookup(row) || ownId(row);
    slotIds.set(row,{text,id});
    return id;
  }
  // Si X recicla una fila, su cifra anterior se oculta hasta emparejar la publicación nueva.
  function recycled(el) {
    const owner=owners.get(el);
    if(!owner)return false;
    const ids=idsIn(el);
    if(ids.size)return !ids.has(owner.id);
    const text=norm(el.textContent);
    return owner.prefix ? !text.includes(owner.prefix) : text!==owner.whole;
  }
  // Un detalle cerrado puede seguir montado, transparente o saliendo. Solo cuenta si se ve.
  function dialogVisible(el) {
    if (el.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
    const r=el.getBoundingClientRect();
    if (r.width<=150 || r.height<=120 || r.bottom<=0 || r.right<=0 || r.top>=innerHeight || r.left>=innerWidth) return false;
    if (!el.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
    return Boolean(el.textContent.trim() || el.querySelector('svg,img,video,canvas'));
  }
  const dialogOpen=()=>[...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(dialogVisible);
  let waiting=0;
  // Cerrar un detalle no siempre cambia el documento: mientras tape la tabla se comprueba aparte.
  function awaitClose() {
    waiting ||= setTimeout(()=>{
      waiting=0;
      if (dialogOpen()) awaitClose();
      else {log('detalle cerrado');signal();}
    },250);
  }
  function positionColumn(full) {
    if(!analytics() || !ready || !cfg.analytics){resetColumn();return;}
    const items=[...labels].filter(([el,c])=>el.isConnected && c.classList.contains('sgx-analytics'));
    const hide=()=>{if(layer)layer.style.display='none';};
    if(dialogOpen()){
      if(!waiting)log('detalle abierto');
      awaitClose();
      return hide();
    }
    if(full || !title?.isConnected || (holder && !holder.isConnected))locate(items);
    if(!title && !items.length)return hide();
    stage().style.display='';
    if(!heading){
      heading=create('button','sgx-col',T.saves);
      heading.type='button';
      heading.title=T.open;
      heading.onclick=explore;
      heading.setAttribute('data-sgx','heading');
      layer.append(heading);
    }

    // Primero se mide todo y después se escribe, para no forzar varios cálculos por fotograma.
    let base=items[0]?.[0] || title;
    while(base.parentElement && base.getBoundingClientRect().width<500)base=base.parentElement;
    const mode=holder?.isConnected?holder.getAttribute('data-sgx-room'):'';
    const outer=(mode?holder:base).getBoundingClientRect();
    let ref=outer, right=Math.min(document.documentElement.clientWidth-2,outer.right+104), wide=104, radius=0, bar=0;
    if(mode==='pad' || mode==='cells'){
      const hs=getComputedStyle(holder), edge=side=>parseFloat(hs['border'+side+'Width'])||0;
      right=outer.right-edge('Right')-(mode==='pad'?(parseFloat(holder.style.getPropertyValue('--sgx-pad'))||0)+(/table/.test(hs.display)?0:barOf(holder)):0);
      wide=WIDE;
      ref=new DOMRect(outer.left,outer.top,right-WIDE-outer.left,outer.height-edge('Bottom'));
      radius=Math.max(0,(parseFloat(hs.borderBottomRightRadius)||0)-edge('Bottom'));
      if(scrollbar?.isConnected)bar=barOf(scrollbar);
    }
    const corner=layer.getBoundingClientRect();
    const origin={left:corner.left-(parseFloat(layer.style.left)||0),top:corner.top-(parseFloat(layer.style.top)||0)};
    const cache=new Map();
    const left=right-wide;
    const tr=title?.getBoundingClientRect();
    const y=tr?tr.top+tr.height/2:0;
    let header=title;
    while(header?.parentElement && header.getBoundingClientRect().width<ref.width*.82 && header.parentElement!==holder)header=header.parentElement;
    const hb=header?.getBoundingClientRect();
    const bottom=hb && hb.height<80 ? hb.bottom : y+22;
    const floor=Math.max(0,title?bottom:0);
    const hs=header && getComputedStyle(header);
    const line=hs && hs.borderBottomColor!=='rgba(0, 0, 0, 0)' && hs.borderBottomWidth!=='0px'?hs.borderBottomColor:'';
    const ts=title && getComputedStyle(title);
    // Junto al borde superior puede haber una barra fija de X tapando la fila.
    const covered=(el,cy)=>{
      if(cy<0 || cy>180)return false;
      const hit=document.elementFromPoint(ref.right-12,cy);
      // Un detalle ya cerrado puede seguir encima sin verse.
      if(hit?.closest('[role="dialog"],[aria-modal="true"]') && !dialogOpen())return false;
      return Boolean(hit) && !hit.closest(mine) && !el.contains(hit) && !hit.contains(el);
    };
    // Nada se dibuja más abajo de la propia tabla, aunque X deje filas sobrantes montadas.
    const viewOf=el=>{
      const view=windowOf(el,cache);
      return holder?.isConnected && holder.contains(el)?{top:view.top,bottom:Math.min(view.bottom,ref.bottom)}:view;
    };
    const slots=[], moves=[];
    if(holder && tr){
      for(const svg of holder.querySelectorAll('svg')){
        const b=svg.getBoundingClientRect();
        if(!b.width || b.width>34 || b.left<tr.left-32 || b.left>tr.right+15 || b.top<floor-5 || b.top>innerHeight) continue;
        let row=svg.parentElement;
        while(row && row!==holder && row.getBoundingClientRect().width<ref.width*.84)row=row.parentElement;
        if(!row || row===holder)continue;
        const r=row.getBoundingClientRect(), view=viewOf(row);
        if(b.top>=view.bottom || b.bottom<=view.top)continue;
        if(r.height<32 || r.height>320 || slots.some(x=>Math.abs(x.cy-b.top-b.height/2)<10))continue;
        slots.push({row,r,view,cy:b.top+b.height/2,used:false});
      }
    }
    const move=(c,r,cy,visible,view,row)=>{
      const rule=view && row ? ruleOf(row) : -1, line=r.bottom+(rule ?? -1);
      moves.push({c,cy,visible,end:view?Math.min(Math.round(line)+1,view.bottom):0,edge:line-Math.round(cy-11),cut:!view || rule===null || line+1>view.bottom+1 || r.bottom>ref.bottom+2});
    };
    let stale=false;
    for(const [el,c] of items){
      let box=el;
      while(box.parentElement && box.getBoundingClientRect().width<ref.width*.84 && box.parentElement!==holder && box.parentElement.getBoundingClientRect().height<=Math.max(160,box.getBoundingClientRect().height+15))box=box.parentElement;
      const r=box.getBoundingClientRect();
      const view=viewOf(box);
      if(!r.width || r.bottom<=Math.max(floor,view.top) || r.top>=view.bottom){move(c,r,0,false);continue;}
      let cy=r.top+Math.min(18,r.height/2);
      const metric=[...box.querySelectorAll('svg,td,[role="cell"]')].map(e=>e.getBoundingClientRect()).filter(b=>b.width && b.left>ref.left+ref.width*.74 && b.right<left+8).pop();
      if(metric)cy=metric.top+(metric.height>38?22:metric.height/2);
      const slot=slots.find(x=>x.row.contains(el)||Math.abs(x.cy-cy)<9);
      if(slot){cy=slot.cy;slot.used=true;}
      const old=recycled(el);
      stale||=old;
      move(c,slot?.r||r,cy,!old && cy>Math.max(floor,view.top) && cy<view.bottom && !covered(box,cy),view,slot?.row||box);
    }
    const blanks=[];
    for(const slot of slots){
      if(slot.used || slot.cy<=floor || slot.cy>ref.bottom || slot.cy<=slot.view.top || slot.cy>=slot.view.bottom || covered(slot.row,slot.cy))continue;
      blanks.push({slot,n:resolved(slotId(slot.row))?.saves});
    }
    const shown=title && windowOf(title,cache);
    const showTitle=!!title && y>shown.top && y<shown.bottom && !covered(header,y);

    const light=isLight(), accent=light?'#0b7a55':'#59e3b1';
    layer.style.setProperty('--accent',accent);
    layer.style.setProperty('--ink',cfg.tone==='accent'?accent:ink?.color||ts?.color||(light?'#0f1419':'#e7e9ea'));
    layer.style.setProperty('--head',ts?.color||(light?'#0f1419':'#e7e9ea'));
    layer.style.setProperty('--line',line||(light?'#eff3f4':'#303438'));
    layer.style.setProperty('--weight',cfg.tone==='accent'?'600':ink?.weight||'400');
    layer.style.setProperty('--face',ink?.face||ts?.fontFamily||'Arial,sans-serif');
    // La capa recorta todo lo que dibuja: nunca pasa de la última fila visible ni de la ventana,
    // así que no puede alargar la página.
    const start=Math.max(0,Math.floor(showTitle && !sticky?y-14:floor));
    const end=()=>Math.min(innerHeight,Math.max(showTitle && !sticky?bottom+1:0,...moves.map(m=>m.visible?m.end:0)));
    layer.style.left=left-bar-origin.left+'px';
    layer.style.top=start-origin.top+'px';
    layer.style.width=wide+bar+'px';
    layer.style.setProperty('--wide',wide+'px');
    const cell=holder?.querySelector('tbody td');
    const plain=cell && ![cell,cell.parentElement].some(el=>{const c=getComputedStyle(el);return parseFloat(c.borderBottomWidth)||parseFloat(c.borderTopWidth);});
    layer.classList.toggle('sgx-bare',mode==='cells' || Boolean(plain));
    // Si X no cabe en el ancho que queda, la columna tapa el sobrante en vez de mezclarse con él.
    const crowded=mode==='pad' && hb && hb.right>left+3;
    layer.style.backgroundColor=crowded?backdrop(holder):'';
    layer.style.borderTopRightRadius=crowded && radius && start<ref.top+radius?radius+'px':'';
    const place=(c,cy,visible,fixed)=>{
      c.style.display=visible?'flex':'none';
      if(!visible)return;
      c.classList.toggle('sgx-fixed',Boolean(fixed));
      c.style.left=(fixed?left:c===heading?bar:0)+'px';
      c.style.top=Math.round(cy-11)-(fixed?0:start)+'px';
    };
    place(heading,y,showTitle,sticky);
    heading.style.setProperty('--edge',(bottom-Math.round(y-11)-1)+'px');
    if(ts){heading.style.fontSize=ts.fontSize;heading.style.fontWeight=ts.fontWeight;}
    blanks.forEach(({slot,n},i)=>{
      let gap=gaps[i];
      if(!gap){
        gap=gaps[i]=create('span','sgx-col sgx-analytics sgx-empty','—');
        gap.setAttribute('data-sgx','gap');
        layer.append(gap);
      }
      const label=isInt(n)?fmt.format(n):'—';
      if(gap.textContent!==label)gap.textContent=label;
      gap.classList.toggle('sgx-empty',!isInt(n));
      move(gap,slot.r,slot.cy,true,slot.view,slot.row);
    });
    for(const g of gaps.slice(blanks.length))g.style.display='none';
    const tail=Math.floor(end());
    layer.style.height=Math.max(0,tail-start)+'px';
    layer.style.borderBottomRightRadius=radius && tail>ref.bottom-radius?radius+'px':'';
    for(const m of moves){
      place(m.c,m.cy,m.visible);
      if(!m.visible)continue;
      m.c.style.setProperty('--edge',m.edge+'px');
      m.c.classList.toggle('sgx-cut',m.cut);
    }
    if(stale)signal();
  }
  function layout(){
    if(!frame && ready && cfg.analytics && analytics())frame=requestAnimationFrame(()=>{frame=0;positionColumn(false);});
  }
  window.addEventListener('scroll',layout,{capture:true,passive:true});
  window.addEventListener('scrollend',layout,{capture:true,passive:true});
  window.addEventListener('resize',layout);
  function draw() {
    pending=0;
    if (!document.body || !ready) return;
    const seen=new Set(), active=analytics(), on=active?cfg.analytics:cfg.feed;
    if (relevant() && !paused()) {
      if (active && on) {
        slotIds=new WeakMap();
        reconcile();
        // Con un detalle encima, X oculta la tabla: se conservan las cifras ya puestas.
        if (dialogOpen()) for (const el of labels.keys()) seen.add(el);
        else analyticsRows(seen);
      }
      detailLabels();
      if (on) timeline(seen,active);
    }
    for (const [el,badge] of labels) if (!seen.has(el) || !el.isConnected) { badge.remove();labels.delete(el); }
    if(active && on){positionColumn(true);refreshExplorer?.();}
    else {resetColumn();explorer?.close();}
  }
  const embedded=()=>({order:0,content:studio(),op:'incrustado',at:Date.now(),where:'',asked:''});
  function scanScripts() {
    if (!relevant() && !studio()) return;
    for (const script of document.querySelectorAll('script[type="application/json"]:not([src])')) {
      accept(script.textContent,embedded());
    }
  }
  // Los ajustes llegan desde bridge.js. Hasta entonces no se dibuja nada.
  document.addEventListener('speclens:settings',e=>{
    let next;
    try { next=JSON.parse(e.detail); } catch {return;}
    if (!isObj(next)) return;
    const was=paused();
    cfg={feed:next.feed!==false,analytics:next.analytics!==false,tone:next.tone==='accent'?'accent':'native',lang:next.lang==='es'?'es':'en'};
    setLanguage();
    ready=true;tries=0;
    explorer?.close();
    for (const badge of labels.values()) badge.remove();
    labels.clear();
    resetColumn();
    if (paused()) forget();
    else if (was) scanScripts();
    signal();
  });
  function checkRoute() {
    const next=analytics()?location.pathname+location.search:location.pathname;
    if (route!==next) {
      routeAt=Date.now();
      if (analytics()) {
        const key=rangeOf(next);
        if (key!==activeRange) {
          // Al entrar por primera vez la lista puede haber llegado antes que la dirección: se conserva.
          if (activeRange!==null) archive();
          activeRange=key;
          restoreRange();
          log('rango',table.size);
        }
      } else if (!studio() && !detail()) {archive();activeRange=null;}
      if (!relevant() && !studio()) {
        for (const p of feed.values()) if (lastAccount && p.author===lastAccount) remember(spare,p,p.order,p.source);
        feed.clear();
      }
      route=next;
      signal();
    }
  }
  const obs=new MutationObserver(records=>{
    for(const rec of records)for(const el of rec.addedNodes){
      if(el.nodeName==='SCRIPT' && el.type==='application/json' && !el.src)accept(el.textContent,embedded());
    }
    checkRoute();
    layout();
    if (pending || !relevant()) return;
    for (const m of records) {
      if ((m.target.nodeType===1?m.target:m.target.parentElement)?.closest(mine)) continue;
      if (m.type==='childList' && m.addedNodes.length && [...m.addedNodes].every(el=>el.nodeType===1 && el.hasAttribute('data-sgx'))) continue;
      if (m.type==='attributes' && m.target.hasAttribute('aria-label') && m.target.closest(mine)) continue;
      signal();break;
    }
  });
  obs.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-hidden','inert','aria-label','href','data-tweet-id','data-post-id']});
  window.addEventListener('popstate',checkRoute);
  window.navigation?.addEventListener('currententrychange',checkRoute);
  window.addEventListener('pageshow',()=>{checkRoute();signal();});
  function refreshViews(){
    tries=0;
    signal();
  }
  window.addEventListener('focus',refreshViews);
  window.addEventListener('pageshow',refreshViews);
  document.addEventListener('visibilitychange',refreshViews);
  window.setInterval(()=>{
    if(document.hidden)return;
    const prev=route;
    checkRoute();
    if(prev!==route)tries=0;
    if(ready && cfg.analytics && analytics() && (!heading?.isConnected || !table.size) && ++tries<16)signal();
  },900);
  function initial() {
    checkRoute();
    scanScripts();
    signal();
  }
  checkRoute();
  document.dispatchEvent(new CustomEvent('speclens:hello'));
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',initial,{once:true});
  else initial();
})();

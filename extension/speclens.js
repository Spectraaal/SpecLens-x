(() => {
  'use strict';
  if (window.top !== window || location.hostname !== 'x.com') return;
  const marker = Symbol.for('spectraal.guardados.directo');
  // Misma marca que «Guardados · X»: evita cifras dobles si las dos están activas.
  if (window[marker]) return;
  window[marker] = true;

  const table = new Map(), feed = new Map();
  const labels = new Map(), owners = new WeakMap();
  const TEXT = {
    es: {
      saves:'Guardados', open:'Buscar y ordenar por guardados', dialog:'Filtrar publicaciones por guardados',
      close:'Cerrar', reset:'Restablecer', search:'Buscar en tus posts y respuestas', filter:'Filtrar', sort:'Ordenar',
      filters:{yes:'Con guardados',all:'Todos los posts',more:'Más que me gusta',empty:'Sin dato',zero:'Cero confirmados'},
      sorts:{saves:'Más guardados',rate:'Mayor tasa',views:'Más impresiones',likes:'Más me gusta',recent:'Más recientes'},
      min:'Mín. guardados', minimum:'Mínimo de guardados', prev:'Anterior', next:'Siguiente',
      about:'Solo posts cargados en Contenido. El guion indica dato desconocido. La tasa divide guardados entre impresiones.',
      summary:(rows,all,sum)=>rows+' de '+all+' publicaciones · '+sum+' guardados confirmados',
      stats:(views,likes,rate)=>views+' impresiones · '+likes+' me gusta · '+rate+' de guardados',
      none:'Sin coincidencias. Prueba «Todos los posts» o cambia los filtros.', waiting:'Esperando los datos de Contenido…',
      page:(a,b,all)=>a+'–'+b+' de '+all, empty:'0 resultados',
      count:(text,n)=>text+(n===1?' guardado':' guardados'), ofViews:' sobre impresiones', matched:'Coincidencia de texto única',
      missing:'X no ha enviado una cifra para esta publicación.', sources:{}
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
      missing:'X has not sent a number for this post.', sources:{Detalle:'Detail'}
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
    for (const k of ['rest_id','restId','id_str','tweet_id','tweetId','postId','post_id','statusId','id']) {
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
  function total(o) {
    const raw = o.organicMetricsTotal ?? o.organic_metrics_total ?? o.tweetMetricsTotal ?? o.tweet_metrics_total;
    if (!raw) return;
    const out = {};
    let any = false;
    function put(key, value) {
      const k = typeof key === 'string' && key.replace(/[_ -]/g,'').toLowerCase();
      const bucket = /^(bookmarks?|bookmarks?count|saves)$/.test(k) ? 'saves' :
        /^(impressions?|impressions?count|views)$/.test(k) ? 'views' : /^(like|likes|likes?count|favorites)$/.test(k) ? 'likes' : '';
      const n = int(value);
      if (bucket && n !== undefined) {out[bucket] = n; any = true;}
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
      for (const counts of [o.counts,o.legacy,o.public_metrics,o.publicMetrics,o]) {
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
    return {id,saves,views,likes,text,organic:Boolean(stats && (stats.saves!==undefined || saves===undefined))};
  }
  function remember(map,p,order,source) {
    const old = map.get(p.id);
    if (old && old.saves!==undefined && (p.saves===undefined ||
        (old.source==='Analytics' && source!=='Analytics') ||
        (old.order>order && (old.source==='Analytics'||source!=='Analytics')))) return;
    const same=old && source===old.source && p.saves===old.saves;
    const next = {id:p.id, text:p.text || old?.text || '', saves:p.saves,
      views:p.views ?? (same ? old.views : undefined), likes:p.likes ?? (same ? old.likes : undefined), order,source};
    if (old && old.text===next.text && old.saves===next.saves && old.views===next.views &&
        old.likes===next.likes && old.source===next.source) { old.order=Math.max(old.order,order); return; }
    map.set(p.id,next);
    if (map.size>3500) map.delete(map.keys().next().value);
    version++;
  }

  // Los totales de Analytics pertenecen al post, nunca a la cuenta ni a una serie de días.
  function readPayload(data, order, fromContent) {
    const root = data?.data ?? data;
    const viewer=root?.viewerV2 ?? root?.viewer_v2 ?? root?.viewer;
    const owner=[viewer?.user_results?.result, viewer?.userResults?.result, viewer?.user?.result,
      viewer?.user, viewer, root?.user?.result, root?.user].find(u=>u?.tweets || u?.tweets_results || u?.tweetsResults);
    if (studio() && owner && (owner.tweets || owner.tweets_results || owner.tweetsResults)) {
      const acct = idOf(owner);
      if (acct && lastAccount && acct!==lastAccount) {table.clear();feed.clear();version++;}
      if (acct) lastAccount=acct;
    }
    const stack = [[root,false,0,false]], seen = new WeakSet();
    let nodes=0;
    while (stack.length && nodes++<90000) {
      const [o,own,depth,excluded] = stack.pop();
      if (!isObj(o) || depth>55 || seen.has(o)) continue;
      seen.add(o);
      const isAccount=o===owner || o.__typename==='User' || o.__typename==='UserV2';
      const edge=own && !idOf(o) && isObj(o.node) && total(o);
      const p = !isAccount && postOf(edge?{...o.node,analytics:o}:o);
      if (p) {
        const fromTable = (analytics() || (studio() && fromContent)) && !excluded && (own || (fromContent && !owner &&
          (o.details || o.legacy || o.text || o.tweetId || o.postId) && p.organic));
        if (p.saves !== undefined && !p.organic) remember(feed,p,order,'Post');
        if (fromTable) remember(table,p,order,p.organic?'Analytics':'Post');
        else if (table.has(p.id) && isInt(p.saves) && (p.id===detail() || analytics())) {
          remember(table,p,order,p.organic?'Analytics':'Post');
        }
      }
      for (const key of Object.keys(o)) {
        const child = o[key];
        if (!isObj(child) || /^(organicMetricsTotal|organic_metrics_total|organic_metrics_time_series|organicMetricsTimeSeries|entities|extended_entities|media_entities|mediaEntities|features|errors|extensions|user_legacy|legacy|public_metrics|counts|previous_counts|previousCounts)$/.test(key)) continue;
        const skip = excluded || Boolean(p) || /quoted|retweeted|inReply|reply_to|author|aggregat|summary|time_series|TimeSeries/.test(key);
        const collection = !skip && studio() && (o===owner || (fromContent && !owner)) &&
          /^(tweets_results|tweetsResults|tweets|posts|postResults|post_results)$/.test(key);
        stack.push([child,!skip && (collection || own),depth+1,skip]);
      }
    }
  }
  function decode(raw,order,fromContent,where) {
    if (!relevant() && !(studio() && fromContent)) return;
    const before = version;
    if (typeof raw === 'string') {
      if (raw.length>16000000 || !/organic_metrics_total|organicMetricsTotal|tweetMetricsTotal|tweet_metrics_total|bookmarks?_count|bookmarks?Count/.test(raw)) return;
      const clean = raw.replace(/^\s*(?:for\s*\(;;\);|\)\]\}',?)?\s*/, '');
      try { readPayload(JSON.parse(clean),order,fromContent); }
      catch {
        for (const line of clean.split('\n')) {
          const index = line.indexOf('{');
          if (index!==-1) try { readPayload(JSON.parse(line.slice(index)),order,fromContent); } catch {}
        }
      }
    } else if (isObj(raw)) readPayload(raw,order,fromContent);
    if (before!==version) signal();
  }

  // Solo respuestas de publicaciones que X ya pidió. Nunca se inicia otra petición.
  function matches(url) {
    if (paused() || !url || (!relevant() && !studio())) return;
    let u;
    try { u=new URL(url,location.origin); } catch {return;}
    if (u.protocol!=='https:' || !['x.com','api.x.com'].includes(u.hostname)) return;
    const path=u.pathname;
    if (!/\/(?:graphql|i\/api\/2\/timeline)\//i.test(path)) return;
    const op=path.split('/').filter(Boolean).pop();
    if (/messages?|bookmarks?|settings|conversationinbox|grok|payments|dm(?:query|inbox|history)|notifications|accountoverview|communities|session|subscriptions|mutate|create|delete|favorite|unfavorite/i.test(op)) return;
    if (!/content|analytics|tweet|timeline|profile|post|search|usermedia|userhighlights|homelatest|userlikes|article|thread/i.test(op) && !analytics()) return;
    return {order:++batch, content:/content.*query|contentanalytics|analytic.*content/i.test(op),where:analytics()?location.pathname+location.search:''};
  }
  function accept(raw,info) {
    if (paused()) return;
    try { decode(raw,info.order,info.content,info.where); } catch {}
  }
  const nativeFetch=window.fetch;
  window.fetch=function(...args) {
    const result=Reflect.apply(nativeFetch,this,args);
    try {
      const input=args[0];
      const info=matches(typeof input==='string'?input:input?.url ?? input?.href);
      if (info) result.then(res=>{
        if (!res.ok || /stream|image|video|audio|font/i.test(res.headers.get('content-type')||'') ||
            Number(res.headers.get('content-length'))>16000000) return;
        return res.clone().text().then(text=>accept(text,info));
      }).catch(()=>{});
    } catch {}
    return result;
  };
  const nativeSend=XMLHttpRequest.prototype.send;
  const seenXhr = new WeakSet();
  XMLHttpRequest.prototype.send=function(...args) {
    if (!seenXhr.has(this)) {
      seenXhr.add(this);
      this.addEventListener('load',function() {
        try {
          const info=matches(this.responseURL);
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
    function visit(o, level, named) {
      if (!isObj(o) || visited.has(o) || level>4) return;
      visited.add(o);
      const data=postOf(o);
      if (data && (!expected || expected===data.id)) return data;
      const direct=validId(o.postId ?? o.tweetId ?? o.post_id ?? o.tweet_id ?? o.statusId) || (named && idOf(o));
      if (direct && (!expected || expected===direct) && (table.has(direct)||feed.has(direct))) return {id:direct};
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
      if (k && (!expected||expected===k) && (table.has(k)||feed.has(k))) return {id:k};
      found=visit(f.memoizedProps,0,false);
      if (found) return found;
    }
  }
  function textOf(root) {
    const item=root.querySelector('[data-testid="tweetText"],[data-testid="postText"],[dir="auto"][lang]') || root;
    return item.textContent.replace(/\s+/g,' ').trim();
  }
  function textLookup(root) {
    const text=textOf(root);
    if (text.length<24 || text.length>2000) return;
    const compact=norm(text);
    let found;
    for (const p of table.values()) {
      const prefix=norm(p.text).slice(0,48);
      if (prefix.length<22 || !compact.includes(prefix)) continue;
      if (found) return;
      found=p.id;
    }
    return found;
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
      const prefix=norm(p.text||'').slice(0,48);
      owners.set(root,{id:p.id,prefix:prefix.length>=12 && norm(root.textContent).includes(prefix)?prefix:''});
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
    if (!id || !isInt(number) || !table.has(id) || table.get(id).saves===number) return;
    if (table.get(id).source==='Analytics' && isInt(table.get(id).saves)) return;
    remember(table,{id,saves:number},++batch,'Detalle');
  }
  function detailLabels() {
    if (!table.size || (!analytics() && !detail())) return;
    const modals=[...document.querySelectorAll('[role="dialog"]')];
    if (!modals.length && detail() && /\/analytics\/?$/.test(location.pathname)) {
      const area=document.querySelector('main');
      if (area) modals.push(area);
    }
    for (const modal of modals) {
      const keys=idsIn(modal);
      if (detail()) keys.add(detail());
      if (!keys.size) {
        const byText=textLookup(modal);
        if (byText) keys.add(byText);
      }
      if (keys.size!==1) continue;
      const id=keys.values().next().value;
      if (!table.has(id)) continue;
      const matches=new Set();
      for (const label of modal.querySelectorAll('span,div,dt,th')) {
        if (label.children.length || label.closest(mine+',nav,[data-testid="tweetText"],blockquote')) continue;
        if (!/^(?:guardados|elementos guardados|bookmarks|marcadores)$/i.test(label.textContent.trim())) continue;
        let cur=label;
        for (let i=0;i<3 && cur && cur!==modal;i++,cur=cur.parentElement) {
          const neighbors=[cur.previousElementSibling,cur.nextElementSibling].filter(Boolean);
          if (!neighbors.length) continue;
          for (const part of neighbors) {
            const str=part.textContent.trim();
            if (/^(?:\d+|\d{1,3}(?:[., \u00a0\u202f]\d{3})+)$/.test(str)) matches.add(int(str.replace(/\D/g,'')));
          }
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
      if (id && id===detail()) fromDetail(id,saved);
      if (!asTable && button && /\d/.test(button.textContent)) continue;
      if (!asTable && el.querySelector('[data-vk-views] [data-vk-more] path[d="M5 3h14v18l-7-5-7 5z"]')?.getClientRects().length) continue;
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
  const norm = s=>s.normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200f\u2060\ufeff]+/gu,'');
  function byDate(seen,drawnIds) {
    const records=[...table.values()].map(p=>[p,norm(p.text).replace(/https?:\/\/t\.co\/\w+$/,'')]).filter(([,t])=>t.length>=12);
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
        const found=records.filter(([,t])=>text.includes(t.slice(0,Math.min(48,t.length))));
        if(found.length>1) break;
        if(!found.length) {
          const r=block.getBoundingClientRect();
          if(r.width>490 && r.height>=40 && r.height<270 && block.querySelectorAll('svg').length>=3) {
            if(!block.querySelector('[data-sgx]') && ![...seen].some(el=>block.contains(el)||el.contains(block))){
              attach(block,block,null,undefined,true,false);
              seen.add(block);
            }
            break;
          }
          continue;
        }
        const [p,t]=found[0];
        if(drawnIds.has(p.id)) break;
        if(t.length<22 && !Array.from(block.querySelectorAll('span,div,p')).some(el=>norm(el.textContent)===t)) continue;
        const target=date.closest('time')||date;
        if (!target.parentElement) break;
        attach(block,target.parentElement,target,p,true,true);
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
      const base=table.get(id), other=feed.get(id);
      const value=base?.saves ?? fresh ?? other?.saves;
      if (!base || (base.saves===undefined && isInt(value))) {
        remember(table,{id,saves:value,text:base?.text || data?.text || other?.text || textOf(el).slice(0,160),
          views:fresh!==undefined?data?.views:other?.views, likes:fresh!==undefined?data?.likes:other?.likes},0,
          data?.organic?'Analytics':isInt(fresh)?'X':'Post');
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
    modal.append(top,controls,info,list,footer,create('small','',T.about));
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

  let heading, holder, title, layer, frame, ink=null, sticky=false, scroller=null;
  const gaps=[];
  // Las cifras cuelgan de una capa anclada al documento, así se desplazan con la página sin esperar al script.
  function stage() {
    if (!layer) {layer=create('div','sgx-layer');layer.setAttribute('data-sgx','layer');}
    if (!layer.isConnected) document.body.append(layer);
    return layer;
  }
  function resetColumn() {
    for(const g of gaps.splice(0))g.remove();
    heading?.remove();
    layer?.remove();
    heading=null;title=null;scroller=null;
    holder?.removeAttribute('data-sgx-room');
    holder=null;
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
  // Recorre la página entera: solo al redibujar, nunca en cada fotograma de scroll.
  function locate(items) {
    title=findTitle();
    if(title){
      let common=title.closest('table,[role=table],[role=grid]') || title;
      if(items.length){
        while(common && !common.contains(items[0][0]))common=common.parentElement;
      }else{
        while(common && common.parentElement && !common.matches('body,main,table') && (common.getBoundingClientRect().width<530 || common.getBoundingClientRect().height<60))common=common.parentElement;
      }
      if(common && !common.matches('html,body,main') && common.getBoundingClientRect().width>530){
        if(holder!==common){holder?.removeAttribute('data-sgx-room');holder=common;holder.setAttribute('data-sgx-room','');}
      }
    }
    sticky=false;scroller=null;
    for(let el=title;el && el!==document.body;el=el.parentElement){
      if(/sticky|fixed/.test(getComputedStyle(el).position)){sticky=true;break;}
    }
    for(let el=(holder || items[0]?.[0])?.parentElement;el && el!==document.body && el!==document.documentElement;el=el.parentElement){
      if(/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight>el.clientHeight+1){scroller=el;break;}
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
  // Si X recicla una fila, su cifra anterior se oculta hasta emparejar la publicación nueva.
  function recycled(el) {
    const owner=owners.get(el);
    if(!owner)return false;
    const ids=idsIn(el);
    if(ids.size)return !ids.has(owner.id);
    return Boolean(owner.prefix) && !norm(el.textContent).includes(owner.prefix);
  }
  function positionColumn(full) {
    if(!analytics() || !ready || !cfg.analytics){resetColumn();return;}
    const items=[...labels].filter(([el,c])=>el.isConnected && c.classList.contains('sgx-analytics'));
    const hide=()=>{if(layer)layer.style.display='none';};
    if([...document.querySelectorAll('[role=dialog][aria-modal=true]')].some(x=>x.offsetWidth>150 && x.offsetHeight>120))return hide();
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
    const ref=(holder?.isConnected?holder:base).getBoundingClientRect();
    const origin=layer.getBoundingClientRect();
    const right=Math.min(document.documentElement.clientWidth-2,ref.right+104);
    const left=right-102;
    const tr=title?.getBoundingClientRect();
    const y=tr?tr.top+tr.height/2:0;
    const area=scroller?.getBoundingClientRect();
    const limit=area?Math.min(innerHeight,area.bottom):innerHeight+600;
    let header=title;
    while(header?.parentElement && header.getBoundingClientRect().width<ref.width*.82 && header.parentElement!==holder)header=header.parentElement;
    const hb=header?.getBoundingClientRect();
    const bottom=hb && hb.height<80 ? hb.bottom : y+22;
    const floor=Math.max(0,title?bottom:0,area?.top??0);
    const hs=header && getComputedStyle(header);
    const line=hs && hs.borderBottomColor!=='rgba(0, 0, 0, 0)' && hs.borderBottomWidth!=='0px'?hs.borderBottomColor:'';
    const ts=title && getComputedStyle(title);
    // Junto al borde superior puede haber una barra fija de X tapando la fila.
    const covered=(el,cy)=>{
      if(cy<0 || cy>180)return false;
      const hit=document.elementFromPoint(ref.right-12,cy);
      return Boolean(hit) && !hit.closest(mine) && !el.contains(hit) && !hit.contains(el);
    };
    const slots=[], moves=[];
    if(holder && tr){
      for(const svg of holder.querySelectorAll('svg')){
        const b=svg.getBoundingClientRect();
        if(!b.width || b.width>34 || b.left<tr.left-32 || b.left>tr.right+15 || b.top<floor-5 || b.top>limit) continue;
        let row=svg.parentElement;
        while(row && row!==holder && row.getBoundingClientRect().width<ref.width*.84)row=row.parentElement;
        if(!row || row===holder)continue;
        const r=row.getBoundingClientRect();
        if(r.height<32 || r.height>320 || slots.some(x=>Math.abs(x.cy-b.top-b.height/2)<10))continue;
        slots.push({row,r,cy:b.top+b.height/2,used:false});
      }
    }
    const move=(c,r,cy,visible)=>moves.push({c,cy,visible,edge:r.bottom-Math.round(cy-11)-1,cut:r.bottom>limit || r.bottom>ref.bottom+2});
    let stale=false;
    for(const [el,c] of items){
      let box=el;
      while(box.parentElement && box.getBoundingClientRect().width<ref.width*.84 && box.parentElement!==holder && box.parentElement.getBoundingClientRect().height<=Math.max(160,box.getBoundingClientRect().height+15))box=box.parentElement;
      const r=box.getBoundingClientRect();
      if(!r.width || r.bottom<floor || r.top>limit){move(c,r,0,false);continue;}
      let cy=r.top+Math.min(18,r.height/2);
      const metric=[...box.querySelectorAll('svg,td,[role="cell"]')].map(e=>e.getBoundingClientRect()).filter(b=>b.width && b.left>ref.left+ref.width*.74 && b.right<left+6).pop();
      if(metric)cy=metric.top+(metric.height>38?22:metric.height/2);
      const slot=slots.find(x=>x.row.contains(el)||Math.abs(x.cy-cy)<9);
      if(slot){cy=slot.cy;slot.used=true;}
      const old=recycled(el);
      stale||=old;
      move(c,slot?.r||r,cy,!old && cy>floor && cy<limit && !covered(box,cy));
    }
    const blanks=[];
    for(const slot of slots){
      if(slot.used || slot.cy<=floor || slot.cy>ref.bottom || slot.cy>limit || covered(slot.row,slot.cy))continue;
      blanks.push({slot,n:table.get(textLookup(slot.row))?.saves});
    }
    const showTitle=!!title && y>0 && y<Math.min(innerHeight,limit) && y>(area?.top??0) && !covered(header,y);

    const light=isLight(), accent=light?'#0b7a55':'#59e3b1';
    layer.style.setProperty('--accent',accent);
    layer.style.setProperty('--ink',cfg.tone==='accent'?accent:ink?.color||ts?.color||(light?'#0f1419':'#e7e9ea'));
    layer.style.setProperty('--head',ts?.color||(light?'#0f1419':'#e7e9ea'));
    layer.style.setProperty('--line',line||(light?'#eff3f4':'#303438'));
    layer.style.setProperty('--weight',cfg.tone==='accent'?'600':ink?.weight||'400');
    layer.style.setProperty('--face',ink?.face||ts?.fontFamily||'Arial,sans-serif');
    const place=(c,cy,visible,fixed)=>{
      c.style.display=visible?'flex':'none';
      if(!visible)return;
      c.classList.toggle('sgx-fixed',Boolean(fixed));
      c.style.left=(fixed?left:left-origin.left)+'px';
      c.style.top=Math.round(cy-11)-(fixed?0:origin.top)+'px';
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
      move(gap,slot.r,slot.cy,true);
    });
    for(const g of gaps.slice(blanks.length))g.style.display='none';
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
      if (active && on) analyticsRows(seen);
      detailLabels();
      if (on) timeline(seen,active);
    }
    for (const [el,badge] of labels) if (!seen.has(el) || !el.isConnected) { badge.remove();labels.delete(el); }
    if(active && on){positionColumn(true);refreshExplorer?.();}
    else {resetColumn();explorer?.close();}
  }
  function scanScripts() {
    if (!relevant() && !studio()) return;
    for (const script of document.querySelectorAll('script[type="application/json"]:not([src])')) {
      accept(script.textContent,{order:0,content:studio(),where:''});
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
    if (paused()) {table.clear();feed.clear();version++;}
    else if (was) scanScripts();
    signal();
  });
  function checkRoute() {
    const next=analytics()?location.pathname+location.search:location.pathname;
    if (route!==next) {
      if (route && analytics() && /^\/i\/(?:account_analytics|analytics)\/content/.test(route)) {
        const old=new URL(route,location.origin).searchParams;
        const params=new URLSearchParams(location.search);
        if (['days','type','from','to','startTime','endTime','startDate','endDate'].some(k=>old.get(k)!==params.get(k))) {
          table.clear(); version++;
        }
      }
      if (!studio() && !detail()) {table.clear();version++;lastAccount='';}
      if (!relevant() && !studio()) feed.clear();
      route=next;
      signal();
    }
  }
  const obs=new MutationObserver(records=>{
    for(const rec of records)for(const el of rec.addedNodes){
      if(el.nodeName==='SCRIPT' && el.type==='application/json' && !el.src)accept(el.textContent,{order:0,content:studio(),where:''});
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
  obs.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','href','data-tweet-id','data-post-id']});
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

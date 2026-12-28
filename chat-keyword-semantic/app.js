
marked.setOptions({ breaks:true, gfm:true });
const CONFIG = {
  // Ligero: sin modelo neuronal en el cliente (sin WASM, sin descarga de ~136 MB).
  // Unico chat ligero. Base: Apps Script multi-hoja (apiUrl) o JSON de respaldo.
  apiUrl: 'https://script.google.com/macros/s/AKfycbz87rMwywrHCNpmHqggNoCtmopzkmPAoDWOqmqK7Mg2J_BwE_1xYYqJWP1EOm9hZa6flA/exec', kbUrl: './knowledge-base.json?v=3',
  cacheKey: 'chat-keyword-semantic:kb:v5', // v5: MODO TESTEO sin cache de datos; produccion: reactivar convKey: 'chat-keyword-semantic:convs',
  fallbackMsg: 'Lo siento, no tengo una respuesta exacta para eso. ¿Podés reformular?',
  showSuggestions: true, maxSuggestions: 3, suggestionColumn: 'pregunta',
  backendUrl: '', tabsModeKey: 'chat-keyword-semantic:tabsMode', semanticThresholdLocal: 0.12, minConfidence: 0.022,
  includeInSearch: ['pregunta','tema','intenciones','palabras_clave']
};
let DATABASE = [], HYBRID = null;
let CONVERSATIONS = [];
try { CONVERSATIONS = JSON.parse(localStorage.getItem(CONFIG.convKey)) || []; } catch(e) { CONVERSATIONS = []; }
if (!CONVERSATIONS.length) CONVERSATIONS = [{ id: Date.now(), name: "Chat Principal", messages: [] }];
let activeConvIndex = 0, currentTargetMsg = null, pressTimer = null;
let engineReady = false;
const MenuFSM = {
  state: 'closed',          // 'closed' | 'msg' | 'hamburger'
  targetIdx: null,          // indice del mensaje cuando state==='msg'
  apply(next, idx){
    const ctx=document.getElementById('context-menu');
    const ham=document.getElementById('simple-menu');
    if(ctx){
      ctx.style.display = (next==='msg') ? 'block' : 'none';
      if(next!=='msg'){ ctx.style.left=''; ctx.style.top=''; ctx.style.right=''; ctx.style.bottom=''; ctx.style.position=''; }
    }
    if(ham){ ham.hidden = (next!=='hamburger'); }
    this.state=next;
    this.targetIdx = (next==='msg') ? (idx==null?null:idx) : null;
  },
  close(){ this.apply('closed'); },
  toggleMsg(idx){ (this.state==='msg' && this.targetIdx===idx) ? this.close() : this.apply('msg', idx); },
  toggleHam(){ this.state==='hamburger' ? this.close() : this.apply('hamburger'); }
};
// Ligero sin WASM: no hay Transformers/Orama/modelo en el cliente.
function persistConvs(){ try{ localStorage.setItem(CONFIG.convKey, JSON.stringify(CONVERSATIONS)); }catch(e){} }
function expandVars(item){ let full=(item&&item.respuesta)||""; return full.replace(/\{\{(.*?)\}\}/g,(m,key)=>{ const k=key.trim().toLowerCase(); const v=item[k]; return (v==null||v==='')?m:String(v); }); }
function withViewMore(fullText){
  const text=String(fullText||"");
  if(text.length<=220) return fullText;
  const paras=text.split(/\n\s*\n/);
  let preview=paras[0]||"", i=1;
  while(preview.trim().length<180 && i<paras.length && i<3){ preview+="\n\n"+paras[i]; i++; }
  if(i>=paras.length) return fullText;
  const id="expand_"+Math.random().toString(36).substr(2,9);
  const rest=paras.slice(i).join("\n\n");
  // Renderizar el resto con marked ANTES de inyectarlo: si va crudo dentro del
  // <div>, el parser externo lo deja como bloque HTML y se ven los ** literales.
  let restHtml=rest;
  try{ if(window.marked && marked.parse) restHtml=marked.parse(rest); }catch(e){}
  return preview+`\n\n<div id="${id}" class="extra-content">${restHtml}</div>`+`\n\n<button type="button" class="view-more-btn" data-target="${id}" aria-expanded="false">Ver más \u25be</button>`;
}
function convertLegacyViewMoreHtml(text){
  return String(text||'').replace(/<a\b([^>]*)>(.*?)<\/a>/gi,(m,attrs)=>{
    if(!/view-more-link/.test(attrs)) return m;
    const dt=((attrs.match(/data-target\s*=\s*"([^"]+)"/)||attrs.match(/data-target\s*=\s*'([^']+)'/)||[])[1])||'';
    if(!dt) return m;
    return `<button type="button" class="view-more-btn" data-target="${dt}" aria-expanded="false">Ver más \u25be</button>`;
  });
}
function migrateLegacyMessages(){
  let changed=false;
  CONVERSATIONS.forEach(c=>(c.messages||[]).forEach(m=>{
    if(m.text && m.text.includes('view-more-link')){
      const nv=convertLegacyViewMoreHtml(m.text);
      if(nv!==m.text){ m.text=nv; changed=true; }
    }
  }));
  if(changed) persistConvs();
  return changed;
}
function normalizeRenderedMsg(contentDiv, msgIndex){
  contentDiv.querySelectorAll('a[href^="http"]').forEach(a=>{
    a.setAttribute('target','_blank');
    a.setAttribute('rel','noopener noreferrer');
  });
  // Seguridad extra: cualquier <a class="view-more-link"> que sobreviva se vuelve boton.
  contentDiv.querySelectorAll('a.view-more-link').forEach(a=>{
    const b=document.createElement('button');
    b.type='button'; b.className='view-more-btn';
    b.dataset.target=a.getAttribute('data-target')||'';
    b.setAttribute('aria-expanded','false');
    b.textContent='Ver más \u25be';
    a.replaceWith(b);
  });
  // El contenido expandible pierde estilos inline viejos: manda .extra-content del CSS.
  contentDiv.querySelectorAll('.extra-content').forEach(el=>{
    const open=el.style.display==='block';
    el.removeAttribute('style');
    if(open) el.style.display='block';
  });
  // Estado expandido persistido (QA v44): si el mensaje guardado estaba abierto,
  // reabrir su Ver mas al renderizar (boton + contenido sincronizados).
  // El indice viene por parametro: al normalizar, contentDiv todavia no cuelga
  // de .msg (dataset no visible). Sin esto, expanded nunca se reaplica (QA v44).
  const hostIdx=(typeof msgIndex==='number' && !isNaN(msgIndex))?msgIndex:NaN;
  const hostMsg=(!isNaN(hostIdx) && CONVERSATIONS[activeConvIndex])?CONVERSATIONS[activeConvIndex].messages[hostIdx]:null;
  if(hostMsg && hostMsg.expanded){
    contentDiv.querySelectorAll('.extra-content').forEach(el=>{ el.style.display='block'; });
    contentDiv.querySelectorAll('.view-more-btn').forEach(b=>{ b.textContent='Ver menos \u25b4'; b.setAttribute('aria-expanded','true'); });
  }
}
function docTema(d){ return (d && (d.tema || d._hoja)) || ''; }
function commands(q){
  if(q==="/temas"){ const temas=[...new Set(DATABASE.map(docTema).filter(t=>t))]; return { respuesta:"Seleccioná un tema para ver las preguntas disponibles:", buttons:temas.map(t=>({label:t,command:`/tema ${t}`})) }; }
  if(q.startsWith("/tema ")){ const temaSel=q.replace("/tema ",""); const f=DATABASE.filter(i=>docTema(i)===temaSel); return { respuesta:`Preguntas frecuentes sobre **${temaSel}**:`, buttons:f.map(i=>({label:i[CONFIG.suggestionColumn]||i.pregunta,command:i.pregunta})) }; }
  return null;
}
function searchableText(item){ return Object.keys(item).filter(k=>CONFIG.includeInSearch.includes(k.trim().toLowerCase()) && !k.startsWith('_')).map(k=>item[k]).filter(Boolean).join('. '); }
async function findAnswer(qText){
  if(!DATABASE.length) return CONFIG.fallbackMsg;
  const q=String(qText||"").trim();
  const cmd=commands(q); if(cmd) return cmd;
  // Ligero sin WASM: BM25 + semantico local (sinonimos ES + TF-IDF/trigramas)
  // de shared/engines.js. Apps Script solo convierte la tabla en JSON: sin
  // vectores, sin Actions, sin descarga de modelo.
  let results=[];
  if(HYBRID){
    const hy=HYBRID.search(q, CONFIG.maxSuggestions+1, null);
    // Umbral de confianza (QA v44): la fusion RRF da ~0.016 a texto sin relacion
    // (ej. "asdf qwer...") y ~0.033 a consultas validas. Sin umbral, el gibberish
    // contestaba cualquier cosa. CONFIG.minConfidence separa ambos mundos.
    if(hy.length && hy[0].score>=(CONFIG.minConfidence||0)) results=hy;
  }
  if(!results.length){
    let remote=null; try{ remote=await backendSearch(q); }catch(e){ console.warn('Backend no disponible.',e); }
    if(remote && Array.isArray(remote.results)) results=remote.results.map(r=>({index:DATABASE.findIndex(d=>d.id===r.id||d.pregunta===r.pregunta), item:r.item||r, score:r.score||0})).filter(r=>r.index>=0);
  }
  if(!results.length) return CONFIG.fallbackMsg;
  const top=results[0];
  const out={ respuesta:withViewMore(expandVars(top.item)) };
  const sugg=results.slice(1);
  if(CONFIG.showSuggestions && sugg.length) out.buttons=sugg.map(r=>({label:r.item[CONFIG.suggestionColumn]||r.item.pregunta,command:r.item.pregunta}));
  return out;
}
async function sendMessage(){
  if(!engineReady) return;
  const input=document.getElementById("user-input"); const text=input.value.trim(); if(!text) return;
  addMsg(text,'user'); input.value=""; persistConvs();
  const typingId='typing_'+Date.now();
  const typingDiv=document.createElement("div"); typingDiv.className="msg bot"; typingDiv.id=typingId;
  typingDiv.innerHTML='<span style="opacity:0.6">⏳ Buscando...</span>';
  document.getElementById("chat-container").appendChild(typingDiv);
  document.getElementById("chat-container").scrollTop=9999;
  const answer=await findAnswer(text);
  typingDiv.remove(); addMsg(answer,'bot'); persistConvs();
}
async function init(){
  try{
    let docs=null;
    if(CONFIG.apiUrl){
      // MODO TESTEO sin cache: 1 llamada fresca al Sheet al abrir (sin localStorage
      // de datos ni cache de navegador). Sin red por consulta ni timer.
      // Produccion: volver a guardar/leer localStorage (respaldo offline).
      try{ localStorage.removeItem(CONFIG.cacheKey); }catch(e){}
      const loaded=await loadKb(); docs=loaded.docs;
    } else {
      try{ const c=localStorage.getItem(CONFIG.cacheKey); if(c) docs=JSON.parse(c).documents; }catch(e){}
      if(!docs){ const loaded=await loadKb(); docs=loaded.docs; try{ localStorage.setItem(CONFIG.cacheKey, JSON.stringify(loaded.raw)); }catch(e){} }
    }
    DATABASE=docs;
    { const _cm=document.getElementById('context-menu'); if(_cm && _cm.parentNode!==document.body) document.body.appendChild(_cm); }
    migrateLegacyMessages();
    HYBRID=window.ChatEngines.buildHybrid(DATABASE, {});
    engineReady=true;
    const ui=document.getElementById('user-input'); if(ui) ui.disabled=false;
    const sb=document.getElementById('send-btn'); if(sb) sb.disabled=false;
    if(!CONVERSATIONS[activeConvIndex].messages.length){ addMsg({respuesta:"¡Hola! Soy tu **Asistente Virtual** (keywords + semántico). ¿En qué puedo ayudarte hoy?",buttons:[{label:"📂 VER OPCIONES",command:"/temas"}]},'bot'); }
    else refreshChat();
    persistConvs();
  }catch(e){
    console.error('Error en init:',e);
    const ui=document.getElementById('user-input'); if(ui) ui.disabled=false;
    const sb=document.getElementById('send-btn'); if(sb) sb.disabled=false;
  }
}

/* Carga UNICA de la base: Apps Script (CONFIG.apiUrl) si esta configurada;
   si no, knowledge-base.json local de respaldo. Mismo contrato en ambos casos:
   {documents:[...]} o array pelado. Despues de cargar, todo es local. */
async function loadKb(){
  const urls=[];
  if(CONFIG.apiUrl) urls.push(CONFIG.apiUrl);
  urls.push(CONFIG.kbUrl);
  let lastErr=null;
  for(const url of urls){
    try{
      const fetchUrl = (url === CONFIG.apiUrl) ? (url + (url.includes('?') ? '&' : '?') + '_=' + Date.now()) : url;
      const resp=await fetch(fetchUrl);
      if(!resp.ok) throw new Error('HTTP '+resp.status);
      const kb=await resp.json();
      const docs=(kb && kb.documents) ? kb.documents : kb;
      if(!Array.isArray(docs)) throw new Error('La API no devolvio documents[]');
      return { docs, raw: kb, url };
    }catch(e){ lastErr=e; console.warn('No se pudo cargar la base desde '+url, e); }
  }
  throw lastErr || new Error('Sin base disponible');
}

/* UI simple para chat-keywords / chat-keyword-semantic.
   Conserva las acciones esenciales sobre el mensaje: buscar en el chat,
   compartir, eliminar, cancelar y fijar (destacar). Sin pestanas, sin bloc,
   sin vista tarjetas/lista: una sola conversacion local.
   Lo especifico de cada motor (sendMessage/init/findAnswer) vive en el boot
   de cada app ANTES de este bloque: este archivo solo pinta y actua. */

/* UI simple para chat-keywords / chat-keyword-semantic.
   Conserva las acciones esenciales sobre el mensaje: buscar en el chat,
   compartir, eliminar, cancelar y fijar (destacar). Sin pestanas, sin bloc,
   sin vista tarjetas/lista: una sola conversacion local.
   Lo especifico de cada motor (sendMessage/init/findAnswer) vive en el boot
   de cada app ANTES de este bloque: este archivo solo pinta y actua. */
/* Formato de mensajes (el mismo de la UI completa): Markdown -> HTML seguro */

/* UI simple para chat-keywords / chat-keyword-semantic.
   Conserva las acciones esenciales sobre el mensaje: buscar en el chat,
   compartir, eliminar, cancelar y fijar (destacar). Sin pestanas, sin bloc,
   sin vista tarjetas/lista: una sola conversacion local.
   Lo especifico de cada motor (sendMessage/init/findAnswer) vive en el boot
   de cada app ANTES de este bloque: este archivo solo pinta y actua. */
/* Formato de mensajes (el mismo de la UI completa): Markdown -> HTML seguro */
function cleanStrayMarkdownStars(html){
  // Textos viejos guardados pueden traer ** sueltos (markdown que quedo como
  // texto plano dentro de HTML ya renderizado): los sacamos de los nodos de texto.
  const walker=document.createTreeWalker(html.ownerDocument||document, NodeFilter.SHOW_TEXT, null);
  const tocados=[];
  while(walker.nextNode()){
    const n=walker.currentNode;
    if(n.parentNode && n.parentNode.closest && n.parentNode.closest('pre,code')) continue;
    if(/\*\*/.test(n.nodeValue)) tocados.push(n);
  }
  tocados.forEach(n=>{ n.nodeValue=n.nodeValue.replace(/\*\*/g,''); });
}
function formatMsg(text){
  let html='';
  try{ html=marked.parse(String(text||''),{ breaks:true, gfm:true }); }
  catch(e){ html='<p>'+_escSimple(String(text||''))+'</p>'; }
  html=DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['b','i','em','strong','a','div','br','hr','span','p','ul','li','small','button'],
    ALLOWED_ATTR: ['href','target','rel','id','style','class','data-target','data-command','type','aria-expanded']
  });
  const tmp=document.createElement('div');
  tmp.innerHTML=html;
  cleanStrayMarkdownStars(tmp);
  // Badge de relevancia retirado (pedido Claudio): los mensajes viejos guardados
  // lo traen en el texto; se elimina al renderizar (nunca se recrea).
  tmp.querySelectorAll('.confidence-badge').forEach(el=>el.remove());
  // Enlaces: siempre en ventana/pestana nueva (pedido Claudio): el chat no se
  // navega lejos. Los internos (#...) y javascript: tampoco se abren aca.
  tmp.querySelectorAll('a[href]').forEach(a=>{
    const href=(a.getAttribute('href')||'').trim();
    if(/^https?:\/\//i.test(href)){
      a.setAttribute('target','_blank');
      a.setAttribute('rel','noopener noreferrer');
    } else if(href==='' || href.startsWith('#') || /^javascript:/i.test(href)){
      a.removeAttribute('href');
    }
  });
  return tmp.innerHTML;
}
function stripMarkdown(text){
  // Copia limpia: primero se renderiza con marked (la fuente de verdad del
  // markdown), se saca el HTML y se quitan los residuos ** / ## que queden.
  let raw=String(text||'');
  raw=raw.replace(/<div[^>]*class="[^"]*confidence-badge[^"]*"[^>]*>[\s\S]*?<\/div>/gi,'')
         .replace(/\u2726?\s*\d+%\s*relevancia[^*\n]*/g,'');
  try{
    if(window.marked && marked.parse){
      const tmp=document.createElement('div');
      tmp.innerHTML=marked.parse(raw,{ breaks:true, gfm:true });
      raw=tmp.innerText||tmp.textContent||'';
    } else { raw=raw.replace(/<[^>]*>/g,' '); }
  }catch(e){ raw=raw.replace(/<[^>]*>/g,' '); }
  return raw
    .replace(/\*\*([^*]*?)\*\*/g,'$1').replace(/\*\*/g,'')
    .replace(/__([^_]*?)__/g,'$1').replace(/__/g,'')
    .replace(/\*([^*]*?)\*/g,'$1')
    .replace(/^#{1,6}\s+/gm,'')
    .replace(/\s+\n/g,'\n').trim();
}
function _escSimple(s){ return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function _simpleScrollBottom(){
  const c=document.getElementById('chat-container'); if(!c) return;
  const nearBottom=(c.scrollHeight-c.scrollTop-c.clientHeight)<220;
  if(nearBottom||c.scrollTop===0){ requestAnimationFrame(()=>{ c.scrollTop=c.scrollHeight; }); }
}
function refreshChat(){
  const c=document.getElementById('chat-container'); if(!c) return;
  const menuEl=document.getElementById('context-menu');
  if(menuEl){ if(menuEl.parentNode!==document.body) document.body.appendChild(menuEl); MenuFSM.close(); menuEl.style.left=''; menuEl.style.top=''; menuEl.style.right=''; menuEl.style.bottom=''; }
  c.innerHTML='';
  CONVERSATIONS[activeConvIndex].messages.forEach((m,i)=>renderMessage(m,i));
  const t=document.getElementById('header-title'); if(t) t.innerText=CONVERSATIONS[activeConvIndex].name;
  _simpleScrollBottom();
}
function persistAndRender(){ persistConvs(); refreshChat(); }
function addMsg(content, type, isHighlight){
  const now=new Date();
  const days=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
  const pad=n=>String(n).padStart(2,'0');
  const timeStr=`${days[now.getDay()]} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const msgObj={
    text: (content && typeof content==='object') ? (content.text || content.respuesta || '') : String(content||''),
    type: type,
    time: timeStr,
    highlight: !!isHighlight,
    buttons: (content && typeof content==='object') ? (content.buttons||[]) : [],
    originalData: (content && typeof content==='object') ? content : null
  };
  CONVERSATIONS[activeConvIndex].messages.push(msgObj);
  renderMessage(msgObj, CONVERSATIONS[activeConvIndex].messages.length-1);
  _simpleScrollBottom();
  setTimeout(()=>{ _simpleScrollBottom(); }, 60);
}
function renderMessage(msg, index, targetContainer){
  const container = targetContainer || document.getElementById('chat-container');
  const div = document.createElement('div');
  div.className = `msg ${msg.type} ${msg.highlight ? 'highlight' : ''}`;
  div.dataset.index = index;
  const contentDiv = document.createElement('div');
  const rawText = msg.text || msg.respuesta || '';
  contentDiv.innerHTML = (msg.type==='bot' ? formatMsg(rawText) : _escSimple(rawText));
  if(msg.type==='bot') normalizeRenderedMsg(contentDiv, index);
  div.appendChild(contentDiv);
  if (msg.buttons && msg.buttons.length){
    const bContainer=document.createElement('div'); bContainer.className='msg-buttons';
    const hr=document.createElement('hr'); hr.style.margin='10px 0'; hr.style.border='0'; hr.style.borderTop='1px solid #eee';
    bContainer.appendChild(hr);
    msg.buttons.forEach(btn=>{
      const b=document.createElement('button'); b.className='msg-btn'; b.innerText=btn.label;
      b.onclick=(e)=>{ e.stopPropagation(); if(btn.url) window.open(btn.url,'_blank'); else if(btn.command) handleCommand(btn.command); };
      bContainer.appendChild(b);
    });
    div.appendChild(bContainer);
  }
  const ts=document.createElement('span'); ts.className='timestamp'; ts.innerText=msg.time||'';
  div.appendChild(ts);
  // Boton de tres puntos (pedido Claudio v30): el menu de acciones se abre
  // SOLO tocando el (⋮). Un toque comun en la burbuja no abre nada (no tapa
  // la navegacion ni roba el click del "Ver mas"). Sin pulsacion larga.
  const menuBtn=document.createElement('button');
  menuBtn.type='button'; menuBtn.className='msg-menu-btn'; menuBtn.textContent='\u22ee';
  menuBtn.setAttribute('aria-label','Opciones del mensaje'); menuBtn.title='Opciones del mensaje';
  menuBtn.dataset.msgIndex=index;
  // Solo delegacion global: un listener directo ADEMAS del delegado disparaba
  // showContextMenu dos veces por toque y el segundo toggle cerraba el menu
  // recien abierto (bug v37, causa raiz del (⋮) mudo en el globo del bot).
  div.appendChild(menuBtn);
  container.appendChild(div);
}
function handleCommand(cmd){
  const inp=document.getElementById('user-input'); if(inp) inp.value=cmd;
  sendMessage();
}
/* Acciones sobre el contenido (menu contextual del mensaje) */
var _ctxOpenFor=null;
function menuBtnOf(msgDiv){ return msgDiv ? msgDiv.querySelector('.msg-menu-btn') : null; }
function showContextMenu(e, msgDiv){
  const menu=document.getElementById('context-menu'); if(!menu) return;
  currentTargetMsg=msgDiv;
  const index=parseInt(msgDiv.dataset.index,10);
  const msgObj=CONVERSATIONS[activeConvIndex].messages[index];
  if(!msgObj) return;
  // Veto anti doble-disparo: si el MISMO evento llega dos veces (directo +
  // delegado, o re-despachos), la segunda llamada se ignora en vez de togglear.
  // Veto anti doble-disparo: el mismo gesto puede llegar dos veces
  // (pointerup + click, o click directo + delegado). El segundo evento del
  // MISMO indice dentro de 800ms se ignora; un toque legitimo posterior
  // (evento nuevo, >800ms) si togglea.
  const _now=Date.now();
  if(showContextMenu._lastIdx===index && showContextMenu._lastAt && (_now-showContextMenu._lastAt)<800) return;
  showContextMenu._lastIdx=index; showContextMenu._lastAt=_now;
  // Toggle via FSM: mismo (⋮) abierto -> cierra; otro (⋮) -> mueve el menu.
  if(MenuFSM.state==='msg' && MenuFSM.targetIdx===index){ MenuFSM.close(); return; }
  menu.innerHTML='<div data-act="copy" data-idx="'+index+'">📋 Copiar</div>'
    +'<div data-act="delete" data-idx="'+index+'">🗑️ Eliminar</div>'
    +'<div data-act="cancel" style="border-top:1px solid var(--border)">❌ Cancelar</div>';
  // Dos modos segun el entorno:
  // - Navegador real (rects > 0): menu FIXED en body, bajo el (⋮), clamp al
  //   viewport. No queda dentro del flujo del globo (nada lo tapa/recorta).
  // - Entorno sin layout medible (rects 0, QA): absoluto dentro de la burbuja
  //   anclado por CSS. Nunca depende de una medicion para aparecer.
  menu.style.left=''; menu.style.top=''; menu.style.right=''; menu.style.bottom=''; menu.style.position='';
  const rBtn=menuBtnOf(msgDiv), rMsg=msgDiv.getBoundingClientRect();
  const rb=rBtn?rBtn.getBoundingClientRect():null;
  if(rb && rb.width>0 && rb.height>0){
    if(menu.parentNode!==document.body) document.body.appendChild(menu);
    menu.style.position='fixed';
    MenuFSM.apply('msg', index);
    const mw=menu.offsetWidth||176, mh=menu.offsetHeight||150;
    let left=rb.right-mw, top=rb.bottom+6;
    if(top+mh>window.innerHeight-8) top=Math.max(8, rb.top-mh-6);
    menu.style.left=Math.max(8,Math.min(left,window.innerWidth-mw-8))+'px';
    menu.style.top=Math.max(8,Math.min(top,window.innerHeight-mh-8))+'px';
  } else {
    menu.style.position='absolute';
    msgDiv.appendChild(menu);
    menu.style.left='auto'; menu.style.right='8px';
    menu.style.top='48px'; menu.style.bottom='auto';
    if(rMsg && rMsg.height>0 && rMsg.bottom>window.innerHeight-190){
      menu.style.top='auto'; menu.style.bottom='52px';
    }
    MenuFSM.apply('msg', index);
  }
  if(e && e.stopPropagation) e.stopPropagation();
}
function hideContextMenu(){ MenuFSM.close(); }
function hideContextMenuOutside(e){ if(!e.target.closest('#context-menu')) MenuFSM.close(); }
function hideAllMenus(){ MenuFSM.close(); }
function toggleHighlight(index){
  const msg=CONVERSATIONS[activeConvIndex].messages[index]; if(!msg) return;
  if(confirm(`¿Deseas ${msg.highlight?'quitar el fijado de':'fijar'} este mensaje?`)){
    msg.highlight=!msg.highlight; persistAndRender();
  }
  hideContextMenu();
}
function copyMessage(index){
  const msg=CONVERSATIONS[activeConvIndex].messages[index]; if(!msg) return;
  const text=stripMarkdown(msg.text||'');
  hideContextMenu();
  const aviso=()=>alert('Mensaje copiado al portapapeles.');
  const fallback=()=>{
    try{
      const ta=document.createElement('textarea');
      ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.select();
      const ok=document.execCommand && document.execCommand('copy');
      ta.remove();
      if(ok) aviso(); else alert(text);
    }catch(e){ alert(text); }
  };
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(aviso).catch(fallback);
  } else fallback();
}
function shareMessage(index){
  const msg=CONVERSATIONS[activeConvIndex].messages[index]; if(!msg) return;
  const text=stripMarkdown(msg.text||'');
  hideContextMenu();
  if(navigator.share){ navigator.share({title:'Asistente Virtual', text}).catch(()=>{}); }
  else if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(()=>alert('Mensaje copiado al portapapeles.')).catch(()=>alert(text));
  } else { alert(text); }
}
function deleteMessage(index){
  const msg=CONVERSATIONS[activeConvIndex].messages[index]; if(!msg) return;
  if(confirm('¿Eliminar este mensaje?')){
    CONVERSATIONS[activeConvIndex].messages.splice(index,1); persistAndRender();
  }
  hideContextMenu();
}
/* Buscar en chat: resalta coincidencias y las lista dentro del mismo chat */
function searchInChat(prefill){
  hideContextMenu();
  const bar=document.getElementById('simple-search');
  if(bar){ bar.style.display='flex'; const inp=document.getElementById('simple-search-input'); if(inp){ inp.focus(); inp.select(); } return; }
  const wrap=document.createElement('div');
  wrap.id='simple-search';
  wrap.style.cssText='display:flex;gap:8px;align-items:center;padding:8px 12px;background:var(--white);border-bottom:1px solid #ddd;flex:0 0 auto';
  wrap.innerHTML='<input id="simple-search-input" type="search" placeholder="Buscar en este chat…" aria-label="Buscar en este chat" style="flex:1;border:1px solid #d2d6dc;border-radius:999px;padding:10px 14px;font-size:16px;min-width:0">'
    +'<button type="button" id="simple-search-close" aria-label="Cerrar búsqueda" style="flex:.0 0 auto;border:none;background:var(--primary);color:#fff;width:40px;height:40px;border-radius:50%;cursor:pointer">✕</button>';
  const chat=document.getElementById('chat-container');
  chat.parentNode.insertBefore(wrap, chat);
  const input=document.getElementById('simple-search-input');
  const run=()=>applySearch(input.value);
  input.addEventListener('input', run);
  input.addEventListener('keydown', (ev)=>{ if(ev.key==='Enter'){ ev.preventDefault(); run(); } if(ev.key==='Escape'){ closeSearch(); } });
  document.getElementById('simple-search-close').addEventListener('click', closeSearch);
  if(typeof prefill==='string' && prefill){ input.value=prefill; }
  input.focus(); run();
}
function closeSearch(){
  const bar=document.getElementById('simple-search'); if(bar) bar.remove();
  applySearch('');
}
function applySearch(term){
  term=String(term||'').trim().toLowerCase();
  refreshChat();
  if(!term) return;
  const chat=document.getElementById('chat-container');
  chat.querySelectorAll('.msg').forEach((el,i)=>{
    const m=CONVERSATIONS[activeConvIndex].messages[i];
    if(m && String(m.text||'').toLowerCase().includes(term)){
      el.style.outline='2px solid var(--primary)';
      const hit=document.createElement('span');
      hit.className='search-hit'; hit.textContent='🔍 coincidencia';
      hit.style.cssText='display:block;margin-top:6px;font-size:12px;color:var(--primary);font-weight:600';
      el.appendChild(hit);
    }
  });
  const first=chat.querySelector('.msg[style*="outline"]');
  if(first) first.scrollIntoView({block:'center'});
}
/* Listener global unico:
   - ⋮ (ambos globos) abre/cierra el menu del mensaje (delegacion)
   - Ver mas / Ver menos
   - tocar FUERA de cualquier menu abierto lo cierra */
function hideAllMenusIfOutside(e){
  if(MenuFSM.state==='closed') return;
  // Guardia: un pointerdown sobre cualquier (⋮) nunca se trata como "tocar fuera".
  const _t0=e.target;
  if(_t0 && _t0.closest && _t0.closest('.msg-menu-btn')) return;
  const t=e.target;
  const inMsgMenu = !!(t.closest && t.closest('#context-menu'));
  const inHamMenu = !!(t.closest && t.closest('#simple-menu'));
  const onMsgBtn = !!(t.closest && t.closest('.msg-menu-btn'));
  const onHamBtn = !!(t.closest && t.closest('#menu-btn'));
  if(MenuFSM.state==='msg' && (inMsgMenu || onMsgBtn)) return;
  if(MenuFSM.state==='hamburger' && (inHamMenu || onHamBtn)) return;
  MenuFSM.close();
}
// pointerdown (no click): el toque cierra ANTES de que el elemento de abajo
// reciba su accion; asi "tocar fuera" nunca dispara lo que hay debajo.
document.addEventListener('pointerdown', hideAllMenusIfOutside, true);
document.addEventListener('click', function(e){
  if(MenuFSM.state!=='closed'){
    const t=e.target;
    const inAnyMenu = !!(t.closest && (t.closest('#context-menu')||t.closest('#simple-menu')||t.closest('.msg-menu-btn')||t.closest('#menu-btn')));
    if(!inAnyMenu) MenuFSM.close();
  }
}, true);
// Items del menu contextual por delegacion (sin onclick inline fragiles).
document.addEventListener('click', function(e){
  const it=e.target.closest ? e.target.closest('#context-menu [data-act]') : null;
  if(!it) return;
  const idx=parseInt(it.dataset.idx||'',10);
  const act=it.dataset.act;
  e.preventDefault(); e.stopPropagation();
  if(act==='copy' && !isNaN(idx)) copyMessage(idx);
  else if(act==='delete' && !isNaN(idx)) deleteMessage(idx);
  else hideContextMenu();
});
/* NOTA v40: hubo un handler pointerup que abria el menu; con el click que
   sigue detras eso toggles dos veces (abre y cierra). No re-agregar: el unico
   disparador del (⋮) es el click delegado, con veto anti doble-disparo. */
document.addEventListener('click', function(e){
  // Enlaces del chat: NUNCA navegar en esta misma vista (pedido Claudio v43).
  // Interceptamos el click: marcamos target=_blank y abrimos SIEMPRE en pestana
  // nueva con preventDefault, sin depender de que el atributo haya quedado en
  // el HTML (mensajes viejos guardados / cache). Solo enlaces http(s) dentro
  // de un .msg; el resto (menu, botones) no es <a> y sigue su camino.
  const link = e.target.closest ? e.target.closest('.msg a[href]') : null;
  if(link){
    const href=(link.getAttribute('href')||'').trim();
    if(/^https?:\/\//i.test(href)){
      link.setAttribute('target','_blank');
      link.setAttribute('rel','noopener noreferrer');
      e.preventDefault();
      e.stopPropagation();
      const w=window.open(href,'_blank','noopener,noreferrer');
      if(!w) window.location.href=href; // popup bloqueado: ultimo recurso
      return;
    }
    if(href==='' || href.startsWith('#') || /^javascript:/i.test(href)){
      e.preventDefault(); e.stopPropagation(); return;
    }
  }
  const mBtn = e.target.closest ? e.target.closest('.msg-menu-btn') : null;
  if(mBtn){
    const host=mBtn.closest('.msg');
    if(host) showContextMenu(e, host);
    e.preventDefault();
    return;
  }
  const vmBtn = e.target.closest ? e.target.closest('.view-more-btn,.view-more-link') : null;
  if(vmBtn){
    const t=document.getElementById(vmBtn.getAttribute('data-target'));
    if(t){
      const abrir = t.style.display==='none' || t.style.display==='';
      t.style.display = abrir ? 'block' : 'none';
      vmBtn.textContent = abrir ? 'Ver menos \u25b4' : 'Ver más \u25be';
      vmBtn.setAttribute('aria-expanded', String(abrir));
      // Recordar el estado expandido (QA v44): refreshChat/re-render no lo cierra
      // solo. Se guarda por indice en msg.expanded y se reaplica al renderizar.
      const _host=vmBtn.closest('.msg');
      const _idx=_host?parseInt(_host.dataset.index,10):NaN;
      if(!isNaN(_idx) && CONVERSATIONS[activeConvIndex] && CONVERSATIONS[activeConvIndex].messages[_idx]){
        CONVERSATIONS[activeConvIndex].messages[_idx].expanded=abrir;
      }
    }
    e.preventDefault();
    return;
  }
  if(e.target.classList.contains('suggestion-link')){
    const cmd=e.target.getAttribute('data-command'); if(cmd) handleCommand(cmd);
  }
});
document.addEventListener('keydown', function(e){ if(e.key==='Escape') hideAllMenus(); });
/* Sin cierre por scroll: al tocar el (⋮) el navegador puede ajustar el scroll
   del contenedor y eso cerraba el menu recien abierto en el telefono.
   Cierran: tocar fuera (pointerdown/click), Escape y los items. */

function closeSimpleMenu(){ MenuFSM.close(); }
function toggleSimpleMenu(){ MenuFSM.toggleHam(); }
function openSearchSimple(){ toggleSimpleMenu(); }
function toggleDarkModeSimple(){ document.body.classList.toggle('dark'); }
function clearSimple(){
  if(confirm('¿Limpiar esta conversación? Se borran los mensajes visibles.')){
    CONVERSATIONS[activeConvIndex].messages=[]; persistAndRender();
  }
  toggleSimpleMenu();
}
function exportSimple(){
  const name=CONVERSATIONS[activeConvIndex].name||'chat';
  const text=CONVERSATIONS[activeConvIndex].messages.map(m=>`[${m.time}] ${m.type==='user'?'TÚ':'ASISTENTE'}: ${stripMarkdown(m.text||'')}`).join('\n\n');
  const blob=new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');
  a.href=url; a.download=name.toLowerCase().replace(/[^a-z0-9]+/g,'_')+'.txt'; a.click(); URL.revokeObjectURL(url);
  toggleSimpleMenu();
}
function showPinnedSimple(){
  const box=document.getElementById('simple-pinned'); if(!box) return;
  toggleSimpleMenu();
  const pinned=CONVERSATIONS[activeConvIndex].messages.filter(m=>m.highlight);
  box.hidden=false;
  box.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>📌 Mensajes fijados</strong>'
    +'<button type="button" onclick="document.getElementById(\'simple-pinned\').hidden=true" style="border:none;background:transparent;font-size:18px;cursor:pointer">✕</button></div>'
    +(pinned.length ? pinned.map(m=>'<div class="note-item" style="margin-bottom:8px"><div style="white-space:pre-wrap">'+_escSimple(stripMarkdown(m.text||''))+'</div><small style="opacity:.6">'+_escSimple(m.time||'')+'</small></div>').join('')
                     : '<p style="opacity:.7">Todavía no fijaste ningún mensaje. Tocá un mensaje → 📌 Fijar.</p>');
}
window.onload = init;

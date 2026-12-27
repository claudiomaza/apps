
marked.setOptions({ breaks:true, gfm:true });
const CONFIG = {
  // Misma base que keywords: Apps Script (apiUrl) o knowledge-base.json de respaldo.
  apiUrl: '', kbUrl: './knowledge-base.json?v=3', embUrl: './embeddings.json?v=3',
  cacheKey: 'chat-keyword-semantic:kb:v3', embCacheKey: 'chat-keyword-semantic:emb:v3', convKey: 'chat-keyword-semantic:convs',
  fallbackMsg: 'Lo siento, no tengo una respuesta exacta para eso. ¿Podés reformular?',
  showSuggestions: true, maxSuggestions: 3, suggestionColumn: 'pregunta',
  backendUrl: '', tabsModeKey: 'chat-keyword-semantic:tabsMode', semanticThresholdNeural: 0.70, semanticThresholdLocal: 0.12,
  modelName: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', embeddingDimensions: 384,
  transformersUrl: 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.1/dist/transformers.min.js',
  neuralPrefetchIdleMs: 6000,
  includeInSearch: ['pregunta','tema','intenciones','palabras_clave']
};
let DATABASE = [], HYBRID = null, EMBEDDINGS = {};
let CONVERSATIONS = [];
try { CONVERSATIONS = JSON.parse(localStorage.getItem(CONFIG.convKey)) || []; } catch(e) { CONVERSATIONS = []; }
if (!CONVERSATIONS.length) CONVERSATIONS = [{ id: Date.now(), name: "Chat Principal", messages: [] }];
let activeConvIndex = 0, currentTargetMsg = null, pressTimer = null;
let embedder = null, engineReady = false, neuralReady = false, neuralInitPromise = null;
let neuralUsedForQuery = false;
function persistConvs(){ try{ localStorage.setItem(CONFIG.convKey, JSON.stringify(CONVERSATIONS)); }catch(e){} }
function setInitStatus(msg){ const el=document.getElementById('init-status'); if(el) el.innerHTML=msg; }
async function waitForLibs(){
  loadTransformersLazy().catch(e=>console.warn('No se pudo cargar Transformers.js', e));
  const maxWait=15000, start=Date.now();
  while(!window.Transformers){ if(Date.now()-start>maxWait) throw new Error('Timeout cargando librerías'); await new Promise(r=>setTimeout(r,100)); }
}
function loadTransformersLazy(){
  // Inyecta Transformers.js (WASM) SOLO cuando hace falta: idle o primera
  // consulta que puede usar vectores precalculados. Nada baja al abrir.
  if(window.Transformers) return Promise.resolve(window.Transformers);
  if(window.__tfPromise) return window.__tfPromise;
  window.__tfPromise=(async()=>{
    const mod=await import(CONFIG.transformersUrl);
    if(mod.env) mod.env.allowLocalModels=false;
    window.Transformers={ pipeline: mod.pipeline, env: mod.env };
    return window.Transformers;
  })();
  return window.__tfPromise;
}
function cosineSimilarity(a,b){ let dot=0,na=0,nb=0; for(let i=0;i<a.length;i++){ dot+=a[i]*b[i]; na+=a[i]*a[i]; nb+=b[i]*b[i]; } return (na&&nb)?dot/(Math.sqrt(na)*Math.sqrt(nb)):0; }
function expandVars(item){ let full=(item&&item.respuesta)||""; return full.replace(/\{\{(.*?)\}\}/g,(m,key)=>{ const k=key.trim().toLowerCase(); const v=item[k]; return (v==null||v==='')?m:String(v); }); }
function withViewMore(fullText){
  const paras=String(fullText).split(/\n/); if(paras.length<=1) return fullText;
  const id="expand_"+Math.random().toString(36).substr(2,9);
  return paras[0]+`\n\n<div id="${id}" class="extra-content" style="display:none; margin-top:10px; padding-top:10px; border-top:1px dashed #eee;">${paras.slice(1).join("\n")}</div>`+`\n\n<a href="javascript:void(0)" class="view-more-link" data-target="${id}" style="color:#007bff; font-weight:bold; text-decoration:none;">... Ver más</a>`;
}
function commands(q){
  if(q==="/temas"){ const temas=[...new Set(DATABASE.map(i=>i.tema).filter(t=>t))]; return { respuesta:"Seleccioná un tema para ver las preguntas disponibles:", buttons:temas.map(t=>({label:t,command:`/tema ${t}`})) }; }
  if(q.startsWith("/tema ")){ const temaSel=q.replace("/tema ",""); const f=DATABASE.filter(i=>i.tema===temaSel); return { respuesta:`Preguntas frecuentes sobre **${temaSel}**:`, buttons:f.map(i=>({label:i[CONFIG.suggestionColumn]||i.pregunta,command:i.pregunta})) }; }
  return null;
}
function searchableText(item){ return Object.keys(item).filter(k=>CONFIG.includeInSearch.includes(k.trim().toLowerCase()) && !k.startsWith('_')).map(k=>item[k]).filter(Boolean).join('. '); }
async function initNeuralEngine(){
  if(neuralInitPromise) return neuralInitPromise;
  neuralInitPromise=(async()=>{
    try{
      setInitStatus('Motor neuronal en segundo plano…');
      await waitForLibs();
      embedder=await window.Transformers.pipeline('feature-extraction', CONFIG.modelName, { quantized:true });
      // Base precalculada: NO se recalcula. Solo completa en segundo plano los
      // documentos sin vector (respaldo cuando la API aun no los trae).
      const faltantes=DATABASE.filter(item=>!(Array.isArray(EMBEDDINGS[item.id]) && EMBEDDINGS[item.id].length===CONFIG.embeddingDimensions));
      for(const item of faltantes){
        const output=await embedder(searchableText(item)||(item.pregunta||''), { pooling:'mean', normalize:true });
        EMBEDDINGS[item.id]=Array.from(output.data);
      }
      if(window.ChatEngines && DATABASE.length) HYBRID=window.ChatEngines.buildHybrid(DATABASE, EMBEDDINGS);
      neuralReady=true;
    }catch(e){ console.warn('Motor neuronal multilingüe no disponible; sigo con híbrido local.',e); neuralReady=false; }
  })();
  return neuralInitPromise;
}
function preloadNeuralIdle(){
  // Prefetch perezoso en idle: si el usuario no consulta antes, el modelo ya
  // esta calentito; si consulta antes, findAnswer lo espera solo esa vez.
  const kick=()=>{ initNeuralEngine(); };
  if('requestIdleCallback' in window) requestIdleCallback(kick, { timeout: CONFIG.neuralPrefetchIdleMs || 6000 });
  else setTimeout(kick, CONFIG.neuralPrefetchIdleMs || 6000);
}
async function getEmbedding(text){ const output=await embedder(text,{pooling:'mean',normalize:true}); return Array.from(output.data); }
async function backendSearch(q){
  if(!CONFIG.backendUrl) return null;
  const resp=await fetch(CONFIG.backendUrl+'?mode=search&q='+encodeURIComponent(q));
  if(!resp.ok) throw new Error('backend '+resp.status);
  return await resp.json();
}
async function findAnswer(qText){
  if(!DATABASE.length) return CONFIG.fallbackMsg;
  const q=String(qText||"").trim();
  const cmd=commands(q); if(cmd) return cmd;
  let results=[], neuralUsed=false, qEmb=null;
  // Neuronal perezoso: vectoriza SOLO el texto del usuario (WASM) y matchea por
  // coseno contra los vectores precalculados de Apps Script (EMBEDDINGS por id).
  // Sin vectores precalculados y sin motor listo todavia, no espera: sigue local.
  const hayPrecalc = DATABASE.some(d=>Array.isArray(EMBEDDINGS[d.id]));
  if(!neuralReady && hayPrecalc) initNeuralEngine(); // dispara sin bloquear la respuesta
  if(neuralReady && embedder){
    try{
      qEmb=await getEmbedding(q);
      const scored=DATABASE.map((item,i)=>({index:i, item, score:cosineSimilarity(qEmb, EMBEDDINGS[item.id]||[])}))
        .filter(r=>r.score>=CONFIG.semanticThresholdNeural)
        .sort((a,b)=>b.score-a.score).slice(0, CONFIG.maxSuggestions+1);
      if(scored.length){ neuralUsed=true; neuralUsedForQuery=true; results=scored; }
    }catch(e){ console.warn('Fallo motor neuronal, uso híbrido local.',e); }
  }
  if(!results.length && HYBRID){
    const hy=HYBRID.search(q, CONFIG.maxSuggestions+1, qEmb);
    if(hy.length && hy[0].score>0) results=hy;
  }
  if(!results.length){
    let remote=null; try{ remote=await backendSearch(q); }catch(e){ console.warn('Backend no disponible.',e); }
    if(remote && Array.isArray(remote.results)) results=remote.results.map(r=>({index:DATABASE.findIndex(d=>d.id===r.id||d.pregunta===r.pregunta), item:r.item||r, score:r.score||0})).filter(r=>r.index>=0);
  }
  if(!results.length) return CONFIG.fallbackMsg;
  const top=results[0];
  const pct=neuralUsed? Math.round(Math.max(0,Math.min(1,top.score))*100) : Math.round(Math.max(0,Math.min(1,top.score))*100);
  const label=neuralUsed? 'neuronal multilingüe' : (HYBRID.hasEmbeddings? 'híbrido + embeddings' : 'híbrido local');
  const out={ respuesta:`<div class="confidence-badge">🧠 ${pct}% relevancia · ${label}</div>\n\n`+withViewMore(expandVars(top.item)) };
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
    setInitStatus('Iniciando...');
    let docs=null, emb=null;
    try{ const c=localStorage.getItem(CONFIG.cacheKey); if(c) docs=JSON.parse(c).documents; }catch(e){}
    try{ const c=localStorage.getItem(CONFIG.embCacheKey); if(c){ const ce=JSON.parse(c); emb=(ce && ce.vectors) ? ce.vectors : ce; } }catch(e){}
    if(!docs){ const loaded=await loadKb(); docs=loaded.docs; try{ localStorage.setItem(CONFIG.cacheKey, JSON.stringify(loaded.raw)); }catch(e){} }
    if(!emb){
      try{ const r=await fetch(CONFIG.embUrl); if(r.ok){ const ej=await r.json(); emb=(ej && ej.vectors) ? ej.vectors : ej; try{ localStorage.setItem(CONFIG.embCacheKey, JSON.stringify(ej)); }catch(e){} } }catch(e){}
    }
    DATABASE=docs;
    // Base precalculada: embeddings por id (columna embedding de la API o embeddings.json).
    EMBEDDINGS=extractEmbeddings(DATABASE, emb);
    HYBRID=window.ChatEngines.buildHybrid(DATABASE, EMBEDDINGS);
    engineReady=true;
    const ov=document.getElementById('init-overlay'); if(ov) ov.classList.add('hidden');
    const ui=document.getElementById('user-input'); if(ui) ui.disabled=false;
    const sb=document.getElementById('send-btn'); if(sb) sb.disabled=false;
    if(!CONVERSATIONS[activeConvIndex].messages.length){ addMsg({respuesta:"¡Hola! Soy tu **Asistente Virtual** (keywords + semántico). ¿En qué puedo ayudarte hoy?",buttons:[{label:"📂 VER OPCIONES",command:"/temas"}]},'bot'); }
    else refreshChat();
    persistConvs();
    preloadNeuralIdle(); // neuronal perezoso: no baja el modelo al abrir; idle o primera consulta
  }catch(e){
    console.error('Error en init:',e);
    const st=document.getElementById('init-status'); if(st) st.innerHTML=`<span style="color:#ff5252">⚠️ Error: ${e.message}</span><br><br><button onclick="location.reload()" style="background:white; color:black; border:none; padding:8px 16px; border-radius:4px; cursor:pointer">Reintentar</button>`;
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
      const resp=await fetch(url);
      if(!resp.ok) throw new Error('HTTP '+resp.status);
      const kb=await resp.json();
      const docs=(kb && kb.documents) ? kb.documents : kb;
      if(!Array.isArray(docs)) throw new Error('La API no devolvio documents[]');
      return { docs, raw: kb, url };
    }catch(e){ lastErr=e; console.warn('No se pudo cargar la base desde '+url, e); }
  }
  throw lastErr || new Error('Sin base disponible');
}
function extractEmbeddings(docs, embObj){
  const out={};
  (docs||[]).forEach(d=>{
    if(d && d.id && Array.isArray(d.embedding) && d.embedding.length===CONFIG.embeddingDimensions) out[d.id]=d.embedding;
    else if(d && d.id && embObj && Array.isArray(embObj[d.id]) && embObj[d.id].length===CONFIG.embeddingDimensions) out[d.id]=embObj[d.id];
  });
  return out;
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
function formatMsg(text){
  return DOMPurify.sanitize(marked.parse(text), {
    ALLOWED_TAGS: ['b','i','em','strong','a','div','br','hr','span','p','ul','li','small'],
    ALLOWED_ATTR: ['href','target','id','style','class','data-target','data-command']
  });
}
function stripMarkdown(text){
  return String(text||'')
    .replace(/\*\*(.*?)\*\*/g,'$1').replace(/\*(.*?)\*/g,'$1')
    .replace(/__(.*?)__/g,'$1').replace(/_(.*?)_/g,'$1')
    .replace(/\[(.*?)\]\(.*?\)/g,'$1').replace(/#{1,6}\s?(.*)/g,'$1')
    .replace(/`{1,3}(.*?)`{1,3}/g,'$1').replace(/\\n/g,'\n').trim();
}
function _escSimple(s){ return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function _simpleScrollBottom(){
  const c=document.getElementById('chat-container'); if(!c) return;
  const nearBottom=(c.scrollHeight-c.scrollTop-c.clientHeight)<220;
  if(nearBottom||c.scrollTop===0){ requestAnimationFrame(()=>{ c.scrollTop=c.scrollHeight; }); }
}
function refreshChat(){
  const c=document.getElementById('chat-container'); if(!c) return;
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
  div.onclick=(e)=>showContextMenu(e, div);
  container.appendChild(div);
}
function handleCommand(cmd){
  const inp=document.getElementById('user-input'); if(inp) inp.value=cmd;
  sendMessage();
}
/* Acciones sobre el contenido (menu contextual del mensaje) */
function showContextMenu(e, msgDiv){
  const menu=document.getElementById('context-menu'); if(!menu) return;
  currentTargetMsg=msgDiv;
  const index=parseInt(msgDiv.dataset.index,10);
  const msgObj=CONVERSATIONS[activeConvIndex].messages[index];
  if(!msgObj) return;
  menu.innerHTML=`
    <div onclick="searchInChat()">🔍 Buscar en chat</div>
    <div onclick="shareMessage(${index})">📤 Compartir</div>
    <div onclick="toggleHighlight(${index})">📌 ${msgObj.highlight?'Quitar fijado':'Fijar'} mensaje</div>
    <div onclick="deleteMessage(${index})">🗑️ Eliminar</div>
    <div onclick="hideContextMenu()" style="border-top:1px solid #eee">❌ Cancelar</div>`;
  menu.style.display='block';
  menu.style.left=Math.min(e.pageX||e.clientX||0, Math.max(0,window.innerWidth-190))+'px';
  menu.style.top=Math.min(e.pageY||e.clientY||0, Math.max(0,window.innerHeight-240))+'px';
  document.addEventListener('click', hideContextMenuOutside);
  e.stopPropagation();
}
function hideContextMenu(){ const m=document.getElementById('context-menu'); if(m) m.style.display='none'; }
function hideContextMenuOutside(e){ if(!e.target.closest('#context-menu')) hideContextMenu(); }
function toggleHighlight(index){
  const msg=CONVERSATIONS[activeConvIndex].messages[index]; if(!msg) return;
  if(confirm(`¿Deseas ${msg.highlight?'quitar el fijado de':'fijar'} este mensaje?`)){
    msg.highlight=!msg.highlight; persistAndRender();
  }
  hideContextMenu();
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
/* Cerrar el menu contextual al tocar fuera (listener global) */
document.addEventListener('click', function(e){
  if(e.target.classList.contains('view-more-link')){
    const t=document.getElementById(e.target.getAttribute('data-target'));
    if(t){ t.style.display='block'; e.target.style.display='none'; const c=document.getElementById('chat-container'); if(c) c.scrollTop=c.scrollHeight; }
    return;
  }
  if(e.target.classList.contains('suggestion-link')){
    const cmd=e.target.getAttribute('data-command'); if(cmd) handleCommand(cmd);
  }
});

function toggleSimpleMenu(){
  const m=document.getElementById('simple-menu'); if(!m) return;
  m.hidden=!m.hidden;
}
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

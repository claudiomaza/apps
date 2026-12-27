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

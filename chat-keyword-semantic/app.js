
marked.setOptions({ breaks:true, gfm:true });
const CONFIG = {
  kbUrl: './knowledge-base.json?v=3', embUrl: './embeddings.json?v=3',
  cacheKey: 'chat-keyword-semantic:kb:v2', embCacheKey: 'chat-keyword-semantic:emb:v2', convKey: 'chat-keyword-semantic:convs',
  fallbackMsg: 'Lo siento, no tengo una respuesta exacta para eso. ¿Podés reformular?',
  showSuggestions: true, maxSuggestions: 3, suggestionColumn: 'pregunta',
  backendUrl: '', tabsModeKey: 'chat-keyword-semantic:tabsMode', semanticThresholdNeural: 0.70, semanticThresholdLocal: 0.12,
  modelName: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', embeddingDimensions: 384,
  includeInSearch: ['pregunta','tema','intenciones','palabras_clave']
};
let DATABASE = [], HYBRID = null, EMBEDDINGS = {};
let CONVERSATIONS = [];
try { CONVERSATIONS = JSON.parse(localStorage.getItem(CONFIG.convKey)) || []; } catch(e) { CONVERSATIONS = []; }
if (!CONVERSATIONS.length) CONVERSATIONS = [{ id: Date.now(), name: "Chat Principal", messages: [] }];
let activeConvIndex = 0, currentTargetMsg = null, pressTimer = null;
let embedder = null, oramaDB = null, engineReady = false, neuralReady = false, neuralInitPromise = null;
function persistConvs(){ try{ localStorage.setItem(CONFIG.convKey, JSON.stringify(CONVERSATIONS)); }catch(e){} }
function setInitStatus(msg){ const el=document.getElementById('init-status'); if(el) el.innerHTML=msg; }
async function waitForLibs(){
  const maxWait=15000, start=Date.now();
  while(!(window.OramaLib && window.Transformers)){ if(Date.now()-start>maxWait) throw new Error('Timeout cargando librerías'); await new Promise(r=>setTimeout(r,100)); }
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
      setInitStatus('Preparando búsqueda por significado (multilingüe)...');
      await waitForLibs();
      oramaDB=await window.OramaLib.create({ schema:{ id:'string', pregunta:'string', tema:'string', embedding:`vector[${CONFIG.embeddingDimensions}]` } });
      embedder=await window.Transformers.pipeline('feature-extraction', CONFIG.modelName, { quantized:true });
      for(let i=0;i<DATABASE.length;i++){
        const item=DATABASE[i];
        const pre=EMBEDDINGS[item.id];
        let vec;
        if(Array.isArray(pre) && pre.length===CONFIG.embeddingDimensions){ vec=pre; }
        else { const output=await embedder(searchableText(item)||(item.pregunta||''), { pooling:'mean', normalize:true }); vec=Array.from(output.data); }
        await window.OramaLib.insert(oramaDB, { id:String(i), pregunta:item.pregunta||'', tema:item.tema||'', embedding:vec });
      }
      neuralReady=true;
    }catch(e){ console.warn('Motor neuronal multilingüe no disponible; sigo con híbrido local.',e); neuralReady=false; }
  })();
  return neuralInitPromise;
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
  if(neuralReady && embedder && oramaDB){
    try{
      qEmb=await getEmbedding(q);
      const r=await window.OramaLib.search(oramaDB,{ mode:'vector', vector:{property:'embedding',value:qEmb}, similarity:CONFIG.semanticThresholdNeural, limit:CONFIG.maxSuggestions+1 });
      if(r && r.count>0){ neuralUsed=true; results=r.hits.map(h=>({index:parseInt(h.document.id,10), item:DATABASE[parseInt(h.document.id,10)], score:h.score!=null?h.score:1})); }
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
    try{ const c=localStorage.getItem(CONFIG.embCacheKey); if(c) emb=JSON.parse(c); }catch(e){}
    if(!docs){
      const resp=await fetch(CONFIG.kbUrl); if(!resp.ok) throw new Error("KB "+resp.status);
      const kb=await resp.json(); docs=kb.documents||kb;
      try{ localStorage.setItem(CONFIG.cacheKey, JSON.stringify(kb)); }catch(e){}
    }
    if(!emb){
      try{ const r=await fetch(CONFIG.embUrl); if(r.ok){ emb=await r.json(); try{ localStorage.setItem(CONFIG.embCacheKey, JSON.stringify(emb)); }catch(e){} } }catch(e){}
    }
    DATABASE=docs;
    EMBEDDINGS=(emb && emb.vectors) ? emb.vectors : {};
    HYBRID=window.ChatEngines.buildHybrid(DATABASE, EMBEDDINGS);
    engineReady=true;
    const ov=document.getElementById('init-overlay'); if(ov) ov.classList.add('hidden');
    const ui=document.getElementById('user-input'); if(ui) ui.disabled=false;
    const sb=document.getElementById('send-btn'); if(sb) sb.disabled=false;
    if(!CONVERSATIONS[activeConvIndex].messages.length){ addMsg({respuesta:"¡Hola! Soy tu **Asistente Virtual** (keywords + semántico). ¿En qué puedo ayudarte hoy?",buttons:[{label:"📂 VER OPCIONES",command:"/temas"}]},'bot'); }
    else refreshChat();
    persistConvs();
    initNeuralEngine(); // en segundo plano, bajo demanda de red inicial: no bloquea el chat
  }catch(e){
    console.error('Error en init:',e);
    const st=document.getElementById('init-status'); if(st) st.innerHTML=`<span style="color:#ff5252">⚠️ Error: ${e.message}</span><br><br><button onclick="location.reload()" style="background:white; color:black; border:none; padding:8px 16px; border-radius:4px; cursor:pointer">Reintentar</button>`;
    const ui=document.getElementById('user-input'); if(ui) ui.disabled=false;
    const sb=document.getElementById('send-btn'); if(sb) sb.disabled=false;
  }
}

function formatMsg(text) { 
            // Configuramos DOMPurify para permitir la clase y el data-target del "Ver más"
            return DOMPurify.sanitize(marked.parse(text), {
                ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'div', 'br', 'hr', 'span', 'p', 'ul', 'li', 'small'],
                ALLOWED_ATTR: ['href', 'target', 'id', 'style', 'class', 'data-target', 'data-command']
            }); 
        }

        function stripMarkdown(text) {
            return text
                .replace(/\*\*(.*?)\*\*/g, '$1')
                .replace(/\*(.*?)\*/g, '$1')
                .replace(/__(.*?)__/g, '$1')
                .replace(/_(.*?)_/g, '$1')
                .replace(/\[(.*?)\]\(.*?\)/g, '$1')
                .replace(/#{1,6}\s?(.*)/g, '$1')
                .replace(/`{1,3}(.*?)`{1,3}/g, '$1')
                .replace(/\\n/g, '\n')
                .trim();
        }

        // Listener global para el botón "Ver más"
        document.addEventListener('click', function(e) {
            if (e.target.classList.contains('view-more-link')) {
                const targetId = e.target.getAttribute('data-target');
                const targetEl = document.getElementById(targetId);
                if (targetEl) {
                    targetEl.style.display = 'block';
                    e.target.style.display = 'none';
                    // Scroll suave hacia abajo si el contenido es largo
                    const container = document.getElementById("chat-container");
                    container.scrollTop = container.scrollHeight;
                }
            }
            
            if (e.target.classList.contains('suggestion-link')) {
                const cmd = e.target.getAttribute('data-command');
                if (cmd) handleCommand(cmd);
            }
        });

        function addMsg(content, type, isHighlight = false) {
            const now = new Date();
            const days = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
            const timeStr = `${days[now.getDay()]} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
            
            const msgObj = {
                text: typeof content === 'object' ? (content.text || content.respuesta || "") : content,
                type: type,
                time: timeStr,
                highlight: isHighlight,
                buttons: typeof content === 'object' ? (content.buttons || []) : [],
                originalData: typeof content === 'object' ? content : null
            };
            
            CONVERSATIONS[activeConvIndex].messages.push(msgObj);
            renderMessage(msgObj, CONVERSATIONS[activeConvIndex].messages.length - 1);
            renderTabs();
            const container = document.getElementById("chat-container");
            container.scrollTop = container.scrollHeight;
            _scrollChatToBottom();
            setTimeout(()=>{ try{ container.scrollTop=container.scrollHeight; }catch(e){} }, 60);
        }

        function renderMetadata(data, container) {
            // No hacemos nada: el usuario controla todo vía {{}} en respuesta_ampliada
            return;
        }

        /* 
           EXPLICACIÓN DE FUNCIONAMIENTO PARA CLAUDIO (ZAPIA MAX):
           
           1. BÚSQUEDA (FUSE.JS):
              Busca en: 'pregunta', 'etiqueta', 'respuesta', 'respuesta_ampliada'.
              Ajustar 'etiqueta' en el Sheet para palabras clave.

           2. INYECCIÓN DE DATOS {{}}:
              Cualquier columna del Sheet se puede inyectar: {{columna}}.
              Si usas prefijo "_" (ej: _id), la columna es de control y no se muestra
              en ninguna lista automática, pero {{_id}} funciona perfecto.

           3. FORMATO DE LINKS (vía Markdown):
              Sintaxis: [Texto visible](https://url-del-sitio.com)
              El bot detectará los links y los mostrará subrayados.

           4. AGNOSTICISMO:
              El sistema mapea los encabezados del Sheet a minúsculas. 
              Asegúrate de que los {{tags}} coincidan con los nombres de las columnas.
        */


        function renderMessage(msg, index, targetContainer = null) {
            const container = targetContainer || document.getElementById("chat-container");
            const div = document.createElement("div");
            div.className = `msg ${msg.type} ${msg.highlight ? 'highlight' : ''}`;
            div.dataset.index = index;
            
            // Texto principal
            const contentDiv = document.createElement("div");
            const rawText = msg.text || msg.respuesta || "";
            contentDiv.innerHTML = (msg.type === 'bot' ? formatMsg(rawText) : rawText);
            div.appendChild(contentDiv);

            // Metadatos (columnas extra)
            if (msg.type === 'bot' && msg.originalData) {
                const metaContainer = document.createElement("div");
                metaContainer.className = "msg-metadata";
                renderMetadata(msg.originalData, metaContainer);
                if (metaContainer.hasChildNodes()) div.appendChild(metaContainer);
            }

            // Botones
            if (msg.buttons && msg.buttons.length > 0) {
                const bContainer = document.createElement("div");
                bContainer.className = "msg-buttons";
                // Separador visual antes de los botones
                const hr = document.createElement("hr");
                hr.style.margin = "10px 0";
                hr.style.border = "0";
                hr.style.borderTop = "1px solid #eee";
                bContainer.appendChild(hr);

                msg.buttons.forEach(btn => {
                    const b = document.createElement("button");
                    b.className = "msg-btn";
                    b.innerText = btn.label;
                    b.onclick = (e) => {
                        e.stopPropagation();
                        if (btn.url) window.open(btn.url, '_blank');
                        else if (btn.command) handleCommand(btn.command);
                    };
                    bContainer.appendChild(b);
                });
                div.appendChild(bContainer);
            }

            // Timestamp
            const ts = document.createElement("span");
            ts.className = "timestamp";
            ts.innerText = msg.time;
            div.appendChild(ts);

            div.onclick = (e) => showContextMenu(e, div);
            container.appendChild(div);
        }

        function handleCommand(cmd) {
            document.getElementById("user-input").value = cmd;
            sendMessage();
        }

        function showContextMenu(e, msgDiv) {
            const menu = document.getElementById('context-menu');
            currentTargetMsg = msgDiv;
            const index = msgDiv.dataset.index;
            const msgObj = CONVERSATIONS[activeConvIndex].messages[index];
            
            menu.innerHTML = `
                <div onclick="toggleHighlight(${index})">📌 ${msgObj.highlight ? 'Quitar destacado' : 'Destacar'}</div>
                
                <div onclick="shareMessage(${index})">📤 Compartir</div>
                <div onclick="deleteMessage(${index})">🗑️ Eliminar</div>
                <div onclick="hideContextMenu()" style="border-top:1px solid #eee">❌ Cancelar</div>
            `;
            
            menu.style.display = 'block';
            menu.style.left = Math.min(e.pageX, window.innerWidth - 180) + 'px';
            menu.style.top = Math.min(e.pageY, window.innerHeight - 220) + 'px';
            document.addEventListener('click', hideContextMenuOutside);
            e.stopPropagation();
        }

        function hideContextMenu() { document.getElementById('context-menu').style.display = 'none'; }
        function hideContextMenuOutside(e) { if(!e.target.closest('#context-menu')) hideContextMenu(); }

        function toggleHighlight(index) {
            const msg = CONVERSATIONS[activeConvIndex].messages[index];
            if(confirm(`¿Deseas ${msg.highlight ? 'quitar' : 'destacar'} este mensaje?`)) {
                msg.highlight = !msg.highlight;
                refreshChat();
                refreshActiveView();
            }
            hideContextMenu();
        }

        function shareMessage(index) {
            const text = stripMarkdown(CONVERSATIONS[activeConvIndex].messages[index].text);
            if (navigator.share) {
                navigator.share({ title: 'Asistente Virtual', text: text });
            } else {
                alert("La función de compartir no está disponible en este navegador.");
            }
            hideContextMenu();
        }

        

        function deleteMessage(index) {
            if(confirm("¿Eliminar este mensaje?")) {
                CONVERSATIONS[activeConvIndex].messages.splice(index, 1);
                refreshChat();
                refreshActiveView();
            }
            hideContextMenu();
        }

        function refreshActiveView() {
            if(!document.getElementById('full-view').classList.contains('active')) return;
            const title = document.getElementById("view-title").innerText;
            if(title === "🔍 Buscar") performSearch();
            else if(title === "📌 Mensajes Destacados") showHighlights(true);
            else if(title === "📁 Administrar Chats") manageConversations(true);
        }


        function _scrollChatToBottom(){
          const c=document.getElementById('chat-container'); if(!c) return;
          const nearBottom = (c.scrollHeight - c.scrollTop - c.clientHeight) < 220;
          if(nearBottom || c.scrollTop===0){ requestAnimationFrame(()=>{ c.scrollTop=c.scrollHeight; }); }
        }

        function refreshChat() {
            document.getElementById("chat-container").innerHTML = '';
            CONVERSATIONS[activeConvIndex].messages.forEach((m, i) => renderMessage(m, i));
            document.getElementById("header-title").innerText = CONVERSATIONS[activeConvIndex].name;
            renderTabs();
            _scrollChatToBottom();
        }

        function renderTabs() {
            const container = document.getElementById("tabs-container");
            container.innerHTML = "";
            // Pestaña fijada: Bloc de notas (siempre presente, junto a los chats)
            const notesTab = document.createElement("div");
            notesTab.className = `tab ${isNotesTabActive() ? 'active' : ''}`;
            notesTab.innerHTML = `<span>📌 📝 Bloc de notas</span>`;
            notesTab.title = "Bloc de notas (fijado, local)";
            notesTab.onclick = () => openNotes();
            container.appendChild(notesTab);
            CONVERSATIONS.forEach((c, i) => {
                const tab = document.createElement("div");
                tab.className = `tab ${i === activeConvIndex && !isNotesTabActive() ? 'active' : ''}`;
                tab.innerHTML = `<span>${c.name}</span>`;
                tab.onclick = () => switchConv(i);
                tab.oncontextmenu = (e) => { e.preventDefault(); showTabOptions(e, i); };
                tab.ontouchstart = (e) => { pressTimer = window.setTimeout(() => showTabOptions(e.touches[0], i), 600); };
                tab.ontouchend = () => clearTimeout(pressTimer);
                tab.onmousedown = (e) => { pressTimer = window.setTimeout(() => showTabOptions(e, i), 600); };
                tab.onmouseup = () => clearTimeout(pressTimer);
                container.appendChild(tab);
            });
            // Botón tipo Chrome/Brave: abre todas las pestañas (lista/tarjetas) o cicla el modo
            const ov = document.createElement("div");
            ov.className = "tab tab-overview-btn";
            ov.innerHTML = `<span title="Ver todas las pestañas">🗂️</span>`;
            ov.onclick = () => openTabsOverview();
            container.appendChild(ov);
        }

        function showTabOptions(e, index) {
            const menu = document.getElementById('context-menu');
            menu.innerHTML = `
                <div onclick="exportOneChat(${index})">📤 Guardar (Exportar)</div>
                <div onclick="renameConv(${index})">✏️ Cambiar nombre</div>
                <div onclick="closeConvManual(${index})">🗑️ Cerrar conversación</div>
                <div onclick="hideContextMenu()" style="border-top:1px solid #eee">❌ Cancelar</div>
            `;
            menu.style.display = 'block';
            menu.style.left = Math.min(e.pageX || e.clientX, window.innerWidth - 180) + 'px';
            menu.style.top = Math.min(e.pageY || e.clientY, window.innerHeight - 150) + 'px';
            document.addEventListener('click', hideContextMenuOutside);
        }

        function renameConv(index) {
            const newName = prompt("Nuevo nombre para el chat:", CONVERSATIONS[index].name);
            if(newName && newName.trim() !== "") {
                CONVERSATIONS[index].name = newName.trim();
                refreshChat();
            }
            hideContextMenu();
        }

        function createNewConversation() {
            if(confirm("¿Deseas iniciar una nueva conversación?")) {
                const name = prompt("Nombre del chat:", "Chat " + (CONVERSATIONS.length + 1));
                if(name) {
                    CONVERSATIONS.push({ id: Date.now(), name: name, messages: [] });
                    activeConvIndex = CONVERSATIONS.length - 1;
                    refreshChat();
                    addMsg(`Hola, ¿En qué puedo ayudarte?`, 'bot');
                    toggleMenu();
                }
            }
        }

        function manageConversations(keepOpen = false) {
            const content = document.getElementById("view-content");
            content.innerHTML = "";
            document.getElementById("view-title").innerText = "📁 Administrar Chats";
            CONVERSATIONS.forEach((c, i) => {
                const div = document.createElement("div");
                div.className = `conv-item ${i === activeConvIndex ? 'active' : ''}`;
                div.innerHTML = `
                    <div class="conv-name" onclick="switchConv(${i})">💬 ${c.name} (${c.messages.length})</div>
                    <div class="conv-actions">
                        <div class="conv-btn" onclick="renameConv(${i})" style="background:#eee;color:#333;">Renombrar</div>
                        <div class="conv-btn btn-export" onclick="exportOneChat(${i})">Guardar</div>
                        <div class="conv-btn btn-close" onclick="closeConvManual(${i})">Cerrar</div>
                    </div>
                `;
                content.appendChild(div);
            });
            if(!keepOpen) {
                openFullView();
                toggleMenu();
            }
        }

        function switchConv(index) {
            window._notesTabActive=false;
            activeConvIndex = index;
            refreshChat();
            closeFullView();
        }

        function closeConvManual(index) {
            if(confirm(`¿Deseas cerrar "${CONVERSATIONS[index].name}"? Se perderá la vista actual.`)) {
                CONVERSATIONS.splice(index, 1);
                
                if(CONVERSATIONS.length === 0) {
                    window.close();
                    // Fallback si window.close() es bloqueado por el navegador
                    CONVERSATIONS = [{ id: Date.now(), name: "Chat Principal", messages: [] }];
                    activeConvIndex = 0;
                    refreshChat();
                    addMsg("Hola, ¿En qué puedo ayudarte?", 'bot');
                    closeFullView();
                } else {
                    if(activeConvIndex >= CONVERSATIONS.length) activeConvIndex = CONVERSATIONS.length - 1;
                    refreshChat();
                    if(document.getElementById('full-view').classList.contains('active')) manageConversations(true);
                }
            }
            hideContextMenu();
        }

        function openSearch() {
            const content = document.getElementById("view-content");
            document.getElementById("view-title").innerText = "🔍 Buscar";
            content.innerHTML = `
                <input type="text" class="search-bar" id="search-input" placeholder="Buscar texto..." oninput="performSearch()">
                <div id="search-results" style="display:flex; flex-direction:column; gap:12px;"></div>
            `;
            openFullView();
            toggleMenu();
            setTimeout(() => document.getElementById('search-input').focus(), 100);
        }

        function performSearch() {
            const term = document.getElementById('search-input')?.value.toLowerCase() || "";
            const results = document.getElementById('search-results');
            if(!results) return;
            results.innerHTML = "";
            if(!term) return;
            CONVERSATIONS[activeConvIndex].messages.forEach((m, i) => {
                if(m.text.toLowerCase().includes(term)) renderMessage(m, i, results);
            });
        }

        function showHighlights(keepOpen = false) {
            const content = document.getElementById("view-content");
            document.getElementById("view-title").innerText = "📌 Mensajes Destacados";
            content.innerHTML = "";
            CONVERSATIONS[activeConvIndex].messages.forEach((m, i) => {
                if(m.highlight) renderMessage(m, i, content);
            });
            if(!content.innerHTML) content.innerHTML = "<p style='text-align:center; opacity:0.6;'>No hay mensajes destacados.</p>";
            if(!keepOpen) {
                openFullView();
                toggleMenu();
            }
        }

        function openFullView() { const el=document.getElementById('full-view'); el.style.display=''; el.classList.add('active'); }
        function closeFullView() { const el=document.getElementById('full-view'); el.classList.remove('active'); el.style.display='none'; if(window._notesTabActive){ window._notesTabActive=false; } try{ _editingNoteId=null; }catch(e){} renderTabs(); }
        function toggleDarkMode() { document.body.classList.toggle('dark'); toggleMenu(); }
        function confirmExport() { exportOneChat(activeConvIndex); }
        
        function exportOneChat(index) {
            if(!confirm(`¿Exportar la conversación "${CONVERSATIONS[index].name}"?`)) return;
            const messages = CONVERSATIONS[index].messages.map(m => `[${m.time}] ${m.type==='user'?'TÚ':'ASISTENTE'}: ${stripMarkdown(m.text)}`).join('\n\n');
            const blob = new Blob(['\ufeff' + messages], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${CONVERSATIONS[index].name.toLowerCase().replace(/ /g,'_')}.txt`;
            a.click();
            hideContextMenu();
        }
        
        function confirmClear() { if(confirm("¿Limpiar pantalla?")) { CONVERSATIONS[activeConvIndex].messages = []; refreshChat(); toggleMenu(); } }
        function toggleMenu() { document.getElementById('side-menu').classList.toggle('active'); document.getElementById('overlay').classList.toggle('active'); }

        /* ─── Pestañas: barra / lista vertical / tarjetas (tipo Chrome/Brave), configurable ─── */
        const TABS_MODE_KEY = CONFIG.tabsModeKey || 'chat:tabsMode';
        function getTabsMode(){ try{ return localStorage.getItem(TABS_MODE_KEY) || 'bar'; }catch(e){ return 'bar'; } }
        function setTabsMode(m){ try{ localStorage.setItem(TABS_MODE_KEY, m); }catch(e){} renderTabs(); document.querySelectorAll('#tabs-mode-select,#tabs-mode-select-menu').forEach(s=>{ s.value=m; }); }
        function cycleTabsMode(){ const order=['bar','list','cards']; setTabsMode(order[(order.indexOf(getTabsMode())+1)%order.length]); }
        function openTabsOverview(){
          const mode=getTabsMode();
          if(mode==='bar'){ cycleTabsMode(); return; }
          const content=document.getElementById("view-content");
          document.getElementById("view-title").innerText = (mode==='list' ? "🗂️ Pestañas — lista" : "🗂️ Pestañas — tarjetas");
          let html='<div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap"><label style="font-size:.9rem">Vista de pestañas:</label><select id="tabs-mode-select" onchange="setTabsMode(this.value)" style="padding:8px 10px;border-radius:999px;border:1px solid #ddd;background:var(--white);color:var(--text)"><option value="bar">Barra</option><option value="list">Lista vertical</option><option value="cards">Tarjetas</option></select><span style="font-size:.85rem;opacity:.7">Tocá una pestaña para abrirla. 📌 = fijada.</span></div>';
          const items=[];
          CONVERSATIONS.forEach((c,i)=>items.push({kind:'chat', index:i, title:c.name, sub:c.messages.length+' mensajes'}));
          items.push({kind:'notes', index:-1, title:'📝 Bloc de notas', sub:'Pestaña fijada · notas locales (IndexedDB)'});
          if(mode==='list'){
            html+=items.map(it=>`<div class="conv-item" onclick="${it.kind==='notes'?'openNotes()':`switchConv(${it.index})`}"><div class="conv-name">${it.title} <small style="opacity:.6">${it.sub}</small></div></div>`).join('');
          } else {
            html+='<div class="tabs-cards">'+items.map(it=>`<div class="tab-card" onclick="${it.kind==='notes'?'openNotes()':`switchConv(${it.index})`}"><span class="tab-ico">${it.kind==='notes'?'📝':'💬'}</span><span style="flex:1;min-width:0"><span style="display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${it.title}</span><span style="display:block;font-size:.85rem;opacity:.7">${it.sub}</span></span>${it.kind==='notes'?'<span class="tab-pin">📌 fijada</span>':''}</div>`).join('')+'</div>';
          }
          content.innerHTML=html;
          document.querySelectorAll('#tabs-mode-select,#tabs-mode-select-menu').forEach(s=>{ s.value=mode; });
          openFullView();
        }
        function isNotesTabActive(){ return !!(window._notesTabActive); }

        /* ─── Bloc de notas local CRUD (IndexedDB, sin red) — pestaña fijada en la barra ─── */
        const NOTES_DB = 'chat-notes-v1', NOTES_STORE = 'notes';
        function _notesOpen(){ return new Promise((res,rej)=>{ const r=indexedDB.open(NOTES_DB,1); r.onupgradeneeded=()=>{ r.result.createObjectStore(NOTES_STORE,{keyPath:'id'}); }; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
        async function _notesAll(){ const db=await _notesOpen(); return new Promise((res,rej)=>{ const tx=db.transaction(NOTES_STORE,'readonly'); const rq=tx.objectStore(NOTES_STORE).getAll(); rq.onsuccess=()=>res(rq.result||[]); rq.onerror=()=>rej(rq.error); }); }
        async function _notesPut(n){ const db=await _notesOpen(); return new Promise((res,rej)=>{ const tx=db.transaction(NOTES_STORE,'readwrite'); tx.objectStore(NOTES_STORE).put(n); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); }); }
        async function _notesDel(id){ const db=await _notesOpen(); return new Promise((res,rej)=>{ const tx=db.transaction(NOTES_STORE,'readwrite'); tx.objectStore(NOTES_STORE).delete(id); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); }); }
        function _notesEsc(s){ return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
        let _editingNoteId = null;
        function _notesEdit(id, text){
          _editingNoteId=id;
          const ta=document.getElementById('notes-source'); const btn=document.getElementById('notes-save-btn');
          if(ta) ta.value=text||'';
          if(btn) btn.textContent='Actualizar nota';
          const view=document.getElementById('view-content'); if(view) view.scrollTop=0;
          if(ta) ta.focus();
        }
        function _notesCancelEdit(){ _editingNoteId=null; const ta=document.getElementById('notes-source'); const btn=document.getElementById('notes-save-btn'); if(ta) ta.value=''; if(btn) btn.textContent='Guardar nota'; }
        async function _notesSave(){
          const src=document.getElementById('notes-source');
          if(!src) return;
          const txt=src.value.trim();
          if(!txt){ alert('Escribí una nota primero.'); return; }
          try{
            if(_editingNoteId){ await _notesPut({id:_editingNoteId, text:txt, updated:new Date().toISOString()}); }
            else { await _notesPut({id:'n'+Date.now(), text:txt, updated:new Date().toISOString()}); }
            _editingNoteId=null; src.value='';
            const btn=document.getElementById('notes-save-btn'); if(btn) btn.textContent='Guardar nota';
            await openNotes(true);
          }catch(e){ alert('No se pudo guardar: '+e.message); }
        }
        function _notesFromText(){ return _notesSave(); }
        async function _notesExport(){
          const list=await _notesAll().catch(()=>[]);
          const blob=new Blob(['\ufeff'+list.map(n=>`${n.updated||''}\n${n.text}`).join('\n---\n')],{type:'text/plain;charset=utf-8'});
          const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='bloc-de-notas.txt'; a.click(); URL.revokeObjectURL(url);
        }
        async function openNotes(keepOpen){
          window._notesTabActive=true;
          if(!keepOpen){ const sm=document.getElementById('side-menu'); if(sm && sm.classList.contains('active')) toggleMenu(); }
          renderTabs();
          const list=await _notesAll().catch(()=>[]);
          list.sort((a,b)=>String(b.updated||'').localeCompare(String(a.updated||'')));
          document.getElementById('view-title').textContent='📝 Bloc de notas (fijado)';
          document.getElementById('view-content').innerHTML =
            '<p style="color:var(--muted,#666);font-size:.9rem">Pestaña fijada junto a tus chats. Notas locales en este navegador (IndexedDB). Sin red, sin sincronización. CRUD completo: crear, leer, editar y borrar.</p>' +
            '<textarea id="notes-source" rows="4" placeholder="Escribí una nota…" style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #ddd;border-radius:12px;resize:vertical"></textarea>' +
            '<div style="margin:8px 0 14px;display:flex;gap:8px;flex-wrap:wrap"><button id="notes-save-btn" onclick="_notesSave()" style="background:var(--primary);color:#fff;border:none;padding:8px 16px;border-radius:20px;cursor:pointer">Guardar nota</button><button onclick="_notesCancelEdit()" style="background:transparent;border:1px solid #ddd;color:var(--text);padding:8px 16px;border-radius:20px;cursor:pointer">Cancelar edición</button><button onclick="_notesExport()" style="background:transparent;border:1px solid #ddd;color:var(--text);padding:8px 16px;border-radius:20px;cursor:pointer">Exportar .txt</button></div>' +
            (list.length ? list.map(n=>`<div class="note-item"><div style="white-space:pre-wrap">${_notesEsc(n.text)}</div><small style="opacity:.6">${_notesEsc(n.updated||'')}</small> <button onclick="_notesEdit('${n.id}', ${_notesEsc(JSON.stringify(n.text))})" title="Editar" style="border:none;background:none;cursor:pointer">✏️</button> <button onclick="_notesDel('${n.id}').then(()=>openNotes(true))" title="Eliminar" style="border:none;background:none;cursor:pointer">🗑️</button></div>`).join('') : '<p>Sin notas todavía.</p>');
          openFullView();
        }
window.onload = init;

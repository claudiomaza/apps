
marked.setOptions({ breaks:true, gfm:true });
const CONFIG = {
  kbUrl: './knowledge-base.json?v=1',
  cacheKey: 'chat-semantic:kb:v1',
  convKey: 'sem_convs',
  fallbackMsg: 'Lo siento, no tengo una respuesta exacta para eso. ¿Podés reformular?',
  showSuggestions: true, maxSuggestions: 3,
  semanticThreshold: 0.12,
  semanticThresholdNeural: 0.70,
  modelName: 'Xenova/all-MiniLM-L6-v2',
  embeddingDimensions: 384,
  includeInSearch: ['pregunta','tema','intenciones','palabras_clave'],
  suggestionColumn: 'pregunta'
};
let DATABASE = [];
let CONVERSATIONS = [];
try { CONVERSATIONS = JSON.parse(localStorage.getItem(CONFIG.convKey)) || []; } catch(e) { CONVERSATIONS = []; }
if (!CONVERSATIONS.length) CONVERSATIONS = [{ id: Date.now(), name: "Chat Principal", messages: [] }];
let activeConvIndex = 0;
let currentTargetMsg = null;
let pressTimer = null;
let embedder = null;
let oramaDB = null;
let engineReady = false;
let localEngine = null;
let neuralReady = false;

function persistConvs(){ try{ localStorage.setItem(CONFIG.convKey, JSON.stringify(CONVERSATIONS)); }catch(e){} }
function setInitStatus(msg){ const el=document.getElementById('init-status'); if(el) el.innerHTML=msg; }
async function waitForLibs(){
  const maxWait=15000, start=Date.now();
  while(!(window.OramaLib && window.Transformers)){
    if(Date.now()-start>maxWait) throw new Error('Timeout cargando librerías');
    await new Promise(r=>setTimeout(r,100));
  }
}
function cosineSimilarity(a,b){
  let dot=0,na=0,nb=0;
  for(let i=0;i<a.length;i++){ dot+=a[i]*b[i]; na+=a[i]*a[i]; nb+=b[i]*b[i]; }
  return (na&&nb)? dot/(Math.sqrt(na)*Math.sqrt(nb)) : 0;
}
async function initSemanticEngine(data){
  localEngine = window.SemanticCore.build(data);
  engineReady = true;
  try {
    setInitStatus('Preparando búsqueda por significado...');
    await waitForLibs();
    oramaDB = await window.OramaLib.create({ schema:{ id:'string', pregunta:'string', tema:'string', embedding:`vector[${CONFIG.embeddingDimensions}]` } });
    embedder = await window.Transformers.pipeline('feature-extraction', CONFIG.modelName, { quantized:true });
    setInitStatus(`Indexando ${data.length} entradas...`);
    for(let i=0;i<data.length;i++){
      const item=data[i];
      const textToEmbed = Object.keys(item).filter(k=>{ const ck=k.trim().toLowerCase(); return CONFIG.includeInSearch.includes(ck) && !k.startsWith('_'); }).map(k=>item[k]).filter(Boolean).join('. ');
      const output = await embedder(textToEmbed || (item.pregunta||''), { pooling:'mean', normalize:true });
      await window.OramaLib.insert(oramaDB, { id:String(i), pregunta:item.pregunta||'', tema:item.tema||'', embedding:Array.from(output.data) });
      if(i%10===0) setInitStatus(`Indexando... ${i}/${data.length}`);
    }
    neuralReady = true;
  } catch(e){
    console.warn('Motor neuronal no disponible; sigo con búsqueda semántica local (offline).', e);
    neuralReady = false;
  }
}
async function getEmbedding(text){
  const output = await embedder(text, { pooling:'mean', normalize:true });
  return Array.from(output.data);
}
function expandVars(text,item){
  let full=(item&&item.respuesta)||"";
  return full.replace(/\{\{(.*?)\}\}/g,(m,key)=>{ const k=key.trim().toLowerCase(); const v=item[k]; return (v==null||v==='')?m:String(v); });
}
function withViewMore(fullText){
  const paras=String(fullText).split(/\n/);
  if(paras.length<=1) return fullText;
  const id="expand_"+Math.random().toString(36).substr(2,9);
  const resto=paras.slice(1).join("\n");
  return paras[0]+`\n\n<div id="${id}" class="extra-content" style="display:none; margin-top:10px; padding-top:10px; border-top:1px dashed #eee;">${resto}</div>`+`\n\n<a href="javascript:void(0)" class="view-more-link" data-target="${id}" style="color:#007bff; font-weight:bold; text-decoration:none;">... Ver más</a>`;
}
async function findAnswer(query){
  if(!DATABASE.length) return CONFIG.fallbackMsg;
  const q=String(query||"").trim();
  if(q==="/temas"){
    const temas=[...new Set(DATABASE.map(i=>i.tema).filter(t=>t))];
    return { respuesta:"Seleccioná un tema para ver las preguntas disponibles:", buttons: temas.map(t=>({label:t, command:`/tema ${t}`})) };
  }
  if(q.startsWith("/tema ")){
    const temaSel=q.replace("/tema ","");
    const filtradas=DATABASE.filter(i=>i.tema===temaSel);
    return { respuesta:`Preguntas frecuentes sobre **${temaSel}**:`, buttons: filtradas.map(i=>({label:i[CONFIG.suggestionColumn]||i.pregunta, command:i.pregunta})) };
  }
  let results=[];
  let neuralUsed=false;
  if(neuralReady && embedder && oramaDB){
    try{
      const qe=await getEmbedding(q);
      const locked=qe.slice();
      const r=await window.OramaLib.search(oramaDB,{ mode:'vector', vector:{property:'embedding', value:qe}, similarity:CONFIG.semanticThresholdNeural, limit:CONFIG.maxSuggestions+1 });
      if(r && r.count>0){
        neuralUsed=true;
        results=r.hits.map(h=>({ index:parseInt(h.document.id,10), item:DATABASE[parseInt(h.document.id,10)], score: h.score!=null?h.score:cosineSimilarity(locked, locked) }));
      }
    }catch(e){ console.warn('Fallo motor neuronal, uso local.',e); }
  }
  if(!results.length && localEngine){
    results=localEngine.search(q, CONFIG.maxSuggestions+1).filter(r=>r.score>=CONFIG.semanticThreshold);
  }
  if(!results.length) return CONFIG.fallbackMsg;
  const top=results[0];
  const pct=Math.round((neuralUsed? Math.max(0,Math.min(1,top.score)) : top.score)*100);
  const badge=`<div class="confidence-badge">🧠 ${pct}% relevancia${neuralUsed?' · neuronal':' · local'}</div>\n\n`;
  const out={ respuesta: badge + withViewMore(expandVars("",top.item)) };
  const sugg=results.slice(1);
  if(CONFIG.showSuggestions && sugg.length) out.buttons=sugg.map(r=>({label:r.item[CONFIG.suggestionColumn]||r.item.pregunta, command:r.item.pregunta}));
  return out;
}
async function init(){
  try{
    setInitStatus('Iniciando...');
    let docs=null;
    try{ const c=localStorage.getItem(CONFIG.cacheKey); if(c) docs=JSON.parse(c).documents; }catch(e){}
    if(!docs){
      const resp=await fetch(CONFIG.kbUrl);
      if(!resp.ok) throw new Error("No se pudo cargar knowledge-base.json ("+resp.status+")");
      const kb=await resp.json(); docs=kb.documents||kb;
      try{ localStorage.setItem(CONFIG.cacheKey, JSON.stringify(kb)); }catch(e){}
    }
    DATABASE=docs;
    await initSemanticEngine(DATABASE);
    const ov=document.getElementById('init-overlay'); if(ov) ov.classList.add('hidden');
    const ui=document.getElementById('user-input'); if(ui) ui.disabled=false;
    const sb=document.getElementById('send-btn'); if(sb) sb.disabled=false;
    if(!CONVERSATIONS[activeConvIndex].messages.length){
      addMsg({ respuesta:"¡Hola! Soy tu **Asistente Virtual** (búsqueda por significado). ¿En qué puedo ayudarte hoy?", buttons:[{label:"📂 VER OPCIONES", command:"/temas"}] },'bot');
    } else { refreshChat(); }
    persistConvs();
  }catch(e){
    console.error('Error en init:',e);
    const st=document.getElementById('init-status');
    if(st) st.innerHTML=`<span style="color:#ff5252">⚠️ Error: ${e.message}</span><br><br><button onclick="location.reload()" style="background:white; color:black; border:none; padding:8px 16px; border-radius:4px; cursor:pointer">Reintentar</button>`;
    const ui=document.getElementById('user-input'); if(ui) ui.disabled=false;
    const sb=document.getElementById('send-btn'); if(sb) sb.disabled=false;
  }
}

function formatMsg(text) {
            return DOMPurify.sanitize(marked.parse(text), {
                ALLOWED_TAGS: ['b','i','em','strong','a','div','br','hr','span','p','ul','li','small'],
                ALLOWED_ATTR: ['href','target','id','style','class','data-target','data-command']
            });
        }

        function stripMarkdown(text) {
            return text
                .replace(/\*\*(.*?)\*\*/g, '$1')
                .replace(/\*(.*?)\*/g, '$1')
                .replace(/__([^_]*)__/g, '$1')
                .replace(/_([^_]*)_/g, '$1')
                .replace(/\[(.*?)\]\(.*?\)/g, '$1')
                .replace(/#{1,6}\s?(.*)/g, '$1')
                .replace(/`{1,3}(.*?)`{1,3}/g, '$1')
                .replace(/\\n/g, '\n')
                .trim();
        }

        document.addEventListener('click', function(e) {
            if (e.target.classList.contains('view-more-link')) {
                const targetId = e.target.getAttribute('data-target');
                const targetEl = document.getElementById(targetId);
                if (targetEl) {
                    targetEl.style.display = 'block';
                    e.target.style.display = 'none';
                    document.getElementById("chat-container").scrollTop = document.getElementById("chat-container").scrollHeight;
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
            const timeStr = `${days[now.getDay()]} ${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}`;
            const msgObj = {
                text: typeof content === 'object' ? (content.text || content.respuesta || "") : content,
                type,
                time: timeStr,
                highlight: isHighlight,
                buttons: typeof content === 'object' ? (content.buttons || []) : [],
                originalData: typeof content === 'object' ? content : null
            };
            CONVERSATIONS[activeConvIndex].messages.push(msgObj);
            renderMessage(msgObj, CONVERSATIONS[activeConvIndex].messages.length - 1);
            renderTabs();
            const c = document.getElementById("chat-container");
            c.scrollTop = c.scrollHeight;
        }

        function renderMessage(msg, index, targetContainer = null) {
            const container = targetContainer || document.getElementById("chat-container");
            const div = document.createElement("div");
            div.className = `msg ${msg.type} ${msg.highlight ? 'highlight' : ''}`;
            div.dataset.index = index;

            const contentDiv = document.createElement("div");
            const rawText = msg.text || msg.respuesta || "";
            contentDiv.innerHTML = (msg.type === 'bot' ? formatMsg(rawText) : rawText);
            div.appendChild(contentDiv);

            if (msg.buttons && msg.buttons.length > 0) {
                const bContainer = document.createElement("div");
                bContainer.className = "msg-buttons";
                const hr = document.createElement("hr");
                hr.style.cssText = "margin:10px 0; border:0; border-top:1px solid #eee";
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

            const ts = document.createElement("span");
            ts.className = "timestamp";
            ts.innerText = msg.time;
            div.appendChild(ts);

            div.onclick = (e) => showContextMenu(e, div);
            container.appendChild(div);
        }

        async function sendMessage() {
            if (!engineReady) return;
            const input = document.getElementById("user-input");
            const text = input.value.trim();
            if (!text) return;
            addMsg(text, 'user');
            input.value = "";

            // Indicador de "escribiendo..."
            const typingId = 'typing_' + Date.now();
            const typingDiv = document.createElement("div");
            typingDiv.className = "msg bot";
            typingDiv.id = typingId;
            typingDiv.innerHTML = '<span style="opacity:0.6">⏳ Buscando...</span>';
            document.getElementById("chat-container").appendChild(typingDiv);
            document.getElementById("chat-container").scrollTop = 9999;

            const answer = await findAnswer(text);
            typingDiv.remove();
            addMsg(answer, 'bot');
        }

        function handleCommand(cmd) {
            document.getElementById("user-input").value = cmd;
            sendMessage();
        }

        // ─── Context Menu ─────────────────────────────────────────────────────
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
        function hideContextMenuOutside(e) { if (!e.target.closest('#context-menu')) hideContextMenu(); }

        function toggleHighlight(index) {
            const msg = CONVERSATIONS[activeConvIndex].messages[index];
            if (confirm(`¿Deseas ${msg.highlight ? 'quitar' : 'destacar'} este mensaje?`)) {
                msg.highlight = !msg.highlight;
                refreshChat(); refreshActiveView();
            }
            hideContextMenu();
        }

        function shareMessage(index) {
            const text = stripMarkdown(CONVERSATIONS[activeConvIndex].messages[index].text);
            if (navigator.share) navigator.share({ title: 'Asistente Virtual', text });
            else alert("La función de compartir no está disponible en este navegador.");
            hideContextMenu();
        }

        function deleteMessage(index) {
            if (confirm("¿Eliminar este mensaje?")) {
                CONVERSATIONS[activeConvIndex].messages.splice(index, 1);
                refreshChat(); refreshActiveView();
            }
            hideContextMenu();
        }

        function refreshActiveView() {
            if (!document.getElementById('full-view').classList.contains('active')) return;
            const title = document.getElementById("view-title").innerText;
            if (title === "🔍 Buscar") performSearch();
            else if (title === "📌 Mensajes Destacados") showHighlights(true);
            else if (title === "📁 Administrar Chats") manageConversations(true);
        }

        function refreshChat() {
            document.getElementById("chat-container").innerHTML = '';
            CONVERSATIONS[activeConvIndex].messages.forEach((m, i) => renderMessage(m, i));
            document.getElementById("header-title").innerText = CONVERSATIONS[activeConvIndex].name;
            renderTabs();
        }

        // ─── Tabs ─────────────────────────────────────────────────────────────
        function renderTabs() {
            const container = document.getElementById("tabs-container");
            container.innerHTML = "";
            CONVERSATIONS.forEach((c, i) => {
                const tab = document.createElement("div");
                tab.className = `tab ${i === activeConvIndex ? 'active' : ''}`;
                tab.innerHTML = `<span>${c.name}</span>`;
                tab.onclick = () => switchConv(i);
                tab.oncontextmenu = (e) => { e.preventDefault(); showTabOptions(e, i); };
                tab.ontouchstart = (e) => { pressTimer = window.setTimeout(() => showTabOptions(e.touches[0], i), 600); };
                tab.ontouchend = () => clearTimeout(pressTimer);
                tab.onmousedown = (e) => { pressTimer = window.setTimeout(() => showTabOptions(e, i), 600); };
                tab.onmouseup = () => clearTimeout(pressTimer);
                container.appendChild(tab);
            });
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
            if (newName && newName.trim() !== "") {
                CONVERSATIONS[index].name = newName.trim();
                refreshChat();
            }
            hideContextMenu();
        }

        function createNewConversation() {
            if (confirm("¿Deseas iniciar una nueva conversación?")) {
                const name = prompt("Nombre del chat:", "Chat " + (CONVERSATIONS.length + 1));
                if (name) {
                    CONVERSATIONS.push({ id: Date.now(), name, messages: [] });
                    activeConvIndex = CONVERSATIONS.length - 1;
                    refreshChat();
                    addMsg("Hola, ¿en qué puedo ayudarte?", 'bot');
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
            if (!keepOpen) { openFullView(); toggleMenu(); }
        }

        function switchConv(index) { activeConvIndex = index; refreshChat(); closeFullView(); }

        function closeConvManual(index) {
            if (confirm(`¿Deseas cerrar "${CONVERSATIONS[index].name}"? Se perderá la vista actual.`)) {
                CONVERSATIONS.splice(index, 1);
                if (CONVERSATIONS.length === 0) {
                    CONVERSATIONS = [{ id: Date.now(), name: "Chat Principal", messages: [] }];
                    activeConvIndex = 0;
                    refreshChat();
                    addMsg("Hola, ¿en qué puedo ayudarte?", 'bot');
                    closeFullView();
                } else {
                    if (activeConvIndex >= CONVERSATIONS.length) activeConvIndex = CONVERSATIONS.length - 1;
                    refreshChat();
                    if (document.getElementById('full-view').classList.contains('active')) manageConversations(true);
                }
            }
            hideContextMenu();
        }

        // ─── Búsqueda en el historial del chat ───────────────────────────────
        function openSearch() {
            const content = document.getElementById("view-content");
            document.getElementById("view-title").innerText = "🔍 Buscar";
            content.innerHTML = `
                <input type="text" class="search-bar" id="search-input" placeholder="Buscar texto en el chat..." oninput="performSearch()">
                <div id="search-results" style="display:flex; flex-direction:column; gap:12px;"></div>
            `;
            openFullView(); toggleMenu();
            setTimeout(() => document.getElementById('search-input').focus(), 100);
        }

        function performSearch() {
            const term = document.getElementById('search-input')?.value.toLowerCase() || "";
            const results = document.getElementById('search-results');
            if (!results) return;
            results.innerHTML = "";
            if (!term) return;
            CONVERSATIONS[activeConvIndex].messages.forEach((m, i) => {
                if (m.text.toLowerCase().includes(term)) renderMessage(m, i, results);
            });
        }

        function showHighlights(keepOpen = false) {
            const content = document.getElementById("view-content");
            document.getElementById("view-title").innerText = "📌 Mensajes Destacados";
            content.innerHTML = "";
            CONVERSATIONS[activeConvIndex].messages.forEach((m, i) => {
                if (m.highlight) renderMessage(m, i, content);
            });
            if (!content.innerHTML) content.innerHTML = "<p style='text-align:center; opacity:0.6;'>No hay mensajes destacados.</p>";
            if (!keepOpen) { openFullView(); toggleMenu(); }
        }

        // ─── Misc ─────────────────────────────────────────────────────────────
        function openFullView() { document.getElementById('full-view').classList.add('active'); }
        function closeFullView() { document.getElementById('full-view').classList.remove('active'); }
        function toggleDarkMode() { document.body.classList.toggle('dark'); toggleMenu(); }
        function confirmExport() { exportOneChat(activeConvIndex); }

        function exportOneChat(index) {
            if (!confirm(`¿Exportar la conversación "${CONVERSATIONS[index].name}"?`)) return;
            const messages = CONVERSATIONS[index].messages
                .map(m => `[${m.time}] ${m.type === 'user' ? 'TÚ' : 'ASISTENTE'}: ${stripMarkdown(m.text)}`)
                .join('\n\n');
            const blob = new Blob(['\ufeff' + messages], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${CONVERSATIONS[index].name.toLowerCase().replace(/ /g,'_')}.txt`;
            a.click();
            hideContextMenu();
        }

        function confirmClear() {
            if (confirm("¿Limpiar pantalla?")) {
                CONVERSATIONS[activeConvIndex].messages = [];
                refreshChat(); toggleMenu();
            }
        }

        function toggleMenu() {
            document.getElementById('side-menu').classList.toggle('active');
            document.getElementById('overlay').classList.toggle('active');
        }

        // ─── INIT principal ───────────────────────────────────────────────────

init();

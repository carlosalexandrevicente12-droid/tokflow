/* XAND Music Radar — MVP local, sem APIs pagas e sem gravação.
   Para analisar som remoto: compartilhamento explícito de aba com áudio (getDisplayMedia).
   Player do TikTok e Display API não oferecem PCM para análise. */
(function () {
  'use strict';
  const KEY = 'xand-music-radar-v1';
  const $ = (id) => document.getElementById(id);
  const STATUS = {new:'Inédita',candidate:'Em avaliação',used:'Já publicada',discarded:'Descartada'};
  // Perfis heurísticos iniciais. Não são modelos treinados nem rótulos de gênero.
  const AUDIO_PROFILES = {
    'night-drive': {name:'XAND Night Drive',description:'Atmosfera noturna, grave profundo e rolante, energia controlada e progressão gradual. Perfil principal do XAND.',bpm:[118,126],bassPct:[15,44],subBassPct:[4,25],centroidHz:[300,2600],onsetsPerMin:[45,165],progressionDb:[-4,7],threshold:72,vocal:'airy'},
    'ethereal-vocal': {name:'Ethereal Vocal',description:'Base melodic/deep com voz suave ou emocional, brilho moderado e desenvolvimento sem explosão de festival.',bpm:[118,124],bassPct:[12,40],subBassPct:[3,22],centroidHz:[500,3200],onsetsPerMin:[40,150],progressionDb:[-4,8],threshold:70,vocal:'airy'},
    'rolling-deep': {name:'Rolling Deep Groove',description:'Deep/tech house com kick firme, rolling bass, groove constante e densidade rítmica controlada.',bpm:[120,126],bassPct:[18,48],subBassPct:[6,28],centroidHz:[300,2400],onsetsPerMin:[75,205],progressionDb:[-5,5],threshold:72,vocal:'optional'},
    'hypnotic-instrumental': {name:'Hypnotic Instrumental',description:'Faixa instrumental hipnótica, grave sustentado, textura escura e evolução gradual sem vocal dominante.',bpm:[118,126],bassPct:[15,42],subBassPct:[5,26],centroidHz:[250,2200],onsetsPerMin:[55,180],progressionDb:[-5,5],threshold:72,vocal:'none'}
  };
  const BLIND_REFERENCES = [
    {id:'pos-soft-breath',name:'Soft Breath — DJ DEMON',label:'approved'},
    {id:'pos-orda',name:'ORDA',label:'approved'},
    {id:'pos-ongky',name:'Ongky.1',label:'approved'},
    {id:'neg-out-of-my-body',name:'Out Of My Body',label:'rejected'},
    {id:'neg-wanna-make-love',name:'Wanna Make Love',label:'rejected'},
    {id:'neg-the-light',name:'The Light',label:'rejected'},
    {id:'neg-leave-you-there',name:'Leave You There',label:'rejected'},
    {id:'neg-welcome-to-the-opera',name:'Welcome To The Opera',label:'rejected'},
    {id:'neg-breathe-in',name:'Breathe In',label:'rejected'},
    {id:'neg-higher-power',name:'Higher Power',label:'rejected'},
    {id:'neg-half-light',name:'Half Light',label:'rejected'},
    {id:'neg-hollow',name:'Hollow',label:'rejected'},
    {id:'neg-explore-your-future',name:'Explore Your Future',label:'rejected'}
  ];
  let tracks = readStored();
  let selectedId = null;
  let mediaStream = null;
  let ctx = null;
  let analyzer = null;
  let audioSource = null;
  let animation = 0;
  let spectrumBars = [];
  let captureStarted = 0;
  let lastMeasure = 0;
  let previousBass = 0;
  let recentBass = [];
  let peaks = [];
  let captured = {frames:0, bassSum:0, sec:0, bpm:null, bassPct:null, db:null, features:null};
  let featureFrames = [];
  let lastLocalAnalysis = null;
  let blindAssignments = [];
  let blindPredictions = null;
  let blindAnswerKey = null;
  let blindRunning = false;

  function readStored() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(value) ? value.filter((v) => v && typeof v === 'object').slice(0,5000) : [];
    } catch { return []; }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(tracks)); return true; }
    catch { setMessage('library-msg','Não foi possível salvar. Verifique o espaço ou a privacidade do navegador.',true); return false; }
  }
  function escapeText(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function cleanUrl(raw) {
    if (!raw) return '';
    try {
      const url = new URL(String(raw).trim());
      if (url.protocol !== 'https:' || !/(^|\.)tiktok\.com$/i.test(url.hostname)) return '';
      return url.href;
    } catch { return ''; }
  }
  function makeId() {
    return String(Date.now()) + '-' + Math.random().toString(36).slice(2,10);
  }
  function getInt(value) {
    if (value === '' || value === null || value === undefined) return null;
    const number = Number(String(value).trim().replace(/[\s.,]/g,''));
    return Number.isFinite(number) && number >= 0 ? Math.round(number) : null;
  }
  function setMessage(id,text,error) {
    const el=$(id); el.textContent=text; el.classList.toggle('error',Boolean(error));
  }
  function text(id,value) { $(id).textContent=String(value); }
  function showNumber(value) { return new Intl.NumberFormat('pt-BR').format(value); }
  function selected() { return tracks.find(t=>t.id===selectedId) || null; }

  function validDuration(value){const n=Number(value);return value!==''&&value!=null&&Number.isSafeInteger(n)&&n>0?n:null;}
  function getForm() {
    const urlRaw=$('track-url').value.trim(), url=cleanUrl(urlRaw);
    if (urlRaw && !url) {
      setMessage('track-status-msg','Use um link HTTPS do TikTok.',true);
      return null;
    }
    const title=$('track-title').value.trim();
    if (!title) {setMessage('track-status-msg','Informe o nome da música ou do som.',true);return null;}
    const durationRaw=$('track-duration').value.trim(),duration=validDuration(durationRaw);
    const verified=$('track-verified').value==='yes';
    if(durationRaw && duration===null){setMessage('track-status-msg','A duração precisa ser um número inteiro de pelo menos 60 segundos.',true);return null;}
    if(verified && (!url || duration===null || duration<60)){setMessage('track-status-msg','Para confirmar no TikTok, informe o link e uma duração de pelo menos 60 segundos.',true);return null;}
    return {
      title:title.slice(0,180),
      artist:$('track-artist').value.trim().slice(0,180),
      url:url,
      genre:$('track-genre').value,
      vocal:$('track-vocal').value,
      status:$('track-status').value,
      views:getInt($('track-views').value),
      notes:$('track-notes').value.trim().slice(0,1000),
      duration:duration,verifiedTikTok:verified && Boolean(url)
    };
  }
  function fillForm(record) {
    $('track-title').value=record ? record.title||'' : '';
    $('track-artist').value=record ? record.artist||'' : '';
    $('track-url').value=record ? record.url||'' : '';
    $('track-genre').value=record ? record.genre||'' : '';
    $('track-vocal').value=record ? record.vocal||'unknown' : 'unknown';
    $('track-status').value=record ? record.status||'new' : 'new';
    $('track-views').value=record && record.views!==null && record.views!==undefined ? record.views : '';
    $('track-notes').value=record ? record.notes||'' : '';
    $('track-duration').value=record?.duration??'';
    $('track-verified').value=record?.verifiedTikTok?'yes':'no';
    $('open-track').disabled=!(record && cleanUrl(record.url));
    $('save-capture').disabled=!(record && captured.sec>=8);
    $('save-local-analysis').disabled=!(record && Boolean(lastLocalAnalysis));
  }
  function resetForm() {
    selectedId=null;fillForm(null);
    $('add-track').textContent='Salvar música';
    setMessage('track-status-msg','Nova música. Cole o link do TikTok e preencha o título.');
    render();
  }
  function chooseRecord(id) {
    const record=tracks.find(t=>t.id===id);
    if (!record) return;
    selectedId=id;fillForm(record);
    $('add-track').textContent='Atualizar música';
    setMessage('track-status-msg','Selecionada: '+record.title+'. Agora você pode salvar a análise nela.');
    render();
    document.getElementById('laboratorio').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function saveTrack() {
    const data=getForm();
    if (!data) return;
    let duplicate=tracks.find(t => t.id!==selectedId &&
      ((data.url && t.url===data.url) ||
       (t.title||'').toLocaleLowerCase('pt-BR')===data.title.toLocaleLowerCase('pt-BR') &&
       (t.artist||'').toLocaleLowerCase('pt-BR')===data.artist.toLocaleLowerCase('pt-BR')));
    if (duplicate) {
      setMessage('track-status-msg','Esta música já está cadastrada. Selecione-a na biblioteca para editar.',true);
      return;
    }
    const previousTracks=tracks.slice(), previousId=selectedId;
    let previousItem=null;
    if (selectedId) {
      const item=selected(); if(!item) return;
      if(Array.isArray(item.posts)&&item.posts.length){data.status='used';$('track-status').value='used';}
      previousItem={...item};
      tracks=tracks.map(t=>t.id===selectedId?{...t,...data,updatedAt:new Date().toISOString()}:t);
    } else {
      const item={id:makeId(),...data,createdAt:new Date().toISOString(),analysis:null};
      tracks.unshift(item); selectedId=item.id;
    }
    if(persist()) {
      $('add-track').textContent='Atualizar música';
      $('open-track').disabled=!data.url;
      setMessage('track-status-msg','Música salva na biblioteca local.');
      render();
    }else{
      tracks=previousTracks;selectedId=previousId;
      if(previousItem)$('track-status').value=previousItem.status;
      setMessage('track-status-msg','Falha ao salvar. Os registros anteriores foram preservados.',true);
    }
  }
  function render() {
    text('stat-total',tracks.length);
    text('stat-new',tracks.filter(t=>t.status==='new').length);
    text('stat-analyzed',tracks.filter(t=>t.analysis && Number.isFinite(t.analysis.bassPct)).length);
    const search=$('library-search').value.trim().toLocaleLowerCase('pt-BR');
    const filter=$('library-filter').value;
    const filtered=tracks.filter(t=>{
      const matches=(String(t.title||'')+' '+String(t.artist||'')+' '+String(t.genre||'')).toLocaleLowerCase('pt-BR').includes(search);
      return matches && (filter==='all' || (filter==='analyzed' ? Boolean(t.analysis) : t.status===filter));
    });
    text('library-count',showNumber(filtered.length)+' de '+showNumber(tracks.length)+' música(s) — salvas somente neste navegador');
    if(!filtered.length) {
      $('library-list').innerHTML='<div class="empty-state">Nenhuma música neste filtro. Pesquise no TikTok e salve o link com o nome do áudio.</div>';
    } else {
      $('library-list').innerHTML=filtered.map(t=>{
        const markers=[
          '<span class="tag '+(t.status==='new'?'positive':t.status==='used'?'warning':'')+'">'+escapeText(STATUS[t.status]||'Não classificado')+'</span>',
          t.genre?'<span class="tag">'+escapeText(t.genre)+'</span>':'',
          t.vocal==='yes'?'<span class="tag positive">Com vocal</span>':t.vocal==='no'?'<span class="tag">Sem vocal</span>':'',
          t.duration?'<span class="tag">'+escapeText(t.duration)+' s</span>':'',
          t.verifiedTikTok?'<span class="tag positive">TikTok conferido</span>':'',
          t.analysis?'<span class="tag positive">BPM '+(t.analysis.bpm===null?'indeterminado':escapeText(t.analysis.bpm))+' · graves '+escapeText(t.analysis.bassPct)+'%</span>':'',
          Number.isFinite(t.analysis?.profileScore)?'<span class="tag">Perfil '+escapeText(t.analysis.profileScore)+'/100</span>':'',
          t.views!==null && t.views!==undefined?'<span class="tag">'+showNumber(t.views)+' views</span>':''
        ].join('');
        const id=escapeText(t.id);
        return '<article class="library-entry"><div><h4>'+escapeText(t.title||'Sem título')+'</h4><p>'+escapeText(t.artist||'Artista não informado')+'</p><div class="entry-tags">'+markers+'</div></div><div class="entry-actions"><button class="mini-btn" data-action="select" data-id="'+id+'">Selecionar</button>'+(cleanUrl(t.url)?'<button class="mini-btn" data-action="open" data-id="'+id+'">TikTok ↗</button>':'')+'<button class="mini-btn danger" data-action="delete" data-id="'+id+'">Excluir</button></div></article>';
      }).join('');
    }
    const counted=tracks.filter(t=>t.views!==null && t.views!==undefined && Number.isFinite(Number(t.views)));
    text('under-1k',counted.filter(t=>Number(t.views)<1000).length);
    text('over-1k',counted.filter(t=>Number(t.views)>=1000).length);
    const byGenre=new Map();
    counted.forEach(t=>{const genre=t.genre||'Não classificado';byGenre.set(genre,(byGenre.get(genre)||0)+1);});
    $('genre-breakdown').innerHTML=byGenre.size ? Array.from(byGenre).sort((a,b)=>b[1]-a[1]).map(([name,n])=>'<div class="genre-row"><span>'+escapeText(name)+'</span><strong>'+showNumber(n)+'</strong></div>').join('') : 'Nenhuma visualização cadastrada.';
    $('save-capture').disabled=!(selected() && captured.sec>=8);
    $('save-local-analysis').disabled=!(selected() && Boolean(lastLocalAnalysis));
    renderPosts();renderSuggestions();renderCharts();
  }
  function onLibraryClick(event) {
    const button=event.target.closest('button[data-action]'); if(!button)return;
    const item=tracks.find(t=>t.id===button.dataset.id);if(!item)return;
    if(button.dataset.action==='select') chooseRecord(item.id);
    if(button.dataset.action==='open' && cleanUrl(item.url)) openTikTokUrl(item.url);
    if(button.dataset.action==='delete' && confirm('Excluir "'+item.title+'" e seus registros de publicações da biblioteca local?')) {
      const previous=tracks;
      tracks=tracks.filter(t=>t.id!==item.id);
      if(!persist()){tracks=previous;return;}
      if(selectedId===item.id) resetForm();
      render();setMessage('library-msg','Registro removido. O vídeo do TikTok não foi apagado.');
    }
  }
  function buildTikTokSearchUrl() {
    const terms=[$('search-style').value,$('search-vocal').value,$('search-region').value,$('search-extra').value.trim().slice(0,80)].filter(Boolean).join(' ');
    return 'https://www.tiktok.com/search?q='+encodeURIComponent(terms);
  }
  function openTikTokUrl(raw) {
    const url=cleanUrl(raw);
    if(!url){setMessage('browser-status','Link do TikTok inválido.',true);return false;}
    const bridge=window.TokFlowNative;
    if(!bridge || (typeof bridge.openTikTok!=='function' && typeof bridge.postMessage!=='function')){
      setMessage('browser-status','O navegador interno exige um host nativo do TokFlow. O TikTok bloqueia a incorporação de páginas de busca em navegadores web comuns; nenhuma aba externa foi aberta.',true);
      return false;
    }
    try {
      if(typeof bridge.openTikTok==='function') bridge.openTikTok(url);
      else bridge.postMessage(JSON.stringify({action:'openTikTok',url}));
      setMessage('browser-status','TikTok aberto no WebView interno. Toque em um vídeo ou som para continuar sem sair do TokFlow.');
      return true;
    } catch(error) {
      setMessage('browser-status','Não foi possível abrir o navegador interno. Volte ao Radar e tente novamente.',true);
      return false;
    }
  }
  function explore() {
    openTikTokUrl(buildTikTokSearchUrl());
  }
  function registerNativeSong(detail) {
    const data=detail&&typeof detail==='object'?detail:{};
    const title=String(data.title||'').trim(),artist=String(data.artist||'').trim();
    const url=cleanUrl(data.url),duration=validDuration(data.duration);
    if(!title||!artist||!url||duration===null||duration<60){
      setMessage('browser-status','Cadastro recusado: confira título, artista, link do TikTok e duração mínima de 60 segundos.',true);
      return false;
    }
    resetForm();
    $('track-title').value=title.slice(0,180);
    $('track-artist').value=artist.slice(0,180);
    $('track-url').value=url;
    $('track-duration').value=String(duration);
    $('track-verified').value='yes';
    $('track-status').value='new';
    const previousCount=tracks.length;
    saveTrack();
    const saved=tracks.length===previousCount+1;
    if(saved){
      setMessage('browser-status','Som confirmado e cadastrado na biblioteca do TokFlow.');
      $('biblioteca').scrollIntoView({behavior:'smooth',block:'start'});
    }else{
      setMessage('browser-status','O som não foi cadastrado. Pode já existir na biblioteca ou o armazenamento local pode estar indisponível.',true);
    }
    return saved;
  }
  function downloadFile(name,textValue,mime) {
    const blob=new Blob([textValue],{type:mime});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  function exportJson() {
    downloadFile('xand-music-radar.json',JSON.stringify(tracks,null,2),'application/json');
  }
  function csvCell(value) {
    return '"'+String(value===null || value===undefined?'':value).replace(/"/g,'""')+'"';
  }
  function exportCsv() {
    const fields=['title','artist','url','genre','vocal','status','views','notes','bpm','bassPct','duration','verifiedTikTok','posts'];
    const rows=[fields.join(';')];
    for(const t of tracks) rows.push(fields.map(k=>csvCell(k==='bpm'||k==='bassPct'?(t.analysis?t.analysis[k]:''):k==='posts'?JSON.stringify(t.posts||[]):t[k])).join(';'));
    downloadFile('xand-music-radar.csv','\ufeff'+rows.join('\r\n'),'text/csv;charset=utf-8');
  }
  function parseCsv(source) {
    const s=source.replace(/^\ufeff/,'');
    const top=(s.split(/\r?\n/,1)[0]||'');
    const delimiter=(top.match(/;/g)||[]).length>(top.match(/,/g)||[]).length?';':',';
    const rows=[];let row=[],cell='',quoted=false;
    for(let i=0;i<s.length;i++){
      const ch=s[i];
      if(quoted){
        if(ch==='"'&&s[i+1]==='"'){cell+='"';i++;}
        else if(ch==='"')quoted=false;else cell+=ch;
      }else if(ch==='"')quoted=true;
      else if(ch===delimiter){row.push(cell);cell='';}
      else if(ch==='\n'){row.push(cell.replace(/\r$/,''));if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}
      else cell+=ch;
    }
    row.push(cell.replace(/\r$/,''));if(row.some(v=>v.trim()))rows.push(row);
    if(rows.length<2)return [];
    const headers=rows.shift().map(v=>v.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim());
    const aliases={
      title:['title','titulo','musica','music','som','track','song'],
      artist:['artist','artista','criador','author'],
      url:['url','link','video','video_url','tiktok'],
      genre:['genre','genero','estilo'],
      vocal:['vocal','voz'],
      status:['status','situacao','estado'],
      views:['views','visualizacoes','visualizacoes totais','visualizacoes de video'],
      notes:['notes','observacoes','descricao','description'],duration:['duration'],verifiedTikTok:['verifiedtiktok'],posts:['posts'],bpm:['bpm'],bassPct:['basspct']
    };
    return rows.map(values=>{
      const record={};
      for(const [name,possible] of Object.entries(aliases)){
        const idx=headers.findIndex(h=>possible.includes(h));record[name]=idx>=0?values[idx]:'';
      }
      return record;
    });
  }
  function normalizeImport(input) {
    if(!input || typeof input!=='object')return null;
    const title=String(input.title||'').trim().slice(0,180);
    if(!title)return null;
    const vocal=String(input.vocal||'').toLowerCase();
    const status=String(input.status||'').toLowerCase();
    return {
      id:makeId(),title,artist:String(input.artist||'').slice(0,180),
      url:cleanUrl(input.url),genre:String(input.genre||'').slice(0,80),
      vocal:['yes','sim','com vocal','vocal'].includes(vocal)?'yes':['no','nao','não','sem vocal'].includes(vocal)?'no':'unknown',
      status:Object.keys(STATUS).includes(status)?status:(status.includes('publicad')||status.includes('usad'))?'used':'new',
      views:getInt(input.views),
      notes:String(input.notes||'').slice(0,1000),
      duration:validDuration(input.duration),verifiedTikTok:(input.verifiedTikTok===true||input.verifiedTikTok==='true')&&Boolean(cleanUrl(input.url)),posts:importPosts(input.posts),
      createdAt:new Date().toISOString(),
      analysis:input.analysis && typeof input.analysis==='object' && Number.isFinite(Number(input.analysis.bassPct)) ? {
        bpm:input.analysis.bpm!=null&&input.analysis.bpm!==''&&Number.isFinite(Number(input.analysis.bpm))?Number(input.analysis.bpm):null,
        bassPct:Number(input.analysis.bassPct),db:Number(input.analysis.db)||null,
        seconds:Number(input.analysis.seconds)||0
      } : input.bassPct!==''&&input.bassPct!=null&&Number.isFinite(Number(input.bassPct))?{bpm:input.bpm===''||input.bpm==null?null:Number(input.bpm),bassPct:Number(input.bassPct),db:null,seconds:0}:null
    };
  }
  async function importFile(event) {
    const file=event.target.files[0]; if(!file)return;
    if(file.size>2*1024*1024){setMessage('library-msg','O arquivo excede 2 MB.',true);return;}
    try{
      const content=await file.text();
      const objects=file.name.toLowerCase().endsWith('.json')?JSON.parse(content):parseCsv(content);
      if(!Array.isArray(objects))throw new Error('O conteúdo deve ser uma lista de registros.');
      const previous=tracks.slice();
      let count=0;
      for(const item of objects.slice(0,5000)){
        const normalized=normalizeImport(item);if(!normalized)continue;
        const exists=tracks.some(t=>(normalized.url && t.url===normalized.url) ||
            ((t.title||'').toLocaleLowerCase('pt-BR')===normalized.title.toLocaleLowerCase('pt-BR') &&
             (t.artist||'').toLocaleLowerCase('pt-BR')===normalized.artist.toLocaleLowerCase('pt-BR')));
        if(exists)continue;
        const known=new Set(tracks.flatMap(t=>(Array.isArray(t.posts)?t.posts:[]).map(p=>p.id)));
        normalized.posts=normalized.posts.filter(p=>!known.has(p.id));
        if(normalized.posts.length)normalized.status='used';
        tracks.push(normalized);count++;
      }
      if(!persist()){tracks=previous;return;}
      render();
      setMessage('library-msg',count+' música(s) importada(s). Duplicatas não foram adicionadas.');
    }catch(err){setMessage('library-msg','Erro na importação: '+String(err.message||err),true);}
    finally{event.target.value='';}
  }

  function initBars(){
    for(let i=0;i<42;i++){
      const el=document.createElement('span');el.className='spectrum-bar';el.style.height='2%';
      $('spectrum-bars').appendChild(el);spectrumBars.push(el);
    }
  }
  function resetCaptured() {
    captured={frames:0,bassSum:0,sec:0,bpm:null,bassPct:null,db:null,features:null};
    featureFrames=[];
    recentBass=[];peaks=[];lastMeasure=0;previousBass=0;
    text('live-bpm','—');text('live-bass','—');text('live-level','—');text('live-time','0s');
    $('save-capture').disabled=true;
  }
  function estimateBpm() {
    const intervals=[];
    for(let i=1;i<peaks.length;i++){
      const sec=(peaks[i]-peaks[i-1])/1000;
      if(sec>=.28 && sec<=1.4) intervals.push(sec);
    }
    if(intervals.length<5)return null;
    const bpms=intervals.map(sec=>{
      let bpm=60/sec;
      while(bpm<75)bpm*=2;
      while(bpm>175)bpm/=2;
      return bpm;
    }).sort((a,b)=>a-b);
    const median=bpms[Math.floor(bpms.length/2)];
    const agreed=bpms.filter(b=>Math.abs(b-median)<median*.11);
    if(agreed.length<Math.max(5,Math.ceil(bpms.length*.6)))return null;
    return Math.round(agreed.reduce((sum,n)=>sum+n,0)/agreed.length);
  }
  function tick(time) {
    if(!analyzer||!ctx)return;
    const byte=new Uint8Array(analyzer.frequencyBinCount);
    const waveform=new Float32Array(analyzer.fftSize);
    analyzer.getByteFrequencyData(byte);analyzer.getFloatTimeDomainData(waveform);
    const hz=ctx.sampleRate/analyzer.fftSize;
    let bass=0,total=0;
    const min=Math.ceil(40/hz),max=Math.min(byte.length-1,Math.floor(8000/hz));
    for(let i=min;i<=max;i++){
      const amplitude=byte[i]/255;
      const power=amplitude*amplitude;
      total+=power;
      if(i*hz<=180)bass+=power;
    }
    let rms=0;
    for(let i=0;i<waveform.length;i++)rms+=waveform[i]*waveform[i];
    rms=Math.sqrt(rms/waveform.length);
    const db=rms>0?20*Math.log10(rms):-100;
    const percentage=total>.005?Math.min(100,100*bass/total):0;
    const bins=byte.length;
    for(let j=0;j<spectrumBars.length;j++){
      const f=80*Math.pow(8000/80,j/(spectrumBars.length-1));
      const bin=Math.max(0,Math.min(bins-1,Math.round(f/hz)));
      const height=Math.max(2,Math.min(100,Math.pow(byte[bin]/255,1.3)*100));
      spectrumBars[j].style.height=height.toFixed(1)+'%';
    }
    if(time-lastMeasure>85){
      lastMeasure=time;
      const average=recentBass.length?recentBass.reduce((a,b)=>a+b,0)/recentBass.length:0;
      const rising=bass>previousBass*1.05;
      if(average>.006 && bass>average*1.32 && rising && (!peaks.length||time-peaks[peaks.length-1]>280))peaks.push(time);
      previousBass=bass;
      recentBass.push(bass);if(recentBass.length>28)recentBass.shift();
      peaks=peaks.filter(p=>p>time-25000);
      const elapsed=(time-captureStarted)/1000;
      captured.sec=Math.floor(elapsed);
      if(rms>.003){captured.frames++;captured.bassSum+=percentage;}
      captured.bassPct=captured.frames?Math.round(captured.bassSum/captured.frames):null;
      captured.db=db;
      captured.bpm=estimateBpm();
      featureFrames.push(spectrumFrame(byte,hz,rms,elapsed));
      if(featureFrames.length>2200)featureFrames.shift();
      text('live-bpm',captured.bpm===null?'—':'≈ '+captured.bpm);
      text('live-bass',rms>.003?Math.round(percentage)+'%':'—');
      text('live-level',db>-80?db.toFixed(0)+' dBFS':'Silêncio');
      text('live-time',Math.max(0,Math.floor(elapsed))+'s');
      $('save-capture').disabled=!(selected() && captured.sec>=8 && captured.frames>20);
    }
    animation=requestAnimationFrame(tick);
  }
  async function startCapture() {
    if(mediaStream)return;
    if(!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia){
      setMessage('capture-status','Este navegador não oferece compartilhamento de aba com áudio. Use Chrome ou Edge no computador em HTTPS.',true);return;
    }
    $('start-capture').disabled=true;
    resetCaptured();
    try {
      const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      if(!stream.getAudioTracks().length){
        stream.getTracks().forEach(t=>t.stop());
        throw new Error('Nenhuma faixa de áudio foi compartilhada. Selecione a aba do TikTok e marque "Compartilhar áudio da guia".');
      }
      const AudioContextCtor=window.AudioContext||window.webkitAudioContext;
      if(!AudioContextCtor)throw new Error('Web Audio API não disponível neste navegador.');
      ctx=new AudioContextCtor();
      await ctx.resume();
      mediaStream=stream;
      audioSource=ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
      analyzer=ctx.createAnalyser();analyzer.fftSize=2048;analyzer.smoothingTimeConstant=.63;
      audioSource.connect(analyzer);
      // Capturar uma aba pode silenciar a reprodução original no Chrome.
      // Reconectar a faixa capturada à saída preserva a audição sem gravar.
      audioSource.connect(ctx.destination);
      stream.getTracks().forEach(track=>{track.addEventListener('ended',()=>stopCapture(true),{once:true});});
      $('stop-capture').disabled=false;
      $('live-dot').classList.add('active');
      text('live-label','ANALISANDO SOM DA ABA');
      text('stat-live','Ao vivo');
      setMessage('capture-status','Análise ativa. Reproduza a música na aba compartilhada. Aguarde pelo menos 8 segundos para salvar as medições.');
      captureStarted=performance.now();
      animation=requestAnimationFrame(tick);
    }catch(err){
      if(mediaStream) stopCapture(false);
      else if(ctx){ctx.close().catch(()=>{});ctx=null;}
      setMessage('capture-status','Não foi possível iniciar: '+String(err.message||err),true);
    }finally{$('start-capture').disabled=Boolean(mediaStream);}
  }
  function stopCapture(external) {
    cancelAnimationFrame(animation);animation=0;
    const former=mediaStream;mediaStream=null;
    if(former)former.getTracks().forEach(t=>{try{t.stop();}catch{}});
    if(audioSource){try{audioSource.disconnect();}catch{}audioSource=null;}
    if(analyzer){try{analyzer.disconnect();}catch{}analyzer=null;}
    if(ctx){ctx.close().catch(()=>{});ctx=null;}
    captured.features=featuresFromFrames(featureFrames,captured.sec,captured.bpm);
    if(captured.features)renderAudioProfile(captured.features,'captura da aba');
    $('start-capture').disabled=false;$('stop-capture').disabled=true;
    $('live-dot').classList.remove('active');text('live-label','CAPTURA DESLIGADA');text('stat-live','Parada');
    spectrumBars.forEach(bar=>bar.style.height='2%');
    $('save-capture').disabled=!(selected() && captured.sec>=8 && captured.frames>20);
    if(external)setMessage('capture-status','Compartilhamento encerrado. As medidas anteriores continuam disponíveis até a próxima captura.');
    else setMessage('capture-status','Análise encerrada. O áudio não foi gravado.');
  }
  function saveCapture() {
    const record=selected();
    if(!record){setMessage('capture-status','Selecione primeiro uma música da biblioteca.',true);return;}
    if(captured.sec<8 || captured.frames<=20 || captured.bassPct===null){
      setMessage('capture-status','Reproduza pelo menos 8 segundos de áudio audível antes de salvar.',true);return;
    }
    const previous=record.analysis;
    const features=captured.features||featuresFromFrames(featureFrames,captured.sec,captured.bpm);
    const profile=scoreAudioProfile(features,$('audio-profile').value);
    record.analysis={...(record.analysis||{}),bpm:captured.bpm,bassPct:captured.bassPct,db:Math.round(captured.db),seconds:captured.sec,features,profileId:$('audio-profile').value,profileScore:profile.score,profileCoverage:profile.coverage,vocalTag:$('audio-vocal').value,capturedAt:new Date().toISOString(),method:'Web Audio / getDisplayMedia'};
    if(!persist()){record.analysis=previous;setMessage('capture-status','Não foi possível salvar as medições.',true);return;}
    render();
    setMessage('capture-status','Medições vinculadas a "'+record.title+'". São estimativas, não identificação automática do gênero.');
  }

  // Descoberta por URL pública: sem scraping, sem ranking presumido.
  function officialVideo(raw){
  const m=String(raw).trim().match(/^https:\/\/(?:www\.)?tiktok\.com\/(@[\w.]+\/video\/(\d{10,25}))\/?(?:[?#][^\s]*)?$/i);
  return m?{id:m[2],url:'https://www.tiktok.com/'+m[1]}:null;
}
  async function officialSearch() {
    const button=$('official-search'), output=$('official-results');
    const raw=$('official-links').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    const videos=[...new Map(raw.map(officialVideo).filter(Boolean).map(v=>[v.id,v])).values()].slice(0,10);
    output.replaceChildren();
    if(!videos.length){setMessage('official-status','Nenhum link completo de vídeo válido. Não há resultados oficiais para exibir.',true);return;}
    button.disabled=true;
    setMessage('official-status','Consultando oEmbed oficial…');
    try {
      let confirmed=0;
      await Promise.all(videos.map(async v=>{
        const card=document.createElement('article');card.className='panel';
        const heading=document.createElement('h4');heading.textContent='Vídeo '+v.id;
        const info=document.createElement('p');info.className='fineprint';info.textContent='Metadados ainda não confirmados.';
        const player=document.createElement('iframe');player.title='Player oficial TikTok '+v.id;
        player.src='https://www.tiktok.com/player/v1/'+v.id+'?music_info=1&description=1&autoplay=0&rel=0';
        player.loading='lazy';player.referrerPolicy='strict-origin-when-cross-origin';
        player.style.cssText='width:100%;max-width:340px;height:590px;border:0;display:block;margin:12px 0';
        player.allow='fullscreen; encrypted-media';player.allowFullscreen=true;
        const use=document.createElement('button');use.type='button';use.className='btn outline';use.textContent='Cadastrar som manualmente';
        use.addEventListener('click',()=>{resetForm();$('track-url').value=v.url; $('track-title').focus();$('laboratorio').scrollIntoView({block:'start'});});
        card.append(heading,info,player,use);output.append(card);
        const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),5000);
        try {
          const response=await fetch('https://www.tiktok.com/oembed?url='+encodeURIComponent(v.url),{signal:controller.signal,credentials:'omit'});
          if(!response.ok)throw Error('HTTP '+response.status);
          const data=await response.json();
          if(data.provider_name!=='TikTok'||typeof data.title!=='string')throw Error('Resposta não reconhecida');
          heading.textContent=data.title||'Vídeo público TikTok';info.textContent='Criador do vídeo: '+(data.author_name||'não informado')+' · Fonte: TikTok oEmbed. Música, artista, gênero e métricas não confirmados.';confirmed++;
        } catch {info.textContent='Metadados indisponíveis (rede, CORS ou vídeo restrito). O player pode funcionar; confirme o som nele. Nenhum dado foi inventado.';}
        finally{clearTimeout(timer);}
      }));
      setMessage('official-status',confirmed+' de '+videos.length+' vídeo(s) com metadados confirmados; '+videos.length+' player(s) solicitado(s). Não é ranking. '+(raw.length>videos.length?'Links inválidos, repetidos ou acima do limite foram ignorados.':''));
    }finally{button.disabled=false;}
  }
  $('official-search').addEventListener('click',officialSearch);
  window.addEventListener('tokflow:song-confirmed',event=>registerNativeSong(event.detail||{}));

  // Publicações pertencem ao áudio; campos incompletos não contam como evidência.
  function normalizePost(p){
  if(!p||typeof p!=='object')return null;
  const str=(v,n)=>String(v??'').trim().slice(0,n);
  const url=str(p.url,300), match=url.match(/^https:\/\/(?:www\.)?tiktok\.com\/(@[\w.]+\/video\/(\d{10,25}))\/?(?:[?#][^\s]*)?$/i);
  const date=v=>{const s=str(v,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?s:'';};
  const n=(v,max=Number.MAX_SAFE_INTEGER)=>v===null||v===undefined||String(v).trim()===''?null:Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
  const published=date(p.published), measured=date(p.measured), format=str(p.format,80).toLocaleLowerCase('pt-BR'), visual=str(p.visual,300);
  if(!match||!published||!measured||measured<published||measured>new Date().toISOString().slice(0,10)||!format||!visual)return null;
  const views=n(p.views), likes=n(p.likes), comments=n(p.comments), shares=n(p.shares), retention=n(p.retention,100);
  if(![views,likes,comments,shares].every(Number.isSafeInteger)||retention===null)return null;
  return {id:match[2],url:'https://www.tiktok.com/'+match[1],published,measured,format,visual,views,likes,comments,shares,retention};
}
  function daily(p){
  const days=Math.max(1,(Date.parse(p.measured)-Date.parse(p.published))/86400000);
  return {days,views:p.views/days,engagement:(p.likes+p.comments+p.shares)/days};
}
  function recommendations(tracks){
  const groups=new Map(), seen=new Set(), published=[];
  for(const t of tracks)for(const raw of Array.isArray(t.posts)?t.posts:[]){
    const p=normalizePost(raw);if(!p||seen.has(p.id))continue;seen.add(p.id);
    const row={t,p,d:daily(p)};published.push(row);
    const group=groups.get(p.format)||[];group.push(row);groups.set(p.format,group);
  }
  const eligible=[...groups].filter(([,rows])=>rows.length>=3);
  if(eligible.length<2)return {eligible:eligible.length,items:[]};
  const median=arr=>{const s=arr.slice().sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2;};
  const items=[];
  for(const t of tracks){
    if(t.status!=='new'||(t.posts||[]).length||!t.verifiedTikTok||!cleanUrl(t.url)||!Number.isFinite(t.duration)||t.duration<60||t.duration>180||!t.genre||!['yes','no'].includes(t.vocal))continue;
    // Evidência específica: mesmo gênero e vocal, em formato com amostra mínima.
    const options=eligible.map(([format,rows])=>({format,rows:rows.filter(x=>x.t.genre===t.genre&&x.t.vocal===t.vocal)})).filter(x=>x.rows.length>=3).map(x=>({format:x.format,count:x.rows.length,views:median(x.rows.map(y=>y.d.views)),engagement:median(x.rows.map(y=>y.d.engagement)),retention:median(x.rows.map(y=>y.p.retention))})).sort((a,b)=>b.views-a.views||b.engagement-a.engagement||b.retention-a.retention);
    if(options.length)items.push({t,...options[0]});
  }
  items.sort((a,b)=>b.views-a.views||b.engagement-a.engagement||b.retention-a.retention);
  return {eligible:eligible.length,items};
}
  function importPosts(raw){
    try{const values=typeof raw==='string'?JSON.parse(raw||'[]'):raw;const seen=new Set();return (Array.isArray(values)?values:[]).slice(0,1000).map(normalizePost).filter(p=>{if(!p||seen.has(p.id))return false;seen.add(p.id);return true;});}catch{return [];}
  }
  const postFields=['url','published','measured','format','visual','views','retention','likes','comments','shares'];
  function clearPost(){ $('post-form').reset();$('post-measured').value=new Date().toISOString().slice(0,10); }
  function renderPosts(){
    const picker=$('post-track'), prior=picker.value;
    picker.replaceChildren(new Option('Selecione uma música',''),...tracks.map(t=>new Option(t.title,t.id)));
    picker.value=tracks.some(t=>t.id===prior)?prior:'';
    const t=tracks.find(t=>t.id===picker.value);
    const posts=(Array.isArray(t?.posts)?t.posts:[]).map(normalizePost).filter(Boolean);
    const out=$('post-list');out.replaceChildren();
    if(!posts.length)out.textContent='Nenhuma publicação vinculada à música selecionada.';
    for(const p of posts){
      const row=document.createElement('article');row.className='library-entry';
      const copy=document.createElement('div');const title=document.createElement('h4');title.textContent=p.format+' — '+p.visual;
      const detail=document.createElement('p');const d=daily(p);
      detail.textContent=p.published+' · coleta '+p.measured+' · '+showNumber(p.views)+' views · '+showNumber(p.retention)+'% retenção · '+showNumber(Math.round(d.views))+' views/dia · '+showNumber(Math.round(d.engagement))+' eng./dia';
      const link=document.createElement('a');link.href=p.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Post original ↗';copy.append(title,detail,link);
      const actions=document.createElement('div');actions.className='entry-actions';
      const edit=document.createElement('button');edit.className='mini-btn';edit.type='button';edit.textContent='Editar';edit.onclick=()=>{for(const k of postFields)$('post-'+k).value=p[k];$('post-url').focus();};
      const del=document.createElement('button');del.className='mini-btn danger';del.type='button';del.textContent='Excluir';del.onclick=()=>{if(!confirm('Remover apenas este registro local?'))return;const old=t.posts;t.posts=old.filter(x=>x.id!==p.id);if(!persist()){t.posts=old;return;}clearPost();render();};
      actions.append(edit,del);row.append(copy,actions);out.append(row);
    }
  }
  function renderSuggestions(){
    const out=$('suggestions'), result=recommendations(tracks);out.replaceChildren();
    if(result.eligible<2){out.textContent='Dados insuficientes: '+result.eligible+' de 2 formatos com pelo menos 3 publicações completas.';return;}
    if(!result.items.length){out.textContent='Amostra mínima atingida, mas nenhuma inédita confirmada de 60–180 s tem evidência suficiente (3 posts do mesmo gênero e vocal em um formato).';return;}
    for(const item of result.items){
      const row=document.createElement('article');row.className='library-entry';const copy=document.createElement('div');
      const title=document.createElement('h4');title.textContent=item.t.title+' — '+(item.t.artist||'Artista não informado');
      const why=document.createElement('p');why.textContent='Formato sugerido: '+item.format+' · '+item.count+' posts de '+item.t.genre+' com vocal equivalente · mediana '+showNumber(Math.round(item.views))+' views/dia, '+showNumber(Math.round(item.engagement))+' eng./dia, '+showNumber(item.retention)+'% retenção. Disponibilidade confirmada manualmente.';
      const select=document.createElement('button');select.type='button';select.className='mini-btn';select.textContent='Selecionar';select.onclick=()=>chooseRecord(item.t.id);copy.append(title,why);row.append(copy,select);out.append(row);
    }
  }
  $('post-track').addEventListener('change',()=>{clearPost();renderPosts();renderCharts();});
  $('post-reset').addEventListener('click',clearPost);
  $('post-form').addEventListener('submit',event=>{
    event.preventDefault();const t=tracks.find(x=>x.id===$('post-track').value);
    if(!t){setMessage('post-msg','Selecione uma música.',true);return;}
    const p=normalizePost(Object.fromEntries(postFields.map(k=>[k,$('post-'+k).value])));
    if(!p){setMessage('post-msg','Confira URL, datas, formato, descrição e métricas completas.',true);return;}
    if(tracks.some(x=>x.id!==t.id&&(x.posts||[]).some(y=>y.id===p.id))){setMessage('post-msg','Este vídeo já pertence a outro áudio.',true);return;}
    const previous=t.posts, oldStatus=t.status;
    t.posts=[...(Array.isArray(t.posts)?t.posts:[]).filter(x=>x.id!==p.id),p];t.status='used';
    if(!persist()){t.posts=previous;t.status=oldStatus;setMessage('post-msg','Não foi possível salvar.',true);return;}
    if(selectedId===t.id)$('track-status').value='used';
    clearPost();render();setMessage('post-msg','Publicação salva. Música marcada como já publicada.');
  });
  clearPost();

  // Gráficos acessíveis: os valores exatos acompanham barras proporcionais.
  function chartScale(values){const max=Math.max(0,...values);return values.map(v=>max>0?100*v/max:0);}
  function renderCharts(){
    const scope=$('chart-scope').value, id=$('post-track').value;
    const rows=[],seen=new Set();
    for(const t of tracks){
      if(scope==='selected'&&t.id!==id)continue;
      for(const raw of Array.isArray(t.posts)?t.posts:[]){
        const p=normalizePost(raw);if(!p||seen.has(p.id))continue;seen.add(p.id);
        rows.push({p,t,d:daily(p)});
      }
    }
    for(const metric of ['views','engagement']){
      const out=$('chart-'+metric);out.replaceChildren();
      if(!rows.length){out.textContent='Sem publicações com métricas completas.';continue;}
      const sorted=rows.slice().sort((a,b)=>b.d[metric]-a.d[metric]);
      const widths=chartScale(sorted.map(row=>row.d[metric]));
      sorted.forEach((row,i)=>{
        const el=document.createElement('div');el.className='comparison-row';
        const label=document.createElement('div');label.className='comparison-label';
        const name=document.createElement('span');name.textContent=row.t.title+' · '+row.p.format+' · '+row.p.visual+' · '+row.p.published;
        const value=document.createElement('strong');value.textContent=showNumber(Math.round(row.d[metric]*100)/100);
        const bar=document.createElement('div');bar.className='comparison-bar';bar.setAttribute('aria-hidden','true');
        const fill=document.createElement('div');fill.style.width=widths[i]+'%';bar.append(fill);label.append(name,value);el.append(label,bar);out.append(el);
      });
    }
  }
  $('chart-scope').addEventListener('change',renderCharts);

  // Núcleo WASM autônomo compilado de C, sem biblioteca ou requisição externa.
  // Algoritmo: lo += a40*(v-lo); hi += a180*(v-hi);
  // acumula v*v e (hi-lo)^2; devolve ambas as médias (double).
  // Binário gerado com clang --target=wasm32 -O2 -nostdlib, memória exportada.
  const AUDIO_WASM='AGFzbQEAAAABCQFgBX9/fX1/AAMCAQAEBQFwAQEBBQUBAQKACAYIAX8BQYCIAQsHFAIGbWVtb3J5AgAHbWVhc3VyZQAACuQBAeEBAwN8AX8FfAJAAkACQCABQQFIDQAgA7shBSACuyEGRAAAAAAAAAAAIQcgASEIRAAAAAAAAAAAIQlEAAAAAAAAAAAhCkQAAAAAAAAAACELA0AgBSAAKgIAuyIMIAmhoiAJoCIJIAYgDCAHoaIgB6AiB6EiDSANoiAKoCEKIABBBGohACAMIAyiIAugIQsgCEF/aiIIDQAMAgsLRAAAAAAAAAAAIQpEAAAAAAAAAAAhC0QAAAAAAAAAACEMIAFFDQELIAogAbciB6MhDCALIAejIQoLIAQgDDkDCCAEIAo5AwAL';
  async function analyzeLocalAudio(){
    const input=$('local-audio'), file=input.files[0], button=$('local-analyze');
    if(!file){setMessage('local-audio-result','Selecione um arquivo autorizado.',true);return;}
    if(file.size>40*1024*1024){setMessage('local-audio-result','Arquivo maior que 40 MB.',true);return;}
    let decoder;
    button.disabled=true;input.disabled=true;setMessage('local-audio-result','Decodificando e calculando energia localmente…');
    try{
      if(typeof WebAssembly==='undefined')throw Error('WebAssembly indisponível neste navegador.');
      const Ctor=window.AudioContext||window.webkitAudioContext;if(!Ctor)throw Error('Web Audio indisponível.');
      decoder=new Ctor();
      const decoded=await decoder.decodeAudioData(await file.arrayBuffer());
      if(!Number.isFinite(decoded.duration)||decoded.duration<=0||decoded.duration>180.05)throw Error('Use áudio de até 180 segundos.');
      const bytes=Uint8Array.from(atob(AUDIO_WASM),c=>c.charCodeAt(0));
      const {instance}=await WebAssembly.instantiate(bytes);
      const {memory,measure}=instance.exports;
      // Memória fixa: entrada 8000 float32 em 32768, saída 2 float64 em 102400.
      const block=new Float32Array(memory.buffer,32768,8000), result=new Float64Array(memory.buffer,102400,2);
      const a=f=>1-Math.exp(-2*Math.PI*f/decoded.sampleRate);
      let total=0,bass=0,count=0;
      for(let c=0;c<decoded.numberOfChannels;c++){
        const channel=decoded.getChannelData(c);
        for(let start=0;start<channel.length;start+=block.length){
          const samples=channel.subarray(start,start+block.length);block.set(samples);
          measure(32768,samples.length,a(40),a(180),102400);
          total+=result[0]*samples.length;bass+=result[1]*samples.length;count+=samples.length;
        }
      }
      const db=total>0?10*Math.log10(total/count):-Infinity;
      const level=!Number.isFinite(db)?'silêncio':db>=-12?'alto':db>=-24?'médio':'baixo';
      const relative=total>0?100*bass/total:0;
      setMessage('local-audio-result','Duração: '+decoded.duration.toFixed(1)+' s · Nível: '+level+(Number.isFinite(db)?' ('+db.toFixed(1)+' dBFS)':'')+' · Índice aproximado de graves: '+relative.toFixed(1)+'% · Gênero: indeterminado · Vocal: indeterminado. '+(decoded.duration<60?'Abaixo da duração alvo de 60 s. ':'')+'A disponibilidade no TikTok não foi verificada.');
    }catch(err){setMessage('local-audio-result','Não foi possível analisar: '+String(err.message||err),true);}
    finally{if(decoder)await decoder.close().catch(()=>{});button.disabled=false;input.disabled=false;input.value='';}
  }
  const CANDIDATE_KEY='xand-discovery-queue-v1';
  function candidateUrl(raw) {
    try {
      const u=new URL(String(raw||'').trim());
      if(u.protocol!=='https:'||!['www.tiktok.com','tiktok.com','m.tiktok.com'].includes(u.hostname)||u.port||u.username||u.password)return '';
      const path=u.pathname.replace(/\/+$/,'');
      if(!/^\/(?:@[\w.]+\/video\/\d+|music\/[^/]+-\d+)$/.test(path))return '';
      return 'https://www.tiktok.com'+path;
    }catch{return '';}
  }
  function reviewScore(c) {
    const vals=[c.fit,c.novelty,c.impact];
    return vals.every(v=>Number.isInteger(v)&&v>=1&&v<=5)?Math.round((c.fit*0.5+c.novelty*0.3+c.impact*0.2)*20):null;
  }
  function readCandidates() {
    try {
      const data=JSON.parse(localStorage.getItem(CANDIDATE_KEY)||'[]');
      if(!Array.isArray(data))return [];
      const seen=new Set();
      return data.slice(0,1000).filter(c=>c&&candidateUrl(c.url)&&!seen.has(candidateUrl(c.url))&&seen.add(candidateUrl(c.url))).map(c=>({...c,url:candidateUrl(c.url)}));
    }catch{return [];}
  }
  let candidates=readCandidates();
  function saveCandidates(next) {
    try {localStorage.setItem(CANDIDATE_KEY,JSON.stringify(next));candidates=next;return true;}
    catch{setMessage('candidate-status','Não foi possível salvar a fila local.',true);return false;}
  }
  function addCandidate(raw) {
    const url=candidateUrl(raw);
    if(!url||candidates.some(c=>c.url===url)||candidates.length>=1000){
      setMessage('candidate-status','Link de vídeo/som inválido, repetido ou fila cheia.',true);return false;
    }
    if(!saveCandidates([...candidates,{url,added:new Date().toISOString(),title:'',fit:null,novelty:null,impact:null,state:'pending'}]))return false;
    renderCandidates();setMessage('candidate-status','Candidato guardado. Ouça e avalie antes de selecionar.');
    return true;
  }
  function renderCandidates() {
    const list=$('candidate-list');list.replaceChildren();
    const sorted=[...candidates].sort((a,b)=>Number(a.state==='rejected')-Number(b.state==='rejected')||(reviewScore(b)??-1)-(reviewScore(a)??-1));
    for(const c of sorted){
      const item=document.createElement('article');item.className='panel';
      const title=document.createElement('h4');title.textContent=c.title||'Som ainda não identificado';
      const caption=document.createElement('p');caption.className='fineprint';caption.textContent=(reviewScore(c)===null?'Sem notas completas':'Afinidade editorial: '+reviewScore(c)+'/100')+' · '+({pending:'Em avaliação',approved:'Aprovado por você',rejected:'Rejeitado'}[c.state]||'Em avaliação');
      const name=document.createElement('input');name.value=c.title||'';name.placeholder='Nome do som (conferido)';name.setAttribute('aria-label','Nome do som');
      const scores={};
      const fields=document.createElement('div');fields.className='fields-2';
      for(const [key,label] of [['fit','Afinidade XAND'],['novelty','Originalidade'],['impact','Impacto musical']]){
        const wrap=document.createElement('div');wrap.className='field';
        const lab=document.createElement('label');lab.textContent=label+' (1–5)';
        const input=document.createElement('input');input.type='number';input.min='1';input.max='5';input.step='1';input.value=c[key]??'';input.setAttribute('aria-label',label);
        scores[key]=input;wrap.append(lab,input);fields.append(wrap);
      }
      const actions=document.createElement('div');actions.className='entry-actions';
      function action(label,fn){const b=document.createElement('button');b.type='button';b.className='mini-btn';b.textContent=label;b.addEventListener('click',fn);actions.append(b);}
      function update(state){
        const values={};
        for(const key of Object.keys(scores)){const raw=scores[key].value;const n=Number(raw);if(raw!==''&&(!Number.isInteger(n)||n<1||n>5)){setMessage('candidate-status','Use notas inteiras de 1 a 5.',true);return;}values[key]=raw===''?null:n;}
        if(state==='approved'&&reviewScore(values)===null){setMessage('candidate-status','Complete as três notas para aprovar.',true);return;}
        if(saveCandidates(candidates.map(x=>x.url===c.url?{...x,...values,title:name.value.trim().slice(0,180),state}:x))){renderCandidates();setMessage('candidate-status','Avaliação guardada.');}
      }
      action('Ouvir no TikTok',()=>openTikTokUrl(c.url));
      action('Salvar avaliação',()=>update(c.state||'pending'));
      action('Aprovar',()=>update('approved'));
      action('Rejeitar',()=>update('rejected'));
      action('Preparar cadastro',()=>{resetForm();$('track-url').value=c.url;$('track-title').value=name.value.trim().slice(0,180);$('track-status').value='candidate';$('biblioteca').scrollIntoView({behavior:'smooth',block:'start'});setMessage('track-status-msg','Confira artista, gênero, vocal e duração. Salve apenas após conferir o som.');});
      item.append(title,caption,name,fields,actions);list.append(item);
    }
  }
  window.TokFlowAddCandidate=detail=>addCandidate(detail?.url);
  $('candidate-add').addEventListener('click',()=>{if(addCandidate($('candidate-url').value))$('candidate-url').value='';});
  $('candidate-export').addEventListener('click',()=>downloadFile('tokflow-discovery-queue.json',JSON.stringify(candidates,null,2),'application/json'));
  $('discovery-search').addEventListener('click',()=>{
    const modes={underground:'underground new music',remix:'remix edit',release:'new release',drop:'bassline drop'};
    const terms=[$('search-style').value,$('search-vocal').value,$('search-region').value,modes[$('discovery-mode').value],$('search-extra').value.trim().slice(0,80)].filter(Boolean).join(' ');
    openTikTokUrl('https://www.tiktok.com/search?q='+encodeURIComponent(terms));
  });
  $('discovery-open-profile').addEventListener('click',()=>{
    const name=$('discovery-profile').value.trim().replace(/^@/,'');
    if(!/^[a-zA-Z0-9_.]{1,24}$/.test(name)){setMessage('candidate-status','Informe um usuário TikTok válido.',true);return;}
    openTikTokUrl('https://www.tiktok.com/@'+name);
  });
  renderCandidates();
  $('local-analyze').addEventListener('click',analyzeLocalAudio);
  $('search-button').addEventListener('click',explore);
  $('open-creative-center').addEventListener('click',event=>{event.preventDefault();openTikTokUrl('https://ads.tiktok.com/business/creativecenter/');});
  $('open-tech-house-search').addEventListener('click',event=>{event.preventDefault();openTikTokUrl('https://www.tiktok.com/search?q=tech%20house%20vocal');});
  $('open-bass-house-search').addEventListener('click',event=>{event.preventDefault();openTikTokUrl('https://www.tiktok.com/search?q=bass%20house%20female%20vocal');});
  $('open-tiktok-studio').addEventListener('click',event=>{event.preventDefault();openTikTokUrl('https://www.tiktok.com/tiktokstudio/content');});
  $('add-track').addEventListener('click',saveTrack);
  $('new-track').addEventListener('click',resetForm);
  for(const field of ['track-url','track-duration'])$(field).addEventListener('input',()=>{$('track-verified').value='no';});
  $('open-track').addEventListener('click',()=>{const record=selected();if(record && cleanUrl(record.url))openTikTokUrl(record.url);});
  $('library-list').addEventListener('click',onLibraryClick);
  $('library-search').addEventListener('input',render);
  $('library-filter').addEventListener('change',render);
  $('export-json').addEventListener('click',exportJson);
  $('export-csv').addEventListener('click',exportCsv);
  $('import-file').addEventListener('change',importFile);
  $('start-capture').addEventListener('click',startCapture);
  $('stop-capture').addEventListener('click',()=>stopCapture(false));
  $('save-capture').addEventListener('click',saveCapture);
  window.addEventListener('pagehide',()=>{if(mediaStream)stopCapture(false);});
  if(window.TokFlowNative&&(typeof window.TokFlowNative.openTikTok==='function'||typeof window.TokFlowNative.postMessage==='function'))setMessage('browser-status','WebView nativo do TokFlow ativo. As buscas e os vídeos abrem dentro do aplicativo.');
  initBars();resetCaptured();render();
})();

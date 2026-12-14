// Testes sintéticos isolados: não são dados reais nem aparecem no Radar.
// Executar na raiz: node tests/radar.test.cjs
const fs=require('node:fs');
const path=require('node:path');
async function runTests(source,html,URLImpl){
  let count=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);count++;};
  class Node{
    constructor(tag='div'){this.tag=tag;this.value='';this.textContent='';this.innerHTML='';this.children=[];this.style={};this.events={};this.classList={toggle(){},add(){},remove(){}};}
    addEventListener(k,v){this.events[k]=v;}
    append(...nodes){this.children.push(...nodes);}
    appendChild(n){this.append(n);return n;}
    replaceChildren(...nodes){this.children=nodes;this.textContent='';}
    setAttribute(){} reset(){} focus(){} scrollIntoView(){}
  }
  const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Node()]));
  check(nodes.size===[...html.matchAll(/\bid="([^"]+)"/g)].length,'IDs duplicados');
  check([...source.matchAll(/\$\('([^']+)'\)/g)].every(m=>nodes.has(m[1])),'IDs faltantes');
  nodes.get('library-filter').value='all';nodes.get('chart-scope').value='all';
  const doc={getElementById:id=>{if(!nodes.has(id))throw Error('ID ausente '+id);return nodes.get(id);},createElement:tag=>new Node(tag)};
  const storage=new Map(), local={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
  function Opt(label,value){this.textContent=label;this.value=value;}
  const mockURL=URLImpl||class{constructor(raw){const m=String(raw).match(/^(https?):\/\/([^/]+)(\/.*)?$/);if(!m)throw Error('URL');this.protocol=m[1]+':';this.hostname=m[2];this.href=raw;}};
  let fetchFail=false;
  const mockFetch=async url=>{if(fetchFail)throw Error('CORS');if(!url.startsWith('https://www.tiktok.com/oembed?url='))throw Error('Fonte inválida');return {ok:true,json:async()=>({provider_name:'TikTok',title:'<script>teste</script>',author_name:'Criador de teste'})};};
  const openedUrls=[];
  const mockWindow={addEventListener(){},TokFlowNative:{openTikTok(url){openedUrls.push(url);}}};
  const instrumented=source.replace('(function () {','return (function () {').replace(/\}\)\(\);\s*$/,'return {officialVideo,officialSearch,normalizePost,daily,recommendations,chartScale,validDuration,normalizeImport,parseCsv,csvCell,importPosts,saveTrack,render,buildTikTokSearchUrl,explore,openTikTokUrl,registerNativeSong,tracks,candidateUrl,reviewScore,addCandidate,AUDIO_PROFILES,BLIND_REFERENCES,extractAudioFeaturesFromChannels,featuresFromFrames,scoreAudioProfile,classifyBlindCases,blindMetrics};})();');
  const api=new Function('document','window','localStorage','Option','URL','fetch','AbortController','setTimeout','clearTimeout',instrumented)(doc,mockWindow,local,Opt,mockURL,mockFetch,class{abort(){}},()=>0,()=>{});
  check(nodes.get('suggestions').textContent.includes('Dados insuficientes'),'estado inicial');
  check(api.officialVideo('https://www.tiktok.com/@x/video/1234567890?foo=1').id==='1234567890','URL oficial');
  check(api.officialVideo('https://www.tiktok.com.example.org/@x/video/1234567890')===null,'domínio falso');
  nodes.get('official-links').value='https://www.tiktok.com/@x/video/1234567890\nhttps://www.tiktok.com/@x/video/1234567890?x=1';
  await api.officialSearch();
  check(nodes.get('official-results').children.length===1,'deduplicação descoberta');
  check(nodes.get('official-results').children[0].children[0].textContent==='<script>teste</script>','metadados exibidos como texto');
  fetchFail=true;await api.officialSearch();
  check(nodes.get('official-results').children[0].children[1].textContent.includes('indisponíveis'),'falha de rede explícita');
  const post=(i,format)=>({url:'https://www.tiktok.com/@x/video/'+String(1234567890+i),published:'2025-01-01',measured:'2025-01-03',format,visual:'teste',views:100,likes:10,comments:2,shares:2,retention:40});
  check(api.normalizePost({...post(0,'a'),retention:''})===null,'métrica ausente');
  check(api.normalizePost({...post(0,'a'),published:'2025-02-30'})===null,'data inválida');
  check(api.daily(api.normalizePost(post(0,'a'))).views===50,'views/dia');
  check(api.daily(api.normalizePost(post(0,'a'))).engagement===7,'engajamento/dia');
  check(api.daily(api.normalizePost({...post(0,'a'),measured:'2025-01-01'})).days===1,'idade mínima');
  const hist={genre:'Tech House',vocal:'yes',posts:Array.from({length:6},(_,i)=>post(i,i<3?'a':'b'))};
  const candidate={title:'teste',status:'new',genre:'Tech House',vocal:'yes',verifiedTikTok:true,url:'https://www.tiktok.com/music/test-123',duration:90};
  check(api.recommendations([{...hist,posts:hist.posts.slice(0,5)},candidate]).items.length===0,'amostra insuficiente');
  check(api.recommendations([hist,candidate]).items.length===1,'sugestão válida');
  check(api.recommendations([hist,{...candidate,duration:181}]).items.length===0,'duração inválida');
  check(api.recommendations([hist,{...candidate,vocal:'unknown'}]).items.length===0,'vocal desconhecido');
  check(api.recommendations([hist,{...candidate,posts:[post(8,'a')]}]).items.length===0,'não inédita');
  check(api.recommendations([{...hist,posts:[...hist.posts.slice(0,3),...hist.posts.slice(0,3)]},candidate]).items.length===0,'posts duplicados não contam');
  check(api.validDuration('59')===59&&api.validDuration('60')===60&&api.validDuration('60.5')===null&&api.validDuration('90')===90,'duração inteira preserva dados legados');
  nodes.get('search-style').value='tech house';nodes.get('search-vocal').value='female vocal';nodes.get('search-region').value='brasil';nodes.get('search-extra').value='dark';
  api.explore();
  check(openedUrls.length===1&&decodeURIComponent(openedUrls[0].split('q=')[1])==='tech house female vocal brasil dark','busca real enviada ao WebView com filtros');
  check(JSON.stringify(api.chartScale([0,25,100]))==='[0,25,100]'&&JSON.stringify(api.chartScale([0,0]))==='[0,0]','escala gráfica');
  const normalized=api.normalizeImport({...candidate,posts:hist.posts});
  check(normalized.posts.length===6,'JSON mantém publicações');
  const csv='title;artist;duration;verifiedTikTok;posts\n'+['teste','artista',90,true,JSON.stringify(hist.posts)].map(api.csvCell).join(';');
  check(api.normalizeImport(api.parseCsv(csv)[0]).posts.length===6,'CSV mantém publicações');
  check(api.normalizeImport({title:'antiga',analysis:{bassPct:20,bpm:null}}).analysis.bpm===null,'JSON legado mantém BPM indeterminado');
  // Exercita formulário e persistência efetiva no DOM simulado.
  nodes.get('track-title').value='Faixa de teste';nodes.get('track-url').value='https://www.tiktok.com/music/test-123';
  nodes.get('track-status').value='new';nodes.get('track-genre').value='Tech House';nodes.get('track-vocal').value='yes';
  api.saveTrack();
  check(api.tracks.length===1&&JSON.parse(storage.get('xand-music-radar-v1')).length===1,'salvar música');
  nodes.get('post-track').value=api.tracks[0].id;
  for(const [k,v] of Object.entries(post(0,'a')))nodes.get('post-'+k).value=String(v);
  nodes.get('post-form').events.submit({preventDefault(){}});
  check(api.tracks[0].posts.length===1&&api.tracks[0].status==='used','vínculo e estado publicado');
  check(nodes.get('chart-views').children.length===1&&nodes.get('chart-engagement').children.length===1,'gráficos renderizados');
  check(JSON.parse(storage.get('xand-music-radar-v1'))[0].posts.length===1,'posts persistidos');
  check(api.registerNativeSong({title:'Título exato',artist:'Artista exato',duration:60,url:'https://www.tiktok.com/@x/video/1234567899'}),'cadastro nativo válido');
  check(api.tracks[0].title==='Título exato'&&api.tracks[0].artist==='Artista exato'&&api.tracks[0].duration===60&&api.tracks[0].verifiedTikTok===true,'créditos e duração preservados');
  const beforeShort=api.tracks.length;
  check(!api.registerNativeSong({title:'Som curto',artist:'Artista',duration:59,url:'https://www.tiktok.com/@x/video/1234567888'})&&api.tracks.length===beforeShort,'bloqueio de som abaixo de 60 s');
  check(api.candidateUrl('https://www.tiktok.com/@x/video/1234567890?tracking=1')==='https://www.tiktok.com/@x/video/1234567890','normalizar candidato');
  check(!api.candidateUrl('https://www.tiktok.com.evil/@x/video/1234567890'),'rejeitar domínio falso');
  check(!api.candidateUrl('https://www.tiktok.com/search?q=house'),'rejeitar página de busca');
  check(api.reviewScore({fit:5,novelty:4,impact:3})===86,'nota editorial ponderada');
  check(api.reviewScore({fit:5,novelty:null,impact:3})===null,'não pontuar sem evidência');
  check(api.addCandidate('https://www.tiktok.com/@x/video/1234567890'),'guardar candidato real');
  check(!api.addCandidate('https://www.tiktok.com/@x/video/1234567890?x=1'),'deduplicar candidato');
  check(JSON.parse(storage.get('xand-discovery-queue-v1')).length===1,'persistir fila independente');

  // Perfis XAND: valores são heurísticos iniciais, não um modelo treinado.
  check(Object.keys(api.AUDIO_PROFILES).length===4,'quatro perfis sonoros padrão');
  check(api.AUDIO_PROFILES['night-drive'].bpm[0]===118&&api.AUDIO_PROFILES['night-drive'].bpm[1]===126,'faixa BPM principal 118–126');
  check(api.BLIND_REFERENCES.filter(x=>x.label==='approved').length===3&&api.BLIND_REFERENCES.filter(x=>x.label==='rejected').length===10,'conjunto cego com 3 aprovadas e 10 rejeitadas');
  const positiveFeatures={bpm:122,bassPct:28,subBassPct:12,centroidHz:1400,onsetsPerMin:100,progressionDb:2};
  const negativeFeatures={bpm:140,bassPct:5,subBassPct:1,centroidHz:4800,onsetsPerMin:240,progressionDb:12};
  const positiveScore=api.scoreAudioProfile(positiveFeatures,'night-drive');
  const negativeScore=api.scoreAudioProfile(negativeFeatures,'night-drive');
  check(positiveScore.score===100&&positiveScore.coverage===100&&positiveScore.decision==='compatible','vetor positivo sintético combina com perfil');
  check(negativeScore.score<positiveScore.score&&negativeScore.decision==='outside','vetor negativo sintético fica fora do perfil');
  check(api.scoreAudioProfile({bpm:null,bassPct:null},'night-drive').decision==='inconclusive','dados insuficientes não geram aprovação');
  const blindCases=[...Array.from({length:3},(_,i)=>({id:'P'+i,features:positiveFeatures})),...Array.from({length:10},(_,i)=>({id:'N'+i,features:negativeFeatures}))];
  const predictions=api.classifyBlindCases(blindCases,'night-drive',12345);
  const answerKey={};blindCases.forEach((item,i)=>{answerKey[item.id]={label:i<3?'approved':'rejected',name:item.id};});
  const metrics=api.blindMetrics(predictions,answerKey);
  check(metrics.tp===3&&metrics.tn===10&&metrics.fp===0&&metrics.fn===0&&metrics.accuracy===100,'matriz cega sintética separa 3 positivas e 10 negativas');
  const labelledCases=blindCases.map((item,i)=>({...item,label:i<3?'rejected':'approved'}));
  check(JSON.stringify(api.classifyBlindCases(labelledCases,'night-drive',12345))===JSON.stringify(predictions),'rótulos não entram no classificador');
  const inconclusive=api.classifyBlindCases([{id:'empty',features:{bpm:null,bassPct:null}}],'night-drive',1);
  check(inconclusive[0].predicted==='inconclusive'&&api.blindMetrics(inconclusive,{empty:{label:'approved'}}).inconclusive===1,'caso sem cobertura permanece inconclusivo');
  const sampleRate=11025,seconds=4,samples=new Float32Array(sampleRate*seconds);
  for(let i=0;i<samples.length;i++){const t=i/sampleRate;samples[i]=.35*Math.sin(2*Math.PI*60*t)+.12*Math.sin(2*Math.PI*440*t);}
  const extracted=api.extractAudioFeaturesFromChannels([samples],sampleRate,seconds);
  check(extracted&&extracted.durationSec===4&&extracted.rmsDb!==null&&extracted.bassPct>0,'extração acústica local de sinal sintético');
  const silence=api.extractAudioFeaturesFromChannels([new Float32Array(sampleRate*seconds)],sampleRate,seconds);
  check(silence&&silence.rmsDb===null&&silence.bpm===null,'silêncio não inventa BPM nem energia');
  const pulseFrames=Array.from({length:140},(_,i)=>{const pulse=i%5===0?10:1;return {time:i*.1,sub:pulse,bass:pulse*.7,lowMid:.5,mid:.2,high:.1,rms:pulse/10};});
  check(api.featuresFromFrames(pulseFrames,14,null).bpm===120,'estimativa de BPM em envelope sintético de 120 BPM');
  return count;
}
const root=path.join(__dirname,'..');
runTests(fs.readFileSync(path.join(root,'radar-lab.js'),'utf8'),fs.readFileSync(path.join(root,'radar-lab.html'),'utf8'),URL).then(n=>console.log(n+' verificações aprovadas')).catch(e=>{console.error(e);process.exitCode=1;});

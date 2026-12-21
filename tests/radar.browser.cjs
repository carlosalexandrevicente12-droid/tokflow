// Teste em Chromium real. Dados sintéticos isolados, sem acesso à conta TikTok.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const files={'/radar-lab.html':'text/html; charset=utf-8','/radar-lab.js':'text/javascript; charset=utf-8','/radar-lab.css':'text/css; charset=utf-8','/index.html':'text/html; charset=utf-8'};
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(!files[pathname]){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':files[pathname]});res.end(fs.readFileSync(path.join(root,pathname.slice(1))));
});
function wav(frequency,seconds=1,onset=0){
  const rate=48000,n=rate*seconds,b=Buffer.alloc(44+n*2);
  b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++)b.writeInt16LE(Math.round((i>=onset*rate?16384:0)*Math.sin(2*Math.PI*frequency*i/rate)),44+2*i);
  return b;
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.route('https://www.tiktok.com/**',async route=>{
      if(route.request().url().includes('/oembed?'))return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({provider_name:'TikTok',title:'Metadado sintético',author_name:'Teste'})});
      return route.fulfill({status:200,contentType:'text/html',body:'<p>Player simulado apenas em teste</p>'});
    });
    const base='http://127.0.0.1:'+server.address().port;
    await page.goto(base+'/radar-lab.html');
    await page.locator('#suggestions').filter({hasText:'Dados insuficientes'}).waitFor();
    assert.equal(await page.locator('#stat-total').textContent(),'0');
    await page.fill('#official-links','https://www.tiktok.com/@teste/video/1234567890123');
    await page.click('#official-search');
    await page.locator('#official-results').filter({hasText:'Metadado sintético'}).waitFor();
    await page.locator('#official-results iframe').waitFor();
    async function track(title,video){
      await page.click('#new-track');
      await page.fill('#track-title',title);
      await page.fill('#track-url','https://www.tiktok.com/@teste/video/'+video);
      await page.selectOption('#track-genre',{label:'Tech House'});
      await page.selectOption('#track-vocal','yes');
      await page.fill('#track-duration','90');
      await page.selectOption('#track-verified','yes');
      await page.click('#add-track');
      await page.locator('#track-status-msg').filter({hasText:'Música salva'}).waitFor();
    }
    await track('Histórico sintético','1234567890124');
    await track('Inédita sintética','1234567890125');
    await page.selectOption('#post-track',{label:'Histórico sintético'});
    for(let i=0;i<6;i++){
      const data={url:'https://www.tiktok.com/@teste/video/'+(1234567890200+i),published:'2025-01-01',measured:'2025-01-03',format:i<3?'paisagem':'visualizer',visual:'teste '+i,views:'100',likes:'10',comments:'2',shares:'2',retention:'40'};
      for(const [key,value] of Object.entries(data))await page.fill('#post-'+key,value);
      await page.locator('#post-form button[type=submit]').click();
      await page.locator('#post-msg').filter({hasText:'Publicação salva'}).waitFor();
      assert.equal(await page.locator('#post-list article').count(),i+1);
    }
    await page.locator('#suggestions').filter({hasText:'Inédita sintética'}).waitFor();
    assert.equal(await page.locator('#chart-views .comparison-row').count(),6);
    assert.equal(await page.locator('#chart-engagement .comparison-row').count(),6);
    const download=page.waitForEvent('download');
    await page.click('#export-json');
    const exported=await download;
    const stored=JSON.parse(fs.readFileSync(await exported.path(),'utf8'));
    assert.equal(stored.find(t=>t.title==='Histórico sintético').posts.length,6);
    await page.reload();
    assert.equal(await page.locator('#stat-total').textContent(),'2');
    await page.locator('#suggestions').filter({hasText:'Inédita sintética'}).waitFor();
    for(const frequency of [0,80,1000]){
      await page.locator('#local-audio').setInputFiles({name:'teste.wav',mimeType:'audio/wav',buffer:wav(frequency)});
      await page.click('#local-analyze');
      await page.locator('#local-audio-result').filter({hasText:'Gênero: indeterminado'}).waitFor();
      const result=await page.locator('#local-audio-result').textContent();
      assert.match(result,frequency===0?/silêncio/:/dBFS/);
      console.log('WASM '+frequency+' Hz: '+result);
    }
    await page.fill('#metrics-reference','2025-02-15');
    const row=(profile,id,published,measured,extra={})=>({
      url:'https://www.tiktok.com/@'+profile+'/video/'+id,published,measured,source:'Exportação sintética',...extra
    });
    const data=[
      row('xanndmusic',1234567890551,'2025-02-13T15:00:00Z','2025-02-14T15:00:00Z',{views:800,shares:12,sound_id:'66666'}),
      row('xanndmusic',1234567890552,'2025-02-10T15:00:00Z','2025-02-11T15:00:00Z',{views:400,shares:5,sound_id:'77777'}),
      row('outraconta',1234567890553,'2025-02-11','2025-02-12',{views:150,shares:8,saves:1,sound_id:'66666'}),
      row('outrorecorte',1234567890554,'2025-01-31','2025-02-03',{shares:700}),
      row('tocou',1234567890555,'2025-02-13','2025-02-14',{shares:0,sound_id:'66666'}),
      {url:'https://www.tiktok.com.example.org/@falso/video/1234567890555',shares:9999}
    ];
    data.push(data[0]);
    await page.locator('#metrics-file').setInputFiles({name:'medicoes.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await page.locator('#metrics-status').filter({hasText:'5 novas · 1 repetidas ignoradas · 1 inválidas'}).waitFor();
    assert.match(await page.locator('#metrics-results > li').first().textContent(),/@xanndmusic · 17/);
    assert.match(await page.locator('#sound-results > li').first().textContent(),/66666 · 3 perfis/);
    assert.match(await page.locator('#test-results').textContent(),/Visualizações: 800 · mediana anterior: 400/);
    await page.selectOption('#metrics-key','saves');
    await page.locator('#metrics-filters button').click();
    assert.equal(await page.locator('#metrics-results > li').count(),1);
    assert.match(await page.locator('#metrics-results').textContent(),/@outraconta · 1/);
    await page.selectOption('#metrics-key','shares');
    await page.selectOption('#metrics-period','1');
    await page.locator('#metrics-filters button').click();
    assert.match(await page.locator('#metrics-results').textContent(),/@outrorecorte · 700/);
    const csv='url;published;measured;source;shares;sound_id\r\nhttps://www.tiktok.com/@csv/video/1234567890556;2025-02-13;2025-02-14;"Planilha; conferida";19;66666';
    await page.locator('#metrics-file').setInputFiles({name:'medicoes.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
    await page.locator('#metrics-status').filter({hasText:'1 novas'}).waitFor();
    await page.reload();await page.fill('#metrics-reference','2025-02-15');
    await page.locator('#metrics-filters button').click();
    assert.match(await page.locator('#metrics-results > li').first().textContent(),/@csv · 19/);
    await page.selectOption('#metrics-mode','sound');await page.locator('#metrics-filters button').click();
    assert.match(await page.locator('#metrics-results > li').first().textContent(),/66666 · 39/);
    const basePosts=['xanndmusic','outraconta'].flatMap((profile,j)=>[0,1,2].map(i=>row(profile,1234567890700+j*10+i,'2025-02-10','2025-02-11',{views:100,shares:2,saves:1})));
    await page.locator('#metrics-file').setInputFiles({name:'base.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(basePosts))});
    await page.locator('#metrics-status').filter({hasText:'6 novas'}).waitFor();
    assert.match(await page.locator('#curation-results').textContent(),/Áudio a conferir/);
    async function review(id,{topic='music',kind='original',audio=false,bpm='122'}={}){
      await page.selectOption('#curation-post',String(id));
      await page.selectOption('#curation-topic',topic);
      await page.selectOption('#curation-kind',kind);
      if(audio){
        await page.selectOption('#curation-style','fit');
        await page.selectOption('#curation-vocal','yes');
        await page.selectOption('#curation-bass','yes');
        await page.fill('#curation-bpm',bpm);
      }
      await page.locator('#curation-review button[type=submit]').click();
    }
    for(const id of [700,701,702,710,711,712])await review(1234567890000+id);
    await review(1234567890555,{topic:'other'});
    await review(1234567890556,{kind:'repost'});
    await review(1234567890551,{audio:true});
    await page.selectOption('#curation-filter','observe');
    assert.match(await page.locator('#curation-results').textContent(),/66666 · Em observação/);
    await review(1234567890553);
    await page.selectOption('#curation-filter','candidate');
    const qualified=page.locator('#curation-results > li');
    assert.equal(await qualified.count(),1);
    assert.match(await qualified.textContent(),/66666 · Candidata a teste.*2 perfis acima da régua/s);
    await page.reload();
    await page.fill('#metrics-reference','2025-02-15');
    await page.locator('#metrics-filters button').click();
    await page.selectOption('#curation-filter','candidate');
    assert.match(await qualified.textContent(),/66666 · Candidata a teste/);
    await review(1234567890551,{audio:true,bpm:'130'});
    await page.selectOption('#curation-filter','excluded');
    assert.match(await page.locator('#curation-results').textContent(),/66666 · Fora do perfil/);
    await page.locator('#marker-file').setInputFiles({name:'teste.wav',mimeType:'audio/wav',buffer:wav(80)});
    await page.click('#marker-analyze');
    await page.locator('#marker-status').filter({hasText:'Nenhuma entrada de grave detectada'}).waitFor();
    await page.locator('#marker-file').setInputFiles({name:'entrada.wav',mimeType:'audio/wav',buffer:wav(80,8,3)});
    await page.click('#marker-analyze');
    await page.locator('#marker-results').filter({hasText:'Entrada de grave sugerida'}).waitFor();
    assert.match(await page.locator('#marker-results').textContent(),/0:0[23]\./);
    await page.click('#marker-vocal');
    await page.locator('#marker-results').filter({hasText:'Vocal confirmado ao ouvir'}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'layout móvel sem overflow');
    assert.deepEqual(errors,[]);
    await page.goto(base+'/index.html');
    await page.locator('a[href="./radar-lab.html"]').first().waitFor();
    assert.deepEqual(errors,[]);
    console.log('Chromium: descoberta simulada, cadastro, seis posts, sugestão, gráficos, exportação, recarga, áudio WASM e layout móvel aprovados.');
  }finally{
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(err=>{console.error(err);process.exitCode=1;});

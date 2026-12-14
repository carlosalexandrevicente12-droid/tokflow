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
function wav(frequency,seconds=1,rate=48000){
  const n=rate*seconds,b=Buffer.alloc(44+n*2);
  b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++)b.writeInt16LE(Math.round(16384*Math.sin(2*Math.PI*frequency*i/rate)),44+2*i);
  return b;
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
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
    assert.equal(await page.locator('#audio-profile option').count(),4,'quatro perfis sonoros');
    assert.equal(await page.locator('#blind-files').getAttribute('multiple'),'', 'teste cego aceita conjunto de arquivos');
    const referenceIds=['pos-soft-breath','pos-orda','pos-ongky','neg-out-of-my-body','neg-wanna-make-love','neg-the-light','neg-leave-you-there','neg-welcome-to-the-opera','neg-breathe-in','neg-higher-power','neg-half-light','neg-hollow','neg-explore-your-future'];
    const blindFixture=wav(80,60,8000);
    await page.locator('#blind-files').setInputFiles(referenceIds.map((_,i)=>({name:'blind-'+String(i+1).padStart(2,'0')+'.wav',mimeType:'audio/wav',buffer:blindFixture})));
    assert.equal(await page.locator('#blind-file-map .blind-map-row').count(),13);
    for(let i=0;i<referenceIds.length;i++)await page.locator('#blind-file-map select').nth(i).selectOption(referenceIds[i]);
    assert.equal(await page.locator('#blind-run').isEnabled(),true);
    await page.click('#blind-run');
    await page.locator('#blind-result').filter({hasText:'13 amostras analisadas'}).waitFor({timeout:120000});
    assert.equal(await page.locator('#blind-predictions .blind-result-row').count(),13);
    await page.click('#blind-reveal');
    await page.locator('#blind-result').filter({hasText:'Gabarito revelado'}).waitFor();
    assert.equal(await page.locator('#blind-predictions .blind-metrics').count(),1);
    assert.equal(await page.locator('#blind-predictions .blind-result-row').count(),13);
    await page.locator('#suggestions').filter({hasText:'Inédita sintética'}).waitFor();
    for(const frequency of [0,80,1000]){
      await page.locator('#local-audio').setInputFiles({name:'teste.wav',mimeType:'audio/wav',buffer:wav(frequency)});
      await page.click('#local-analyze');
      await page.locator('#local-audio-result').filter({hasText:'Gênero: indeterminado'}).waitFor();
      const result=await page.locator('#local-audio-result').textContent();
      assert.match(result,frequency===0?/silêncio/:/dBFS/);
      console.log('Áudio local '+frequency+' Hz: '+result);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'layout móvel sem overflow');
    assert.deepEqual(errors,[]);
    await page.goto(base+'/index.html');
    await page.locator('a[href="./radar-lab.html"]').first().waitFor();
    assert.deepEqual(errors,[]);
    console.log('Chromium: descoberta simulada, cadastro, seis posts, sugestão, gráficos, exportação, recarga, perfis sonoros, análise acústica local, fluxo cego com 13 WAV sintéticos e layout móvel aprovados.');
  }finally{
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(err=>{console.error(err);process.exitCode=1;});

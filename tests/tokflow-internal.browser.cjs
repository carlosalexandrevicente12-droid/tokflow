// Testa a integração web da ponte nativa sem acessar uma conta TikTok real.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const files={
  '/radar-lab.html':'text/html; charset=utf-8',
  '/radar-lab.js':'text/javascript; charset=utf-8',
  '/radar-lab.css':'text/css; charset=utf-8',
  '/index.html':'text/html; charset=utf-8'
};
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(!files[pathname]){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':files[pathname]});
  res.end(fs.readFileSync(path.join(root,pathname.slice(1))));
});
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.__tokFlowMessages=[];
      window.TokFlowNative={postMessage(raw){window.__tokFlowMessages.push(JSON.parse(raw));}};
    });
    const base='http://127.0.0.1:'+server.address().port;
    await page.goto(base+'/radar-lab.html');
    await page.locator('#browser-status').waitFor();

    await page.selectOption('#search-style','tech house');
    await page.selectOption('#search-vocal','female vocal');
    await page.selectOption('#search-region','brasil');
    await page.fill('#search-extra','dark');
    await page.click('#search-button');
    let messages=await page.evaluate(()=>window.__tokFlowMessages);
    assert.equal(messages.length,1);
    assert.equal(messages[0].action,'openTikTok');
    assert.match(messages[0].url,/^https:\/\/www\.tiktok\.com\/search\?q=/);
    assert.match(decodeURIComponent(messages[0].url),/tech house female vocal brasil dark/);
    assert.equal(page.context().pages().length,1,'busca não cria aba externa');

    await page.click('#open-tech-house-search');
    messages=await page.evaluate(()=>window.__tokFlowMessages);
    assert.equal(messages.length,2);
    assert.match(messages[1].url,/tiktok\.com\/search/);
    assert.equal(page.context().pages().length,1,'atalhos do Radar continuam no WebView');

    await page.evaluate(()=>{
      window.dispatchEvent(new CustomEvent('tokflow:song-confirmed',{detail:{
        title:'Título conferido',
        artist:'Artista conferido',
        duration:60,
        url:'https://www.tiktok.com/@teste/video/1234567890123'
      }}));
    });
    await page.locator('#browser-status').filter({hasText:'Som confirmado e cadastrado'}).waitFor();
    const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('xand-music-radar-v1')||'[]'));
    assert.equal(stored.length,1);
    assert.equal(stored[0].title,'Título conferido');
    assert.equal(stored[0].artist,'Artista conferido');
    assert.equal(stored[0].duration,60);
    assert.equal(stored[0].verifiedTikTok,true);

    await page.click('#open-track');
    messages=await page.evaluate(()=>window.__tokFlowMessages);
    assert.equal(messages.length,3);
    assert.equal(messages[2].url,'https://www.tiktok.com/@teste/video/1234567890123');

    await page.click('#new-track');
    await page.fill('#track-title','Faixa curta');
    await page.fill('#track-artist','Artista');
    await page.fill('#track-url','https://www.tiktok.com/@teste/video/1234567890124');
    await page.fill('#track-duration','59');
    await page.selectOption('#track-verified','yes');
    await page.click('#add-track');
    await page.locator('#track-status-msg').filter({hasText:'duração de pelo menos 60 segundos'}).waitFor();
    const afterRejected=await page.evaluate(()=>JSON.parse(localStorage.getItem('xand-music-radar-v1')||'[]'));
    assert.equal(afterRejected.length,1,'duração abaixo de 60 s não entra na biblioteca');
    assert.deepEqual(errors,[]);

    // Na web/PWA sem host nativo, nenhuma busca ou atalho TikTok deve abrir aba externa.
    const webContext=await browser.newContext();
    const webPage=await webContext.newPage();
    await webPage.goto(base+'/radar-lab.html');
    const initialPageCount=webContext.pages().length;
    await webPage.click('#search-button');
    await webPage.locator('#browser-status').filter({hasText:'Web/PWA sem busca interna'}).waitFor();
    assert.equal(webContext.pages().length,initialPageCount,'busca web não abre aba externa');
    await webPage.click('#open-tiktok-profile');
    assert.equal(webContext.pages().length,initialPageCount,'atalho do perfil não abre aba externa');
    await webPage.click('#open-creative-center-sidebar');
    assert.equal(webContext.pages().length,initialPageCount,'atalho do Creative Center não abre aba externa');
    await webPage.click('#open-tiktok-studio-sidebar');
    assert.equal(webContext.pages().length,initialPageCount,'atalho do Studio não abre aba externa');
    for(const selector of ['#open-creative-center','#open-tech-house-search','#open-bass-house-search','#open-tiktok-studio']){
      await webPage.click(selector);
      assert.equal(webContext.pages().length,initialPageCount,selector+' não abre aba externa');
    }
    for(const selector of ['#open-tiktok-profile','#open-creative-center-sidebar','#open-tiktok-studio-sidebar','#open-creative-center','#open-tech-house-search','#open-bass-house-search','#open-tiktok-studio']){
      assert.equal(await webPage.locator(selector).getAttribute('target'),null,selector+' não usa target externo');
    }
    await webContext.close();

    console.log('TokFlow: ponte nativa, busca web bloqueada sem abas externas, cadastro e duração mínima aprovados.');
  }finally{
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

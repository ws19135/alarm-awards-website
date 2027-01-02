// 首頁「聲音引力」測試（原本的 2D 開場；3D 開場故事另見 tests/story.js）：開場、金線、星環、各尺寸不壓文字、降級情境。
//   python3 build.py && (cd _site && python3 -m http.server 8765)
//   node tests/gravity.js
const { chromium } = require('playwright');

const URL='http://127.0.0.1:8765/';
const GL=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const NO_STORY=()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t==='webgl2'?null:g.call(this,t,...a)}};  // 不支援 3D 故事的裝置
let pass=0, fail=0;
const ok=(c,n,x='')=>{c?pass++:fail++; console.log(`${c?'PASS':'FAIL'} ${n}${x?' '+x:''}`)};
(async()=>{
  const b=await chromium.launch({args:GL});
  const open=async(opt={},url=URL)=>{const c=await b.newContext({viewport:{width:1280,height:800},...opt}); if(opt.javaScriptEnabled!==false) await c.addInitScript(NO_STORY); const p=await c.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); await p.goto(url,{waitUntil:'load'}); return p;};
  const done=(p)=>p.context().close();
  const to=async(p,sel,off=90)=>{await p.evaluate(([s,o])=>scrollTo({top:document.querySelector(s).getBoundingClientRect().top+scrollY-o,behavior:'instant'}),[sel,off]); await p.waitForTimeout(1500);};

  // 開場
  let p=await open();
  let s=await p.evaluate(()=>({on:naGravity.intro.on,cls:document.documentElement.classList.contains('na-intro'),art:getComputedStyle(document.querySelector('.v4-kv>img:not(.kv-plate)')).opacity,shown:naGravity.G.shown}));
  ok(s.on&&s.cls&&s.art==='0'&&s.shown===0,'開場一開始：三字留白、金線尚未出現');
  await p.waitForTimeout(5000);
  s=await p.evaluate(()=>({on:naGravity.intro.on,cls:document.documentElement.classList.contains('na-intro'),art:getComputedStyle(document.querySelector('.v4-kv>img:not(.kv-plate)')).opacity,plate:getComputedStyle(document.querySelector('.kv-plate')).display,shown:naGravity.G.shown}));
  ok(!s.on&&!s.cls&&s.art==='1'&&s.plate==='none','開場結束：回到原版主視覺');
  ok(s.shown>200,'敲鈸後金線開始延伸',`(${Math.round(s.shown)}px)`);
  const a=await p.evaluate(()=>{const s0=naGravity.G.samples[0],r=document.querySelector('.v4-kv').getBoundingClientRect();return s0.y>r.bottom+scrollY});
  ok(a,'金線從主視覺下方開始，不畫進畫面裡');
  await p.click('#kv-strike'); await p.waitForTimeout(500);
  ok(await p.isVisible('#kv-guide'),'「敲一下金鈸」仍可用，導覽框出現');
  await p.click('.kv-replay'); ok(await p.evaluate(()=>naGravity.intro.on),'「重看開場」可重播');
  await p.evaluate(()=>scrollTo(0,500)); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!naGravity.intro.on),'開場中往下捲會直接完成，不擋閱讀');

  // 捲動可逆
  await to(p,'.v4-hall'); const a1=await p.evaluate(()=>naGravity.G.shown);
  await to(p,'.v4-community'); const a2=await p.evaluate(()=>naGravity.G.shown);
  await to(p,'.v4-hall'); const a3=await p.evaluate(()=>naGravity.G.shown);
  ok(a2>a1&&Math.abs(a3-a1)<5,'金線往下延伸、往上收回',`${Math.round(a1)}→${Math.round(a2)}→${Math.round(a3)}`);

  const ink=(y0,y1)=>p.evaluate(([y0,y1])=>{const c=document.querySelector('canvas.na-thread'),d=c.getContext('2d').getImageData(0,Math.round(c.height*y0),c.width,Math.round(c.height*(y1-y0))).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>40)n++;return n},[y0,y1]);
  await to(p,'.v4-journey',400); ok(await ink(0.3,0.7)>100,'段落轉場看得到金線');
  await to(p,'.v4-journey',-330); ok(await ink(0,1)===0,'段落中間沒有金線');
  ok(await p.evaluate(()=>!document.querySelector('.na-nao')&&document.querySelectorAll('main>section').length===9),'首頁 9 段，沒有漂浮小鬧');
  ok(await p.evaluate(()=>!document.querySelector('#cover-wall')&&!document.body.textContent.includes('本週輪替')),'首頁只保留星環，沒有重複的封面牆');
  ok(await p.evaluate(()=>{const t=document.querySelector('#ceremony h3').textContent;const i=[...document.querySelectorAll('#ceremony .photo-grid img')].map(x=>x.getAttribute('src'));return t==='回到石垣島典禮現場'&&i.length===5&&i.every(x=>x.includes('img/trip/'))}),'典禮區併入年度段落：標題與五張活動圖保留');
  ok(await p.evaluate(()=>document.querySelectorAll('.stage-flow>li').length===5&&document.querySelectorAll('.judge-list>li img').length===5&&document.querySelectorAll('.judge-list>li ul li').length>=15),'評選五階段說明與五位評審長照片介紹');
  const logo=await p.evaluate(()=>({g:[...document.querySelectorAll('#partners .partner-group')].map(x=>[x.querySelector('h3').textContent,x.querySelectorAll('li').length]),cells:[...new Set([...document.querySelectorAll('#partners .logo-wall li')].map(l=>`${l.offsetWidth}x${l.offsetHeight}`))],cut:[...document.querySelectorAll('#partners img')].every(i=>i.getAttribute('src').endsWith('-t.png'))}));
  ok(JSON.stringify(logo.g)==='[["協辦單位",1],["贊助夥伴",6]]'&&logo.cells.length===1&&logo.cut,'協辦與贊助分開、格子等大、標誌已去背',JSON.stringify(logo));

  // 星環
  await to(p,'#na-stage',120);
  ok(await p.evaluate(()=>document.querySelectorAll('#na-ring li').length)===18,'2026 星環 18 個節目（不重複）');
  const front=()=>p.evaluate(()=>naGravity.frontIndex());
  await p.click('#na-auto'); await p.waitForTimeout(900);
  let f=await front(); await p.click('#na-next'); await p.waitForTimeout(1200); ok(await front()===(f+1)%18,'下一個');
  await p.click('#na-prev'); await p.waitForTimeout(1200); ok(await front()===f,'上一個');
  ok((await p.textContent('#na-auto'))==='開始轉動','手動操作後停止自動轉');
  await p.focus('#na-stage'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1200); ok(await front()===(f+1)%18,'方向鍵');
  await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  ok(await p.isVisible('#na-panel'),'Enter 開啟介紹');
  const links=await p.$$eval('#na-panel .cta a',l=>l.map(x=>x.getAttribute('href')));
  ok(links.length===2&&links[0].startsWith('https://podcasts.apple.com/')&&links[1].startsWith('winners/'),'介紹卡有收聽與節目頁連結');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(!(await p.isVisible('#na-panel')),'Esc 關閉');
  const before=await p.evaluate(()=>naGravity.frontIndex()), box=await (await p.$('#na-stage')).boundingBox();
  await p.mouse.move(box.x+box.width*0.7,box.y+box.height*0.55); await p.mouse.down(); await p.mouse.move(box.x+box.width*0.3,box.y+box.height*0.55,{steps:12}); await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(1200);
  ok(await p.evaluate(()=>naGravity.frontIndex())!==before,'拖曳轉動');
  const hit=await p.evaluate(()=>{const b=document.querySelector('#na-ring li.front button'),r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b||b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
  ok(hit,'正面封面可以直接點');
  await p.click('#na-ring li.front button'); await p.waitForTimeout(500);
  ok(await p.isVisible('#na-panel'),'點封面開介紹');
  await p.click('#na-panel .close');
  await p.click('.na-seg [data-year="2025"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.querySelectorAll('#na-ring li').length)===8,'2025 星環 8 個節目');
  ok(await p.isVisible('.v4-hall a[href="winners/"]'),'完整得獎名單入口保留');
  await to(p,'.v4-journey'); await p.click('#tab-2025'); await p.waitForTimeout(500);
  ok(await p.isVisible('#journey-2025'),'年度時光機分頁照常');
  ok(!p.errs.length,'桌機沒有程式錯誤',p.errs.join(' | '));
  await done(p);

  // 金線不壓文字、標題斷行
  for (const [w,h] of [[320,700],[390,844],[768,1024],[1024,768],[1280,800],[1440,900],[1920,1000]]) {
    p=await open({viewport:{width:w,height:h}}); await p.waitForTimeout(4200);
    const r=await p.evaluate(()=>{
      const texts=[]; const walk=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT);
      let n; while((n=walk.nextNode())){ if(!n.textContent.trim()) continue; const el=n.parentElement; if(el.closest('.na-data,.v4-opening .kv-guide,#na-stage')) continue;
        if(!el.checkVisibility({visibilityProperty:true,opacityProperty:false})) continue;
        const rg=document.createRange(); rg.selectNodeContents(n); for(const q of rg.getClientRects()) texts.push({l:q.left,r:q.right,t:q.top+scrollY,b:q.bottom+scrollY,s:n.textContent.trim().slice(0,14)}); }
      const rad=innerWidth<=860?4:9;   // 含交纏的伴絲
      const bad=new Set();
      for(const s of naGravity.G.samples) for(const q of texts) if(s.x+rad>q.l&&s.x-rad<q.r&&s.y+rad>q.t&&s.y-rad<q.b) bad.add(q.s);
      const nao=[...document.querySelectorAll('h1,h2')].filter(e=>{if(!e.checkVisibility())return false;const g=document.createRange();g.selectNodeContents(e);const rows={};for(const c of g.getClientRects())rows[Math.round(c.top/8)]=(rows[Math.round(c.top/8)]||0)+c.width;const k=Object.keys(rows).map(Number).sort((a,b)=>a-b);return k.length>1&&rows[k[k.length-1]]<parseFloat(getComputedStyle(e).fontSize)*2.1}).map(e=>e.textContent);
      return {bad:[...bad].slice(0,5),nao:[...nao].slice(0,5),over:document.documentElement.scrollWidth-document.documentElement.clientWidth};
    });
    ok(!r.bad.length,`${w}px 金線不穿文字`,r.bad.join('、'));
    ok(!r.nao.length,`${w}px 標題沒有落單的字`,r.nao.join('、'));
    ok(r.over<=0,`${w}px 無橫向超出`,String(r.over));
    ok(!p.errs.length,`${w}px 無程式錯誤`,p.errs.join('|'));
    await done(p);
  }

  // 手機觸控
  p=await open({viewport:{width:390,height:844},hasTouch:true,isMobile:true}); await p.waitForTimeout(4000);
  await to(p,'#na-stage',100);
  const cdp=await p.context().newCDPSession(p), bx=await (await p.$('#na-stage')).boundingBox();
  const swipe=async(x0,y0,x1,y1)=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y:y0}]}); for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+(x1-x0)*i/10,y:y0+(y1-y0)*i/10}]}); await p.waitForTimeout(16);} await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await p.waitForTimeout(1000);};
  const f0=await p.evaluate(()=>naGravity.frontIndex());
  await swipe(bx.x+bx.width*0.8,bx.y+bx.height*0.6,bx.x+bx.width*0.2,bx.y+bx.height*0.6);
  ok(await p.evaluate(()=>naGravity.frontIndex())!==f0,'手機左右滑動轉星環');
  const y0=await p.evaluate(()=>scrollY);
  await swipe(bx.x+bx.width/2,bx.y+bx.height*0.8,bx.x+bx.width/2,bx.y+bx.height*0.1);
  ok(await p.evaluate(()=>scrollY)>y0+100,'在星環上上下滑仍可捲頁');
  await to(p,'#na-stage',100);
  await p.evaluate(()=>document.querySelector('#na-ring li.front button').click()); await p.waitForTimeout(600);
  const pr=await p.evaluate(()=>{const r=document.querySelector('#na-panel').getBoundingClientRect();return {b:Math.round(innerHeight-r.bottom),w:r.width}});
  ok(pr.b===0&&pr.w>=380,'手機介紹卡從底部滑出');
  await done(p);

  // 減少動態
  p=await open({reducedMotion:'reduce'}); await p.waitForTimeout(800);
  s=await p.evaluate(()=>({on:naGravity.intro.on,art:getComputedStyle(document.querySelector('.v4-kv>img:not(.kv-plate)')).opacity,auto:naGravity.Ring.auto,full:Math.round(naGravity.G.shown)===Math.round(naGravity.G.length)}));
  ok(!s.on&&s.art==='1'&&!s.auto&&s.full,'減少動態：直接顯示完整主視覺與金線、不自轉'); await done(p);
  // 沒有 JavaScript
  p=await open({javaScriptEnabled:false});
  ok(await p.isVisible('.v4-kv>img:not(.kv-plate)')&&!(await p.isVisible('.kv-plate'))&&!(await p.isVisible('.na-ring'))&&await p.isVisible('.v4-hall .cover-wall li'),'沒有 JavaScript：原版主視覺與名單照常'); await done(p);
  // 沒有 WebGL
  const c=await b.newContext({viewport:{width:1280,height:800}}); await c.addInitScript(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t==='webgl'?null:g.call(this,t,...a)}});
  p=await c.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); await p.goto(URL); await p.waitForTimeout(4500);
  await to(p,'#na-stage',120);
  ok(await p.evaluate(()=>naGravity.flat&&naGravity.G.shown>200)&&!p.errs.length,'沒有 WebGL：星環自動改 2D 版'); await p.click('#na-auto'); await p.waitForTimeout(900); const f2=await p.evaluate(()=>naGravity.frontIndex()); await p.click('#na-next'); await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>naGravity.frontIndex())!==f2&&await p.isVisible('#na-ring li.front img'),'2D 版星環可操作'); await c.close();
  // 帶錨點進站不播開場
  p=await open({},URL+'#hall'); await p.waitForTimeout(600);
  ok(await p.evaluate(()=>!naGravity.intro.on),'由 #hall 進站不播開場'); await done(p);
  // 其他頁不載入
  p=await open({},URL+'winners/');
  ok(await p.evaluate(()=>!window.naGravity&&!document.querySelector('script[src*=gravity]')),'其他頁面不載入動畫程式'); await done(p);

  console.log(`\n${pass} PASS / ${fail} FAIL`);
  await b.close();
})();

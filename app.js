const $=id=>document.getElementById(id),v=$('src'),r=$('refVid'),cv=$('cv'),g=cv.getContext('2d'),msg=t=>$('msg').textContent=t,cl=(x,a=0,b=1)=>Math.min(b,Math.max(x,a))
let raw=false,ready=false,busy=false,track=[],pref=null,lastURL,ctx,dest,rec,cancel=false,base,refStyle
try{pref=JSON.parse(localStorage.dance||'null')||pref}catch{}
const controls=['推拉幅度','旋转上限','变化频率'].map((name,i)=>{
 let box=document.createElement('div');box.innerHTML='<label for="c'+i+'">'+name+'<output></output></label><input type=range min=0 max=100 id=c'+i+'>'
 $('sliders').append(box);let s=box.querySelector('input');s.oninput=update;return s})
function vals(){return controls.map(s=>+s.value)}
function update(){let a=vals();if(active)active.val=a;else whole=a;controls.forEach((s,i)=>s.parentElement.querySelector('output').textContent=i===1?(a[i]/5).toFixed(1)+'°':a[i]+'%');document.querySelectorAll('[data-k]').forEach(b=>b.classList.toggle('on',b.dataset.k==a.join()));draw()}
function set(a){controls.forEach((s,i)=>s.value=a[i]);update()}
document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>set(b.dataset.k.split(',')))
$('mine').onclick=()=>pref?set(pref):msg('还没有个人偏好，调整后可保存。');$('save').onclick=()=>{try{pref=vals();localStorage.dance=JSON.stringify(pref);msg('已保存到此浏览器，下次推荐会参考你的偏好。')}catch{msg('浏览器限制了本地存储。')}}
let cuts=[],active=null,whole=[],repeat=false
function stopLoop(){repeat=false;$('repeat').textContent='循环预览'}
function paint(){
 hint();for(let id of ['native','request','editor','pick','toolbar'])$(id).hidden=!ready; $('cuts').hidden=!ready;$('bounds').hidden=!active
 $('scope').textContent=active?'局部调整 · '+active.a.toFixed(1)+'–'+active.b.toFixed(1)+' 秒':'全片 · '+cuts.length+' 个选段'
 $('why').textContent=active?'下方选项仅调整选段，其他位置保持不变。':autoInfo; $('restore').textContent=active?'沿用全片值':'恢复推荐'; $('target').textContent=active?'选段运镜':'全片运镜'
 $('newcut').hidden=!!active
 if(active){$('lo').value=+active.a.toFixed(3);$('hi').value=+active.b.toFixed(3)}
 $('items').replaceChildren();$('band').replaceChildren()
 for(let c of cuts){
 let el=document.createElement('button');el.textContent=c.a.toFixed(1)+'–'+c.b.toFixed(1)+' 秒';el.className=c===active?'on':'';el.onclick=()=>selectCut(c);$('items').append(el)
 let z=document.createElement('i');z.style.left=c.a/v.duration*100+'%';z.style.width=(c.b-c.a)/v.duration*100+'%';if(c===active)z.style.background='#ecd4ff';$('band').append(z)}
  workspace();let pin=document.createElement('em');pin.id='pin';$('band').append(pin)
}
function selectCut(c){
 stopLoop();v.pause();active=c;$('fine').open=!!c;$('restore').textContent=c?'跟随全片':'恢复推荐';raw=false;$('compare').textContent='看原片';paint();set(c?c.val:whole)
 if(c)v.currentTime=(c.a+c.b)/2
 msg(c?'可以改起止秒数，或拖动进度条后点「用当前时间」。':'已回到全片，导出会包含所有选段。')
}
$('newcut').onclick=()=>{
 let a=Math.floor(v.currentTime*10)/10,b=Math.min(v.duration,a+3)
 for(let c of cuts){if(c.a<=a&&a<c.b)return selectCut(c);if(c.a>a)b=Math.min(b,c.a)}
 if(b-a<.3)return msg('请把进度条移到至少还有 0.3 秒空余的位置。')
 let c={a,b,val:whole.slice()};cuts.push(c);cuts.sort((x,y)=>x.a-y.a);selectCut(c)}
function bounds(a,b){
 stopLoop();v.pause()
 if(!Number.isFinite(a+b)||a<0||b>v.duration+.001||b-a<.2999||cuts.some(c=>c!==active&&a<c.b-.0001&&b>c.a+.0001)){paint();return msg('请在片长内选择至少 0.3 秒，且与其他选段不重叠。')}
 remember();active.a=a;active.b=Math.min(b,v.duration);paint();v.currentTime=(a+b)/2;msg('选段已更新，调节下方滑杆即可预览。')}
 $('from').onclick=()=>bounds(+v.currentTime.toFixed(3),active.b)
 $('to').onclick=()=>bounds(active.a,+v.currentTime.toFixed(3))
 $('lo').onchange=$('hi').onchange=()=>bounds($('lo').valueAsNumber,$('hi').valueAsNumber)
 $('finish').onclick=()=>{selectCut(null);showTool(0)}
 $('del').onclick=()=>{remember();cuts=cuts.filter(c=>c!==active);selectCut(null)}
 $('repeat').onclick=async()=>{if(repeat){stopLoop();v.pause();return}repeat=true;$('repeat').textContent='停止循环';ctx?.resume();v.currentTime=active.a;try{await v.play()}catch{stopLoop()}}
 v.addEventListener('ended',()=>{if(repeat&&active){v.currentTime=active.a;v.play()}})
let suggested=[],autoInfo='',cache=new Map()

// Compare two 64 × 96 grayscale frames. Edge movement is a proxy for camera motion.
function features(prev,p){
 let m=0,X=0,Y=0,edge=0,outer=0
 for(let y=5;y<91;y+=2)for(let x=6;x<58;x+=2){
 let k=y*64+x,w=Math.max(0,Math.abs(p[k]-prev[k])-14)
 m+=w;X+=w*x;Y+=w*y
 if(x<13||x>51||y<13||y>83)edge+=w
 if(x<16||x>48)outer+=w}
 let z=0,rot=0,best=Infinity
 for(let scale of [1,.94,1.06,.87,1.13])for(let q of [0,.06,-.06,.14,-.14]){
 let err=0
 for(let y=-36;y<=36;y+=3)for(let x=-24;x<=24;x+=3){
 if(Math.abs(x)<14&&Math.abs(y)<24)continue
 let j=cl(Math.round(32+x*scale-y*q*1.5),0,63),l=cl(Math.round(48+y*scale+x*q/1.5),0,95)
 err+=Math.min(45,Math.abs(prev[(y+48)*64+32+x]-p[l*64+j]))}
 err+=600*(Math.abs(scale-1)+Math.abs(q))
 if(err<best){best=err;z=Math.abs(scale-1);rot=Math.abs(q)}
 }
 return {m:m/1118,x:m?X/m/64:.5,y:m?Y/m/96:.5,z,rot,edge:edge/(m||1),wide:outer/(m||1)}
}

// Blend footage, optional reference and saved settings. All weights are heuristics.
function recommend(){
 cache.clear()
 let avg=fn=>track.reduce((a,b)=>a+fn(b),0)/track.length
 let energy=avg(a=>cl(a.m/14)),shake=avg(a=>cl(5*a.z+7*a.rot+.8*a.edge)),wide=avg(a=>a.wide),low=avg(a=>+(a.y>.62&&a.m>1))
 let avgM=avg(a=>a.m);let burst=avg(a=>cl(Math.abs(a.m-avgM)/9))
 let arr=[35+60*energy+15*burst-38*wide-23*shake,9+45*energy+12*burst-37*shake,19+55*energy+24*burst-38*shake]
 if(energy<.025)arr=[0,0,0]
 else arr=arr.map((n,i)=>{let x=cl(n,0,95);if(refStyle)x=.58*x+.42*refStyle[i];if(pref)x=.8*x+.2*pref[i];return Math.round(x)})
 suggested=arr
 autoInfo=energy<.025?'画面变化很小，建议保留原构图。':(shake>.39?'画面边缘变化较多，已减少额外晃动。':energy>.43?'动作变化明显，重点处会拉近。':'画面变化较轻，镜头以缓慢移动为主。')+(wide>.34?'两侧活动较多，给横向动作留出空间。':low>.23?'活动偏下，镜头会适当下移。':'')+' 选出 '+plan(arr[2]).length+' 处变化重点。'+(refStyle?' 已参考样片。':'')+(pref?' 已结合个人偏好。':'')
 $('why').textContent=autoInfo;set(arr)
}
for(let [id,factors] of Object.entries({soft:[.85,.48,.66],punch:[1.3,1.12,1.09],wide:[.52,.67,.9]}))$(id).onclick=()=>{set(vals().map((n,i)=>cl(Math.round(n*factors[i]+(id==='punch'?5:0)),0,100)));msg(active?'已调整选段。':'已调整全片，选段单独保留。')}
$('restore').onclick=()=>set(active?whole:suggested)

// Keep the strongest peaks first, suppressing nearby candidates.
function plan(f){
 if(cache.has(f))return cache.get(f)
 const dt=v.duration/(track.length+1),gap=4.9-.041*f,points=[]
 const scores=track.map((a,i)=>{let b=track[Math.max(i-1,0)]
 return cl((a.m*.72+Math.max(0,a.m-b.m)*.65)/18)*(1-.62*a.edge)*(1-.4*a.wide)})
 let order=scores.map((s,i)=>i).sort((i,j)=>scores[j]-scores[i])
 for(let k of order){
 let t=(k+.7)*dt
 if(scores[k]<.035||points.some(p=>Math.abs(p.t-t)<gap))continue
 let a=track[k],b=track[Math.max(0,k-2)],c=track[Math.min(track.length-1,k+2)]
 points.push({t,s:scores[k],dir:cl(5*(c.x-b.x)+2*(a.x-.5),-1,1),a})}
 cache.set(f,points);return points
}
function lock(x){busy=x;document.querySelectorAll('button,input,select').forEach(e=>e.disabled=x);for(let id of ['play','compare','seek','export'])$(id).disabled=x||!ready}
const wait=(el,event,fn)=>new Promise((ok,no)=>{let timer=setTimeout(bad,15000);function clean(){clearTimeout(timer);el.removeEventListener(event,done);el.removeEventListener('error',bad)}function bad(){clean();no(Error('视频读取失败，请换用本机 MP4 或 MOV 文件。'))}function done(){clean();ok()}el.addEventListener(event,done);el.addEventListener('error',bad);fn()})
function phase(label,n){
 if($('phase').textContent!==label)$('phase').textContent=label
 if(n==null)$('meter').removeAttribute('value')
 else $('meter').value=n
 $('percent').textContent=n==null?'':n+'%'
}
function showProgress(ref){
 $('loadTitle').textContent=ref?'正在分析参考视频':'正在分析画面变化'
 phase('正在读取视频…')
 $('loading').hidden=false
}
async function analyze(el,ref){
 let c=document.createElement('canvas');c.width=64;c.height=96
 let h=c.getContext('2d',{willReadFrequently:true}),prev,a=[],N=cl(Math.ceil(el.duration*2),10,160)
 for(let i=0;i<N;i++){
  let t=el.duration*(i+.2)/N
  await wait(el,'seeked',()=>el.currentTime=t)
  h.drawImage(el,0,0,64,96)
  if(!ref&&Math.floor(i*12/N)!==Math.floor((i-1)*12/N))thumb(c)
  let d=h.getImageData(0,0,64,96).data,p=new Float32Array(6144)
  for(let j=0;j<p.length;j++)p[j]=(d[j*4]+2*d[j*4+1]+d[j*4+2])/4
  if(prev)a.push(features(prev,p))
  prev=p;phase(ref?'正在估算镜头缩放与旋转':'正在识别画面运动和重心变化',Math.floor((i+1)/N*98))
 }
 return a
}
function style(a){let avg=f=>a.reduce((s,b)=>s+f(b),0)/a.length
 return [cl(29+avg(b=>b.z)*530,25,96),cl(6+avg(b=>b.rot)*660,5,88),cl(15+avg(b=>b.m)*2+avg(b=>b.z+b.rot)*175,16,86)].map(Math.round)}
function removeRef(){if(active)selectCut(null);r.pause();URL.revokeObjectURL(r.src);r.removeAttribute('src');r.load();r.hidden=$('remove').hidden=true;$('add').textContent='＋ 添加';$('refInfo').textContent='借用另一支舞的镜头节奏与幅度';refStyle=null;if(ready)recommend()}
$('remove').onclick=removeRef
async function load(el,input){
 let f=input.files[0];if(!f||busy)return;input.value='';let ref=el===r;if(active)selectCut(null);v.pause();lock(true)
 if(!ref){$('strip').replaceChildren();v.muted=false;$('sound').hidden=true;$('frame').hidden=true;$('screenPlay').hidden=true;$('previewState').hidden=true;$('fine').open=false;ready=false;cuts=[];past=[];future=[];$('reply').textContent=$('words').value='';paint();raw=false;$('compare').textContent='看原片';$('result').replaceChildren();$('empty').hidden=false}
 try{
 showProgress(ref);msg('');await new Promise(resolve=>setTimeout(resolve,32))
 URL.revokeObjectURL(el.src);await wait(el,'loadeddata',()=>{el.src=URL.createObjectURL(f);el.load()})
 if(!isFinite(el.duration)||!el.duration)throw Error('无法读取时长')
 if(!el.videoWidth||!el.videoHeight)throw Error('当前浏览器无法解码视频画面，请换用 Safari 或转为 H.264 MP4。')
 let wasMuted=el.muted;el.muted=true;try{await el.play();await new Promise(ok=>requestAnimationFrame(ok));el.pause()}catch{}el.muted=wasMuted
 let a=await analyze(el,ref)
 phase(ref?'正在提取参考风格':'正在生成运镜方案',99)
 await wait(el,'seeked',()=>el.currentTime=0)
 if(ref){refStyle=style(a);if(ready)recommend();$('refInfo').textContent='已应用参考强度，可继续微调';$('add').textContent='替换';r.hidden=$('remove').hidden=false;msg('参考仅估算整体风格，原片决定运镜时机。')}
 else{track=a;ready=true;recommend();paint();$('empty').hidden=true;size(720);$('stage').style.height=innerWidth<721&&v.videoWidth>v.videoHeight?'30svh':'';$('frame').hidden=false;fit();syncButton();msg('点击画面播放，再点一次暂停。');draw()}
 phase('分析完成',100)
 if(!ref)$('guide').open=false
 await new Promise(resolve=>setTimeout(resolve,240))
 }catch(e){if(ref)removeRef();else{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height)}
 msg(e.message)}finally{$('loading').hidden=true;lock(false)}
}
$('start').onclick=$('pick').onclick=()=>$('file').click();$('add').onclick=()=>$('ref').click()
$('file').onchange=e=>load(v,e.target);$('ref').onchange=e=>load(r,e.target)
function size(n){let k=Math.min(1,n/Math.min(v.videoWidth,v.videoHeight));cv.width=2*Math.round(v.videoWidth*k/2);cv.height=2*Math.round(v.videoHeight*k/2)}

// Apply the same transform to native playback and canvas recording.
function draw(){
 if(!ready||v.readyState<2)return
 let t=v.currentTime,W=cv.width,H=cv.height
 if($('pin'))$('pin').style.left=t/v.duration*100+'%'
 function motion([p,r,f]){
 let z=.11,q=0,x=.5,y=.5,strength=0
 for(let pt of plan(f)){
 let delta=t-pt.t,width=(delta<0?1.7:2.25)*(1.25-f*.006)
 if(Math.abs(delta)>=width)continue
 let w=.5+.5*Math.cos(Math.PI*delta/width),a=pt.a
 let gain=w*(.24+.74*Math.sqrt(pt.s))*(1-.46*a.wide)
 z+=gain;q+=gain*pt.dir*(1-cl(a.rot*6))
 x+=gain*(a.x-.5);y+=gain*(a.y-.5);strength+=gain}
 return [cl(z)*p,cl(q,-1,1)*r,cl(.5+(x-.5)/Math.max(1,strength),.35,.65),cl(.5+(y-.5)/Math.max(1,strength),.33,.7)]}
 let m=motion(whole),cut=cuts.find(c=>c.a<=t&&t<=c.b)
 if(cut){
 let u=cl(Math.min(t-cut.a,cut.b-t)/Math.min(.45,(cut.b-cut.a)/4)),w=u*u*(3-2*u),n=motion(cut.val)
 m=m.map((j,k)=>j+(n[k]-j)*w)}
 let [power,roll,x,y]=m
 let angle=raw?0:roll*Math.PI/900,C=Math.cos(angle),S=Math.abs(Math.sin(angle)),mx=C+S*H/W,my=C+S*W/H,zoom=raw?1:Math.max(1+power*.011,mx,my)
 let dx=.5-cl(x,mx/zoom/2,1-mx/zoom/2),dy=.5-cl(y,my/zoom/2,1-my/zoom/2)
 v.style.transform=raw?'none':'rotate('+angle+'rad) scale('+zoom+') translate('+dx*100+'%,'+dy*100+'%)'
 if(rendering){
 g.setTransform(1,0,0,1,0,0);g.translate(W/2,H/2);g.rotate(angle);g.scale(zoom,zoom)
 g.drawImage(v,W*(dx-.5),H*(dy-.5),W,H)
 }
 $('seek').value=1000*t/v.duration;$('time').textContent=Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
}
let raf=0,rendering=false
function fit(){
 let stage=$('stage'),box=$('frame')
 if(!v.videoWidth)return
 let scale=Math.min(stage.clientWidth/v.videoWidth,stage.clientHeight/v.videoHeight)
 box.style.width=v.videoWidth*scale+'px';box.style.height=v.videoHeight*scale+'px'
}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(fit).observe($('stage'))
function notice(text=''){$('previewState').textContent=text;$('previewState').hidden=!text}
function syncButton(){
 $('play').textContent=v.paused?'播放':'暂停'
 $('screenPlay').hidden=!ready||!v.paused||rendering
}
function loop(){
 cancelAnimationFrame(raf)
 if(repeat&&active&&v.currentTime>=active.b&&!v.seeking&&!v.paused)v.currentTime=active.a
 if(!v.paused)raf=requestAnimationFrame(loop)
 draw()
}
v.onplay=()=>{syncButton();loop()}
v.onplaying=()=>{notice();fit();syncButton();loop()}
v.onpause=()=>{cancelAnimationFrame(raf);syncButton();draw()}
v.onseeked=draw;v.ontimeupdate=draw;v.onloadeddata=draw
v.onwaiting=()=>{if(ready&&!v.paused&&!busy)notice('正在缓冲…')}
v.onerror=()=>{if(ready&&!busy)notice('浏览器无法解码这条视频，请尝试 H.264 格式的 MP4。')}
async function togglePreview(){
 if(!ready||busy)return
 stopLoop();notice()
 if(!v.paused){v.pause();return}
 if(v.ended||v.currentTime>=v.duration-.01)v.currentTime=0
 ctx?.resume()
 try{await v.play()}catch(e){
 if(e.name==='AbortError')return
 if(e.name==='NotAllowedError'){
 v.muted=true
 try{await v.play();$('sound').hidden=false;return}catch{v.muted=false}
 }
 notice('播放失败 · '+e.name+'，请用系统浏览器打开或尝试 H.264 MP4。')
 }finally{syncButton()}
}
$('native').onclick=()=>{
 stopLoop();v.pause()
 const check=document.createElement('video');check.src=v.src;check.controls=true;check.playsInline=true
 check.style.cssText='width:100%;max-height:65vh;background:black'
 const box=document.createElement('dialog'),close=document.createElement('button')
 box.style.cssText='width:min(94vw,520px);background:#17171d;color:white;border:none;border-radius:16px'
 close.textContent='返回运镜预览';close.onclick=()=>box.close()
 check.onerror=()=>close.textContent='原片解码失败，建议换 H.264 MP4 · 返回'
 box.append(check,close);document.body.append(box);box.onclose=()=>{check.pause();box.remove()}
 box.showModal();check.play().catch(()=>{})
}
$('sound').onclick=()=>{v.muted=false;$('sound').hidden=true}
$('frame').onclick=$('screenPlay').onclick=$('play').onclick=togglePreview
$('seek').oninput=e=>v.currentTime=v.duration*e.target.value/1000
$('compare').onclick=()=>{raw=!raw;$('compare').textContent=raw?'看运镜':'看原片';draw()}
$('export').onclick=async()=>{
 if(busy){cancel=true;rec?.stop();return}
 if(!window.MediaRecorder||!cv.captureStream)return msg('当前浏览器无法录制，请尝试新版 Safari 或 Chrome。')
 let type=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
 if(!type)return msg('当前浏览器没有可用的导出格式。')
 stopLoop();v.pause();v.muted=false;$('sound').hidden=true;lock(true);cancel=false;raw=false;$('compare').textContent='看原片';$('result').replaceChildren()
 let stream,btn=$('export'),timer
 try{
 if(!ctx){ctx=new AudioContext();dest=ctx.createMediaStreamDestination();let source=ctx.createMediaElementSource(v);source.connect(ctx.destination);source.connect(dest)}
 await ctx.resume()
 if(v.currentTime!==0)await wait(v,'seeked',()=>v.currentTime=0)
 rendering=true;syncButton();size(+$('res').value);draw()
 stream=cv.captureStream(30);stream.addTrack(dest.stream.getAudioTracks()[0])
 rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:+$('res').value*6500})
 let parts=[],done=new Promise((ok,no)=>{rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};rec.onstop=ok;rec.onerror=()=>no(Error('录制中断，请降低清晰度。'))})
 v.onended=()=>{if(rec.state==='recording')rec.stop()}
 document.onvisibilitychange=()=>{if(document.hidden&&rec.state==='recording'){cancel=true;rec.stop()}}
 rec.start();draw();await v.play();btn.disabled=false
 timer=setInterval(()=>btn.textContent='取消导出 · '+Math.round(100*v.currentTime/v.duration)+'%',200)
 msg('正在实时导出，请保持屏幕常亮和页面可见。');await done
 if(cancel||!parts.length||v.currentTime<v.duration-.3)throw Error('导出已中断，未保存。')
 let f=new File(parts,['DanceLens.',type.includes('mp4')?'mp4':'webm'].join(''),{type:type.split(';')[0]})
 if(lastURL)URL.revokeObjectURL(lastURL);lastURL=URL.createObjectURL(f)
 let a=document.createElement('a');a.href=lastURL;a.download=f.name;a.textContent='下载成片 · '+(f.size/1e6).toFixed(1)+' MB';$('result').append(a)
 if(navigator.canShare?.({files:[f]})){let b=document.createElement('button');b.textContent='系统分享 / 存储视频';b.onclick=()=>navigator.share({files:[f]}).catch(()=>{});$('result').append(b)}
 msg('已生成 '+f.name+'，请下载或分享保存。')
 }catch(e){msg('导出提示 · '+e.message)}
 finally{rendering=false;clearInterval(timer);document.onvisibilitychange=null;v.onended=null;v.pause();if(rec?.state==='recording')rec.stop();stream?.getVideoTracks().forEach(t=>t.stop());size(720);draw();lock(false);btn.textContent='导出成片'}
}

let past=[],future=[]
function hint(){
 $('undo').hidden=!past.length;$('redo').hidden=!future.length
 $('hint').textContent=(active?'未写时间默认改选段，写「全片」可改全部。':'未写时间默认改全片。')+'「这里」指当前前 3 秒到后 1 秒。'
}
function snapshot(){return JSON.stringify({cuts,whole,index:cuts.indexOf(active),time:v.currentTime})}
function remember(){past.push(snapshot());if(past.length>30)past.shift();future=[];hint()}
function back(stack,next,text){
 if(!stack.length||busy)return
 next.push(snapshot());let d=JSON.parse(stack.pop());cuts=d.cuts;whole=d.whole
 selectCut(cuts[d.index]||null);v.currentTime=d.time;$('reply').textContent=text
}
$('undo').onclick=()=>back(past,future,'已撤销，点播放查看。')
$('redo').onclick=()=>back(future,past,'已重做，点播放查看。')

// Parse supported Chinese phrases into a scope and an adjustment function.
function instruction(input,t,duration,selected){
 let s=input.normalize('NFKC').replace(/\s/g,'').replace(/(\d+)分(\d+(?:\.\d+)?)秒?/g,(_,m,n)=>String(+m*60+ +n)).replace(/(\d+):(\d{1,2}(?:\.\d+)?)/g,(_,m,n)=>String(+m*60+ +n))
 s=s.replace(/[零〇一二两三四五六七八九十]+(?=秒|到|至|分|[-~—–])/g,w=>{
 let digit=x=>'零一二三四五六七八九'.indexOf(x.replace('两','二').replace('〇','零'))
 if(w.includes('十')){let [l,h]=w.split('十');return String((l?digit(l):1)*10+(h?digit(h):0))}
 return [...w].map(digit).join('')})
 let range=s.match(/(?:从|第)?(\d+(?:\.\d+)?)秒?(?:到|至|[-~—–]+)第?(\d+(?:\.\d+)?)秒?/)
 let a,b,all=false
 if(/甩头|抬腿|踢腿|副歌|下腰|转身时/.test(s)&&!range&&!/这里|这段/.test(s))throw Error('还不能按动作找时间。暂停在动作附近，试试「这里推近」。')
 if(range){a=+range[1];b=+range[2];if(/\d/.test(s.replace(range[0],'')))throw Error('请一次只改一个时间段。')}
 else if(/\d/.test(s)){
 let m=s.match(/(前|后|最后|开头|结尾)(\d+(?:\.\d+)?)秒/)
 if(!m)throw Error('请写清起止时间，例如「15–20秒稳一点」。')
 let n=+m[2];a=/后|结尾/.test(m[1])?duration-n:0;b=a+n
 }else if(/前半/.test(s)){a=0;b=duration/2}
 else if(/后半/.test(s)){a=duration/2;b=duration}
 else if(/这里|这儿|这个地方|刚才|刚刚|此处|这个位置/.test(s)){a=Math.max(0,t-3);b=Math.min(duration,t+1)}
 else if(selected&&!/全片|整条|全部|整体|整个视频/.test(s)){a=selected.a;b=selected.b}
 else all=true
 if(!all&&(a<0||b>duration+.001||b-a<.2999))throw Error('范围超出片长或太短，请选至少 0.3 秒。')
 let keep=/保留.{0,10}旋转|喜欢.{0,6}旋转|旋转.{0,6}(保留|别改|不变|好看|不要动)/.test(s)
 let pause=/不要运镜|取消运镜|固定镜头|保持原片|不加运镜/.test(s)
 let calm=/晕|晃|稳一点|稳些|稳点|太忙|太快|慢一点|慢点|太频繁|太抖|太乱|平稳|舒缓/.test(s)
 let off=/不(要|想|用)再?旋转|别转|不旋转|取消旋转|关闭旋转|去掉旋转/.test(s)
 let less=/旋转.{0,4}(小|低|弱|太多|太大|减少|少一点|少点)|减少旋转/.test(s)
 let more=/旋转.{0,4}(多一点|多点|大一点|强|太少|不够)|增加旋转|转多点/.test(s)
 let far=/拉远|全身|太近|人太大|别推近|不要推近|远一点|缩小/.test(s)
 let near=!far&&/推近|放大|拉近|人太小|太远|近一点|特写/.test(s)
 let punch=/力量|张力|冲击|强烈|夸张|太平|太淡|太保守|劲一点/.test(s)
 if(![pause,calm,off,less,more,far,near,punch].some(Boolean))throw Error('还没听懂。可以说「后半段旋转少一点」或「这里多看全身」。')
 let desc=pause?'取消额外运镜':[calm?'减缓运镜变化':'',keep?'保留旋转上限':off?'关闭额外旋转':less||calm?'减弱旋转':more?'增强旋转':'',far?'拉远':near?'推近':punch?'增强推拉':''].filter(Boolean).join('，')
 function change([p,r,f]){
 if(pause)return [0,0,0]
 if(calm){f*=.55;p*=.91}
 if(punch){p+=20;if(!calm)f+=9}
 if(!keep){if(off)r=0;else if(less||calm)r*=.48;else if(more)r+=18}
 if(far){p*=.45;if(!keep)r*=.7}
 if(near)p+=25
 return [p,r,f].map(n=>cl(Math.round(n),0,100))}
 return {a,b,all,desc,change}
}
function applyWords(text){
 if(!ready||busy)return
 let say=x=>$('reply').textContent=x
 try{
 let {a,b,all,desc,change}=instruction(text,v.currentTime,v.duration,active)
 let hit=all?null:cuts.find(c=>a<c.b&&b>c.a)
 if(hit&&hit===active&&/这里|刚才|刚刚/.test(text)&&v.currentTime>=hit.a&&v.currentTime<=hit.b){a=hit.a;b=hit.b}
 if(hit&&(Math.abs(a-hit.a)>.001||Math.abs(b-hit.b)>.001))throw Error('与已有选段重叠。请点下面对应选段，再说「稳一点」或先改起止时间。')
 remember();$('words').value='';$('result').replaceChildren()
 if(all){
 whole=change(whole);for(let c of cuts)c.val=change(c.val)
 selectCut(null);say('全片已调整 · '+desc);v.currentTime=0;ctx?.resume();v.play().catch(()=>msg('点播放查看。'))
 }else{
 let c=hit||{a,b,val:whole.slice()}
 if(!hit){cuts.push(c);cuts.sort((x,y)=>x.a-y.a)}
 c.val=change(c.val);selectCut(c);$('fine').open=false
 say(c.a.toFixed(1)+'–'+c.b.toFixed(1)+' 秒 · '+desc+'。可在下方改范围。')
 $('repeat').onclick()
 }
 }catch(e){say(e.message)}
}
$('words').onfocus=()=>{stopLoop();v.pause()}
$('ask').onsubmit=e=>{e.preventDefault();$('words').blur();applyWords($('words').value)}
for(let id of ['here','near','far'])$(id).onclick=()=>applyWords($(id).textContent)

const panels=Array.from($('tray').children), tabs=Array.from(document.querySelectorAll('[data-tab]'))
let tool=0
function showTool(i){
 tool=i
 panels.forEach((p,j)=>p.hidden=j!==i)
 tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 $('out').textContent=i===5?'返回':'导出 ↑'
 $('tray').scrollTop=0
 if(i===2)$('fine').open=true
}

// Switch between the import screen and the timeline editor.
function workspace(){
 document.body.classList.toggle('editing',ready)
 $('out').hidden=$('timeline').hidden=!ready
 if(ready){
 $('refslot').append($('refVid').closest('section'))
 panels[1].append($('native'))
 $('length').textContent=Math.floor(v.duration/60)+':'+String(Math.floor(v.duration%60)).padStart(2,'0')
 $('region').textContent=active?active.a.toFixed(1)+'–'+active.b.toFixed(1)+'s':'全片'
 showTool(tool)
 }else{
 $('refhome').prepend($('refVid').closest('section'))
 tool=0
 }
}
tabs.forEach((b,j)=>b.onclick=()=>showTool(j))
$('out').onclick=()=>showTool(tool===5?0:5)
$('region').onclick=()=>showTool(3)
function thumb(c){
 let img=document.createElement('img');img.alt='';img.src=c.toDataURL('image/jpeg',.7);$('strip').append(img)
}



let cvReady = false;
let video, overlay, ctx;
let running = false;
let countdownEl;
let beepAudio, steelAudio;
let soundOn = true;
let targetProfile = 'auto';
let gameShots = 10;
let shotsFired = 0, totalScore = 0;
let H = null;
let warpSize = {w:900, h:1200};
let detector = null;
let arucoDict = null;

const PROFILES = {
  '100': { name:'Bullseye', type:'bullseye', center:[450,600], rings:[120,220,320,420], points:[10,9,8,7,6] },
  '101': { name:'Grid', type:'grid', cols:5, rows:7, centerBonus:true },
  '102': { name:'IPSC', type:'ipsc' },
  '103': { name:'Silhouette', type:'sil' }
};

function onOpenCvReady(){
  cv['onRuntimeInitialized'] = () => {
    try {
      arucoDict = new cv.aruco_Dictionary(cv.aruco_DICT_4X4_50);
      detector = new cv.aruco_Detector(arucoDict, new cv.aruco_DetectorParameters());
      cvReady = true;
      setTimeout(()=>document.getElementById('splash').style.display='none', 200);
    } catch(e){
      console.warn('OpenCV aruco not available, auto-detect disabled.', e);
      cvReady = true;
      setTimeout(()=>document.getElementById('splash').style.display='none', 200);
    }
  };
}
function onOpenCvFail(){
  document.getElementById('splash').querySelector('.tip').textContent = 'Failed to load OpenCV. Reload?';
}

function $(q){ return document.querySelector(q); }

async function init(){
  video = $('#video'); overlay = $('#overlay'); ctx = overlay.getContext('2d');
  countdownEl = $('#countdown');
  beepAudio = $('#beepAudio'); steelAudio = $('#steelAudio');
  $('#settingsBtn').onclick = ()=> $('#drawer').classList.add('open');
  $('#closeDrawer').onclick = ()=> $('#drawer').classList.remove('open');
  $('#soundToggle').onchange = (e)=> soundOn = e.target.checked;
  $('#themeToggle').onchange = (e)=> document.body.classList.toggle('dark', e.target.checked);
  $('#resetScores').onclick = ()=>{ localStorage.removeItem('laser_scores'); alert('Scores reset.'); };
  const ts = $('#targetSelect'); ts.onchange = (e)=> targetProfile = e.target.value;
  const gs = $('#gameSelect'); gs.onchange = (e)=> gameShots = parseInt(e.target.value,10);
  targetProfile = ts.value; gameShots = parseInt(gs.value,10);
  $('#startBtn').onclick = startFlow;
  const saved = JSON.parse(localStorage.getItem('laser_prefs')||'{}');
  if (saved.dark) { $('#themeToggle').checked = true; document.body.classList.add('dark'); }
  if ('sound' in saved){ $('#soundToggle').checked = !!saved.sound; soundOn = !!saved.sound; }
}

function savePrefs(){
  localStorage.setItem('laser_prefs', JSON.stringify({dark: document.body.classList.contains('dark'), sound: soundOn}));
}

async function startFlow(){
  if (!cvReady){ alert('Vision engine loading…'); return; }
  if (running) return;
  try{
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}, audio:false});
    video.srcObject = stream; await video.play();
    overlay.width = video.videoWidth; overlay.height = video.videoHeight;
  }catch(e){ alert('Camera permission failed.'); return; }
  await countdown(10);
  shotsFired=0; totalScore=0; updateStats();
  running = true; loop();
}

function playBeep(){ if (soundOn) { beepAudio.currentTime=0; beepAudio.play().catch(()=>{}); } }
function playSteel(){ if (soundOn) { steelAudio.currentTime=0; steelAudio.play().catch(()=>{}); } }
function sTo(ms){ return new Promise(r=>setTimeout(r,ms)); }
async function countdown(n){
  countdownEl.classList.remove('hidden');
  for (let i=n;i>0;i--){ countdownEl.textContent=String(i); playBeep(); await sTo(1000); }
  countdownEl.textContent='GO!'; playBeep(); await sTo(600); countdownEl.classList.add('hidden');
}

function updateStats(last=null){
  $('#lastScore').textContent = last!==null? last : '—';
  $('#shotsFired').textContent = shotsFired;
  $('#totalScore').textContent = totalScore;
  $('#avgScore').textContent = shotsFired? (totalScore/shotsFired).toFixed(1) : 0;
}

function detectRedFlash(frame){
  // RGBA data scan step=2 for speed
  let hit=null; let maxR=0;
  const w=frame.cols, h=frame.rows, data=frame.data;
  for (let y=0;y<h;y+=2){
    for (let x=0;x<w;x+=2){
      const i=(y*w+x)*4;
      const r=data[i], g=data[i+1], b=data[i+2];
      if (r>200 && r>g+60 && r>b+60){
        if (r>maxR){ maxR=r; hit={x,y}; }
      }
    }
  }
  return hit;
}

function drawHit(pt, score){
  ctx.save();
  ctx.strokeStyle='#00ff73'; ctx.lineWidth=3; ctx.fillStyle='#00ff7366';
  ctx.beginPath(); ctx.arc(pt.x, pt.y, 18, 0, Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#fff'; ctx.font='bold 20px system-ui'; ctx.textAlign='center';
  ctx.fillText('+'+score, pt.x, pt.y-26); ctx.restore();
}

function arucoDetectAndHomography(src){
  if (!detector) return {profile:null, H:null};
  const gray = new cv.Mat();
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY, 0);
  const corners = new cv.MatVector(); const ids = new cv.Mat();
  detector.detectMarkers(gray, corners, ids);
  gray.delete();
  let profile=null;
  if (!ids.empty()){
    const idArr = ids.data32S;
    for (let i=0;i<ids.rows;i++){
      const id=idArr[i];
      if (id>=100 && id<=103) profile=String(id);
    }
  }
  if (ids.rows >= 4){
    let pts=[];
    for (let i=0;i<corners.size();i++){
      const m=corners.get(i);
      for (let k=0;k<4;k++){ pts.push({x:m.data32F[k*2], y:m.data32F[k*2+1]}); }
      m.delete();
    }
    const sum=p=>p.x+p.y, dif=p=>p.x-p.y;
    const tl=pts.reduce((a,b)=>sum(a)<sum(b)?a:b);
    const br=pts.reduce((a,b)=>sum(a)>sum(b)?a:b);
    const tr=pts.reduce((a,b)=>dif(a)<dif(b)?a:b);
    const bl=pts.reduce((a,b)=>dif(a)>dif(b)?a:b);
    const srcTri=cv.matFromArray(4,1,cv.CV_32FC2,[tl.x,tl.y, tr.x,tr.y, br.x,br.y, bl.x,bl.y]);
    const dstTri=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,  warpSize.w,0,  warpSize.w,warpSize.h,  0,warpSize.h]);
    const H=cv.getPerspectiveTransform(srcTri,dstTri);
    srcTri.delete(); dstTri.delete();
    ids.delete(); corners.delete();
    return {profile, H};
  } else {
    ids.delete(); corners.delete();
    return {profile, H:null};
  }
}

function scorePoint(profileId, ptW){
  const P = PROFILES[profileId];
  if (!P) return 0;
  if (P.type==='bullseye'){
    const dx = ptW.x - P.center[0], dy=ptW.y - P.center[1];
    const d = Math.hypot(dx,dy);
    const rings=P.rings, pts=P.points;
    for (let i=0;i<rings.length;i++){ if (d<=rings[i]) return pts[i]; }
    return pts[pts.length-1];
  } else if (P.type==='grid'){
    const cols=P.cols, rows=P.rows;
    const cw=warpSize.w/cols, rh=warpSize.h/rows;
    const c=Math.floor(ptW.x/cw), r=Math.floor(ptW.y/rh);
    const score=(c===Math.floor(cols/2) && r===Math.floor(rows/2))?10:5;
    return score;
  } else if (P.type==='ipsc'){
    const y=ptW.y/warpSize.h;
    if (y>0.35 && y<0.65) return 10;
    if (y>0.25 && y<0.75) return 8;
    if (y>0.15 && y<0.85) return 5;
    return 2;
  } else if (P.type==='sil'){
    const y=ptW.y/warpSize.h, x=ptW.x/warpSize.w;
    if (y<0.18 && x>0.35 && x<0.65) return 10;
    if (y<0.7 && x>0.25 && x<0.75) return 7;
    return 5;
  }
  return 0;
}

let lastHitTs = 0;

async function loop(){
  if (!running) return;
  ctx.drawImage(video, 0, 0, overlay.width, overlay.height);
  let src = cv.imread(overlay); // RGBA
  let currentProfile = targetProfile;
  if (targetProfile==='auto' && detector){
    const res = arucoDetectAndHomography(src);
    if (res.profile) currentProfile = res.profile;
    if (res.H){ if (H) H.delete(); H=res.H; }
  }
  const hit = detectRedFlash(src);
  if (hit){
    let ptW=null;
    if (H){
      const sp=cv.matFromArray(1,1,cv.CV_32FC2,[hit.x,hit.y]);
      const dp=cv.perspectiveTransform(sp, H);
      const a=dp.data32F; ptW={x:a[0], y:a[1]};
      sp.delete(); dp.delete();
    }
    const now=performance.now();
    if (now - lastHitTs > 200){
      lastHitTs = now;
      let score=1;
      if (currentProfile!=='auto' && ptW) score = scorePoint(currentProfile, ptW);
      shotsFired++; totalScore += score;
      updateStats(score);
      drawHit(hit, score);
      playSteel();
      if (shotsFired >= gameShots){
        running=false;
        setTimeout(()=>alert(`Done! Total=${totalScore}  Avg=${(totalScore/gameShots).toFixed(1)}`), 60);
      }
    }
  }
  src.delete();
  if (running) requestAnimationFrame(loop);
}

window.addEventListener('beforeunload', ()=>{
  localStorage.setItem('laser_prefs', JSON.stringify({dark: document.body.classList.contains('dark'), sound: soundOn}));
});
window.addEventListener('DOMContentLoaded', init);

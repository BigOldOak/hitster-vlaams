const $ = id => document.getElementById(id);
const sections = ["setup","home","player","scanner"];
const scopes = "user-modify-playback-state";
let accessToken = null, refreshToken = null, expiresAt = 0, stream = null, scanning = false, animationId = null, lastScan = 0;
const clientKey = "a83e4936f05a413099b8da535265dfdb";
const redirectUri = location.origin + location.pathname;
const enc = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const show = id => { sections.forEach(s => $(s).classList.toggle("hidden",s!==id)); };
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),3200)}
function setStatus(msg,on=false){$("status").textContent=msg;$("statusDot").classList.toggle("on",on)}
function clientId(){return localStorage.getItem(clientKey)||""}
function saveClient(){const v=$("clientId").value.trim();if(!v){toast("Vul eerst je Spotify Client ID in.");return}localStorage.setItem(clientKey,v);show("home");}
$("saveClient").onclick=saveClient;
$("settings").onclick=()=>{ $("clientId").value=clientId();show("setup") };
function randomString(n=64){const chars="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";const a=new Uint8Array(n);crypto.getRandomValues(a);return [...a].map(x=>chars[x%chars.length]).join("")}
async function pkceChallenge(verifier){return enc(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)))}
async function connect(){
  if(!clientId()){show("setup");return}
  const verifier=randomString();sessionStorage.setItem("pkce_verifier",verifier);
  const challenge=await pkceChallenge(verifier);
  const state=randomString(24);sessionStorage.setItem("oauth_state",state);
  const u=new URL("https://accounts.spotify.com/authorize");
  Object.entries({client_id:clientId(),response_type:"code",redirect_uri:redirectUri,code_challenge_method:"S256",code_challenge:challenge,state,scope:scopes}).forEach(([k,v])=>u.searchParams.set(k,v));
  location.href=u.toString();
}
$("connect").onclick=connect;
async function tokenRequest(params){
  const r=await fetch("https://accounts.spotify.com/api/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(params)});
  const d=await r.json();if(!r.ok)throw new Error(d.error_description||d.error||"Spotify-aanmelding mislukt");
  accessToken=d.access_token;refreshToken=d.refresh_token||refreshToken;expiresAt=Date.now()+d.expires_in*1000-60000;
  localStorage.setItem("vh_refresh",refreshToken);
}
async function handleCallback(){
  const q=new URLSearchParams(location.search), code=q.get("code"), state=q.get("state");
  if(q.get("error")){history.replaceState({}, "", redirectUri);throw new Error("Spotify-aanmelding geannuleerd.");}
  if(!code)return;
  if(state!==sessionStorage.getItem("oauth_state"))throw new Error("Ongeldige OAuth state.");
  const verifier=sessionStorage.getItem("pkce_verifier");
  await tokenRequest({client_id:clientId(),grant_type:"authorization_code",code,redirect_uri:redirectUri,code_verifier:verifier});
  history.replaceState({}, "", redirectUri);
  sessionStorage.removeItem("pkce_verifier");sessionStorage.removeItem("oauth_state");
}
async function refresh(){
  if(!refreshToken)refreshToken=localStorage.getItem("vh_refresh");
  if(!refreshToken)throw new Error("Verbind eerst met Spotify.");
  if(Date.now()<expiresAt&&accessToken)return;
  const r=await fetch("https://accounts.spotify.com/api/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId(),grant_type:"refresh_token",refresh_token:refreshToken})});
  const d=await r.json();if(!r.ok)throw new Error("Spotify-sessie verlopen. Verbind opnieuw.");
  accessToken=d.access_token;expiresAt=Date.now()+d.expires_in*1000-60000;
  if(d.refresh_token){refreshToken=d.refresh_token;localStorage.setItem("vh_refresh",refreshToken)}
}
async function api(path,opts={}){
  await refresh();
  const r=await fetch("https://api.spotify.com/v1"+path,{...opts,headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json",...(opts.headers||{})}});
  if(r.status===204)return null;
  if(!r.ok){let msg="Spotify-fout ("+r.status+")";try{const d=await r.json();msg=d.error?.message||msg}catch{};throw new Error(msg)}
  return r.json();
}
async function playTrack(uri){
  await api("/me/player/play",{method:"PUT",body:JSON.stringify({uris:[uri],position_ms:0})});
  show("player");$("playerStatus").textContent="Muziek gestart";$("toggle").textContent="Ⅱ";
}
async function pausePlayback(){await api("/me/player/pause",{method:"PUT"});$("toggle").textContent="▶";$("playerStatus").textContent="Gepauzeerd"}
async function resumePlayback(){await api("/me/player/play",{method:"PUT"});$("toggle").textContent="Ⅱ";$("playerStatus").textContent="Muziek speelt"}
$("toggle").onclick=async()=>{try{if($("toggle").textContent==="▶")await resumePlayback();else await pausePlayback()}catch(e){toast(e.message)}};
$("newCard").onclick=async()=>{try{await api("/me/player/pause",{method:"PUT"})}catch(e){/* pause is best-effort; always return to scanner */}await stopScanner();await startScanner()};
$("scan").onclick=startScanner;$("closeScanner").onclick=async()=>{await stopScanner();show("home")};
function extractCardId(raw){
  try{const u=new URL(raw);const id=u.searchParams.get("card");if(id)return id.toUpperCase()}catch{}
  const m=String(raw).match(/\bBE-\d{3}\b/i);return m?m[0].toUpperCase():null;
}
async function resolveCard(id){
  // Public card catalogue generated from the supplied song spreadsheet.
  const r=await fetch("./cards.json",{cache:"no-store"});if(!r.ok)throw new Error("Kaartendatabase niet gevonden.");
  const cards=await r.json();const item=cards[id];if(!item)throw new Error("Onbekende kaart: "+id);
  return item;
}
async function onDecoded(raw){
  const now=Date.now();if(now-lastScan<1800)return;lastScan=now;
  const id=extractCardId(raw);if(!id){$("scanMessage").textContent="Dit is geen Vlaamse Hitster-kaart.";return}
  try{
    const item=await resolveCard(id);
    await stopScanner();
    await playTrack(item.spotify_uri);
  }catch(e){$("scanMessage").textContent=e.message;toast(e.message)}
}
async function startScanner(){
  if(!accessToken){show("home");toast("Verbind eerst met Spotify.");return}
  show("scanner");
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    const video=$("video");video.srcObject=stream;await video.play();scanning=true;
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
    const tick=()=>{
      if(!scanning)return;
      if(video.readyState===video.HAVE_ENOUGH_DATA){
        canvas.width=video.videoWidth;canvas.height=video.videoHeight;
        ctx.drawImage(video,0,0,canvas.width,canvas.height);
        const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
        const code=window.jsQR(frame.data,frame.width,frame.height,{inversionAttempts:"attemptBoth"});
        if(code?.data){onDecoded(code.data);return}
      }
      animationId=requestAnimationFrame(tick);
    };tick();
  }catch(e){$("scanMessage").textContent="Cameratoegang niet beschikbaar. Controleer de browserrechten of kies een foto."}
}
async function stopScanner(){
  scanning=false;if(animationId)cancelAnimationFrame(animationId);animationId=null;
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}
  $("video").srcObject=null;
}
$("imagePicker").onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  const bmp=await createImageBitmap(file),canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
  canvas.width=bmp.width;canvas.height=bmp.height;ctx.drawImage(bmp,0,0);
  const code=window.jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,{inversionAttempts:"attemptBoth"});
  if(code?.data)onDecoded(code.data);else toast("Geen QR-code gevonden.");
  e.target.value="";
};
(async()=>{
  $("clientId").value=clientId();
  try{
    await handleCallback();
    refreshToken=localStorage.getItem("vh_refresh");
    if(refreshToken){await refresh();setStatus("Spotify verbonden",true);$("scan").disabled=false;show("home")}
    else{setStatus("Niet verbonden");show(clientId()?"home":"setup")}
  }catch(e){show("home");setStatus("Niet verbonden");toast(e.message)}
})();

if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(()=>{}));

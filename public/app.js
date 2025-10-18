import { extractYouTubeId } from './youtube.js';

const app = document.getElementById('app');
const nav = document.getElementById('nav');
const api = (path, opts={}) => fetch(path, { credentials:'include', headers:{'Content-Type':'application/json'}, ...opts }).then(r=>r.json());

function go(path){ history.pushState({},'',path); render(); }
window.addEventListener('popstate', render);

async function getMe(){
  const res = await fetch('/api/me', { credentials:'include' });
  if (res.status !== 200) return null;
  const data = await res.json();
  return data.user;
}

function setNav(user){
  nav.innerHTML='';
  const row=document.createElement('div'); row.className='row gap';
  const aRooms=document.createElement('a'); aRooms.href='/rooms'; aRooms.textContent='Odalar';
  const aLogin=document.createElement('a'); aLogin.href='/login'; aLogin.textContent=user?'Hesap':'Giriş';
  [aRooms,aLogin].forEach(a=>a.onclick=(e)=>{e.preventDefault(); go(a.getAttribute('href'));});
  row.append(aRooms,aLogin); nav.append(row);
}

function ViewLogin(){
  const el=document.createElement('div'); el.className='card';
  el.innerHTML=`
    <h1>Giriş / Kayıt</h1>
    <div class="grid">
      <div class="card">
        <h2>Kayıt ol</h2>
        <input id="r_name" placeholder="Görünen ad" />
        <input id="r_email" placeholder="E-posta" />
        <input id="r_pass" placeholder="Şifre" type="password" />
        <button id="r_btn" class="btn">Kayıt</button>
        <p id="r_msg" class="muted"></p>
      </div>
      <div class="card">
        <h2>Giriş yap</h2>
        <input id="l_email" placeholder="E-posta" />
        <input id="l_pass" placeholder="Şifre" type="password" />
        <button id="l_btn" class="btn">Giriş</button>
        <button id="out_btn" class="btn secondary">Çıkış</button>
        <p id="l_msg" class="muted"></p>
      </div>
    </div>
  `;
  el.querySelector('#r_btn').onclick = async ()=>{
    const body = {
      displayName: el.querySelector('#r_name').value.trim(),
      email: el.querySelector('#r_email').value.trim(),
      password: el.querySelector('#r_pass').value.trim(),
    };
    const data = await api('/api/auth/register', { method:'POST', body: JSON.stringify(body) });
    el.querySelector('#r_msg').textContent = data.error ? ('Hata: '+data.error) : 'Kayıt tamam. Oda sayfasına yönlendiriyorum…';
    if (!data.error) setTimeout(()=> go('/rooms'), 500);
  };
  el.querySelector('#l_btn').onclick = async ()=>{
    const body = { email: el.querySelector('#l_email').value.trim(), password: el.querySelector('#l_pass').value.trim() };
    const data = await api('/api/auth/login', { method:'POST', body: JSON.stringify(body) });
    el.querySelector('#l_msg').textContent = data.error ? ('Hata: '+data.error) : 'Giriş başarılı.';
    if (!data.error) setTimeout(()=> go('/rooms'), 300);
  };
  el.querySelector('#out_btn').onclick = async ()=>{
    await api('/api/auth/logout', { method:'POST' }); go('/login');
  };
  return el;
}

function RoomCard(r){
  const el=document.createElement('div'); el.className='room';
  el.innerHTML=`<div class="row space"><b>${r.title}</b> <span class="badge">${r.is_playing?'▶️ Çalıyor':'⏸ Durduruldu'}</span></div>
  <div class="muted">${r.current_video_url?r.current_video_url:'Şarkı eklenmemiş'}</div>`;
  el.onclick=()=> go('/room/'+r.id);
  return el;
}

function ViewRooms(user){
  const wrap=document.createElement('div'); wrap.className='grid';
  const head=document.createElement('div'); head.className='card';
  head.innerHTML=`<h1>Odalar</h1><div class="row gap"><input id="title" placeholder="Oda başlığı" class="flex-1"/><button id="create" class="btn">Oluştur</button></div>`;
  const listWrap=document.createElement('div'); listWrap.className='card'; const list=document.createElement('div'); list.className='grid'; listWrap.append(list);

  async function load(){
    const data = await api('/api/rooms'); list.innerHTML='';
    (data.rooms||[]).forEach(r=> list.append(RoomCard(r)));
  }
  head.querySelector('#create').onclick = async ()=> {
    const title = head.querySelector('#title').value.trim(); if(!title) return;
    const res = await fetch('/api/rooms', { method:'POST', credentials:'include', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ title }) });
    if (res.status===401){ alert('Oda oluşturmak için giriş yap.'); go('/login'); return; }
    const data = await res.json();
    if (data.room) go('/room/'+data.room.id); else load();
  };

  wrap.append(head, listWrap); load();
  return wrap;
}

function ViewRoom(id){
  const wrap=document.createElement('div'); wrap.className='grid';
  const head=document.createElement('div'); head.className='card';
  head.innerHTML=`<a href="/rooms" class="muted">← Odalara dön</a><h1 id="title">Oda</h1>
  <div class="row gap"><input id="yt" placeholder="YouTube linki" class="flex-1"/><button id="set" class="btn">Ekle / Değiştir</button></div>`;
  head.querySelector('a').onclick=(e)=>{e.preventDefault(); go('/rooms');};
  const play=document.createElement('div'); play.className='card';
  play.innerHTML=`<div id="player"></div>
  <div class="row gap controls" style="margin-top:10px">
    <button id="pause" class="btn">⏸ Pause</button><button id="play" class="btn">▶️ Play</button>
    <button id="b10" class="btn">⏪ -10s</button><button id="f10" class="btn">⏩ +10s</button>
    <span class="badge top-right" id="status">⏸</span></div>`;
  wrap.append(head, play);

  let player=null; function ytEnsure(cb){ if(window.YT && window.YT.Player) return cb(); window.onYouTubeIframeAPIReady=cb; }
  let row=null;

  async function fetchRoom(){
    const data = await api('/api/rooms/'+id);
    row = data.room;
    if (!row) { alert('Oda bulunamadı'); go('/rooms'); return; }
    head.querySelector('#title').textContent=row.title;
    if(row.current_video_url){ const vid=extractYouTubeId(row.current_video_url); if(player) player.loadVideoById(vid); }
    updateUi(row);
  }
  function updateUi(r){ const st=document.getElementById('status'); if(st) st.textContent=r?.is_playing?'▶️':'⏸'; }
  function setupPlayer(){ ytEnsure(()=>{ player=new window.YT.Player('player',{width:'100%',height:'315',videoId:row?.current_video_url?extractYouTubeId(row.current_video_url):undefined,playerVars:{rel:0,modestbranding:1}}); }); }
  async function updateRoomState(patch){
    const res = await fetch('/api/rooms/'+id, { method:'PUT', credentials:'include', headers:{'Content-Type':'application/json'}, body: JSON.stringify(patch) });
    if (res.status===401){ alert('Bu işlemi yapmak için giriş yap.'); go('/login'); }
  }

  head.querySelector('#set').onclick = async ()=>{
    const url=document.getElementById('yt').value.trim(); if(!url) return;
    await updateRoomState({ current_video_url:url, current_time:0, is_playing:false });
    document.getElementById('yt').value='';
  };
  play.querySelector('#play').onclick = async ()=>{
    const t=player?.getCurrentTime?.() ?? row?.current_time ?? 0; await updateRoomState({ is_playing:true, current_time:t });
  };
  play.querySelector('#pause').onclick = async ()=>{
    const t=player?.getCurrentTime?.() ?? row?.current_time ?? 0; await updateRoomState({ is_playing:false, current_time:t });
  };
  play.querySelector('#b10').onclick = async ()=>{
    const t=(player?.getCurrentTime?.() ?? row?.current_time ?? 0) - 10; await updateRoomState({ current_time:Math.max(0,t) });
  };
  play.querySelector('#f10').onclick = async ()=>{
    const t=(player?.getCurrentTime?.() ?? row?.current_time ?? 0) + 10; await updateRoomState({ current_time:Math.max(0,t) });
  };

  setupPlayer(); await fetchRoom();

  // realtime with socket.io
  const sock = io();
  sock.emit('join_room', id);
  sock.on('room_state', (r)=>{
    row = r; updateUi(r);
    if (player){
      if (r.current_video_url) player.loadVideoById(extractYouTubeId(r.current_video_url));
      player.seekTo(r.current_time||0, true);
      if (r.is_playing) player.playVideo(); else player.pauseVideo();
    }
  });
  wrap.cleanup = ()=> sock.emit('leave_room', id);
  return wrap;
}

async function render(){
  const user = await getMe();
  setNav(user);
  const p = new URL(location.href).pathname;
  if (p==='/' || p==='/login'){ app.innerHTML=''; app.appendChild(ViewLogin()); return; }
  if (p.startsWith('/room/')){ const id=p.split('/').pop(); app.innerHTML=''; app.appendChild(ViewRoom(id)); return; }
  if (p==='/rooms'){ app.innerHTML=''; app.appendChild(ViewRooms(user)); return; }
  go('/rooms');
}
render();

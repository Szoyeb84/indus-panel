// INDUS Panel — login and security. Role is read from the database;
// only admin and team accounts may enter. The database rules (RLS)
// enforce the same limits on the server side.
const CFG = window.INDUS_CONFIG;
let session = JSON.parse(localStorage.getItem('indus_panel_session') || sessionStorage.getItem('indus_panel_session') || 'null');
let profile = null;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function refreshSession(){
  if(!session?.refresh_token) return false;
  try{
    const r = await fetch(CFG.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
      method:'POST',
      headers:{ apikey: CFG.supabasePublishableKey, 'Content-Type':'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    const data = await r.json().catch(()=>null);
    if(!r.ok || !data?.access_token) return false;
    session = data; localStorage.setItem('indus_panel_session', JSON.stringify(data));
    return true;
  }catch(e){ return false; }
}

async function api(path, opts={}, retried=false){
  const headers = { apikey: CFG.supabasePublishableKey, 'Content-Type':'application/json', ...(opts.headers||{}) };
  if(session?.access_token && !headers.Authorization) headers.Authorization = 'Bearer ' + session.access_token;
  const r = await fetch(CFG.supabaseUrl + path, { ...opts, headers });
  const data = await r.json().catch(()=>null);
  if(r.status === 401 && !retried && session?.refresh_token){
    if(await refreshSession()) return api(path, opts, true);
    signOut();
    throw new Error('Session ended. Sign in again.');
  }
  if(!r.ok) throw new Error(data?.msg || data?.message || ('Request failed ('+r.status+')'));
  return data;
}

function showLogin(message){
  document.getElementById('panelView').style.display = 'none';
  document.getElementById('loginView').style.display = 'grid';
  if(message) document.getElementById('loginMsg').textContent = message;
}

function signOut(){
  session = null; profile = null;
  localStorage.removeItem('indus_panel_session'); sessionStorage.removeItem('indus_panel_session');
  showLogin();
}

async function enterPanel(){
  // Role comes from the database, never from the page.
  const rows = await api('/rest/v1/profiles?select=role,display_name&id=eq.' + session.user.id);
  profile = rows[0] || null;
  if(!profile || !['admin','team'].includes(profile.role)){
    const email = session.user?.email || '';
    signOut();
    showLogin('This account does not have access here.' + (email ? ' ('+email+')' : ''));
    return false;
  }
  // INDUS Auth second lock: daily code from Telegram bot.
  try{
    const linked = await api('/rest/v1/rpc/has_telegram_link', { method:'POST', body:'{}' });
    if(linked){
      const ok = await askAuthCode();
      if(!ok) return false;
    } else {
      if(confirm('Set up INDUS Auth?')){
        window.open('https://t.me/INDUSAuthbot?start=' + session.user.id, '_blank');
      }
    }
  }catch(e){ /* auth check optional until linked */ }
  document.getElementById('loginView').style.display = 'none';
  document.getElementById('panelView').style.display = 'block';
  document.getElementById('whoName').textContent = profile.display_name || session.user.email.split('@')[0];
  document.getElementById('whoRole').textContent = profile.role === 'admin' ? 'Admin' : 'Team';
  document.querySelectorAll('[data-admin]').forEach(el=>{
    el.style.display = profile.role === 'admin' ? '' : 'none';
  });
  startPanel();
  return true;
}


function askAuthCode(){
  return new Promise(resolve=>{
    document.getElementById('loginView').style.display='none';
    const view=document.getElementById('authView'); view.style.display='grid';
    const boxes=[...view.querySelectorAll('.otpbox')];
    const msg=document.getElementById('authMsg');
    boxes.forEach(b=>b.value=''); msg.textContent=''; msg.classList.remove('error');
    setTimeout(()=>boxes[0].focus(),100);
    const code=()=>boxes.map(b=>b.value).join('');
    const submit=async()=>{
      if(code().length<6){ msg.textContent='Enter the 6-digit code.'; return; }
      msg.textContent='Checking…';
      try{
        const ok=await api('/rest/v1/rpc/verify_daily_code',{method:'POST',body:JSON.stringify({p_code:code()})});
        if(ok){ msg.textContent='✓ Verified'; msg.style.color='#1a9e54';
          setTimeout(()=>{ view.style.display='none'; resolve(true); },500); }
        else { msg.textContent='Wrong code. Try again.'; msg.classList.add('error');
          boxes.forEach(b=>{b.value=''; b.style.borderColor='#e05252';});
          const card=view.querySelector('.login-card'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
          boxes[0].focus(); }
      }catch(e){ msg.textContent='Something went wrong. Try again.'; }
    };
    boxes.forEach((b,i)=>{
      b.oninput=()=>{ b.value=b.value.replace(/\D/g,'').slice(-1); b.style.borderColor='#2b7de0';
        if(b.value && i<5) boxes[i+1].focus();
        if(code().length===6) submit(); };
      b.onkeydown=e=>{ if(e.key==='Backspace' && !b.value && i>0) boxes[i-1].focus();
        if(e.key==='Enter') submit(); };
      b.onpaste=e=>{ e.preventDefault();
        const t=(e.clipboardData.getData('text')||'').replace(/\D/g,'').slice(0,6);
        t.split('').forEach((ch,j)=>{ if(boxes[j]) boxes[j].value=ch; });
        if(t.length===6) submit(); };
    });
    document.getElementById('authBtn').onclick=submit;
    document.getElementById('resendBtn').onclick=async()=>{
      msg.textContent='Sending…';
      try{
        const r=await fetch(CFG.supabaseUrl+'/functions/v1/indus-auth?action=resend',
          {headers:{apikey:CFG.supabasePublishableKey,Authorization:'Bearer '+session.access_token}});
        const d=await r.json().catch(()=>null);
        msg.textContent=d?.ok ? 'New code sent.' : 'Could not send. Try again.';
      }catch(e){ msg.textContent='Could not send. Try again.'; }
    };
  });
}
let failedAttempts = 0, lockedUntil = 0;
async function signIn(){
  const lockMsg = document.getElementById('loginMsg');
  if(Date.now() < lockedUntil){
    lockMsg.textContent = 'Too many wrong attempts. Wait ' + Math.ceil((lockedUntil-Date.now())/1000) + ' seconds.';
    lockMsg.classList.add('error'); return;
  }
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const msg = document.getElementById('loginMsg');
  if(!email || !password){ msg.textContent = 'Enter your email and password.'; return; }
  msg.textContent = 'Please wait…';
  try{
    const data = await api('/auth/v1/token?grant_type=password', {
      method:'POST', body: JSON.stringify({ email, password })
    });
    session = data;
    const store = document.getElementById('rememberMe').checked ? localStorage : sessionStorage;
    store.setItem('indus_panel_session', JSON.stringify(data));
    await enterPanel();
  }catch(e){
    failedAttempts++;
    if(failedAttempts >= 5){ lockedUntil = Date.now() + 60000; failedAttempts = 0;
      msg.textContent = 'Too many wrong attempts. Locked for 1 minute.';
    } else {
      msg.textContent = 'Email or password is wrong. ' + (5-failedAttempts) + ' attempts left.';
    }
    msg.classList.add('error');
    const card = document.querySelector('.login-card');
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
  }
}

document.getElementById('signInBtn').onclick = signIn;
document.getElementById('eyeBtn').onclick = ()=>{
  const p = document.getElementById('password');
  p.type = p.type === 'password' ? 'text' : 'password';
};
['email','password'].forEach(id=>{
  document.getElementById(id).addEventListener('focus', e=>{
    setTimeout(()=>e.target.scrollIntoView({block:'center', behavior:'smooth'}), 300);
  });
});
document.getElementById('password').addEventListener('keydown', e=>{ if(e.key==='Enter') signIn(); });
document.getElementById('googleBtn').onclick = ()=>{
  const redirect = encodeURIComponent(location.origin + location.pathname);
  location.href = CFG.supabaseUrl + '/auth/v1/authorize?provider=google&redirect_to=' + redirect;
};

// Google sign-in return: session arrives in the URL hash.
(function handleOAuthReturn(){
  if(location.hash.includes('access_token')){
    const p = new URLSearchParams(location.hash.slice(1));
    const access = p.get('access_token');
    if(access){
      session = { access_token: access, refresh_token: p.get('refresh_token') };
      localStorage.setItem('indus_panel_session', JSON.stringify(session));
      history.replaceState(null, '', location.pathname);
    }
  }
})();

(async function init(){
  if(session?.access_token && !session.user){
    try{
      session.user = await api('/auth/v1/user');
      localStorage.setItem('indus_panel_session', JSON.stringify(session));
    }catch(e){ signOut(); return; }
  }
  if(session?.user){
    try{ await enterPanel(); return; }catch(e){ signOut(); return; }
  }
  showLogin();
})();

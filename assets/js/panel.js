// INDUS Panel — dashboard, apps, submissions, requests, users.
// Admin sees everything. Team can check submissions but cannot give
// final approval; the database enforces the same rule.
const view = document.getElementById('view');
let currentView = 'dashboard';
let apps = [], categories = [], projects = [];

const isAdmin = () => profile?.role === 'admin';
const catName = id => (categories.find(c=>c.id===id)||{}).name || '—';
const statusBadge = s => {
  const cls = {approved:'green', coming_soon:'blue', planned:'', in_review:'blue', checked_by_team:'blue', rejected:'red'}[s] || '';
  const label = {approved:'Available', permission_pending:'Permission pending', coming_soon:'Coming Soon', planned:'Planned', in_review:'In review', checked_by_team:'Checked by team', rejected:'Rejected', draft:'Draft', open:'Open', building:'Building', done:'Done'}[s] || s;
  return `<span class="badge ${cls}">${esc(label)}</span>`;
};

function startPanel(){
  document.querySelectorAll('aside button').forEach(b=>{
    b.onclick = ()=>{
      currentView = b.dataset.view;
      document.querySelectorAll('aside button').forEach(x=>x.classList.toggle('active', x===b));
      document.getElementById('sidebar').classList.remove('open');
      render();
    };
  });
  document.getElementById('menuBtn').onclick = ()=>document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('projectSelect').onchange = e=>{
    const p = projects.find(x=>x.slug===e.target.value);
    document.getElementById('projectLabel').textContent = p ? p.name : e.target.value;
    if(e.target.value !== 'indus-apps-store'){
      view.innerHTML = `<h2>${esc(p ? p.name : 'Project')}</h2><p class="sub">This project will be managed from here when its build starts.</p>`;
      return;
    }
    render();
  };
  loadBase().then(render);
}

async function loadBase(){
  [categories, projects, apps] = await Promise.all([
    api('/rest/v1/categories?select=*&order=sort_order'),
    api('/rest/v1/projects?select=*&order=name'),
    api('/rest/v1/apps?select=*&order=is_featured.desc,name')
  ]);
}

function render(){
  ({dashboard:renderDashboard, apps:renderApps, addapp:renderAddApp,
    submissions:renderSubmissions, requests:renderRequests, users:renderUsers, site:renderSite, spotlight:renderSpotlight}[currentView] || renderDashboard)();
}

async function renderDashboard(){
  view.innerHTML = '<h2>Dashboard</h2><p class="sub">Loading…</p>';
  try{
    const [subs, reqs, users] = await Promise.all([
      api('/rest/v1/app_submissions?select=id,status,app_name,submitted_at&order=submitted_at.desc'),
      api('/rest/v1/app_requests?select=id,title,created_at&order=created_at.desc'),
      isAdmin() ? api('/rest/v1/profiles?select=id,role,display_name,created_at&order=created_at.desc') : Promise.resolve([])
    ]);
    const inReview = subs.filter(s=>s.status==='in_review').length;
    // Last 14 days, new users per day
    const days=[...Array(14)].map((_,i)=>{ const d=new Date(); d.setDate(d.getDate()-(13-i)); return d; });
    const counts=days.map(d=>users.filter(u=>new Date(u.created_at).toDateString()===d.toDateString()).length);
    const max=Math.max(1,...counts);
    const bars=days.map((d,i)=>`<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0">
      <div style="font-size:11px;color:var(--muted)">${counts[i]||''}</div>
      <div style="width:100%;max-width:34px;height:${Math.round(counts[i]/max*110)}px;min-height:4px;border-radius:6px 6px 0 0;background:${counts[i]?'var(--blue)':'var(--surface2)'}"></div>
      <div style="font-size:10px;color:var(--muted)">${d.getDate()}/${d.getMonth()+1}</div></div>`).join('');
    // Recent activity
    const activity=[
      ...users.slice(0,8).map(u=>({t:u.created_at, icon:'👤', text:`<strong>${esc(u.display_name||'New user')}</strong> joined (${esc(u.role)})`})),
      ...subs.slice(0,8).map(s=>({t:s.submitted_at, icon:'📦', text:`Submission: <strong>${esc(s.app_name||'Untitled')}</strong> — ${esc(s.status.replace(/_/g,' '))}`})),
      ...reqs.slice(0,8).map(r=>({t:r.created_at, icon:'💡', text:`App request: <strong>${esc(r.title)}</strong>`}))
    ].sort((a,b)=>new Date(b.t)-new Date(a.t)).slice(0,10);
    const ago=t=>{ const m=Math.floor((Date.now()-new Date(t))/60000);
      if(m<60) return m<=1?'just now':m+' min ago';
      if(m<1440) return Math.floor(m/60)+' hr ago';
      return Math.floor(m/1440)+' day ago'; };
    view.innerHTML = `<h2>Dashboard</h2><p class="sub">INDUS APPS Store, right now.</p>
      <div class="cards">
        <div class="card"><div class="num">${apps.length}</div><div class="lbl">Apps listed</div></div>
        <div class="card"><div class="num">${apps.filter(a=>a.is_featured).length}</div><div class="lbl">Spotlight banners</div></div>
        <div class="card"><div class="num">${inReview}</div><div class="lbl">Submissions in review</div></div>
        <div class="card"><div class="num">${reqs.length}</div><div class="lbl">App requests</div></div>
        ${isAdmin() ? `<div class="card"><div class="num">${users.length}</div><div class="lbl">Registered users</div></div>` : ''}
      </div>
      ${isAdmin() ? `<div class="panel"><h3 style="margin-bottom:4px">New users — last 14 days</h3>
        <p class="muted small" style="margin-bottom:14px">Real sign-ups from the database.</p>
        <div style="display:flex;gap:6px;align-items:flex-end">${bars}</div></div>` : ''}
      <div class="panel"><h3 style="margin-bottom:12px">Recent activity</h3>
        ${activity.length ? activity.map(a=>`<p style="padding:9px 0;border-bottom:1px solid var(--line)">${a.icon} ${a.text} <span class="muted small">· ${ago(a.t)}</span></p>`).join('') : '<p class="state">Nothing yet.</p>'}
      </div>
      <div class="panel"><h3 style="margin-bottom:12px">Apps by status</h3>
        ${['approved','permission_pending','coming_soon','planned'].map(s=>`<p style="padding:6px 0">${statusBadge(s)} &nbsp;${apps.filter(a=>a.status===s).length} apps</p>`).join('')}
      </div>`;
  }catch(e){ view.innerHTML = '<h2>Dashboard</h2><p class="state">'+esc(e.message)+'</p>'; }
}

// Read the real app name from inside an APK (AndroidManifest label, resolved via resources.arsc)
function parseStringPool(bytes, off) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = dv.getUint16(off + 2, true);
  const count = dv.getUint32(off + 8, true);
  const flags = dv.getUint32(off + 16, true);
  const stringsStart = dv.getUint32(off + 20, true);
  const utf8 = (flags & 0x100) !== 0;
  const offsets = [];
  for (let i = 0; i < count; i++) offsets.push(dv.getUint32(off + headerSize + i * 4, true));
  const readStr = (idx) => {
    if (idx < 0 || idx >= count) return null;
    let p = off + stringsStart + offsets[idx];
    if (utf8) {
      const len8 = () => { let v = bytes[p++]; if (v & 0x80) v = ((v & 0x7f) << 8) | bytes[p++]; return v; };
      len8(); const blen = len8();
      return new TextDecoder().decode(bytes.subarray(p, p + blen));
    }
    let len = dv.getUint16(p, true); p += 2;
    if (len & 0x8000) { len = ((len & 0x7fff) << 16) | dv.getUint16(p, true); p += 2; }
    let s = "";
    for (let i = 0; i < len; i++) s += String.fromCharCode(dv.getUint16(p + i * 2, true));
    return s;
  };
  return { count, readStr };
}
function manifestLabel(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pool = null, label = null, labelRef = null;
  let off = 8;
  while (off + 8 <= bytes.length) {
    const type = dv.getUint16(off, true);
    const size = dv.getUint32(off + 4, true);
    if (size < 8) break;
    if (type === 0x0001) pool = parseStringPool(bytes, off);
    if (type === 0x0102 && pool) { // start element
      const nameIdx = dv.getUint32(off + 20, true);
      const elName = pool.readStr(nameIdx);
      if (elName === "application" || elName === "activity" || elName === "activity-alias") {
        const attrStart = dv.getUint16(off + 24, true);
        const attrSize = dv.getUint16(off + 26, true);
        const attrCount = dv.getUint16(off + 28, true);
        for (let i = 0; i < attrCount; i++) {
          const a = off + 16 + attrStart + i * attrSize;
          const aName = pool.readStr(dv.getUint32(a + 4, true));
          if (aName === "label") {
            const raw = dv.getInt32(a + 8, true);
            const dataType = bytes[a + 15];
            const data = dv.getUint32(a + 16, true);
            if (raw !== -1) { const s = pool.readStr(raw); if (s && elName === "application") label = s; else if (s && !label) label = s; }
            else if (dataType === 0x01) { if (elName === "application") labelRef = data; else if (!labelRef) labelRef = data; }
          }
        }
      }
    }
    off += size;
  }
  return { label, labelRef };
}
function arscString(bytes, resId) {
  // Find entry by resource id in resources.arsc, return its string value
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let globalPool = null;
  let off = 12;
  const pkgIdWanted = (resId >> 24) & 0xff, typeIdWanted = (resId >> 16) & 0xff, entryIdxWanted = resId & 0xffff;
  while (off + 8 <= bytes.length) {
    const type = dv.getUint16(off, true);
    const headerSize = dv.getUint16(off + 2, true);
    const size = dv.getUint32(off + 4, true);
    if (size < 8) break;
    if (type === 0x0001 && !globalPool) globalPool = parseStringPool(bytes, off);
    if (type === 0x0200) { // package
      const pkgId = dv.getUint32(off + 8, true);
      let p = off + headerSize;
      const end = off + size;
      while (p + 8 <= end) {
        const t = dv.getUint16(p, true);
        const hs = dv.getUint16(p + 2, true);
        const sz = dv.getUint32(p + 4, true);
        if (sz < 8) break;
        if (t === 0x0201 && pkgId === pkgIdWanted) { // type chunk
          const typeId = bytes[p + 8];
          if (typeId === typeIdWanted) {
            const entryCount = dv.getUint32(p + 12, true);
            const entriesStart = dv.getUint32(p + 16, true);
            if (entryIdxWanted < entryCount) {
              const eOff = dv.getUint32(p + hs + entryIdxWanted * 4, true);
              if (eOff !== 0xffffffff) {
                const e = p + entriesStart + eOff;
                const eSize = dv.getUint16(e, true);
                const eFlags = dv.getUint16(e + 2, true);
                if (!(eFlags & 0x0001)) { // not complex
                  const v = e + eSize;
                  const dataType = bytes[v + 3];
                  const data = dv.getUint32(v + 4, true);
                  if (dataType === 0x03 && globalPool) return globalPool.readStr(data);
                }
              }
            }
          }
        }
        p += sz;
      }
    }
    off += size;
  }
  return null;
}
async function readApkLabel(getEntry) {
  try {
    const manifest = await getEntry("AndroidManifest.xml");
    if (!manifest) return null;
    const { label, labelRef } = manifestLabel(manifest);
    if (label && label.trim()) return label.trim();
    if (labelRef) {
      const arsc = await getEntry("resources.arsc");
      if (arsc) {
        const s = arscString(arsc, labelRef);
        if (s && s.trim() && !s.startsWith("@")) return s.trim();
      }
    }
  } catch (_e) { /* fall back to file name */ }
  return null;
}

// Read real app name from inside an APK ArrayBuffer, or null
async function readApkName(buf){
  try{
    const dv = new DataView(buf), bytes = new Uint8Array(buf);
    let eocd = -1;
    for(let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--){
      if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
    }
    if(eocd < 0) return null;
    const count = dv.getUint16(eocd + 10, true);
    let off = dv.getUint32(eocd + 16, true);
    const entries = {}, dec = new TextDecoder();
    for(let n = 0; n < count && off + 46 <= bytes.length; n++){
      if(dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true);
      const compSize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const commentLen = dv.getUint16(off + 32, true);
      const localOff = dv.getUint32(off + 42, true);
      const name = dec.decode(bytes.subarray(off + 46, off + 46 + nameLen));
      entries[name] = { method, compSize, localOff };
      off += 46 + nameLen + extraLen + commentLen;
    }
    const getEntry = async name => {
      const e = entries[name]; if(!e) return null;
      const lo = e.localOff;
      if(dv.getUint32(lo, true) !== 0x04034b50) return null;
      const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      const comp = bytes.subarray(start, start + e.compSize);
      if(e.method === 0) return comp;
      if(e.method === 8){
        const stream = new Blob([comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      }
      return null;
    };
    return await readApkLabel(getEntry);
  }catch(e){ return null; }
}

// Extract launcher icon from an APK (zip) ArrayBuffer. Returns {blob, ext} or null.
async function extractApkIcon(buf){
  const dv = new DataView(buf);
  const bytes = new Uint8Array(buf);
  // Find End Of Central Directory
  let eocd = -1;
  for(let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--){
    if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
  }
  if(eocd < 0) return null;
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const entries = [];
  const dec = new TextDecoder();
  for(let n = 0; n < count && off + 46 <= bytes.length; n++){
    if(dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true);
    const compSize = dv.getUint32(off + 20, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const commentLen = dv.getUint16(off + 32, true);
    const localOff = dv.getUint32(off + 42, true);
    const name = dec.decode(bytes.subarray(off + 46, off + 46 + nameLen));
    entries.push({ name, method, compSize, localOff });
    off += 46 + nameLen + extraLen + commentLen;
  }
  const densityScore = name =>
    name.includes('xxxhdpi') ? 5 : name.includes('xxhdpi') ? 4 :
    name.includes('xhdpi') ? 3 : name.includes('hdpi') ? 2 : name.includes('mdpi') ? 1 : 0;
  const candidates = entries.filter(e =>
    /\.(png|webp)$/i.test(e.name) &&
    e.name.toLowerCase().startsWith('res/') &&
    !/notification|status|badge|shortcut|foreground|background|monochrome/i.test(e.name)
  ).map(e => ({ e, score:
      densityScore(e.name) * 2 +
      (/(ic_launcher|app_icon|icon|logo)/i.test(e.name) ? 20 : 0) +
      (/mipmap/i.test(e.name) ? 15 : -5) -
      (/round/i.test(e.name) ? 2 : 0)
  })).sort((a,b)=>b.score-a.score);
  const extractEntry = async e => {
    const lo = e.localOff;
    if(dv.getUint32(lo, true) !== 0x04034b50) return null;
    const lNameLen = dv.getUint16(lo + 26, true);
    const lExtraLen = dv.getUint16(lo + 28, true);
    const dataStart = lo + 30 + lNameLen + lExtraLen;
    const comp = bytes.subarray(dataStart, dataStart + e.compSize);
    if(e.method === 0) return comp;
    if(e.method === 8){
      const stream = new Blob([comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    return null;
  };
  // Judge by name first, then by shape: square and icon-sized, not a plain placeholder
  const checked = [];
  for(const c of candidates.slice(0, 60)){
    const raw = await extractEntry(c.e).catch(()=>null);
    if(!raw || raw.length < 1400) continue;
    let w = 0, h = 0;
    if(raw[0] === 0x89 && raw[1] === 0x50){
      const dv2 = new DataView(raw.buffer, raw.byteOffset);
      w = dv2.getUint32(16); h = dv2.getUint32(20);
    }
    const square = w > 0 && w === h && w >= 48 && w <= 512;
    checked.push({ ...c, raw, square });
  }
  checked.sort((a,b)=> (b.score-a.score) || (Number(b.square)-Number(a.square)) || (b.raw.length-a.raw.length));
  if(!checked.length) return null;
  const best = checked[0];
  const ext = best.e.name.split('.').pop().toLowerCase();
  return { blob: new Blob([best.raw], { type: ext === 'webp' ? 'image/webp' : 'image/png' }), ext };
}

// ---- Bulk APK upload: many files at once, matched to apps by file name ----
const normName = s => String(s||'').toLowerCase().replace(/\.apk$/,'').replace(/[^a-z0-9]/g,'');
function matchAppForFile(fileName){
  const f = normName(fileName);
  let best = null, bestScore = 0;
  for(const a of apps){
    const slug = normName(a.slug), name = normName(a.name);
    let score = 0;
    if(f === slug || f === name) score = 100;
    else if(f.startsWith(slug) || f.startsWith(name)) score = 80;
    else if(slug.length >= 4 && f.includes(slug)) score = 60;
    else if(name.length >= 4 && f.includes(name)) score = 50;
    if(score > bestScore){ bestScore = score; best = a; }
  }
  return bestScore >= 50 ? best : null;
}

// Auto-listing: an APK with no matching app gets its listing created automatically
function cleanAppName(fileName){
  let n = fileName.replace(/\.apk$/i,'')
    .replace(/[_-]+/g,' ')
    .replace(/\bv?\d+(\.\d+)+\b/g,' ')
    .replace(/\b(mod|premium|pro unlocked|latest|official)\b/gi,' ')
    .replace(/\s+/g,' ').trim();
  if(!n) n = 'New App';
  return n.replace(/\b\w/g, c => c.toUpperCase());
}
function guessCategory(name){
  const n = name.toLowerCase();
  const rules = [
    ['Games', /game|racing|surfer|temple|ludo|pool|chess|candy|shooter|battle|clash|run/],
    ['Photo & Video', /photo|video|editor|camera|inshot|kinemaster|canva|lightroom|picsart|snapseed|vn/],
    ['Communication', /chat|messenger|whatsapp|telegram|discord|snapchat|instagram|call|truecaller/],
    ['Education', /learn|study|duolingo|khan|photomath|school|exam/],
    ['Productivity', /notion|drive|zoom|word|doc|note|office|pdf|scan/],
  ];
  for(const [cat, re] of rules){
    if(re.test(n)){
      const c = categories.find(x=>x.name===cat);
      if(c) return c.id;
    }
  }
  const tools = categories.find(x=>x.name==='Tools');
  return tools ? tools.id : (categories[0]||{}).id;
}
async function createListingForFile(fileName, file){
  let name = cleanAppName(fileName);
  if(file){
    const real = await readApkName(await file.arrayBuffer()).catch(()=>null);
    if(real) name = real;
  }
  if(name === 'Lite') name = 'Facebook Lite';
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'app-' + Date.now();
  const rows = await api('/rest/v1/apps', { method:'POST', headers:{Prefer:'return=representation'},
    body: JSON.stringify({
      slug, name,
      developer_name: 'To be updated',
      category_id: guessCategory(name),
      short_description: name + ' — now available on INDUS APPS.',
      description: name + ' is listed on INDUS APPS. Full details will be updated soon.',
      status: 'coming_soon', source_type: 'hosted_apk',
      data_usage: 'Details coming soon.',
      permissions_info: 'Check permissions on first open.'
    })});
  const created = Array.isArray(rows) ? rows[0] : rows;
  apps.push(created);
  return created;
}

async function bulkUploadApks(fileList){
  // Keep the phone screen awake while uploading, so he can put the phone down
  let wakeLock = null;
  try{ wakeLock = await navigator.wakeLock?.request('screen'); }catch(e){}
  const box = document.getElementById('bulkList');
  const files = [...fileList];
  box.innerHTML = files.map((f,i)=>{
    const a = matchAppForFile(f.name);
    return `<p id="bulk-${i}" style="padding:8px 0;border-bottom:1px solid var(--line)">
      <strong>${esc(f.name)}</strong> <span class="muted small">(${(f.size/1048576).toFixed(1)} MB)</span><br>
      <span class="muted small">${a ? '→ ' + esc(a.name) + ' · waiting…' : 'New app — listing will be created automatically · waiting…'}</span></p>`;
  }).join('');
  let done = 0;
  for(let i = 0; i < files.length; i++){
    const file = files[i];
    let a = matchAppForFile(file.name);
    const row = document.getElementById('bulk-' + i);
    const setStatus = t => { row.querySelector('span.muted').textContent = t; };
    if(!a){
      try{
        setStatus('Creating listing automatically…');
        a = await createListingForFile(file.name, file);
      }catch(err){
        setStatus('Could not create listing (' + err.message + ').');
        continue;
      }
    }
    try{
      setStatus('→ ' + a.name + ' · preparing…');
      const buf = await file.arrayBuffer();
      const hashBuf = await crypto.subtle.digest('SHA-256', buf);
      const hash = Array.from(new Uint8Array(hashBuf)).map(b=>b.toString(16).padStart(2,'0')).join('');
      const sha1Buf = await crypto.subtle.digest('SHA-1', buf);
      const sha1 = Array.from(new Uint8Array(sha1Buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
      const r = await fetch(CFG.supabaseUrl + '/functions/v1/indus-apk?action=upload-url',
        { headers:{ Authorization:'Bearer '+session.access_token } });
      const rj = await r.json().catch(()=>({}));
      if(!r.ok || !rj.ok) throw new Error('upload could not start');
      const fileName = a.slug + '-' + Date.now() + '.apk';
      // Upload with automatic retries, so a shaky connection does not kill the batch
      let uploaded = false, lastErr = null;
      for(let attempt = 1; attempt <= 3 && !uploaded; attempt++){
        try{
          let upUrl = rj.uploadUrl, upToken = rj.token;
          if(attempt > 1){
            setStatus('→ ' + a.name + ' · retrying (' + attempt + '/3)…');
            const rr = await fetch(CFG.supabaseUrl + '/functions/v1/indus-apk?action=upload-url',
              { headers:{ Authorization:'Bearer '+session.access_token } });
            const rrj = await rr.json().catch(()=>({}));
            if(rr.ok && rrj.ok){ upUrl = rrj.uploadUrl; upToken = rrj.token; }
            await new Promise(res=>setTimeout(res, 2000 * attempt));
          }
          await new Promise((resolve,reject)=>{
            const xhr = new XMLHttpRequest();
            xhr.open('POST', upUrl);
            xhr.setRequestHeader('Authorization', upToken);
            xhr.setRequestHeader('X-Bz-File-Name', encodeURIComponent(fileName));
            xhr.setRequestHeader('Content-Type', 'application/vnd.android.package-archive');
            xhr.setRequestHeader('X-Bz-Content-Sha1', sha1);
            xhr.upload.onprogress = ev=>{
              if(ev.lengthComputable)
                setStatus('→ ' + a.name + ' · uploading ' + Math.round(ev.loaded/ev.total*100) + '%');
            };
            xhr.onload = ()=> (xhr.status>=200 && xhr.status<300) ? resolve() : reject(new Error('upload failed'));
            xhr.onerror = ()=> reject(new Error('internet problem'));
            xhr.send(file);
          });
          uploaded = true;
        }catch(err){ lastErr = err; }
      }
      if(!uploaded && file.size <= 50*1024*1024){
        // Fallback: upload through our server when direct storage upload is blocked
        try{
          setStatus('→ ' + a.name + ' · trying another route…');
          const fr = await fetch(CFG.supabaseUrl + '/functions/v1/indus-apk?action=upload', {
            method:'POST',
            headers:{ Authorization:'Bearer '+session.access_token, 'x-file-name': fileName,
              'Content-Type':'application/vnd.android.package-archive' },
            body: file });
          const fj = await fr.json().catch(()=>({}));
          if(fr.ok && fj.ok) uploaded = true;
          else lastErr = new Error(fj.error || 'server upload failed');
        }catch(err){ lastErr = err; }
      }
      if(!uploaded) throw lastErr || new Error('upload failed');
      const body = {
        apk_url: CFG.supabaseUrl + '/functions/v1/indus-apk?action=download&file=' + encodeURIComponent(fileName),
        apk_hash: hash,
        size_mb: Math.round(file.size/104857.6)/10,
        status: (a.screenshots && a.screenshots.length) ? 'approved' : 'permission_pending'
      };
      // Icon straight out of the APK
      try{
        const icon = await extractApkIcon(buf);
        if(icon){
          const ipath = session.user.id + '/' + a.slug + '-' + Date.now() + '.' + icon.ext;
          const ir = await fetch(CFG.supabaseUrl + '/storage/v1/object/app-icons/' + ipath, {
            method:'POST',
            headers:{ apikey: CFG.supabasePublishableKey, Authorization:'Bearer '+session.access_token,
                      'Content-Type': icon.blob.type, 'x-upsert':'true' },
            body: icon.blob });
          if(ir.ok) body.icon_url = CFG.supabaseUrl + '/storage/v1/object/public/app-icons/' + ipath;
        }
      }catch(e){}
      const oldApkUrl = a.apk_url || '';
      await api('/rest/v1/apps?id=eq.'+a.id, { method:'PATCH', headers:{Prefer:'return=minimal'}, body: JSON.stringify(body) });
      if(oldApkUrl && oldApkUrl !== body.apk_url){
        const m = oldApkUrl.match(/[?&]file=([^&]+)/);
        if(m) fetch(CFG.supabaseUrl + '/functions/v1/indus-apk?action=delete-old&file=' + m[1],
          { headers:{ Authorization:'Bearer '+session.access_token } }).catch(()=>{});
      }
      Object.assign(a, body);
      done++;
      setStatus('→ ' + a.name + ' · done ✓ now Available on the store' + (body.icon_url ? ' · icon added' : ''));
    }catch(err){
      setStatus('→ ' + a.name + ' · failed (' + err.message + '). Select it again to retry.');
    }
  }
  const summary = document.createElement('p');
  summary.style.cssText = 'padding:12px 0;font-weight:600';
  summary.textContent = 'Finished: ' + done + ' of ' + files.length + ' APKs uploaded.';
  box.appendChild(summary);
  try{ await wakeLock?.release(); }catch(e){}
  await loadBase();
}

function renderApps(){
  view.innerHTML = `<h2>Apps</h2><p class="sub">Every app on the store. Spotlight banners appear at the top of the store.</p>
    ${isAdmin() ? `<div class="panel"><h3 style="margin-bottom:6px">Bulk APK upload</h3>
      <p class="muted small" style="margin-bottom:12px">Select many APK files at once. Each file is matched to its app by file name — and if the app is not listed yet, its listing is created automatically
      (like <strong>bgmi.apk</strong> or <strong>spotify.apk</strong>), uploaded one by one, its icon is added automatically,
      and the app becomes Available. Keep this page open while uploading.</p>
      <label class="btn primary" style="cursor:pointer;display:inline-block">Choose APK files
        <input id="bulkApkFiles" type="file" accept=".apk,application/vnd.android.package-archive" multiple hidden></label>
      <div id="bulkList" style="margin-top:10px"></div></div>` : ''}
    <div class="panel"><table>
      <tr><th>App</th><th>Category</th><th>Status</th><th>Spotlight</th>${isAdmin()?'<th>Actions</th>':''}</tr>
      ${apps.map(a=>`<tr>
        <td><div class="appcell">${a.icon_url ? `<img src="${esc(storeIcon(a.icon_url))}" alt="">` : `<div class="fallback">${esc(a.name[0])}</div>`}
          <div><strong>${esc(a.name)}</strong><div class="muted small">${esc(a.developer_name||'')}</div></div></div></td>
        <td>${esc(catName(a.category_id))}</td>
        <td>${statusBadge(a.status)}</td>
        <td>${a.is_featured ? '<span class="badge blue">On</span>' : '<span class="badge">Off</span>'}</td>
        ${isAdmin() ? `<td><div class="rowbtns">
          <button class="btn small" onclick="editApp('${a.id}')">Edit</button>
          <button class="btn small" onclick="toggleFeatured('${a.id}', ${!a.is_featured})">${a.is_featured?'Remove banner':'Add banner'}</button>
          <select style="width:auto;padding:7px 10px;border-radius:999px;font-size:13px" onchange="setAppStatus('${a.id}', this.value)">
            ${['coming_soon','planned','permission_pending','approved'].map(s=>`<option value="${s}" ${a.status===s?'selected':''}>${{coming_soon:'Coming Soon',planned:'Planned',permission_pending:'Permission pending',approved:'Available'}[s]}</option>`).join('')}
          </select>
        </div></td>` : ''}
      </tr>`).join('')}
    </table></div>`;
  const bulkInput = document.getElementById('bulkApkFiles');
  if(bulkInput) bulkInput.onchange = e=>{ if(e.target.files.length) bulkUploadApks(e.target.files); };
}

function storeIcon(url){
  // App icons live on the store site; show them from there.
  return url.startsWith('http') ? url : 'https://szoyeb84.github.io/Indus-apps-store/' + url;
}


function editApp(id){
  const a = apps.find(x=>x.id===id);
  if(!a) return;
  view.innerHTML = `<h2>Edit app</h2><p class="sub">${esc(a.name)} — changes appear on the store right away.</p>
    <div class="panel"><form class="form" id="editForm">
      <div class="two">
        <label>App name<input name="name" required value="${esc(a.name)}"></label>
        <label>Developer name<input name="developer_name" value="${esc(a.developer_name||'')}"></label>
      </div>
      <div class="two">
        <label>Category<select name="category_id">${categories.map(c=>`<option value="${c.id}" ${a.category_id===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label>Status<select name="status">${['coming_soon','planned','permission_pending','approved'].map(st=>`<option value="${st}" ${a.status===st?'selected':''}>${{coming_soon:'Coming Soon',planned:'Planned',permission_pending:'Permission pending',approved:'Available'}[st]}</option>`).join('')}</select></label>
      </div>
      <div class="two">
        <label>Developer email<input name="developer_email" type="email" value="${esc(a.developer_email||'')}" placeholder="developer@example.com"></label>
        <label>Developer website<input name="developer_website" value="${esc(a.developer_website||'')}" placeholder="https://…"></label>
      </div>
      <label>About the developer<textarea name="developer_about" rows="2" placeholder="Who made this app, in one or two honest lines">${esc(a.developer_about||'')}</textarea></label>
      <label>Short description<input name="short_description" value="${esc(a.short_description||'')}" placeholder="One honest line"></label>
      <label>Full description<textarea name="description" rows="4">${esc(a.description||'')}</textarea></label>
      <div class="two">
        <label>Version<input name="version" value="${esc(a.version||'')}" placeholder="e.g. 1.0"></label>
        <label>Size (MB)<input name="size_mb" type="number" step="0.1" min="0" value="${a.size_mb??''}"></label>
      </div>
      <div class="two">
        <label>Download type<select name="source_type">${['official_link','hosted_apk','permission_pending'].map(t=>`<option value="${t}" ${a.source_type===t?'selected':''}>${{official_link:'Official download link',hosted_apk:'APK on our store',permission_pending:'Permission pending'}[t]}</option>`).join('')}</select></label>
        <label>Official download URL<input name="official_url" value="${esc(a.official_url||'')}" placeholder="https://…"></label>
      </div>
      <label>App icon</label>
      <div style="display:flex;gap:14px;align-items:center;margin:6px 0 12px">
        <img id="iconPreview" src="${esc(storeIcon(a.icon_url||''))}" alt="" style="width:72px;height:72px;border-radius:18px;object-fit:cover;background:#eef2fb">
        <div>
          <label class="btn" style="cursor:pointer">Choose photo<input id="iconFile" type="file" accept="image/png,image/jpeg,image/webp" hidden></label>
          <p class="muted small" style="margin:6px 0 0">Square photo, PNG/JPG/WebP, max 2 MB.</p>
          <p class="msg" id="iconMsg"></p>
        </div>
      </div>
      <input type="hidden" name="icon_url" id="iconUrl" value="${esc(a.icon_url||'')}">
      <label>App file (APK)</label>
      <div style="display:flex;gap:14px;align-items:center;margin:6px 0 12px;flex-wrap:wrap">
        <label class="btn" style="cursor:pointer">Choose APK<input id="apkFile" type="file" accept=".apk,application/vnd.android.package-archive" hidden></label>
        <div>
          <p class="muted small" style="margin:0">Upload, then set Status to Available and Save — the store Install button will download this file.</p>
          <div id="apkBar" style="display:none;height:10px;background:#e6ebf5;border-radius:99px;overflow:hidden;margin:8px 0"><div id="apkFill" style="height:100%;width:0;background:linear-gradient(90deg,#2b7de0,#f59e0b);border-radius:99px;transition:width .3s"></div></div><p class="msg" id="apkMsg">${a.apk_url?'An APK is already uploaded. Choosing a new one replaces it.':''}</p>
        </div>
      </div>
      <input type="hidden" name="apk_url" id="apkUrl" value="${esc(a.apk_url||'')}">
      <label>Preview photos</label>
      <div id="shotsRow" style="display:flex;gap:10px;flex-wrap:wrap;margin:6px 0"></div>
      <label class="btn" style="cursor:pointer">Add photos<input id="shotFiles" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden></label>
      <p class="muted small">Up to 8 photos. They show on the app page in the store.</p>
      <p class="msg" id="shotMsg"></p>
      <input type="hidden" name="screenshots" id="shotsVal" value='${esc(JSON.stringify(a.screenshots||[]))}'>
      <input type="hidden" name="apk_hash" id="apkHash" value="${esc(a.apk_hash||'')}">
      <div class="two">
        <label>Data usage<input name="data_usage" value="${esc(a.data_usage||'')}" placeholder="e.g. Works offline"></label>
        <label>Runs on weak phones?<select name="works_on_low_end">
          <option value="" ${a.works_on_low_end==null?'selected':''}>Not checked yet</option>
          <option value="true" ${a.works_on_low_end===true?'selected':''}>Yes</option>
          <option value="false" ${a.works_on_low_end===false?'selected':''}>No, needs a good phone</option>
        </select></label>
      </div>
      <label>Permissions, explained plainly<input name="permissions_info" value="${esc(a.permissions_info||'')}" placeholder="e.g. Camera — only to scan codes"></label>
      <label>What's new<textarea name="whats_new" rows="2" placeholder="What changed in this version">${esc(a.whats_new||'')}</textarea></label>
      <div class="rowbtns">
        <button class="btn primary" type="submit">Save changes</button>
        <button class="btn" type="button" onclick="renderApps()">Back to apps</button>
      </div>
      <p class="msg" id="editMsg"></p>
    </form></div>`;
  document.getElementById('iconFile').onchange = async e=>{
    const file = e.target.files[0]; if(!file) return;
    const msg = document.getElementById('iconMsg');
    if(file.size > 2*1024*1024){ msg.textContent = 'Photo is bigger than 2 MB.'; return; }
    document.getElementById('iconPreview').src = URL.createObjectURL(file);
    msg.textContent = 'Uploading…';
    try{
      const ext = (file.name.split('.').pop()||'png').toLowerCase();
      const path = session.user.id + '/' + a.slug + '-' + Date.now() + '.' + ext;
      const r = await fetch(CFG.supabaseUrl + '/storage/v1/object/app-icons/' + path, {
        method:'POST',
        headers:{ apikey: CFG.supabasePublishableKey, Authorization:'Bearer '+session.access_token,
                  'Content-Type': file.type, 'x-upsert':'true' },
        body: file });
      if(!r.ok) throw new Error('Upload failed. Try again.');
      const oldUrl = document.getElementById('iconUrl').value;
      document.getElementById('iconUrl').value =
        CFG.supabaseUrl + '/storage/v1/object/public/app-icons/' + path;
      const marker = '/storage/v1/object/public/app-icons/';
      if(oldUrl && oldUrl.includes(marker)){
        const oldPath = oldUrl.split(marker)[1];
        fetch(CFG.supabaseUrl + '/storage/v1/object/app-icons/' + oldPath, {
          method:'DELETE',
          headers:{ apikey: CFG.supabasePublishableKey, Authorization:'Bearer '+session.access_token }
        }).catch(()=>{});
      }
      msg.textContent = 'Icon uploaded. Press Save changes.';
    }catch(err){ msg.textContent = err.message; }
  };
  document.getElementById('apkFile').onchange = async e=>{
    const file = e.target.files[0]; if(!file) return;
    const msg = document.getElementById('apkMsg');
    const bar = document.getElementById('apkBar');
    const fill = document.getElementById('apkFill');
    msg.textContent = 'Preparing upload…';
    bar.style.display = 'block'; fill.style.width = '0%';
    try{
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      const hash = Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('');
      const sha1d = await crypto.subtle.digest('SHA-1', buf);
      const sha1 = Array.from(new Uint8Array(sha1d)).map(b=>b.toString(16).padStart(2,'0')).join('');
      const r = await fetch(CFG.supabaseUrl + '/functions/v1/indus-apk?action=upload-url', {
        headers:{ Authorization:'Bearer '+session.access_token } });
      const rj = await r.json().catch(()=>({}));
      if(!r.ok || !rj.ok) throw new Error('Upload failed. Try again.');
      const fileName = a.slug + '-' + Date.now() + '.apk';
      const totalMB = (file.size/1048576).toFixed(1);
      await new Promise((resolve,reject)=>{
        const xhr = new XMLHttpRequest();
        xhr.open('POST', rj.uploadUrl);
        xhr.setRequestHeader('Authorization', rj.token);
        xhr.setRequestHeader('X-Bz-File-Name', encodeURIComponent(fileName));
        xhr.setRequestHeader('Content-Type', 'application/vnd.android.package-archive');
        xhr.setRequestHeader('X-Bz-Content-Sha1', sha1);
        xhr.upload.onprogress = ev=>{
          if(ev.lengthComputable){
            const pct = Math.round(ev.loaded/ev.total*100);
            fill.style.width = pct + '%';
            msg.textContent = 'Uploading… ' + pct + '%  (' + (ev.loaded/1048576).toFixed(1) + ' MB of ' + totalMB + ' MB)';
          }
        };
        xhr.onload = ()=> (xhr.status>=200 && xhr.status<300) ? resolve() : reject(new Error('Upload failed. Try again.'));
        xhr.onerror = ()=> reject(new Error('Upload failed. Check your internet and try again.'));
        xhr.send(file);
      });
      fill.style.width = '100%';
      document.getElementById('apkUrl').value =
        CFG.supabaseUrl + '/functions/v1/indus-apk?action=download&file=' + encodeURIComponent(fileName);
      document.getElementById('apkHash').value = hash;
      const sizeInput = document.querySelector('input[name="size_mb"]');
      if(sizeInput) sizeInput.value = Math.round(file.size/104857.6)/10;
      msg.textContent = 'APK uploaded. Press Save changes.';
      // Auto-icon: pull the launcher icon out of the APK he just uploaded
      try{
        const icon = await extractApkIcon(buf);
        if(icon){
          const ipath = session.user.id + '/' + a.slug + '-' + Date.now() + '.' + icon.ext;
          const ir = await fetch(CFG.supabaseUrl + '/storage/v1/object/app-icons/' + ipath, {
            method:'POST',
            headers:{ apikey: CFG.supabasePublishableKey, Authorization:'Bearer '+session.access_token,
                      'Content-Type': icon.blob.type, 'x-upsert':'true' },
            body: icon.blob });
          if(ir.ok){
            const oldIconUrl = document.getElementById('iconUrl').value;
            const newIconUrl = CFG.supabaseUrl + '/storage/v1/object/public/app-icons/' + ipath;
            document.getElementById('iconUrl').value = newIconUrl;
            const prev = document.getElementById('iconPreview');
            if(prev) prev.src = newIconUrl;
            const marker = '/storage/v1/object/public/app-icons/';
            if(oldIconUrl && oldIconUrl.includes(marker)){
              fetch(CFG.supabaseUrl + '/storage/v1/object/app-icons/' + oldIconUrl.split(marker)[1], {
                method:'DELETE',
                headers:{ apikey: CFG.supabasePublishableKey, Authorization:'Bearer '+session.access_token }
              }).catch(()=>{});
            }
            msg.textContent = 'APK uploaded and its icon was added automatically. Press Save changes.';
          }
        }
      }catch(e){ /* icon is a bonus; APK upload already succeeded */ }
    }catch(err){ msg.textContent = err.message; bar.style.display='none'; }
  };
  const shots = JSON.parse(document.getElementById('shotsVal').value || '[]');
  const drawShots = ()=>{
    document.getElementById('shotsRow').innerHTML = shots.map((u,i)=>
      `<span style="position:relative;display:inline-block"><img src="${esc(u)}" style="width:64px;height:114px;object-fit:cover;border-radius:10px;background:#eef2fb"><button type="button" data-shot="${i}" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:0;background:#e5484d;color:#fff;cursor:pointer">×</button></span>`).join('');
    document.querySelectorAll('[data-shot]').forEach(b=>b.onclick=()=>{ shots.splice(+b.dataset.shot,1); syncShots(); });
  };
  const syncShots = ()=>{ document.getElementById('shotsVal').value = JSON.stringify(shots); drawShots(); };
  drawShots();
  document.getElementById('shotFiles').onchange = async e=>{
    const msg = document.getElementById('shotMsg');
    for(const file of e.target.files){
      if(shots.length >= 8){ msg.textContent = 'Maximum 8 photos.'; break; }
      if(file.size > 5*1024*1024){ msg.textContent = 'A photo is over 5 MB, skipped.'; continue; }
      msg.textContent = 'Uploading photo…';
      const ext = (file.name.split('.').pop()||'jpg').toLowerCase();
      const path = session.user.id + '/' + a.slug + '-shot-' + Date.now() + '-' + Math.floor(Math.random()*9999) + '.' + ext;
      const r = await fetch(CFG.supabaseUrl + '/storage/v1/object/app-screenshots/' + path, {
        method:'POST',
        headers:{ apikey: CFG.publishableKey, Authorization:'Bearer '+session.access_token, 'Content-Type': file.type },
        body: file });
      if(r.ok){ shots.push(CFG.supabaseUrl + '/storage/v1/object/public/app-screenshots/' + path); syncShots(); }
      else msg.textContent = 'A photo failed to upload.';
    }
    if(shots.length) msg.textContent = shots.length + ' photo(s) ready. Press Save changes.';
  };
  document.getElementById('editForm').onsubmit = async e=>{
    e.preventDefault();
    const f = new FormData(e.target);
    const msg = document.getElementById('editMsg');
    const body = {
      name: f.get('name').trim(),
      developer_name: f.get('developer_name').trim() || null,
      category_id: f.get('category_id'),
      status: f.get('status'),
      short_description: f.get('short_description').trim() || null,
      description: f.get('description').trim() || null,
      version: f.get('version').trim() || null,
      size_mb: f.get('size_mb') ? Number(f.get('size_mb')) : null,
      source_type: f.get('source_type'),
      official_url: f.get('official_url').trim() || null,
      icon_url: f.get('icon_url').trim() || null,
      data_usage: f.get('data_usage').trim() || null,
      works_on_low_end: f.get('works_on_low_end') === '' ? null : f.get('works_on_low_end') === 'true',
      permissions_info: f.get('permissions_info').trim() || null,
      whats_new: f.get('whats_new').trim() || null,
      developer_email: f.get('developer_email').trim() || null,
      developer_website: f.get('developer_website').trim() || null,
      developer_about: f.get('developer_about').trim() || null,
      apk_url: f.get('apk_url').trim() || null,
      apk_hash: f.get('apk_hash').trim() || null,
      screenshots: JSON.parse(f.get('screenshots') || '[]')
    };
    if(body.apk_url && body.screenshots.length && body.status === 'permission_pending') body.status = 'approved';
    try{
      const oldApkUrl = a.apk_url || '';
      await api('/rest/v1/apps?id=eq.'+id, { method:'PATCH', headers:{Prefer:'return=minimal'}, body: JSON.stringify(body) });
      let cleanupNote = '';
      if(oldApkUrl && body.apk_url !== oldApkUrl){
        const m = oldApkUrl.match(/[?&]file=([^&]+)/);
        if(m){
          try{
            const dr = await fetch(CFG.supabaseUrl + '/functions/v1/indus-apk?action=delete-old&file=' + m[1],
              { headers:{ Authorization:'Bearer '+session.access_token } });
            const dj = await dr.json().catch(()=>({}));
            if(dj.ok && dj.deleted) cleanupNote = ' Old APK removed from storage.';
          }catch(e){}
        }
      }
      await loadBase();
      msg.textContent = 'Saved. The store now shows the new details.' + cleanupNote;
    }catch(err){ msg.textContent = err.message; }
  };
}

async function toggleFeatured(id, value){
  try{
    await api('/rest/v1/apps?id=eq.'+id, { method:'PATCH', headers:{Prefer:'return=minimal'}, body: JSON.stringify({ is_featured: value }) });
    await loadBase(); renderApps();
  }catch(e){ alert(e.message); }
}

async function setAppStatus(id, status){
  try{
    await api('/rest/v1/apps?id=eq.'+id, { method:'PATCH', headers:{Prefer:'return=minimal'}, body: JSON.stringify({ status }) });
    await loadBase(); renderApps();
  }catch(e){ alert(e.message); }
}

function renderAddApp(){
  if(!isAdmin()){ view.innerHTML = '<p class="state">Only the admin can add apps.</p>'; return; }
  view.innerHTML = `<h2>Add app</h2><p class="sub">List an app on the store. For apps that are not yours, add the permission note — who gave permission and when.</p>
    <div class="panel"><form class="form" id="addAppForm">
      <div class="two">
        <label>App name<input name="name" required placeholder="App name"></label>
        <label>Developer name<input name="developer_name" required placeholder="Who made it"></label>
      </div>
      <div class="two">
        <label>Category<select name="category_id">${categories.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
        <label>Status<select name="status"><option value="coming_soon">Coming Soon</option><option value="planned">Planned</option><option value="permission_pending">Permission pending</option><option value="approved">Available</option></select></label>
      </div>
      <div class="two">
        <label>Developer email<input name="developer_email" type="email" value="${esc(a.developer_email||'')}" placeholder="developer@example.com"></label>
        <label>Developer website<input name="developer_website" value="${esc(a.developer_website||'')}" placeholder="https://…"></label>
      </div>
      <label>About the developer<textarea name="developer_about" rows="2" placeholder="Who made this app, in one or two honest lines">${esc(a.developer_about||'')}</textarea></label>
      <label>Short description<input name="short_description" placeholder="One honest line about the app"></label>
      <label>Full description<textarea name="full_description" rows="4" placeholder="What the app does, in plain words"></textarea></label>
      <div class="two">
        <label>Download type<select name="source_type"><option value="official_link">Official download link</option><option value="hosted_apk">APK on our store</option><option value="permission_pending">Permission pending</option></select></label>
        <label>Official download URL<input name="official_url" placeholder="https://…"></label>
      </div>
      <label>Permission note (for apps that are not yours)<input name="permission_note" placeholder="Permission from … on … (keep the written proof)"></label>
      <div class="two">
        <label>Size (MB)<input name="size_mb" type="number" step="0.1" min="0" placeholder="Leave empty if unknown"></label>
        <label>Data usage<input name="data_usage" placeholder="e.g. Works offline"></label>
      </div>
      <label>Permissions, explained plainly<input name="permissions_info" placeholder="e.g. Camera — only to scan codes"></label>
      <button class="btn primary" type="submit">Add to store</button>
      <p class="msg" id="addMsg"></p>
    </form></div>`;
  document.getElementById('addAppForm').onsubmit = async e=>{
    e.preventDefault();
    const f = new FormData(e.target);
    const name = f.get('name').trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    const msg = document.getElementById('addMsg');
    const body = {
      slug, name,
      developer_name: f.get('developer_name').trim(),
      category_id: f.get('category_id'),
      status: f.get('status'),
      short_description: f.get('short_description').trim() || null,
      description: f.get('full_description').trim() || null,
      source_type: f.get('source_type'),
      official_url: f.get('official_url').trim() || null,
      size_mb: f.get('size_mb') ? Number(f.get('size_mb')) : null,
      data_usage: f.get('data_usage').trim() || null,
      permissions_info: [f.get('permissions_info').trim(), f.get('permission_note').trim() ? 'Permission: '+f.get('permission_note').trim() : ''].filter(Boolean).join(' · ') || null
    };
    try{
      await api('/rest/v1/apps', { method:'POST', headers:{Prefer:'return=minimal'}, body: JSON.stringify(body) });
      await loadBase();
      msg.textContent = 'Added. It is now on the store.';
      e.target.reset();
    }catch(err){ msg.textContent = err.message; }
  };
}

async function renderSubmissions(){
  view.innerHTML = '<h2>Submissions</h2><p class="sub">Loading…</p>';
  try{
    const subs = await api('/rest/v1/app_submissions?select=*&order=submitted_at.desc');
    view.innerHTML = `<h2>Submissions</h2><p class="sub">Developer submissions. Team checks, admin decides.</p>
      <div class="panel">${subs.length ? `<table>
        <tr><th>App</th><th>Type</th><th>Version</th><th>Status</th><th>Actions</th></tr>
        ${subs.map(s=>`<tr>
          <td><strong>${esc(s.app_name || 'Untitled')}</strong><div class="muted small">${esc(s.short_description||'')}</div></td>
          <td>${s.submission_type==='update' ? 'Update' : 'New app'}</td>
          <td>${esc(s.version||'—')}</td>
          <td>${statusBadge(s.status)}</td>
          <td><div class="rowbtns">
            ${s.status==='in_review' ? `<button class="btn small" onclick="setSubmission('${s.id}','checked_by_team')">Mark checked</button>` : ''}
            ${isAdmin() && ['in_review','checked_by_team'].includes(s.status) ? `
              <button class="btn small primary" onclick="setSubmission('${s.id}','approved')">Approve</button>
              <button class="btn small danger" onclick="rejectSubmission('${s.id}')">Reject</button>` : ''}
          </div></td>
        </tr>`).join('')}
      </table>` : '<p class="state">No submissions yet. When developers submit apps, they will appear here.</p>'}</div>`;
  }catch(e){ view.innerHTML = '<h2>Submissions</h2><p class="state">'+esc(e.message)+'</p>'; }
}

async function setSubmission(id, status, notes){
  try{
    await api('/rest/v1/app_submissions?id=eq.'+id, {
      method:'PATCH', headers:{Prefer:'return=minimal'},
      body: JSON.stringify({ status, reviewer_notes: notes || null, reviewed_at: new Date().toISOString() })
    });
    renderSubmissions();
  }catch(e){ alert(e.message); }
}

function rejectSubmission(id){
  const reason = prompt('Reason for rejection (the developer will see this):');
  if(reason === null) return;
  if(!reason.trim()){ alert('A reason is required — that is our honest-store rule.'); return; }
  setSubmission(id, 'rejected', reason.trim());
}

async function renderRequests(){
  view.innerHTML = '<h2>Request Board</h2><p class="sub">Loading…</p>';
  try{
    const reqs = await api('/rest/v1/app_requests?select=*,app_request_votes(count)&order=created_at.desc');
    view.innerHTML = `<h2>Request Board</h2><p class="sub">Apps users are asking for, with votes.</p>
      <div class="panel">${reqs.length ? `<table>
        <tr><th>Request</th><th>Votes</th><th>Status</th>${isAdmin()?'<th>Actions</th>':''}</tr>
        ${reqs.map(r=>`<tr>
          <td><strong>${esc(r.title)}</strong><div class="muted small">${esc(r.description||'')}</div></td>
          <td>${r.app_request_votes?.[0]?.count ?? 0}</td>
          <td>${statusBadge(r.status)}</td>
          ${isAdmin() ? `<td><select style="width:auto;padding:7px 10px;border-radius:999px;font-size:13px" onchange="setRequestStatus('${r.id}', this.value)">
            ${['open','building','done'].map(s=>`<option value="${s}" ${r.status===s?'selected':''}>${s[0].toUpperCase()+s.slice(1)}</option>`).join('')}
          </select></td>` : ''}
        </tr>`).join('')}
      </table>` : '<p class="state">No requests yet.</p>'}</div>`;
  }catch(e){ view.innerHTML = '<h2>Request Board</h2><p class="state">'+esc(e.message)+'</p>'; }
}

async function setRequestStatus(id, status){
  try{
    await api('/rest/v1/app_requests?id=eq.'+id, { method:'PATCH', headers:{Prefer:'return=minimal'}, body: JSON.stringify({ status }) });
    renderRequests();
  }catch(e){ alert(e.message); }
}

async function renderUsers(){
  if(!isAdmin()){ view.innerHTML = '<p class="state">Only the admin can manage users.</p>'; return; }
  view.innerHTML = '<h2>Users &amp; roles</h2><p class="sub">Loading…</p>';
  try{
    const users = await api('/rest/v1/profiles?select=id,display_name,role,created_at&order=created_at');
    view.innerHTML = `<h2>Users &amp; roles</h2><p class="sub">Change a role here. Only you can do this.</p>
      <div class="panel"><table>
        <tr><th>Name</th><th>Role</th><th>Joined</th><th>Change role</th></tr>
        ${users.map(u=>`<tr>
          <td><strong>${esc(u.display_name || '—')}</strong></td>
          <td><span class="badge ${u.role==='admin'?'blue':''}">${esc(u.role)}</span></td>
          <td>${new Date(u.created_at).toLocaleDateString('en-IN')}</td>
          <td><select style="width:auto;padding:7px 10px;border-radius:999px;font-size:13px" onchange="setRole('${u.id}', this.value)">
            ${['user','developer','team','admin'].map(r=>`<option value="${r}" ${u.role===r?'selected':''}>${r[0].toUpperCase()+r.slice(1)}</option>`).join('')}
          </select></td>
        </tr>`).join('')}
      </table></div>`;
  }catch(e){ view.innerHTML = '<h2>Users &amp; roles</h2><p class="state">'+esc(e.message)+'</p>'; }
}

async function setRole(id, role){
  if(!confirm('Change this account to ' + role + '?')){ renderUsers(); return; }
  try{
    await api('/rest/v1/profiles?id=eq.'+id, { method:'PATCH', headers:{Prefer:'return=minimal'}, body: JSON.stringify({ role }) });
    renderUsers();
  }catch(e){ alert(e.message); renderUsers(); }
}



// ---- Spotlight banners: photo + event details, Play Store style ----
async function renderSpotlight(){
  view.innerHTML = '<h2>Spotlight</h2><p class="sub">Banners at the top of the store. Add a photo, event title and details.</p><p class="state">Loading…</p>';
  let rows = [];
  try{ rows = await api('/rest/v1/spotlights?select=*&order=sort_order,created_at'); }
  catch(e){ view.innerHTML = '<h2>Spotlight</h2><p class="state">'+esc(e.message)+'</p>'; return; }
  const appOptions = sel => '<option value="">No app link</option>' + apps.map(a =>
    `<option value="${esc(a.slug)}" ${a.slug===sel?'selected':''}>${esc(a.name)}</option>`).join('');
  view.innerHTML = `<h2>Spotlight</h2><p class="sub">Banners at the top of the store. Add a photo, event title and details.</p>
    <div class="panel"><h3 style="margin-bottom:12px">New banner</h3>
      <form id="spotForm">
        <label>Tag<input name="tag" value="Special event" placeholder="Special event"></label>
        <label>Title<input name="title" required placeholder="BGMI winter event is live"></label>
        <label>Details<input name="subtitle" placeholder="New outfits, crates and snow modes"></label>
        <label>Photo<input type="file" name="photo" accept="image/*"></label>
        <label>Open app<select name="app_slug">${appOptions('')}</select></label>
        <label>Button text<input name="button_text" value="View"></label>
        <button class="btn primary" type="submit">Add banner</button>
        <p class="state" id="spotMsg"></p>
      </form></div>
    ${rows.map(r=>`<div class="panel" style="margin-top:14px">
      ${r.image_url?`<img src="${esc(r.image_url)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:14px;margin-bottom:10px">`:''}
      <strong>${esc(r.title)}</strong> <span class="muted small">${esc(r.tag||'')} · ${r.is_active?'Live':'Hidden'}</span>
      <p class="muted" style="margin:6px 0">${esc(r.subtitle||'')}</p>
      <button class="btn small" onclick="toggleSpotlight('${r.id}',${!r.is_active})">${r.is_active?'Hide':'Show'}</button>
      <button class="btn small" onclick="deleteSpotlight('${r.id}')">Delete</button>
    </div>`).join('') || '<p class="state">No banners yet.</p>'}`;
  document.getElementById('spotForm').onsubmit = async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const msg = document.getElementById('spotMsg');
    msg.textContent = 'Saving…';
    try{
      let imageUrl = null;
      const photo = f.get('photo');
      if(photo && photo.size){
        const ext = (photo.name.split('.').pop()||'jpg').toLowerCase();
        const path = 'spotlight/' + Date.now() + '.' + ext;
        const r = await fetch(CFG.supabaseUrl + '/storage/v1/object/app-screenshots/' + path, {
          method:'POST',
          headers:{ apikey: CFG.supabasePublishableKey, Authorization:'Bearer '+session.access_token,
            'Content-Type': photo.type || 'image/jpeg', 'x-upsert':'true' },
          body: photo });
        if(!r.ok) throw new Error('Photo upload failed');
        imageUrl = CFG.supabaseUrl + '/storage/v1/object/public/app-screenshots/' + path;
      }
      await api('/rest/v1/spotlights', { method:'POST', headers:{Prefer:'return=minimal'},
        body: JSON.stringify({ tag:f.get('tag').trim()||'Spotlight', title:f.get('title').trim(),
          subtitle:f.get('subtitle').trim()||null, image_url:imageUrl,
          app_slug:f.get('app_slug')||null, button_text:f.get('button_text').trim()||'View' }) });
      renderSpotlight();
    }catch(err){ msg.textContent = err.message; }
  };
}
async function toggleSpotlight(id, value){
  await api('/rest/v1/spotlights?id=eq.'+id, { method:'PATCH', headers:{Prefer:'return=minimal'},
    body: JSON.stringify({ is_active:value }) });
  renderSpotlight();
}
async function deleteSpotlight(id){
  if(!confirm('Delete this banner?')) return;
  await api('/rest/v1/spotlights?id=eq.'+id, { method:'DELETE', headers:{Prefer:'return=minimal'} });
  renderSpotlight();
}

async function renderSite(){
  const view=document.getElementById('view');
  view.innerHTML='<h2>Site control</h2><p class="state">Loading…</p>';
  try{
    const rows=await api('/rest/v1/site_settings?select=value&key=eq.maintenance');
    const on=!!rows?.[0]?.value?.on;
    view.innerHTML=`<h2>Site control</h2>
      <div class="card">
        <h3>Maintenance mode</h3>
        <p class="muted">When ON, visitors see a 404 maintenance page. You and your team still see the real store.</p>
        <p><strong>Status:</strong> ${on?'<span style="color:#c0392b">Site is CLOSED for visitors</span>':'<span style="color:#1a9e54">Site is OPEN for everyone</span>'}</p>
        <button class="btn ${on?'primary':''}" id="maintBtn">${on?'Open the site':'Close the site'}</button>
        <p class="msg" id="maintMsg"></p>
      </div>`;
    document.getElementById('maintBtn').onclick=async()=>{
      const msg=document.getElementById('maintMsg');
      try{
        await api('/rest/v1/site_settings?key=eq.maintenance',{method:'PATCH',
          headers:{Prefer:'return=minimal'},body:JSON.stringify({value:{on:!on}})});
        renderSite();
      }catch(e){ msg.textContent=e.message; }
    };
  }catch(e){ view.innerHTML='<h2>Site control</h2><p class="state">'+esc(e.message)+'</p>'; }
}

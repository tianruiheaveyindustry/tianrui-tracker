/* Tianrui India Team Task Tracker – front end.
   LIVE mode  : CONFIG.API_URL is set  -> talks to the Google Apps Script backend.
   DEMO mode  : CONFIG.API_URL is empty -> sample data kept in the browser. */

const LIVE = !!(window.CONFIG && CONFIG.API_URL);

/* teams & people come from the server (live) – these are only the demo seeds */
let USERS = [], TEAMS = [], TASKS = [], SHEETS = {};
if(!LIVE){
  TEAMS = [{name:"North",color:"#1F5FBF"},{name:"South",color:"#12A150"},{name:"West",color:"#F28C00"}];
  USERS = [
    ["P K Ramesh","Director","-"],["Vaira Gowtham","Leader","North"],["Yashwanth Dhanapal","Member","North"],["Chandhan Singh","Member","North"],
    ["Surya Prakash","Leader","South"],["Jaison Alexander","Member","South"],["Rushikesh Wankhade","Member","South"],
    ["Partha Sarathy","Leader","West"],["Sanket Gayke","Member","West"],["Rohit Gaikwad","Member","West"]
  ].map(([name,role,region]) => ({name,role,region,active:true}));
  USERS.forEach(u => { if(u.role!=="Director") SHEETS[u.name] = "#"; });
}

const monthStr = off => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()+off); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; };
const demoDate = (off,day) => `${monthStr(off)}-${String(day).padStart(2,"0")}`;

if(!LIVE) TASKS = [
  {id:"1",date:demoDate(0,3), title:"Send quotation to cement plant",by:"Surya Prakash",to:"Jaison Alexander",due:demoDate(0,10),status:"Completed",review:"Quotation sent, client acknowledged.",file:"#"},
  {id:"2",date:demoDate(0,8), title:"Prepare technical proposal – paper mill",by:"Surya Prakash",to:"Jaison Alexander",due:demoDate(0,25),status:"Pending",review:"",file:""},
  {id:"3",date:demoDate(0,9), title:"Follow up sewage tender",by:"Surya Prakash",to:"Rushikesh Wankhade",due:demoDate(0,20),status:"Postponed",review:"Client postponed meeting to next month.",file:""},
  {id:"4",date:demoDate(-1,22),title:"Pharma enquiry follow-up",by:"Surya Prakash",to:"Rushikesh Wankhade",due:demoDate(-1,28),status:"Completed",review:"Order confirmed.",file:"#"},
  {id:"5",date:demoDate(0,6), title:"Customer visit report – Chennai",by:"Surya Prakash",to:"Surya Prakash",due:demoDate(0,18),status:"Pending",review:"",file:""},
  {id:"6",date:demoDate(0,5), title:"Fermentation blower specification",by:"Vaira Gowtham",to:"Chandhan Singh",due:demoDate(0,19),status:"Completed",review:"Spec sheet shared with China team.",file:"#"},
  {id:"7",date:demoDate(0,7), title:"Pharma plant site survey",by:"Vaira Gowtham",to:"Yashwanth Dhanapal",due:demoDate(0,24),status:"Pending",review:"",file:""},
  {id:"8",date:demoDate(-1,10),title:"Monthly sales review",by:"Partha Sarathy",to:"Partha Sarathy",due:demoDate(-1,17),status:"Completed",review:"Presented to director.",file:""},
  {id:"9",date:demoDate(0,9), title:"Paper mill enquiry – Pune",by:"Partha Sarathy",to:"Rohit Gaikwad",due:demoDate(0,23),status:"Pending",review:"",file:""},
  {id:"10",date:demoDate(-1,20),title:"Cement plant demo",by:"Partha Sarathy",to:"Sanket Gayke",due:demoDate(-1,28),status:"Completed",review:"Demo done.",file:"#"},
];

const $ = id => document.getElementById(id);
let me = null, curName = "", pin = "", tab = "mine", editId = null, busy = false, view = "dash";
const person = n => USERS.find(u => u.name === n);
const activeStaff = () => USERS.filter(u => u.active && u.role !== "Director");
const teamOf = u => activeStaff().filter(x => x.region === u.region && x.name !== u.name);
const teamColor = r => (TEAMS.find(t => t.name === r) || {}).color || "#6B7690";
const pillStyle = r => `style="background:${teamColor(r)}"`;
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmt = d => d ? new Date(d + (String(d).length===10 ? "T00:00:00" : "")).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}) : "–";
const ordered = list => [...list].sort((a,b) =>
  TEAMS.findIndex(t=>t.name===a.region) - TEAMS.findIndex(t=>t.name===b.region) ||
  (b.role==="Leader") - (a.role==="Leader") || a.name.localeCompare(b.name));

function toast(msg, bad){ const t=$("toast"); t.textContent=msg; t.className="toast"+(bad?" bad":""); clearTimeout(toast.h); toast.h=setTimeout(()=>t.classList.add("hidden"),3500); }

/* ---------- backend call ---------- */
async function post(body){
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 120000);   // never hang forever on a bad connection
  try{
    const res = await fetch(CONFIG.API_URL, { method:"POST", body: JSON.stringify(body), signal: ctl.signal });
    const out = await res.json();
    if(!out.ok) throw new Error(out.error || "Something went wrong");
    return out;
  }catch(e){
    if(e.name === "AbortError") throw new Error("The server is taking too long. Check your internet, then refresh the page – your last change may already be saved.");
    if(e instanceof TypeError) throw new Error("Cannot reach the server. Check your internet connection and try again.");
    throw e;
  }finally{ clearTimeout(timer); }
}
const api = (action, data = {}) => post({action, name: curName, pin, ...data});
function fileToBase64(file){
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(file); });
}
async function reload(){
  if(!LIVE) return;
  const out = await api("list");
  TASKS = out.tasks; SHEETS = out.sheets || {}; TEAMS = out.teams; USERS = out.users;
  me = person(curName);
}

/* ---------- login ---------- */
function fillNames(names){ $("loginName").innerHTML = names.map(n => `<option>${esc(n)}</option>`).join(""); }
$("demoNote").textContent = LIVE ? "" : "DEMO mode – sample data, PIN is not checked.";
if(LIVE){
  fillNames(["Loading names…"]);
  post({action:"roster"}).then(o => fillNames(o.names)).catch(e => { fillNames([]); showLoginErr("Cannot reach the server: " + e.message); });
} else fillNames(USERS.filter(u=>u.active).map(u=>u.name));

function showLoginErr(m){ const e=$("loginErr"); e.textContent=m; e.classList.remove("hidden"); }
function startApp(){
  $("loginErr").classList.add("hidden");
  $("login").classList.add("hidden"); $("app").classList.remove("hidden");
  tab = "mine"; view = "dash"; setupFilters(); render();
}
$("loginBtn").onclick = async () => {
  const name = $("loginName").value, p = $("loginPin").value.trim();
  if(LIVE){
    if(!p) return showLoginErr("Enter your PIN");
    $("loginBtn").disabled = true; $("loginBtn").textContent = "Signing in…";
    try{
      curName = name; pin = p; await reload();
      sessionStorage.setItem("tr_sess", JSON.stringify({name, pin}));
    }catch(e){ me = null; pin = ""; showLoginErr(e.message); return; }
    finally{ $("loginBtn").disabled = false; $("loginBtn").textContent = "Sign in"; }
  } else { curName = name; me = person(name); }
  startApp();
};
$("logoutBtn").onclick = () => { sessionStorage.removeItem("tr_sess");
  if(LIVE) post({action:"roster"}).then(o => fillNames(o.names)).catch(()=>{}); else fillNames(USERS.filter(u=>u.active).map(u=>u.name));
  me=null; pin=""; $("loginPin").value=""; $("app").classList.add("hidden"); $("login").classList.remove("hidden"); };
$("loginPin").addEventListener("keydown", e => { if(e.key==="Enter") $("loginBtn").click(); });

/* ---------- filters ---------- */
function setupFilters(){
  const dir = me.role === "Director";
  const people = dir ? ordered(activeStaff()) : teamOf(me);
  $("fPerson").innerHTML = `<option value="">${dir ? "All staff" : "All team members"}</option>` + people.map(u=>`<option>${esc(u.name)}</option>`).join("");
  $("fPerson").value = $("fStatus").value = $("fMonth").value = "";
}
["fPerson","fStatus","fMonth"].forEach(i => $(i).onchange = () => render());

function monthMatch(date){
  const m = $("fMonth").value; if(!m) return true;
  return String(date).startsWith(m === "this" ? monthStr(0) : monthStr(-1));
}
const applyFilters = list => list.filter(t =>
  (!$("fPerson").value || t.to === $("fPerson").value) &&
  (!$("fStatus").value || t.status === $("fStatus").value) && monthMatch(t.date));

/* ---------- render ---------- */
function render(){
  const dir = me.role === "Director", lead = me.role === "Leader";
  const managing = dir && view === "manage";
  const teamView = lead && tab === "team";
  const filtered = dir || teamView;

  $("whoName").textContent = me.name;
  $("whoRole").textContent = dir ? "Director" : `${me.region} · ${me.role}`;
  $("whoRole").className = "pill" + (dir ? " Director" : "");
  $("whoRole").style.background = dir ? "" : teamColor(me.region);
  $("pageTitle").textContent = managing ? "Manage Teams & Members" : dir ? "All Staff Overview" : (lead ? "Leader Dashboard" : "My Tasks");
  $("pageSub").textContent = managing ? "Changes apply to every dashboard the next time people open or refresh the page"
    : dir ? "" : lead ? `${me.region} Team – create tasks for yourself and your teammates` : `${me.region} Team`;
  $("pageSub").classList.toggle("hidden", !$("pageSub").textContent);
  $("newTaskBtn").classList.toggle("hidden", dir);
  $("newTaskBtn").textContent = lead ? "+ Create Task" : "+ Add My Task";
  $("manageBtn").classList.toggle("hidden", !dir);
  $("manageBtn").textContent = managing ? "← Back to dashboard" : "⚙ Manage Team";
  $("tabs").classList.toggle("hidden", !lead);
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  $("dash").classList.toggle("hidden", managing);
  $("manage").classList.toggle("hidden", !managing);
  const my = SHEETS[me.name];
  $("mySheet").classList.toggle("hidden", !my); if(my) $("mySheet").href = my;
  if(managing) return renderManage();

  $("filters").classList.toggle("hidden", !filtered);
  $("peopleWrap").classList.toggle("hidden", !dir);

  /* which tasks */
  let list;
  if(dir) list = TASKS;
  else if(teamView) list = TASKS.filter(t => t.to !== me.name && person(t.to) && person(t.to).region === me.region);
  else list = TASKS.filter(t => t.to === me.name);
  if(filtered) list = applyFilters(list);
  list = [...list].sort((a,b) => String(b.date).localeCompare(String(a.date)));

  /* selected person: just their team tag + sheet button */
  const sel = filtered && $("fPerson").value ? person($("fPerson").value) : null;
  const link = sel && SHEETS[sel.name];
  $("selected").classList.toggle("hidden", !link);
  if(link) $("selected").innerHTML = `
    <span class="pill" ${pillStyle(sel.region)}>${esc(sel.region)} · ${sel.role}</span>
    <a class="btn btn-primary" href="${esc(link)}" target="_blank" rel="noopener">📊 Open Record Sheet</a>`;

  /* stat cards */
  const count = s => list.filter(t => t.status === s).length;
  $("stats").innerHTML = `
    <div class="stat"><b>${list.length}</b><span>Total tasks</span></div>
    <div class="stat pending"><b>${count("Pending")}</b><span>Pending</span></div>
    <div class="stat done"><b>${count("Completed")}</b><span>Completed</span></div>
    <div class="stat postponed"><b>${count("Postponed")}</b><span>Postponed</span></div>`;

  /* table */
  const showTo = dir || teamView;
  $("thWho").textContent = showTo ? "Assigned to" : "Assigned by";
  $("taskRows").innerHTML = list.map(t => {
    const canEdit = !dir && t.to === me.name;
    const files = String(t.file||"").split("\n").filter(Boolean).map((u,i,a)=>`<a class="file-link" href="${esc(u)}" target="_blank" rel="noopener">📎 ${a.length>1?i+1:"Open"}</a>`).join(" ");
    return `<tr>
      <td>${fmt(t.date)}</td>
      <td class="title"><b>${esc(t.title)}</b>${t.details?`<small>${esc(t.details)}</small>`:""}${showTo?`<small>By ${esc(t.by)}</small>`:""}</td>
      <td>${esc(showTo ? t.to : (t.by === me.name ? "Self" : t.by))}</td>
      <td>${fmt(t.due)}</td>
      <td><span class="badge ${t.status}">${t.status}</span></td>
      <td>${t.review ? esc(t.review) : "<span class='muted'>–</span>"}</td>
      <td>${files || "–"}</td>
      <td>${canEdit ? `<button class="btn btn-ghost btn-sm" onclick="openUpdate('${t.id}')">Update</button>` : ""}</td>
    </tr>`;}).join("");
  $("empty").classList.toggle("hidden", list.length > 0);

  if(dir) buildPeople();
}

function buildPeople(){
  const selName = $("fPerson").value;
  $("people").innerHTML = ordered(activeStaff()).map(u=>{
    const mine = TASKS.filter(t=>t.to===u.name), c = s=>mine.filter(t=>t.status===s).length;
    const link = SHEETS[u.name];
    return `<div class="person ${selName===u.name?"on":""}" style="border-top-color:${teamColor(u.region)}">
      <strong>${esc(u.name)}</strong><small>${esc(u.region)} · ${u.role}</small>
      <div class="counts">
        <span><i class="dot" style="background:var(--pending)"></i>${c("Pending")}</span>
        <span><i class="dot" style="background:var(--done)"></i>${c("Completed")}</span>
        <span><i class="dot" style="background:var(--postponed)"></i>${c("Postponed")}</span>
      </div>
      ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">📊 Open Record Sheet →</a>` : `<small class="muted">No sheet link yet</small>`}
    </div>`;}).join("");
}

/* ---------- tabs ---------- */
document.querySelectorAll(".tab").forEach(b => b.onclick = () => { tab = b.dataset.tab; $("fPerson").value=$("fStatus").value=$("fMonth").value=""; render(); });

/* ---------- create task ---------- */
$("newTaskBtn").onclick = () => {
  const lead = me.role === "Leader";
  const opts = lead ? [me, ...teamOf(me)] : [me];
  $("cAssign").innerHTML = opts.map(u =>
    `<label><input type="checkbox" value="${esc(u.name)}" ${!lead?"checked disabled":""}> ${u.name===me.name?"Myself ("+esc(u.name)+")":esc(u.name)}</label>`).join("");
  $("cTitle").value = $("cDetails").value = $("cDue").value = "";
  $("createModal").classList.remove("hidden");
};
$("cSave").onclick = async () => {
  if(busy) return;
  const title = $("cTitle").value.trim(); if(!title) return toast("Please enter a task title", true);
  const who = [...$("cAssign").querySelectorAll("input:checked")].map(i=>i.value);
  if(!who.length) return toast("Select at least one person", true);
  busy = true; $("cSave").textContent = "Publishing…";
  try{
    if(LIVE){ await api("createTask", {title, details:$("cDetails").value.trim(), due:$("cDue").value, assignees:who}); await reload(); }
    else who.forEach(n => TASKS.unshift({id:String(Date.now()+Math.random()),date:new Date().toISOString().slice(0,10),
      title,details:$("cDetails").value.trim(),by:me.name,to:n,due:$("cDue").value,status:"Pending",review:"",file:""}));
    $("createModal").classList.add("hidden"); render(); toast("Task published to " + who.length + " person(s)");
  }catch(e){ toast(e.message, true); }
  finally{ busy = false; $("cSave").textContent = "Publish Task"; }
};

/* ---------- update task ---------- */
window.openUpdate = id => {
  const t = TASKS.find(x=>x.id===id); editId = id;
  $("uTitle").textContent = t.title; $("uStatus").value = t.status; $("uReview").value = t.review; $("uFile").value = "";
  $("updateModal").classList.remove("hidden");
};
$("uSave").onclick = async () => {
  if(busy) return;
  const f = $("uFile").files[0];
  if(f && f.size > 8*1024*1024) return toast("File is larger than 8 MB", true);
  busy = true; $("uSave").textContent = "Saving…"; let warnMsg = "";
  try{
    if(LIVE){
      const payload = {id:editId, status:$("uStatus").value, review:$("uReview").value.trim()};
      if(f) payload.file = {name:f.name, mime:f.type || "application/octet-stream", data: await fileToBase64(f)};
      const out = await api("updateTask", payload); warnMsg = out.warn || ""; await reload();
    } else {
      const t = TASKS.find(x=>x.id===editId);
      t.status = $("uStatus").value; t.review = $("uReview").value.trim(); if(f) t.file = "#";
    }
    $("updateModal").classList.add("hidden"); render();
    if(warnMsg) toast(warnMsg, true); else toast($("uStatus").value === "Completed" ? "Saved – added to your record sheet" : "Saved");
  }catch(e){ toast(e.message, true); }
  finally{ busy = false; $("uSave").textContent = "Save Update"; }
};
document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => b.closest(".modal").classList.add("hidden"));

/* =====================================================================
   DIRECTOR – MANAGE TEAMS & MEMBERS
   ===================================================================== */
$("manageBtn").onclick = () => { view = view === "manage" ? "dash" : "manage"; if(view==="dash") setupFilters(); render(); };

function renderManage(){
  const teamOpts = sel => (sel && !TEAMS.some(t => t.name===sel) ? `<option value="" selected disabled>– choose a team –</option>` : "") +
    TEAMS.map(t => `<option ${t.name===sel?"selected":""}>${esc(t.name)}</option>`).join("");
  const teamGone = u => !TEAMS.some(t => t.name === u.region);       /* their team was deleted while they were removed */
  const row = u => `
    <div class="mg-row ${u.active?"":"off"}">
      <div><b>${esc(u.name)}</b>${u.active?"":' <small class="muted">(removed)</small>'}</div>
      <select data-act="role" data-name="${esc(u.name)}" ${u.active?"":"disabled"}>
        <option ${u.role==="Member"?"selected":""}>Member</option><option ${u.role==="Leader"?"selected":""}>Leader</option></select>
      <select data-act="team" data-name="${esc(u.name)}" ${u.active||teamGone(u)?"":"disabled"}>${teamOpts(u.region)}</select>
      <div class="acts">
        ${u.active
          ? `<button class="btn btn-ghost btn-sm" data-act="sheet" data-name="${esc(u.name)}" title="${SHEETS[u.name] ? "Change" : "Set"} this person's record sheet link">Sheet link</button>
             <button class="btn btn-ghost btn-sm" data-act="pin" data-name="${esc(u.name)}">Set PIN</button>
             <button class="btn btn-danger btn-sm" data-act="remove" data-name="${esc(u.name)}">Remove</button>`
          : `<button class="btn btn-ghost btn-sm" data-act="restore" data-name="${esc(u.name)}">Restore</button>`}
      </div>
    </div>`;

  const dirUser = USERS.find(u => u.role === "Director");
  let html = `
    <div class="mg-card" style="--c:var(--red)">
      <div class="mg-head"><h3>Director</h3></div>
      <div class="mg-row"><div><b>${esc(dirUser.name)}</b></div><div class="muted">Director</div><div></div>
        <div class="acts"><button class="btn btn-ghost btn-sm" data-act="pin" data-name="${esc(dirUser.name)}">Set my PIN</button></div></div>
    </div>`;

  TEAMS.forEach(t => {
    const ms = ordered(USERS.filter(u => u.role !== "Director" && u.region === t.name && u.active));
    html += `
    <div class="mg-card" style="--c:${t.color}">
      <div class="mg-head">
        <input type="color" value="${t.color}" title="Team colour" data-act="color" data-team="${esc(t.name)}">
        <h3>${esc(t.name)} Team <small class="muted">· ${ms.length} member${ms.length===1?"":"s"}</small></h3>
        <button class="btn btn-ghost btn-sm" data-act="rename" data-team="${esc(t.name)}">Rename</button>
        <button class="btn btn-danger btn-sm" data-act="delteam" data-team="${esc(t.name)}">Delete team</button>
      </div>
      ${ms.length ? ms.map(row).join("") : `<p class="mg-hint" style="padding-top:14px">No members yet – add one below, or move someone here.</p>`}
    </div>`;
  });

  html += `
    <div class="mg-card">
      <div class="mg-head"><h3>➕ Add a new member</h3></div>
      <div class="mg-add">
        <div><label>Full name</label><input id="amName" placeholder="e.g. Anil Kumar"></div>
        <div><label>Team</label><select id="amTeam">${teamOpts("")}</select></div>
        <div><label>Role</label><select id="amRole"><option>Member</option><option>Leader</option></select></div>
        <div><label>Login PIN</label><input id="amPin" placeholder="min 4 digits"></div>
        <div><label>Record sheet link <span class="muted">(optional)</span></label><input id="amSheet" placeholder="Google / Zoho sheet link"></div>
        <button class="btn btn-primary" data-act="addmember">Add member</button>
      </div>
      <p class="mg-hint">Leave the link empty and a personal Google Sheet is created for them automatically. Or paste their own Google / Zoho sheet link.</p>
    </div>
    <div class="mg-card">
      <div class="mg-head"><h3>➕ Add a new team</h3></div>
      <div class="mg-teamadd">
        <input type="text" id="atName" placeholder="Team name, e.g. East">
        <input type="color" id="atColor" value="#0891B2" title="Team colour">
        <button class="btn btn-primary" data-act="addteam">Add team</button>
      </div>
    </div>`;

  const gone = USERS.filter(u => u.role !== "Director" && !u.active);
  if(gone.length) html += `
    <div class="mg-card"><div class="mg-head"><h3>Removed members <small class="muted">· their past tasks and sheets are kept</small></h3></div>${gone.map(row).join("")}</div>`;

  $("manage").innerHTML = html;
}

/* one handler for every button / dropdown in the manage screen */
async function manage(action, data, okMsg){
  const keep = ["amName","amTeam","amRole","amPin","amSheet","atName","atColor"].map(i => [i, $(i) && $(i).value]);
  let failed = false;
  try{
    if(LIVE){
      await api(action, data);
      /* the director changed their OWN PIN: keep this session signed in with the new one */
      if(action === "updateMember" && data.newPin && data.member === curName){
        pin = data.newPin;
        if(sessionStorage.getItem("tr_sess")) sessionStorage.setItem("tr_sess", JSON.stringify({name:curName, pin}));
      }
      await reload();
    }
    else demoManage(action, data);
    toast(okMsg || "Saved");
  }catch(e){ failed = true; toast(e.message, true); }
  renderManage();
  /* if it failed, give the director back what they had typed */
  if(failed) keep.forEach(([i,v]) => { if($(i) && v != null) $(i).value = v; });
}
function onManage(e){
  const el = e.target.closest("[data-act]"); if(!el) return;
  const act = el.dataset.act, name = el.dataset.name, team = el.dataset.team;
  const isChange = e.type === "change", isClick = e.type === "click";
  if(isChange && act==="role") manage("updateMember", {member:name, role:el.value}, `${name} is now ${el.value}`);
  else if(isChange && act==="team") manage("updateMember", {member:name, region:el.value}, `${name} moved to ${el.value}`);
  else if(isChange && act==="color") manage("updateTeam", {team, color:el.value}, "Colour changed");
  else if(isClick && act==="pin"){ const p = prompt(`New PIN for ${name} (at least 4 characters):`); if(p) manage("updateMember", {member:name, newPin:p.trim()}, "PIN updated"); }
  else if(isClick && act==="sheet"){ const l = prompt(`Paste ${name}'s record sheet link (Google Sheet or Zoho Sheet):`, SHEETS[name] || ""); if(l && l.trim()) manage("updateMember", {member:name, sheetLink:l.trim()}, "Sheet link saved – ask the owner to run Rebuild if old tasks should be copied"); }
  else if(isClick && act==="remove"){ if(confirm(`Remove ${name}? Their past tasks and Google Sheet are kept, and you can restore them later.`)) manage("updateMember", {member:name, active:false}, `${name} removed`); }
  else if(isClick && act==="restore") manage("updateMember", {member:name, active:true}, `${name} restored`);
  else if(isClick && act==="rename"){ const n = prompt(`New name for the ${team} team:`, team); if(n && n.trim() !== team) manage("updateTeam", {team, newName:n.trim()}, "Team renamed"); }
  else if(isClick && act==="delteam"){ if(confirm(`Delete the ${team} team? (Only works when it has no members.)`)) manage("removeTeam", {team}, "Team deleted"); }
  else if(isClick && act==="addmember"){
    const d = {member:$("amName").value.trim(), region:$("amTeam").value, role:$("amRole").value, newPin:$("amPin").value.trim(), sheetLink:$("amSheet").value.trim()};
    if(!d.member || !d.region) return toast("Enter a name and choose a team", true);
    if(d.newPin.length < 4) return toast("PIN must be at least 4 characters", true);
    manage("addMember", d, `${d.member} added to ${d.region}`);
  }
  else if(isClick && act==="addteam"){
    const n = $("atName").value.trim(); if(!n) return toast("Enter a team name", true);
    manage("addTeam", {team:n, color:$("atColor").value}, `${n} team added`);
  }
}
$("manage").addEventListener("click", onManage);
$("manage").addEventListener("change", onManage);

/* demo-mode versions of the same actions */
function demoManage(a, d){
  if(a==="addTeam"){ if(TEAMS.some(t=>t.name.toLowerCase()===d.team.toLowerCase())) throw new Error("That team already exists"); TEAMS.push({name:d.team,color:d.color}); }
  if(a==="updateTeam"){ const t = TEAMS.find(x=>x.name===d.team);
    if(d.color) t.color = d.color;
    if(d.newName){ USERS.forEach(u => { if(u.region===t.name) u.region = d.newName; }); t.name = d.newName; } }
  if(a==="removeTeam"){ if(USERS.some(u=>u.active && u.region===d.team)) throw new Error("Move or remove the members of this team first"); TEAMS = TEAMS.filter(t=>t.name!==d.team); }
  if(a==="addMember"){ if(USERS.some(u=>u.name.toLowerCase()===d.member.toLowerCase())) throw new Error("A person with this name already exists"); USERS.push({name:d.member,role:d.role,region:d.region,active:true}); SHEETS[d.member]=d.sheetLink||"#"; }
  if(a==="updateMember"){ const u = person(d.member);
    if(d.sheetLink) SHEETS[u.name] = d.sheetLink; if(d.role) u.role = d.role; if(d.region) u.region = d.region; if(typeof d.active==="boolean") u.active = d.active; }
}

/* ---------- keep logged in on refresh (live mode) ---------- */
(async () => {
  if(!LIVE) return;
  try{
    const s = JSON.parse(sessionStorage.getItem("tr_sess") || "null"); if(!s) return;
    curName = s.name; pin = s.pin; await reload(); startApp();
  }catch(e){ me = null; pin = ""; sessionStorage.removeItem("tr_sess"); }
})();

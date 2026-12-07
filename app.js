const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let DB={users:[],session:null,data:{}};
try{DB=JSON.parse(localStorage.getItem('ash')||'')||DB}catch(e){}
const save=()=>{try{localStorage.setItem('ash',JSON.stringify(DB))}catch(e){}};
const me=()=>DB.users.find(u=>u.email===DB.session);
const D=()=>DB.data[DB.session]||(DB.data[DB.session]={roadmaps:[],notes:[],chat:[],sessions:[]});
let S={view:'landing',tab:'overview',err:'',rm:0};

/* ---- generators (local, rule-based; swap with an AI call when a backend is connected) ---- */
function genRoadmap(subject,topics,date,hours){
 const list=topics.split(/[,\n]/).map(t=>t.trim()).filter(Boolean);
 const days=Math.max(list.length,Math.ceil((new Date(date)-new Date())/864e5)||list.length);
 const per=Math.max(1,Math.floor(days/Math.max(list.length,1)));
 const tasks=[];const start=new Date();
 list.forEach((t,i)=>{const d=new Date(start);d.setDate(d.getDate()+i*per);
  const ds=d.toISOString().slice(0,10);
  tasks.push({t:'Learn: '+t,due:ds,done:false});
  tasks.push({t:'Practice questions: '+t+' ('+hours+'h/day plan)',due:ds,done:false});});
 if(list.length){const d=new Date(date);tasks.push({t:'Full revision of '+subject,due:d.toISOString().slice(0,10),done:false});}
 return{subject,date,tasks};
}
function genNotes(topic,text,mode,marks){
 const src=text.trim();
 const sents=src?src.split(/(?<=[.!?])\s+/).filter(Boolean):[];
 const key=sents.slice(0,6).map(s=>'• '+s).join('\n')||'• Add the definition and core idea of '+topic+'.\n• List the main components or steps.\n• Note one worked example.';
 const head='# '+topic+' ('+mode+')\n\n';
 if(mode==='Exam-oriented'){return head+'Answer format: '+marks+' marks\n\nDefinition:\n'+(sents[0]||'Define '+topic+' in one precise sentence.')+'\n\nKey points ('+(marks==='2'?'2':marks==='4'?'4':marks==='6'?'6':'8–10')+'):\n'+key+'\n\nExample / diagram: add one labelled example.\n\nConclusion: summarise '+topic+' in one line.'}
 if(mode==='Concise')return head+key;
 return head+'Introduction\n'+(sents[0]||'Introduce '+topic+' and why it matters.')+'\n\nKey points\n'+key+'\n\nExamples\n• Add a worked example.\n\nSummary\n• '+topic+' in one sentence.\n\nLikely exam questions\n• Define '+topic+'.\n• Explain '+topic+' with an example.';
}
function chatReply(q,notes){
 const w=q.toLowerCase().split(/\W+/).filter(x=>x.length>3);
 const hit=notes.find(n=>w.some(x=>(n.title+n.body).toLowerCase().includes(x)));
 if(hit)return 'From your note “'+hit.title+'”:\n'+hit.body.slice(0,400)+'\n\nSource: your saved notes.';
 return 'No saved note matches this question, and no AI model is connected yet, so I can’t give a general answer. Save notes on this topic and ask again, or connect an AI provider on the server.';
}

/* ---- views ---- */
function render(){
 const r=$('#root');
 if(S.view==='landing')r.innerHTML=landing();
 else if(S.view==='login'||S.view==='register')r.innerHTML=authView();
 else if(S.view==='onboard')r.innerHTML=onboard();
 else r.innerHTML=appView();
 window.scrollTo(0,0);
}
const topnav=()=>`<nav class="top wrap"><a class="logo" href="#home" onclick="go('landing');return false">🎓 AI Study Hub</a><span class="sp"></span>
<a href="#tools" class="link">Study tools</a><a href="#how" class="link">How it works</a>
<button class="btn ghost sm" onclick="go('login')">Log in</button><button class="btn sm" onclick="go('register')">Get started</button></nav>`;
function landing(){return topnav()+`<div class="wrap">
<section class="hero"><div><h1>Less doubt. More confidence.</h1>
<p>Built for exam season: plan your syllabus day by day, get notes in 2, 4, 6 and 10 mark formats, and ask questions from your own notes.</p>
<div class="row" style="margin-top:22px"><button class="btn" onclick="go('register')">Create free account</button><button class="btn ghost" onclick="go('login')">Log in</button></div></div>
<div class="scene" id="scene"><div class="tilt"><div class="note3d">Exam in 12 days</div><div class="badge3d">64%</div><div class="preview" aria-label="Dashboard preview"><b>Engineering Maths – Unit 3</b>
<div class="bar" style="margin:10px 0"><i style="width:64%"></i></div><div class="tag">64% complete · 9 of 14 tasks</div>
<div class="task"><input type="checkbox" checked disabled><span>Learn: Laplace transforms</span></div>
<div class="task"><input type="checkbox" checked disabled><span>Practice questions: Inverse Laplace</span></div>
<div class="task"><input type="checkbox" disabled><span>Learn: Fourier series</span></div></div></div></div></section>
<section class="sec" id="tools"><h2>Study tools</h2><div class="grid3">
<div class="card"><h3>🗺️ Study roadmaps</h3><p>Enter a subject, topics and exam date. Get dated daily tasks and a progress bar.</p></div>
<div class="card"><h3>📝 AI notes</h3><p>Paste your material and pick concise, detailed or exam-oriented notes with 2, 4, 6 or 10 mark formats.</p></div>
<div class="card"><h3>💬 Study chat</h3><p>Ask questions and get answers grounded in the notes you saved.</p></div></div></section>
<section class="sec" id="how"><h2>How it works</h2><ol class="steps"><li>Create your account.</li><li>Choose your course, semester and subjects.</li><li>Generate a roadmap for a subject.</li><li>Generate and save notes for each topic.</li><li>Ask questions in Study chat.</li><li>Tick off tasks and watch progress grow.</li></ol></section></div>
<footer><div class="wrap row"><span>© 2026 AI Study Hub</span><a href="#tools">Features</a><a href="#about">About</a><a href="#privacy">Privacy</a><a href="#terms">Terms</a><a href="#contact">Contact</a></div></footer>`}
function authView(){const reg=S.view==='register';
 return topnav()+`<div class="auth card"><h2>${reg?'Create your account':'Welcome back'}</h2>
<form onsubmit="return submitAuth(event)">
${reg?'<label for="n">Full name</label><input id="n" required>':''}
<label for="e">Email</label><input id="e" type="email" required autocomplete="email">
<label for="p">Password${reg?' (8+ characters)':''}</label><input id="p" type="password" required minlength="${reg?8:1}">
${reg?'<label for="p2">Confirm password</label><input id="p2" type="password" required><label for="st">Education stream</label><select id="st"><option>Diploma</option><option>Undergraduate</option><option>Postgraduate</option><option>Other</option></select>'+regExtra():''}
<div class="err" role="alert">${esc(S.err)}</div>
<button class="btn" style="width:100%">${reg?'Create account':'Log in'}</button></form>
<p class="tag" style="margin-top:14px">${reg?'Have an account? <button class="link" onclick="go(\'login\')">Log in</button>':'New here? <button class="link" onclick="go(\'register\')">Create an account</button>'}<br>Accounts are stored in this browser only.</p></div>`}
async function hash(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function submitAuth(ev){ev.preventDefault();const reg=S.view==='register';
 const email=$('#e').value.trim().toLowerCase(),pw=await hash($('#p').value);
 if(reg){if($('#p').value!==$('#p2').value){S.err='Passwords don’t match.';return render(),false}
  if(DB.users.some(u=>u.email===email)){S.err='That email already has an account. Log in instead.';return render(),false}
  const yr=$('#yr').value,sm=$('#sm').value;DB.users.push({email,name:$('#n').value.trim(),pw,stream:$('#st').value,course:$('#co').value.trim(),yr,sm,year:'Year '+yr+', Semester '+sm});DB.session=email;save();S.err='';S.tab='materials';go('app');}
 else{const u=DB.users.find(u=>u.email===email&&u.pw===pw);if(!u){S.err='Email or password is incorrect.';return render(),false}
  DB.session=email;save();S.err='';S.tab='overview';go('app');}
 return false}
function onboard(){return topnav()+`<div class="auth card"><h2>Tell us what you study</h2><form onsubmit="return finishOnboard(event)">
<label for="c">Course</label><input id="c" required placeholder="B.Tech Computer Engineering">
<label for="y">Year / semester</label><input id="y" required placeholder="Year 2, Semester 4">
<label for="sj">Subjects (comma separated)</label><input id="sj" required placeholder="Maths, DBMS, OS">
<label for="g">Learning goal</label><input id="g" placeholder="Score 80%+ in semester exams">
<label for="l">Explanation language</label><select id="l"><option>English</option><option>Hindi</option><option>Marathi</option></select>
<button class="btn" style="margin-top:18px">Go to dashboard</button></form></div>`}
function finishOnboard(ev){ev.preventDefault();Object.assign(me(),{course:$('#c').value,year:$('#y').value,subjects:$('#sj').value,goal:$('#g').value,lang:$('#l').value});save();S.tab='overview';go('app');return false}
function logout(){DB.session=null;save();go('landing')}
function go(v){S.view=v;S.err='';render()}
function tab(t){S.tab=t;render()}

function appView(){const u=me();if(!u){S.view='landing';return landing()}
 const tabs=[['overview','Overview'],['materials','Course material'],['roadmaps','Roadmaps'],['notes','AI notes'],['chat','Study chat']];
 return `<div class="app"><aside><a class="logo" href="#" onclick="return false">🎓 AI Study Hub</a>
${tabs.map(([k,l])=>`<button class="nav" aria-current="${S.tab===k}" onclick="tab('${k}')">${l}</button>`).join('')}
<button class="nav" onclick="logout()">Log out</button></aside><main>${({overview,materials,roadmaps,notes,chat})[S.tab]()}</main></div>`}
function prog(){const t=D().roadmaps.flatMap(r=>r.tasks);return{all:t.length,done:t.filter(x=>x.done).length}}
function overview(){const u=me(),d=D(),p=prog(),today=new Date().toISOString().slice(0,10);
 const due=d.roadmaps.flatMap(r=>r.tasks.map(t=>({...t,s:r.subject}))).filter(t=>!t.done&&t.due<=today).slice(0,6);
 return `<h2>Hi, ${esc(u.name.split(' ')[0])} 👋</h2><p class="tag">${esc(u.course||u.stream)} · ${esc(u.year||'')}</p>
<div class="stats"><div class="card stat"><b>${(()=>{const n=d.roadmaps.map(r=>r.date).filter(x=>x>=today).sort()[0];return n?Math.ceil((Date.parse(n)-Date.parse(today))/864e5):'–'})()}</b>Days to exam</div><div class="card stat"><b>${p.done}/${p.all}</b>Tasks done</div><div class="card stat"><b>${p.all?Math.round(p.done/p.all*100):0}%</b>Progress</div><div class="card stat"><b>${d.notes.length}</b>Saved notes</div></div>
<div class="card"><h3>Due today or overdue</h3>${due.length?due.map(t=>`<div class="task"><span>${esc(t.t)} <span class="tag">${esc(t.s)}</span></span></div>`).join(''):'<p class="tag">Nothing due, you’re caught up. Create a roadmap to get daily tasks.</p>'}</div>
<div class="row" style="margin-top:16px"><button class="btn" onclick="tab('roadmaps')">Create roadmap</button><button class="btn ghost" onclick="tab('notes')">Generate notes</button><button class="btn ghost" onclick="tab('chat')">Ask a question</button><button class="btn ghost" onclick="tab('materials')">Course material</button></div>`}
function roadmaps(){const d=D();const r=d.roadmaps[S.rm];
 return `<h2>Roadmaps</h2><div class="card"><form onsubmit="return addRm(event)"><div class="two"><div><label for="s">Subject</label><input id="s" required></div><div><label for="dt">Target date</label><input id="dt" type="date" required></div></div>
<label for="tp">Topics (one per line or comma separated)</label><textarea id="tp" required></textarea>
<label for="h">Study hours per day</label><input id="h" type="number" min="1" max="12" value="2"><label for="lv">Current level</label><select id="lv"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select><button class="btn" style="margin-top:14px">Generate roadmap with AI</button><p class="tag">Gemini plans your days, practice and revision. Your API key stays on the server.</p></form></div>
${d.roadmaps.length?`<div class="row" style="margin:16px 0;flex-wrap:wrap">${d.roadmaps.map((x,i)=>`<button class="btn sm ${i===S.rm?'':'ghost'}" onclick="S.rm=${i};render()">${esc(x.subject)}</button>`).join('')}</div>`:'<p class="tag">No roadmaps yet. Fill in the form above.</p>'}
${r?(()=>{const n=r.tasks.filter(t=>t.done).length,pc=Math.round(n/r.tasks.length*100);return `<div class="card"><div class="row"><h3 style="margin:0;flex:1">${esc(r.subject)}</h3><b>${pc}%</b><button class="btn ghost sm" onclick="delRm()">Delete</button></div><div class="bar" style="margin:10px 0"><i style="width:${pc}%"></i></div>${r.summary?`<p class="tag">${esc(r.summary)}</p>`:''}
${r.tasks.map((t,i)=>`<div class="task ${t.done?'done':''}"><input type="checkbox" id="t${i}" ${t.done?'checked':''} onchange="tick(${i})"><span><label for="t${i}" style="display:inline;margin:0;font-weight:400">${esc(t.t)}</label></span><span class="tag" style="flex:none">${t.min?t.min+' min · ':''}${t.due}</span></div>`).join('')}</div>`})():''}`}
async function addRm(ev){ev.preventDefault();const subject=$('#s').value.trim(),topics=$('#tp').value,date=$('#dt').value,hours=$('#h').value;
 const btn=ev.submitter;btn.disabled=true;btn.textContent='Planning…';let r,msg='';
 try{const res=await fetch('/api/roadmap',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subject,topics,date,hours,level:$('#lv').value,course:me().course||'',today:new Date().toISOString().slice(0,10)})});
  const j=await res.json();if(!res.ok)throw new Error(j.error||'Request failed');r={subject,date,summary:j.summary,tasks:j.tasks}}
 catch(e){r=genRoadmap(subject,topics,date,hours);msg='Gemini unavailable ('+e.message+'). Created a basic roadmap instead.'}
 D().roadmaps.push(r);S.rm=D().roadmaps.length-1;save();render();
 if(msg){const el=document.createElement('p');el.className='err';el.textContent=msg;$('main').prepend(el)}return false}
function tick(i){const t=D().roadmaps[S.rm].tasks[i];t.done=!t.done;save();render()}
function delRm(){D().roadmaps.splice(S.rm,1);S.rm=0;save();render()}
function notes(){const d=D();
 return `<h2>AI notes</h2><div class="card"><form onsubmit="return addNote(event)"><label for="nt">Topic</label><input id="nt" required>
<label for="nx">Paste source text (optional)</label><textarea id="nx"></textarea>
<div class="two"><div><label for="nm">Mode</label><select id="nm"><option>Detailed</option><option>Concise</option><option>Exam-oriented</option></select></div>
<div><label for="mk">Marks (exam-oriented)</label><select id="mk"><option>2</option><option>4</option><option selected>6</option><option>10</option></select></div></div>
<button class="btn" style="margin-top:14px">Generate notes</button></form>
<p class="tag">Notes are generated by Gemini through a secure server route. Your API key never reaches the browser.</p></div>
<h3 style="margin-top:22px">Saved notes</h3>
${d.notes.length?'':'<p class="tag">Generated notes appear here.</p>'}
${d.notes.map((n,i)=>`<div class="card" style="margin-bottom:12px"><div class="row"><b style="flex:1">${esc(n.title)}</b><button class="btn ghost sm" onclick="copyNote(${i})">Copy</button><button class="btn ghost sm" onclick="pdfNote(${i})">Save as PDF</button><button class="btn ghost sm" onclick="delNote(${i})">Delete</button></div>
<textarea style="min-height:160px;margin-top:10px" onchange="D().notes[${i}].body=this.value;save()" aria-label="Edit note ${esc(n.title)}">${esc(n.body)}</textarea></div>`).join('')}`}
async function addNote(ev){ev.preventDefault();const t=$('#nt').value.trim(),x=$('#nx').value,m=$('#nm').value,k=$('#mk').value;
 const btn=ev.submitter;btn.disabled=true;btn.textContent='Generating…';let body,ai=true;
 try{const r=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:t,text:x,mode:m,marks:k,language:me().lang||'English',course:me().course||''})});
  const j=await r.json();if(!r.ok)throw new Error(j.error||'Request failed');body=j.notes}
 catch(e){ai=false;body=genNotes(t,x,m,k);alert&&0;S.noteErr='Gemini unavailable ('+e.message+'). Saved a basic version instead.'}
 D().notes.unshift({title:t,body});save();render();
 if(!ai){const el=document.createElement('p');el.className='err';el.textContent=S.noteErr;$('main').prepend(el)}
 return false}
function delNote(i){D().notes.splice(i,1);save();render()}
function copyNote(i){try{navigator.clipboard.writeText(D().notes[i].body)}catch(e){}}
function pdfNote(i){const n=D().notes[i];
 const f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(f);
 const w=f.contentWindow;w.document.open();
 w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(n.title)+'</title><style>@page{margin:18mm}body{font:12pt/1.55 Georgia,serif;color:#111}h1{font-size:20pt}h2{font-size:15pt;margin-top:1.2em}h3{font-size:13pt}table{border-collapse:collapse;margin:8px 0}td,th{border:1px solid #999;padding:4px 8px;text-align:left}li{margin:2px 0}</style></head><body>'+mdToHtml(n.body)+'</body></html>');
 w.document.close();w.onafterprint=()=>f.remove();
 setTimeout(()=>{w.focus();w.print();setTimeout(()=>f.remove(),60000)},300)}
function mdInline(t){return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`([^`]+)`/g,'<code>$1</code>')}
function mdToHtml(src){const L=String(src).split('\n');let o='',list=false,tbl=[];
 const endList=()=>{if(list){o+='</ul>';list=false}};
 const endTbl=()=>{if(tbl.length){const rows=tbl.filter(r=>!/^\s*\|?[\s:|-]+\|?\s*$/.test(r)).map(r=>r.trim().replace(/^\||\|$/g,'').split('|'));
  o+='<table>'+rows.map((c,i)=>'<tr>'+c.map(x=>(i?'<td>':'<th>')+mdInline(x.trim())+(i?'</td>':'</th>')).join('')+'</tr>').join('')+'</table>';tbl=[]}};
 for(const line of L){
  if(/^\s*\|/.test(line)){endList();tbl.push(line);continue}endTbl();
  let m;
  if(m=line.match(/^(#{1,3})\s+(.*)/)){endList();o+='<h'+m[1].length+'>'+mdInline(m[2])+'</h'+m[1].length+'>'}
  else if(m=line.match(/^\s*[-*•]\s+(.*)/)){if(!list){o+='<ul>';list=true}o+='<li>'+mdInline(m[1])+'</li>'}
  else if(!line.trim()){endList()}
  else{endList();o+='<p>'+mdInline(line)+'</p>'}}
 endList();endTbl();return o}
function relevantNotes(q,notes){const w=q.toLowerCase().split(/\W+/).filter(x=>x.length>3);
 return notes.map(n=>({n,sc:w.filter(x=>(n.title+' '+n.body).toLowerCase().includes(x)).length})).filter(x=>x.sc>0).sort((a,b)=>b.sc-a.sc).slice(0,4).map(x=>({title:x.n.title,body:x.n.body.slice(0,2500)}))}
function chat(){const d=D();
 return `<h2>Study chat</h2><p class="tag">Powered by Gemini. It uses your saved notes when they’re relevant and says when it’s using general knowledge.</p>
<div class="chat" aria-live="polite">${d.chat.length?d.chat.map((m,i)=>m.r==='u'?`<div class="msg u">${esc(m.c)}</div>`:`<div class="msg a" style="white-space:normal">${mdToHtml(m.c)}<div style="margin-top:8px"><button class="btn ghost sm" onclick="chatToNote(${i})">Save as note</button></div></div>`).join(''):'<p class="tag">Ask anything about your subjects.</p>'}${S.busy?'<div class="msg a">Thinking…</div>':''}</div>
<form class="row" onsubmit="return ask(event)"><input id="q" placeholder="Ask a question" required aria-label="Your question" ${S.busy?'disabled':''}><button class="btn" ${S.busy?'disabled':''}>Send</button></form>
${d.chat.length?'<button class="btn ghost sm" style="margin-top:10px" onclick="D().chat=[];save();render()">Clear chat</button>':''}`}
async function ask(ev){ev.preventDefault();const q=$('#q').value.trim();if(!q||S.busy)return false;const d=D();
 d.chat.push({r:'u',c:q});S.busy=true;save();render();let reply,note='';
 try{const msgs=d.chat.slice(-10).map(m=>({role:m.r==='u'?'user':'model',text:m.c}));
  const res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:msgs,notes:relevantNotes(q,d.notes),course:me().course||'',language:me().lang||'English'})});
  const j=await res.json();if(!res.ok)throw new Error(j.error||'Request failed');reply=j.reply}
 catch(e){reply=chatReply(q,d.notes);note='\n\n(Gemini unavailable: '+e.message+')'}
 d.chat.push({r:'a',c:reply+note});S.busy=false;save();render();return false}
function chatToNote(i){const d=D();d.notes.unshift({title:(d.chat[i-1]?d.chat[i-1].c:'Chat answer').slice(0,60),body:d.chat[i].c});save();tab('notes')}
const COURSES=['B.Tech Computer Engineering','B.Tech Information Technology','B.Tech Mechanical Engineering','B.Tech Civil Engineering','B.Tech Electrical Engineering','B.Tech Electronics & Telecommunication','BCA','MCA','B.Sc Computer Science','B.Com','BBA','MBA','Diploma in Engineering'];
const optN=(n,p,sel)=>Array.from({length:n},(_,i)=>`<option value="${i+1}"${String(sel)===String(i+1)?' selected':''}>${p} ${i+1}</option>`).join('');
function regExtra(){return `<label for="co">Course</label><input id="co" list="cl" required placeholder="B.Tech Computer Engineering"><datalist id="cl">${COURSES.map(c=>`<option value="${c}">`).join('')}</datalist><div class="two"><div><label for="yr">Year</label><select id="yr">${optN(5,'Year')}</select></div><div><label for="sm">Semester</label><select id="sm">${optN(10,'Semester')}</select></div></div>`}
const q=encodeURIComponent;
function links(sub,course){const k=q(sub+' '+course);return [['Video lectures','https://www.youtube.com/results?search_query='+k+'+lecture'],['Notes (PDF)','https://www.google.com/search?q='+k+'+notes+filetype%3Apdf'],['Previous papers','https://www.google.com/search?q='+k+'+previous+year+question+papers'],['NPTEL','https://www.google.com/search?q='+q(sub)+'+NPTEL']]}
function materials(){const u=me(),m=D().mat;
 return `<h2>Course material</h2><div class="card"><form onsubmit="return findMat(event)"><label for="mc">Course</label><input id="mc" list="cl" required value="${esc(u.course||'')}"><datalist id="cl">${COURSES.map(c=>`<option value="${c}">`).join('')}</datalist>
<div class="two"><div><label for="my">Year</label><select id="my">${optN(5,'Year',u.yr||1)}</select></div><div><label for="ms">Semester</label><select id="ms">${optN(10,'Semester',u.sm||1)}</select></div></div>
<label for="mu">University (optional, gives a closer syllabus)</label><input id="mu" value="${esc(u.uni||'')}">
<button class="btn" style="margin-top:14px" ${S.busy?'disabled':''}>${S.busy?'Searching…':'Find my material'}</button>
<p class="tag">Gemini searches the web for your semester’s subjects. Always check the result against your official syllabus.</p><div class="err" role="alert">${esc(S.err)}</div></form></div>
${m?`<h3 style="margin-top:24px">${esc(m.for)}</h3>${m.note?`<p class="tag">${esc(m.note)}</p>`:''}
${m.subjects.map(s=>`<div class="card" style="margin-bottom:16px"><h3>${esc(s.name)}</h3>
<div>${s.topics.map(t=>`<span class="chip">${esc(t)}</span>`).join('')}</div>
${s.books.length?`<p class="tag"><b>Books and courses:</b> ${s.books.map(esc).join(' · ')}</p>`:''}
<div>${links(s.name,u.course||'').map(([l,h])=>`<a class="res" href="${h}" target="_blank" rel="noopener">${l} ↗</a>`).join('')}</div></div>`).join('')}
${m.sources&&m.sources.length?`<p class="tag"><b>Sources Google Search used:</b> ${m.sources.map(x=>`<a href="${esc(x.uri)}" target="_blank" rel="noopener">${esc(x.title)}</a>`).join(' · ')}</p>`:''}`:'<p class="tag" style="margin-top:16px">Pick your course, year and semester, then press the button.</p>'}`}
async function findMat(ev){ev.preventDefault();const u=me();u.course=$('#mc').value.trim();u.yr=$('#my').value;u.sm=$('#ms').value;u.uni=$('#mu').value.trim();u.year='Year '+u.yr+', Semester '+u.sm;
 S.busy=true;S.err='';save();render();
 try{const r=await fetch('/api/materials',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({course:u.course,year:u.yr,sem:u.sm,university:u.uni})});const j=await r.json();if(!r.ok)throw new Error(j.error||'Request failed');D().mat={...j,for:u.course+' · '+u.year}}
 catch(e){S.err='Could not fetch material: '+e.message}
 S.busy=false;save();render();return false}

document.addEventListener('mousemove',e=>{const sc=e.target.closest&&e.target.closest('#scene');if(!sc||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const r=sc.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;sc.firstChild.style.transform='rotateY('+(-18+x*16)+'deg) rotateX('+(8-y*12)+'deg)'});
render();
/* Single-module app. Search "@S:" to jump: imports, defaults, state, utils, auth, data, filters, cards, table, render, dialogs, form, todos, tags, events */
// @S:imports
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {initializeFirestore,persistentLocalCache,collection,doc,onSnapshot,setDoc,deleteDoc} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";
const fb=initializeApp(firebaseConfig),auth=getAuth(fb),db=initializeFirestore(fb,{localCache:persistentLocalCache()});

// @S:defaults  (edit default tags / statuses here)
const DEFAULT_TAGS=[["🌳","גינה"],["🪴","מרפסת"],["🛡️","מקלט"],["🧱","ממ״ד"],["🚽","2+ שירותים"],["✨","משופצת"],["🛏️","הרבה חדרים"],["🏢","קומה גבוהה"],["🚗","חניה"],["🛗","מעלית"]].map(([emoji,label],i)=>({id:"d"+i,emoji,label}));
const STATUSES=["חדש","מעניין","ביקרתי","בהתלבטות","נפסל"];

// @S:state
const S={user:null,apts:[],tags:DEFAULT_TAGS,view:"cards",sort:"rating",q:"",status:"",filter:new Set(),editing:null,rating:0,todos:[],ftags:new Set(),unsub:[],loaded:false,stagger:true};

// @S:utils
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nf=n=>n==null||n===""||isNaN(n)?"—":Number(n).toLocaleString("he-IL",{maximumFractionDigits:1});
const num=v=>v===""||v==null?null:Number(v);
const pps=a=>a.price&&a.size?Math.round(a.price/a.size):null;
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36);
/* toast lives in the top layer (popover) so it shows above open dialogs; optional undo action */
const toast=(m,act)=>{const t=$("#toast");clearTimeout(toast.t);clearTimeout(toast.h);
  const s=document.createElement("span");s.textContent=m;t.replaceChildren(s);
  if(act){const b=document.createElement("button");b.type="button";b.textContent=act.label;b.onclick=()=>{act.fn();hide()};t.append(b)}
  if(t.showPopover&&!t.matches(":popover-open"))t.showPopover();
  void t.offsetWidth;t.classList.add("show");
  function hide(){clearTimeout(toast.t);t.classList.remove("show");toast.h=setTimeout(()=>{try{t.hidePopover?.()}catch{}},220)}
  toast.t=setTimeout(hide,act?5000:2600)};
const tagOf=id=>S.tags.find(t=>t.id===id);
const stars=n=>`<span class="stars" aria-label="דירוג ${n||0} מתוך 5">${[1,2,3,4,5].map(i=>`<span class="${i<=n?"on":""}">★</span>`).join("")}</span>`;
const stat=s=>`<span class="st" data-st="${Math.max(0,STATUSES.indexOf(s||"חדש"))}">${esc(s||"חדש")}</span>`;
const PH=`<svg class="ph-art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M0 270H400M50 270V150l60-44 60 44v120M110 270v-60M80 190h60M210 270V90h100v180M230 130h16M274 130h16M230 180h16M274 180h16M230 230h16M274 230h16M330 270V170h56v100"/></svg>`;
const TRASH=`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>`;
const filtersOn=()=>!!(S.q.trim()||S.status||S.filter.size);

// @S:auth
let signup=false;
const AERR={"auth/invalid-credential":"אימייל או סיסמה שגויים","auth/email-already-in-use":"האימייל כבר רשום, נסו להתחבר","auth/weak-password":"הסיסמה חלשה (לפחות 6 תווים)","auth/invalid-email":"כתובת אימייל לא תקינה","auth/popup-closed-by-user":""};
$("#gbtn").onclick=()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(e=>$("#autherr").textContent=AERR[e.code]??"ההתחברות נכשלה");
$("#authtoggle").onclick=()=>{signup=!signup;$("#authsubmit").textContent=signup?"הרשמה":"כניסה";$("#authtoggle").textContent=signup?"יש לי חשבון, כניסה":"אין לי חשבון, הרשמה";$("#pass").autocomplete=signup?"new-password":"current-password"};
$("#authform").onsubmit=async e=>{e.preventDefault();const em=$("#email").value.trim(),pw=$("#pass").value,b=$("#authsubmit");$("#autherr").textContent="";b.disabled=true;
  try{await (signup?createUserWithEmailAndPassword:signInWithEmailAndPassword)(auth,em,pw)}catch(x){$("#autherr").textContent=AERR[x.code]??"שגיאה, נסו שוב"}finally{b.disabled=false}};
$("#logout").onclick=()=>signOut(auth);
onAuthStateChanged(auth,u=>{S.user=u;S.unsub.forEach(f=>f());S.unsub=[];S.loaded=false;S.stagger=true;
  $("#boot").hidden=true;
  $("#auth").hidden=!!u;$("#dash").hidden=!u;$("#userbox").hidden=!u;
  if(u){$("#uname").textContent=u.displayName||u.email;render();subscribe()}else{S.apts=[]}});

// @S:data  (Firestore: apt_finder_users/{uid}/apartments/{id}, apt_finder_users/{uid}/meta/tags {list})
const aCol=()=>collection(db,"apt_finder_users",S.user.uid,"apartments");
const tDoc=()=>doc(db,"apt_finder_users",S.user.uid,"meta","tags");
function subscribe(){
  S.unsub.push(onSnapshot(aCol(),s=>{S.apts=s.docs.map(d=>({...d.data(),id:d.id}));S.loaded=true;render()},()=>{S.loaded=true;render();toast("שגיאת סנכרון")}));
  S.unsub.push(onSnapshot(tDoc(),s=>{if(s.exists())S.tags=s.data().list;else{S.tags=DEFAULT_TAGS;saveTags()}render()}));
}
const saveTags=()=>{render();if(S.user)setDoc(tDoc(),{list:S.tags}).catch(()=>toast("שמירת התגיות נכשלה"))};
function saveApt(a){const i=S.apts.findIndex(x=>x.id===a.id);i<0?S.apts.push(a):S.apts[i]=a;render();
  setDoc(doc(db,"apt_finder_users",S.user.uid,"apartments",a.id),a).catch(()=>toast("השמירה נכשלה"))}
function delApt(id){S.apts=S.apts.filter(a=>a.id!==id);render();deleteDoc(doc(db,"apt_finder_users",S.user.uid,"apartments",id)).catch(()=>toast("המחיקה נכשלה"))}

// @S:filters
function visible(){
  const q=S.q.trim().toLowerCase();
  const r=S.apts.filter(a=>(!q||[a.title,a.hood,a.notes].join(" ").toLowerCase().includes(q))&&(!S.status||a.status===S.status)&&[...S.filter].every(t=>(a.tags||[]).includes(t)));
  const by={rating:(a,b)=>(b.rating||0)-(a.rating||0),ppsqm:(a,b)=>(pps(a)??1e9)-(pps(b)??1e9),price:(a,b)=>(a.price??1e12)-(b.price??1e12),size:(a,b)=>(b.size||0)-(a.size||0),new:(a,b)=>(b.created||0)-(a.created||0)};
  return r.sort(by[S.sort]);
}

// @S:cards
function card(a,bestId,i=0){
  const p=pps(a),emo=(a.tags||[]).map(tagOf).filter(Boolean);
  return `<article class="card ${a.status==="נפסל"?"is-out":""}" style="--i:${Math.min(i,8)}" data-id="${a.id}" tabindex="0" role="button" aria-label="עריכת ${esc(a.title)}">
  <div class="ph">${PH}${a.image?`<img src="${esc(a.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('in')">`:""}${stat(a.status)}${a.id===bestId?`<span class="best">הכי משתלם למ״ר</span>`:""}</div>
  <div class="cb"><div class="crow"><span class="price">${a.price?nf(a.price)+"<small>₪</small>":"—"}</span>${stars(a.rating)}</div>
  ${p?`<div class="pp">${nf(p)} ₪ למ״ר</div>`:""}
  <h3>${esc(a.title)}</h3>
  ${a.hood?`<div class="hood">${esc(a.hood)}</div>`:""}
  <div class="facts"><span><b>${nf(a.size)}</b> מ״ר</span><span><b>${nf(a.rooms)}</b> חדרים</span><span>קומה <b>${nf(a.floor)}</b></span></div>
  ${emo.length?`<div class="emo">${emo.map(t=>`<span title="${esc(t.label)}" aria-label="${esc(t.label)}">${esc(t.emoji)}</span>`).join("")}</div>`:""}
  ${a.notes?`<div class="note">${esc(a.notes)}</div>`:""}
  ${(a.todos||[]).length?`<div class="tdc" aria-label="משימות שהושלמו">☑ ${a.todos.filter(t=>t.done).length}/${a.todos.length} משימות</div>`:""}
  ${a.link?`<a class="lnk" href="${esc(a.link)}" target="_blank" rel="noopener">למודעה ↗</a>`:""}</div></article>`}
const skel=()=>Array.from({length:6},()=>`<div class="skel" aria-hidden="true"><i></i><b></b><b></b></div>`).join("");

// @S:table
function table(rows,bestId){
  const maxR=Math.max(0,...rows.map(a=>a.rating||0));
  return `<div class="tw"><table><thead><tr><th>דירה</th><th>שכונה</th><th>סטטוס</th><th>מחיר</th><th>מ״ר</th><th>₪/מ״ר</th><th>חדרים</th><th>קומה</th><th>דירוג</th><th>תגיות</th><th></th></tr></thead><tbody>${rows.map(a=>`<tr data-id="${a.id}" tabindex="0"><td><b>${esc(a.title)}</b></td><td>${esc(a.hood)}</td><td>${stat(a.status)}</td><td>${nf(a.price)}</td><td>${nf(a.size)}</td><td class="${a.id===bestId?"win":""}">${nf(pps(a))}</td><td>${nf(a.rooms)}</td><td>${nf(a.floor)}</td><td class="${a.rating&&a.rating===maxR?"win":""}">${stars(a.rating)}</td><td>${(a.tags||[]).map(tagOf).filter(Boolean).map(t=>t.emoji).join(" ")}</td><td>${a.link?`<a href="${esc(a.link)}" target="_blank" rel="noopener">קישור</a>`:""}</td></tr>`).join("")}</tbody></table></div>`}

// @S:render
function fillStatus(){$("#statusf").innerHTML=`<option value="">כל הסטטוסים</option>`+STATUSES.map(s=>`<option>${s}</option>`).join("")}
fillStatus();
function render(){
  if(!S.user)return;
  const rows=visible(),withP=rows.filter(pps),bestA=withP.length?withP.reduce((m,a)=>pps(a)<pps(m)?a:m):null,best=withP.length>1?bestA.id:null;
  const L=$("#list"),stag=S.stagger&&S.loaded,on=filtersOn();
  L.className=(S.view==="cards"||!S.loaded?"cards":"")+(stag?" stag":"");
  L.setAttribute("aria-busy",String(!S.loaded));
  L.innerHTML=!S.loaded?skel()
    :!S.apts.length?`<div class="empty"><b>עוד אין דירות</b>הוסיפו את הדירה הראשונה כדי להתחיל להשוות<button class="btn primary" type="button" data-add>＋ דירה חדשה</button></div>`
    :!rows.length?`<div class="empty"><b>אין תוצאות</b>נסו לשנות או לנקות את הסינון<button class="btn" type="button" data-clear>נקה סינון</button></div>`
    :S.view==="cards"?rows.map((a,i)=>card(a,best,i)).join(""):table(rows,best);
  if(stag)S.stagger=false;
  $("#tagfilter").innerHTML=(on?`<button class="chip clear" type="button" data-clear>✕ נקה סינון</button>`:"")+S.tags.map(t=>`<button class="chip" type="button" data-tag="${t.id}" aria-pressed="${S.filter.has(t.id)}">${esc(t.emoji)} ${esc(t.label)}</button>`).join("");
  const avg=withP.length?Math.round(withP.reduce((s,a)=>s+pps(a),0)/withP.length):null;
  const pend=rows.filter(a=>a.status==="בהתלבטות").length;
  $("#kpis").innerHTML=[[rows.length,"דירות ברשימה"],[avg?nf(avg)+" ₪":"—","ממוצע למ״ר"],[bestA?nf(pps(bestA))+" ₪":"—","הנמוך ביותר למ״ר"],[pend,"בהתלבטות"]].map(([v,l])=>`<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join("");
  if($("#statusf").value!==S.status)$("#statusf").value=S.status;
  $("#vcards").setAttribute("aria-pressed",S.view==="cards");$("#vtable").setAttribute("aria-pressed",S.view==="table");
  if($("#dlg").open)drawFormTags();
  if($("#tdlg").open&&!$("#tdlg").contains(document.activeElement))drawTagRows();
}

// @S:dialogs  (animated close, swipe-down sheet on phones)
function closeDlg(d){
  if(!d.open||d.classList.contains("closing"))return;
  let tm;const fin=()=>{clearTimeout(tm);d.classList.remove("closing");d.style.transform=d.style.transition="";if(d.open)d.close()};
  d.classList.add("closing");
  d.addEventListener("animationend",e=>{if(e.target===d)fin()},{once:true});
  tm=setTimeout(fin,400);
}
function sheet(d){
  const h=$("header",d),mob=()=>matchMedia("(max-width:640px)").matches;let y0=0,t0=0,dy=0,on=false;
  h.addEventListener("pointerdown",e=>{if(!mob()||e.target.closest("button"))return;on=true;y0=e.clientY;t0=e.timeStamp;dy=0;h.setPointerCapture(e.pointerId);d.style.transition="none"});
  h.addEventListener("pointermove",e=>{if(!on)return;const r=e.clientY-y0;dy=r>0?r:r/8;d.style.transform=`translateY(${dy}px)`});
  const end=e=>{if(!on)return;on=false;const v=dy/Math.max(1,e.timeStamp-t0);
    if(dy>110||(v>.11&&dy>24))closeDlg(d);else{d.style.transition="transform 300ms var(--ease-drawer)";d.style.transform=""}};
  h.addEventListener("pointerup",end);h.addEventListener("pointercancel",end);
}
["#dlg","#tdlg"].forEach(s=>{const d=$(s);sheet(d);d.addEventListener("cancel",e=>{e.preventDefault();closeDlg(d)})});
$("#tdlg").addEventListener("click",e=>{if(e.target===e.currentTarget)closeDlg(e.currentTarget)});

// @S:form
const F=()=>$("#aform");
function drawStars(){$("#stars").innerHTML=[1,2,3,4,5].map(i=>`<button type="button" class="star ${i<=S.rating?"on":""}" data-s="${i}" aria-label="${i} כוכבים">★</button>`).join("")}
function drawFormTags(){$("#formtags").innerHTML=S.tags.map(t=>`<button type="button" class="chip" data-ft="${t.id}" aria-pressed="${S.ftags.has(t.id)}">${esc(t.emoji)} ${esc(t.label)}</button>`).join("")}
function drawTodos(){const n=S.todos.length;
  $("#todolist").innerHTML=S.todos.map(t=>`<li class="todo ${t.done?"done":""}" data-tid="${t.id}"><input type="checkbox" class="tchk" ${t.done?"checked":""} aria-label="סימון משימה כבוצעה"><input class="ttext" value="${esc(t.text)}" autocomplete="off" enterkeyhint="next" aria-label="משימה"><button type="button" class="x" data-td aria-label="מחיקת משימה">✕</button></li>`).join("");
  todoCount()}
function todoCount(){const n=S.todos.length;$("#todocount").textContent=n?`${S.todos.filter(t=>t.done).length}/${n}`:""}
function addTodo(){const i=$("#todonew"),v=i.value.trim();if(!v)return i.focus();S.todos.push({id:uid(),text:v,done:false});i.value="";drawTodos();i.focus()}
function collectTodos(){const l=S.todos.map(t=>({id:t.id,text:t.text.trim(),done:!!t.done})).filter(t=>t.text),p=$("#todonew").value.trim();if(p)l.push({id:uid(),text:p,done:false});return l}
function liveP(){const p=pps({price:num(F().price.value),size:num(F().size.value)});$("#live").textContent=p?`מחיר למ״ר: ${nf(p)} ₪`:""}
function openForm(id){
  const a=S.apts.find(x=>x.id===id)||{};S.editing=a.id||null;S.rating=a.rating||0;S.ftags=new Set(a.tags||[]);S.todos=(a.todos||[]).map(t=>({...t}));
  const f=F();f.reset();["title","hood","link","image","notes"].forEach(k=>f[k].value=a[k]||"");
  ["price","size","rooms","floor"].forEach(k=>f[k].value=a[k]??"");
  f.status.innerHTML=STATUSES.map(s=>`<option ${s===(a.status||"חדש")?"selected":""}>${s}</option>`).join("");
  $("#dtitle").textContent=id?"עריכת דירה":"דירה חדשה";$("#del").hidden=!id;
  drawStars();drawFormTags();drawTodos();liveP();$("#dlg").showModal();$("#dlg").scrollTop=0;
}
F().onsubmit=e=>{e.preventDefault();const f=F();
  if(!f.title.value.trim()){f.title.focus();return toast("חסרה כתובת או שם")}
  saveApt({id:S.editing||uid(),created:(S.apts.find(x=>x.id===S.editing)||{}).created||Date.now(),title:f.title.value.trim(),hood:f.hood.value.trim(),status:f.status.value,link:f.link.value.trim(),image:f.image.value.trim(),
    price:num(f.price.value),size:num(f.size.value),rooms:num(f.rooms.value),floor:num(f.floor.value),rating:S.rating,tags:[...S.ftags],notes:f.notes.value.trim(),todos:collectTodos()});
  closeDlg($("#dlg"))};
$("#del").onclick=()=>{const a=S.apts.find(x=>x.id===S.editing);if(!a)return;delApt(a.id);closeDlg($("#dlg"));toast("הדירה נמחקה",{label:"ביטול",fn:()=>saveApt(a)})};
F().addEventListener("input",liveP);

// @S:todos  (checklist inside the apartment dialog; saved as apartment.todos [{id,text,done}])
$("#todoadd").onclick=addTodo;
$("#todonew").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();addTodo()}};
$("#todolist").onkeydown=e=>{if(e.key==="Enter"&&e.target.classList.contains("ttext")){e.preventDefault();$("#todonew").focus()}};
$("#todolist").addEventListener("input",e=>{if(!e.target.classList.contains("ttext"))return;const r=e.target.closest("[data-tid]"),t=S.todos.find(x=>x.id===r.dataset.tid);if(t)t.text=e.target.value});
$("#todolist").addEventListener("change",e=>{if(!e.target.classList.contains("tchk"))return;const r=e.target.closest("[data-tid]"),t=S.todos.find(x=>x.id===r.dataset.tid);if(!t)return;t.done=e.target.checked;r.classList.toggle("done",t.done);todoCount()});
$("#todolist").addEventListener("click",e=>{const b=e.target.closest("[data-td]");if(!b)return;const id=b.closest("[data-tid]").dataset.tid;S.todos=S.todos.filter(x=>x.id!==id);drawTodos();$("#todonew").focus()});

// @S:tags  (custom tag manager: add / edit / delete)
function drawTagRows(){$("#tagrows").innerHTML=S.tags.map(t=>`<div class="trow" data-id="${t.id}"><input value="${esc(t.emoji)}" data-k="emoji" maxlength="8" aria-label="אימוג'י"><input value="${esc(t.label)}" data-k="label" enterkeyhint="done" aria-label="שם התגית"><button class="btn danger" type="button" data-deltag aria-label="מחיקת תגית">${TRASH}</button></div>`).join("")}
$("#tagmgr").onclick=()=>{drawTagRows();$("#tdlg").showModal()};
$("#tagadd").onclick=()=>{S.tags=[...S.tags,{id:uid(),emoji:"⭐",label:"תגית חדשה"}];saveTags();drawTagRows();const r=$("#tagrows").lastElementChild.querySelectorAll("input")[1];r.focus();r.select();r.scrollIntoView({block:"nearest"})};
$("#tagrows").addEventListener("change",e=>{const id=e.target.closest(".trow").dataset.id,k=e.target.dataset.k;S.tags=S.tags.map(t=>t.id===id?{...t,[k]:e.target.value.trim()||t[k]}:t);saveTags()});
$("#tagrows").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("input"))e.target.blur()});
$("#tagrows").addEventListener("click",e=>{if(!e.target.closest("[data-deltag]"))return;const id=e.target.closest(".trow").dataset.id;
  if(!confirm("למחוק את התגית? היא תוסר מכל הדירות."))return;
  S.tags=S.tags.filter(t=>t.id!==id);S.filter.delete(id);S.apts.forEach(a=>{if((a.tags||[]).includes(id))saveApt({...a,tags:a.tags.filter(x=>x!==id)})});saveTags();drawTagRows()});

// @S:events
$("#add").onclick=()=>openForm();$("#add2").onclick=()=>openForm();
$("#q").oninput=e=>{S.q=e.target.value;render()};
$("#sort").onchange=e=>{S.sort=e.target.value;render()};
$("#statusf").onchange=e=>{S.status=e.target.value;render()};
$("#vcards").onclick=()=>{if(S.view==="cards")return;S.view="cards";S.stagger=true;render()};
$("#vtable").onclick=()=>{if(S.view==="table")return;S.view="table";S.stagger=true;render()};
$("#tagfilter").onclick=e=>{const b=e.target.closest("[data-tag]");if(!b)return;S.filter.has(b.dataset.tag)?S.filter.delete(b.dataset.tag):S.filter.add(b.dataset.tag);render()};
$("#formtags").onclick=e=>{const b=e.target.closest("[data-ft]");if(!b)return;S.ftags.has(b.dataset.ft)?S.ftags.delete(b.dataset.ft):S.ftags.add(b.dataset.ft);drawFormTags()};
$("#stars").onclick=e=>{const b=e.target.closest("[data-s]");if(!b)return;const v=+b.dataset.s;S.rating=S.rating===v?0:v;drawStars()};
const open=e=>{if(e.target.closest("a,button"))return;const r=e.target.closest("[data-id]");if(r)openForm(r.dataset.id)};
$("#list").onclick=open;$("#list").onkeydown=e=>{if((e.key==="Enter"||e.key===" ")&&e.target.dataset.id){e.preventDefault();open(e)}};
document.addEventListener("click",e=>{
  const c=e.target.closest("[data-close]");if(c)return closeDlg(c.closest("dialog"));
  if(e.target.closest("[data-clear]")){S.q="";S.status="";S.filter.clear();$("#q").value="";render()}
  else if(e.target.closest("[data-add]"))openForm();
});
document.addEventListener("error",e=>{if(e.target.tagName==="IMG")e.target.remove()},true);

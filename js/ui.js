// Notes auto-height + accent color picker. Load with <script src="js/ui.js" defer>
(()=>{
const dlg=document.querySelector("#dlg"),notes=document.querySelector("#aform textarea[name=notes]");
const fit=()=>{const y=dlg.scrollTop;notes.style.height="auto";notes.style.height=notes.scrollHeight+2+"px";dlg.scrollTop=y};
new MutationObserver(()=>dlg.open&&fit()).observe(dlg,{attributes:true,attributeFilter:["open"]});
notes.addEventListener("input",fit);
dlg.addEventListener("click",e=>{if(e.target.closest(".ed-date"))fit()});
addEventListener("resize",()=>dlg.open&&fit());

const pick=document.createElement("input");
pick.type="color";pick.id="accent";pick.title="צבע הדגשה";pick.setAttribute("aria-label","צבע הדגשה");
const paint=c=>document.documentElement.style.setProperty("--accent",c);
let saved;try{saved=localStorage.getItem("accent")}catch{}
pick.value=saved||"#3157d5";
if(saved)paint(saved);
pick.addEventListener("input",()=>{paint(pick.value);try{localStorage.setItem("accent",pick.value)}catch{}});
const wrap=document.createElement("label");wrap.id="accentbtn";wrap.append(pick,"צבע");
document.querySelector("#userbox").prepend(wrap);
})();

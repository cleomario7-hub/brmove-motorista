/* BRMove: entrar com biometria (digital, rosto ou PIN do celular).
   Serve para o app Cliente e o app Motorista. Precisa do plugin @capgo/capacitor-native-biometric.
   Carregue DEPOIS do script principal do index.html.
   O app não recebe nem guarda digital ou rosto: o Android só responde se confirmou ou não.
   Sem o plugin, sem biometria cadastrada no celular ou no navegador, nada muda no app. */
(function(){
  'use strict';
  if(!NATIVE)return;
  const P=plug('NativeBiometric');
  if(!P)return;

  const SERVER='brmove-sessao',KEY='bio',NO='bioNo';
  const DRIVER=typeof approved!=='undefined';
  let available=false,busyBio=false,expired=false;

  // S = {id, name, saved}: de quem é a biometria neste aparelho e se há sessão guardada
  let S=null;
  try{S=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
  const keep=v=>{S=v;v?localStorage.setItem(KEY,JSON.stringify(v)):localStorage.removeItem(KEY)};

  function info(t){
    try{
      const b=t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b),c=>c.charCodeAt(0))));
    }catch(e){return {}}
  }
  const old=t=>{const x=info(t).exp;return !!x&&x*1000<Date.now()};

  // ---------- cofre do Android (Keystore) ----------
  const wipe=()=>P.deleteCredentials({server:SERVER}).catch(()=>{});
  async function store(t){
    await wipe(); // chave nova a cada gravação
    await P.setCredentials({server:SERVER,username:'u',password:t});
    const c=await P.getCredentials({server:SERVER});
    if(!c||c.password!==t)throw new Error('cofre');
    const i=info(t);
    keep({id:i.id,name:i.name||'',saved:true});
    localStorage.removeItem('t'); // com a biometria ativa, a sessão fica só no cofre
  }
  const ask=subtitle=>P.verifyIdentity({
    title:'BRMove',subtitle,negativeButtonText:'Usar senha',maxAttempts:5,
    useFallback:true,allowedBiometryTypes:[6,7] // biometria ou PIN do aparelho
  });
  const cancelled=e=>['15','16'].includes(String(e&&e.code));

  // ---------- ações ----------
  async function enable(){
    if(busyBio||!token)return;busyBio=true;
    const t=token;
    try{
      await ask('Confirme para ativar a biometria');
      if(token!==t)return;
      try{await store(t)}catch(e){await wipe();keep(null);localStorage.setItem('t',t);throw e}
      localStorage.removeItem(NO);
      toast('Biometria ativada!');
    }catch(e){if(!cancelled(e))toast('Não foi possível ativar a biometria')}
    finally{busyBio=false;closeBox();paint()}
  }
  async function disable(){
    if(busyBio)return;
    await wipe();keep(null);
    if(token){localStorage.setItem('t',token);localStorage.setItem(NO,String(info(token).id))}
    closeBox();toast('Biometria desativada');
    token?paint():render();
  }
  async function enter(){
    if(busyBio||token||!S||!S.saved)return;busyBio=true;
    try{
      try{await ask('Confirme para entrar')}
      catch(e){if(!cancelled(e))toast('Não confirmado. Tente de novo ou use e-mail e senha.');return}
      let t=null;
      try{t=(await P.getCredentials({server:SERVER})).password}catch(e){}
      if(token)return;
      if(!t||old(t)){
        await wipe();keep({id:S.id,name:S.name,saved:false});
        toast('Sua sessão venceu. Entre com e-mail e senha.');render();return;
      }
      token=t;byPassword=false;
      if(DRIVER){approved=null;tab='home'}else tab='new';
      render();
    }finally{busyBio=false}
  }

  // ---------- telas ----------
  const IC=s=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M4.5 9.5a8 8 0 0 1 15 0"/><path d="M4 14.5V13a8 8 0 0 1 .1-1.2"/><path d="M20 13v1.5a20 20 0 0 1-.4 3"/><path d="M7.5 18.5c.4-1.7.5-3.5.5-5.5a4 4 0 0 1 8 0c0 2.8-.3 5.3-1 7.5"/><path d="M12 13c0 3.200-.4 5.900-1.300 8.200"/></svg>`;
  const box=document.createElement('div');
  box.id='bioBox';
  box.style.cssText='position:fixed;inset:0;z-index:5000;background:#0008;display:none;align-items:center;justify-content:center;padding:20px';
  box.onclick=e=>{if(e.target===box)closeBox()};
  document.body.appendChild(box);
  function closeBox(){box.style.display='none';box.innerHTML=''}
  function openBox(offer){
    const on=!!(S&&S.saved);
    box.innerHTML=`<div class="card" role="dialog" aria-modal="true" style="max-width:380px;width:100%;margin:0;box-sizing:border-box;text-align:center">
      <div style="color:var(--r);margin:4px 0 8px">${IC(56)}</div>
      <h2>${on?'Biometria ativada':'Entrar com biometria?'}</h2>
      <p style="margin:0 0 10px;color:var(--mut)">${on?'Você entra no app com a digital, o rosto ou o PIN deste celular.':'Entre mais rápido, sem digitar a senha. Sua digital e seu rosto não saem do celular.'}</p>
      <button id="bioGo">${on?'Desativar biometria':'Ativar'}</button>
      <button id="bioX" class="s">${offer?'Agora não':'Fechar'}</button></div>`;
    box.style.display='flex';
    box.querySelector('#bioGo').onclick=on?disable:enable;
    box.querySelector('#bioX').onclick=()=>{if(offer&&token)localStorage.setItem(NO,String(info(token).id));closeBox()};
  }
  const hb=document.createElement('button');
  hb.id='bioBtn';hb.type='button';hb.setAttribute('aria-label','Biometria');hb.innerHTML=IC(28);
  hb.style.cssText='margin:0 0 0 auto;width:auto;padding:4px 6px;background:transparent;display:none';
  hb.onclick=()=>openBox(false);
  document.querySelector('header').appendChild(hb);
  function paint(){hb.style.display=token&&(available||(S&&S.saved))?'block':'none'}
  function offer(){
    if(!available||!token||(S&&S.saved)||localStorage.getItem(NO)===String(info(token).id))return;
    openBox(true);
  }

  // ---------- encaixe nas funções do app ----------
  const _api=window.api,_auth=window.auth,_logout=window.logout,_login=window.loginView,_render=window.render;

  window.api=async function(path,opt){
    const sent=token;
    try{return await _api(path,opt)}
    catch(e){if(e.message==='Não autenticado'&&sent&&sent===token)expired=true;throw e}
  };
  window.logout=function(){
    // sessão recusada pelo servidor: apaga do cofre. Botão "Sair": mantém, para entrar com biometria.
    if(expired){expired=false;if(S&&S.saved){keep({id:S.id,name:S.name,saved:false});wipe()}}
    closeBox();
    return _logout();
  };
  let byPassword=false; // a próxima tela com sessão veio de login ou cadastro com senha
  window.auth=function(reg){byPassword=true;return _auth(reg)};
  async function afterPassword(){
    const t=token,id=info(t).id;
    if(S&&S.id===id){ // mesma pessoa: só renova a sessão guardada
      try{await store(t)}catch(e){await wipe();keep(null);if(token===t)localStorage.setItem('t',t)}
    }else{
      if(S){await wipe();keep(null)} // outra conta neste aparelho
      offer();
    }
    paint();
  }
  window.loginView=function(reg){
    _login(reg);
    if(reg||!S||!S.saved)return;
    const c=document.querySelector('#app .card');if(!c)return;
    const d=document.createElement('div');
    d.innerHTML=`<button id="bioIn" class="s" style="display:flex;align-items:center;justify-content:center;gap:8px">${IC(24)}<span>Entrar com biometria</span></button>
      ${S.name?`<div style="text-align:center;font-size:13px;color:var(--mut);margin-top:6px">Conta: ${esc(S.name)}</div>`:''}
      <div style="text-align:center;margin-top:10px"><a id="bioOff" href="#" style="font-size:13px;color:var(--mut)">Não usar mais biometria neste celular</a></div>`;
    c.appendChild(d);
    d.querySelector('#bioIn').onclick=enter;
    d.querySelector('#bioOff').onclick=e=>{e.preventDefault();if(confirm('Desativar a biometria neste celular?'))disable()};
  };
  window.render=function(){
    _render();paint();
    if(token&&byPassword){byPassword=false;afterPassword()}
  };

  // ---------- abertura do app ----------
  (async()=>{
    try{available=!!(await P.isAvailable({useFallback:false})).isAvailable}catch(e){available=false}
    if(!token){
      if(S&&S.saved&&!document.querySelector('#nm')){
        const em=document.querySelector('#em'),typed=em&&em.value;
        if(!typed){window.loginView(false);enter()}
      }
    }else offer();
    paint();
  })();
})();

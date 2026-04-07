// ============================================================
// OBRAS HB v3.1 — Notificações, configurações e backup
// Hospital da Baleia
// ============================================================

// ── NOTIFICAÇÕES ──────────────────────────────────────────
function _notifProx(obraId, obraNome, prox) {
  try {
    const cfg=_getCfg(); if(cfg.notificacoesAtivas!=='true') return;
    const emails=_readSheet(S.USUARIOS).filter(u=>u.Ativo&&u.EmailNotif&&u.SetorID===prox.SetorID).map(u=>u.Email).filter(Boolean);
    if(!emails.length) return;
    MailApp.sendEmail({to:emails.join(','),subject:`[Obras HB] Nova etapa: ${prox.EtapaNome} — ${obraNome}`,body:`Olá,\n\nA etapa "${prox.EtapaNome}" da obra "${obraNome}" foi iniciada e está sob responsabilidade do setor ${prox.SetorNome}.\n\nPrazo: ${prox.PrazoDias} dias.\n\n— Hospital da Baleia`});
  } catch(e){ _logError('_notifProx',e,{}); }
}
function _notifAdmin(obraId, etapaNome, solicitante) {
  try {
    const cfg=_getCfg(); if(!cfg.emailAdmin||cfg.notificacoesAtivas!=='true') return;
    MailApp.sendEmail({to:cfg.emailAdmin,subject:`[Obras HB] Aprovação pendente: ${etapaNome}`,body:`${solicitante} solicitou aprovação para concluir "${etapaNome}".\n\nAcesse o sistema para aprovar ou rejeitar.`});
  } catch(e){ _logError('_notifAdmin',e,{}); }
}

// CORREÇÃO: _readSheet(USUARIOS) movido para fora do loop
function triggerDiarioAlertas() {
  const cfg=_getCfg(); if(cfg.notificacoesAtivas!=='true') return;
  const lim=[Number(cfg.alertaDias1)||3,Number(cfg.alertaDias2)||7];
  const obras=_readSheet(S.OBRAS), hoje=new Date();
  const usuarios=_readSheet(S.USUARIOS); // lido uma vez só
  _readSheet(S.ETAPAS_OBRA).filter(e=>e.Status==='em_andamento'&&e.DataFimProgr).forEach(eo=>{
    const dias=Math.ceil((new Date(eo.DataFimProgr)-hoje)/86400000);
    if(lim.includes(dias)||dias<0){
      const ob=obras.find(o=>o.ID===eo.ObraID);
      const emails=usuarios.filter(u=>u.Ativo&&u.EmailNotif&&u.SetorID===eo.SetorID).map(u=>u.Email).filter(Boolean);
      if(!emails.length) return;
      const msg=dias<0?`ATRASADA há ${Math.abs(dias)} dia(s)`:`vence em ${dias} dia(s)`;
      try { MailApp.sendEmail({to:emails.join(','),subject:`[Obras HB] Alerta: ${eo.EtapaNome} ${msg}`,body:`A etapa "${eo.EtapaNome}" da obra "${ob?ob.Nome:''}" ${msg}.\n\nAcesse o sistema para registrar o andamento.`}); } catch(_){}
    }
  });
}


// ── MELHORIA: BACKUP SEMANAL ──────────────────────────────
function backupSemanal() {
  try {
    const ss=_SS(), nome='Backup_ObraHB_'+new Date().toISOString().split('T')[0];
    const copia=ss.copy(nome);
    const cfg=_getCfg();
    if(cfg.pastaBackupId) {
      const arquivo=DriveApp.getFileById(copia.getId());
      DriveApp.getFolderById(cfg.pastaBackupId).addFile(arquivo);
      DriveApp.getRootFolder().removeFile(arquivo);
    }
    Logger.log('Backup criado: '+nome);
  } catch(e){ _logError('backupSemanal',e,{}); }
}

// ── CONFIG ────────────────────────────────────────────────
function saveConfig(token, cfg) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  const sh=_SS().getSheetByName(S.CONFIG), raw=sh.getDataRange().getValues();
  Object.entries(cfg).forEach(([k,v])=>{ let f=false; for(let i=1;i<raw.length;i++){ if(raw[i][0]===k){sh.getRange(i+1,2).setValue(v);f=true;break;} } if(!f) sh.appendRow([k,v]); });
  _bust('sht_'+S.CONFIG); return {success:true};
}

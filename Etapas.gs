// ============================================================
// OBRAS HB v3.1 — Lógica de negócio — Etapas e aprovações
// Hospital da Baleia
// ============================================================

function saveEtapaTemplate(token, e) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  const ev=e.evidenciaObrigatoria?true:false, ap=e.aprovacaoAdmin?true:false;
  if(e.id){
    const r=_updateFields(S.ETAPAS,'ID',e.id,{Nome:e.nome,SetorID:e.setorId||'',SetorNome:e.setorNome||'',Responsavel:e.responsavel||'',PrazoDias:Number(e.prazoDias)||7,EvidenciaObrigatoria:ev,AprovacaoAdmin:ap,Descricao:e.descricao||''});
    _bust('sht_'+S.ETAPAS); _audit(null,u.nome,'ETAPA_EDITADA',e.nome); return r;
  }
  const ex=_readSheet(S.ETAPAS), ord=ex.length>0?Math.max(...ex.map(x=>Number(x.Ordem)||0))+1:1;
  const id=_id(); _append(S.ETAPAS,[id,e.nome,e.setorId||'',e.setorNome||'',e.responsavel||'',Number(e.prazoDias)||7,ord,ev,ap,e.descricao||'',new Date().toISOString()]);
  _bust('sht_'+S.ETAPAS); _audit(null,u.nome,'ETAPA_CRIADA',e.nome); return {success:true,id};
}

function reorderEtapas(token, ids) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  const sh=_SS().getSheetByName(S.ETAPAS), raw=sh.getDataRange().getValues();
  const ix=_idx(raw[0]), idI=ix['ID'], ordI=ix['Ordem'], map={};
  ids.forEach((id,i)=>{ map[id]=i+1; });
  for(let i=1;i<raw.length;i++) if(map[raw[i][idI]]!==undefined) raw[i][ordI]=map[raw[i][idI]];
  sh.getRange(1,1,raw.length,raw[0].length).setValues(raw);
  _bust('sht_'+S.ETAPAS); return {success:true};
}

function deleteEtapaTemplate(token, id) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  _audit(null,u.nome,'ETAPA_EXCLUIDA',id); return _delete(S.ETAPAS,'ID',id);
}

function concluirEtapa(token, payload) {
  const u=_sess(token); if(!u) return {error:'Sessão expirada', code:'AUTH_EXPIRED'};
  const eoAll=_readSheet(S.ETAPAS_OBRA), eo=eoAll.find(e=>e.ID===payload.etapaObraId);
  if(!eo) return {error:'Etapa não encontrada', code:'NOT_FOUND'};
  if(eo.Status!=='em_andamento') return {error:'Etapa não está em andamento', code:'VALIDATION'};
  const tpl=_rc(S.ETAPAS,60).find(t=>t.ID===eo.EtapaTemplateID);
  if(tpl&&(tpl.EvidenciaObrigatoria===true||tpl.EvidenciaObrigatoria==='TRUE'))
    if(!payload.linkEvidencias) return {error:'Link de evidências obrigatório para esta etapa.', code:'VALIDATION'};
  const dataReal=new Date(payload.dataRealizacao);
  const dataFimP=eo.DataFimProgr?new Date(eo.DataFimProgr):null;
  const diasAtraso=dataFimP?Math.max(0,Math.ceil((dataReal-dataFimP)/86400000)):0;
  if(diasAtraso>0&&!payload.justificativaAtraso) return {error:`Etapa com ${diasAtraso} dia(s) de atraso. Justificativa obrigatória.`, code:'VALIDATION'};
  if(tpl&&(tpl.AprovacaoAdmin===true||tpl.AprovacaoAdmin==='TRUE')&&u.perfil!=='admin'){
    const obras=_readSheet(S.OBRAS), obra=obras.find(o=>o.ID===eo.ObraID);
    // MELHORIA: armazena DataRealizacaoOriginal na aprovação
    _append(S.APROVACOES,[_id(),eo.ObraID,obra?obra.Nome:'',eo.ID,eo.EtapaNome,u.id,u.nome,new Date().toISOString(),'pendente','','',payload.linkEvidencias||'',payload.observacao||'',payload.dataRealizacao]);
    _audit(eo.ObraID,u.nome,'APROVACAO_SOLICITADA',eo.EtapaNome);
    _notifAdmin(eo.ObraID,eo.EtapaNome,u.nome);
    return {success:true,pendente:true,message:'Solicitação enviada ao administrador para aprovação.'};
  }
  return _exec(u,eo,payload,diasAtraso);
}

function _exec(u, eo, payload, diasAtraso) {
  const dataReal=new Date(payload.dataRealizacao);
  // Usar _updateFields para segurança contra mudança de schema
  _updateFields(S.ETAPAS_OBRA,'ID',eo.ID,{
    Status:'concluida', DataConclusaoReal:_iso(dataReal),
    DiasAtraso:diasAtraso, JustificativaAtraso:payload.justificativaAtraso||'',
    LinkEvidencias:payload.linkEvidencias||'', Observacao:payload.observacao||''
  });

  // CORREÇÃO: reler etapas após o update para contagem precisa
  const sorted=_readSheet(S.ETAPAS_OBRA).filter(e=>e.ObraID===eo.ObraID).sort((a,b)=>(Number(a.Ordem)||0)-(Number(b.Ordem)||0));
  const idx=sorted.findIndex(e=>e.ID===eo.ID), proxima=sorted[idx+1];
  const total=sorted.length, concl=sorted.filter(e=>e.Status==='concluida').length;
  const perc=Math.round((concl/total)*100);
  const obras=_readSheet(S.OBRAS), obra=obras.find(o=>o.ID===eo.ObraID);

  if(proxima){
    _updateFields(S.ETAPAS_OBRA,'ID',proxima.ID,{Status:'em_andamento',DataInicioReal:_iso(dataReal),DiasAtraso:0,JustificativaAtraso:''});
    _updateFields(S.OBRAS,'ID',eo.ObraID,{EtapaAtualID:proxima.ID,EtapaAtualNome:proxima.EtapaNome,EtapaAtualNum:idx+2,TotalEtapas:total,SetorAtualID:proxima.SetorID,SetorAtualNome:proxima.SetorNome,PercConcluido:perc});
    _notifProx(eo.ObraID,obra?obra.Nome:'',proxima);
  } else {
    _updateFields(S.OBRAS,'ID',eo.ObraID,{Status:'Concluída',EtapaAtualID:eo.ID,EtapaAtualNome:'Concluída',EtapaAtualNum:total,TotalEtapas:total,SetorAtualID:'',SetorAtualNome:'',PercConcluido:100,DataConclusao:_iso(dataReal)});
  }
  _append(S.HISTORICO,[_id(),eo.ObraID,obra?obra.Nome:'',eo.ID,eo.EtapaNome,eo.SetorID,eo.SetorNome,u.id,u.nome,'ETAPA_CONCLUIDA',payload.dataRealizacao,diasAtraso,payload.justificativaAtraso||'',payload.observacao||'',payload.linkEvidencias||'',new Date().toISOString()]);
  _audit(eo.ObraID,u.nome,'ETAPA_CONCLUIDA',`${eo.EtapaNome}|Atraso:${diasAtraso}d`);
  _bust('sht_'+S.ETAPAS_OBRA,'sht_'+S.OBRAS,'sht_'+S.HISTORICO);
  _bustDash();
  return {success:true,concluida:!proxima,proxima:proxima?proxima.EtapaNome:null};
}

function aprovarEtapa(token, aprovId) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  const ap=_readSheet(S.APROVACOES).find(a=>a.ID===aprovId);
  if(!ap||ap.Status!=='pendente') return {error:'Aprovação não encontrada ou já processada', code:'NOT_FOUND'};
  _updateFields(S.APROVACOES,'ID',aprovId,{Status:'aprovado',AdminNome:u.nome,DataDecisao:new Date().toISOString(),JustificativaRejeicao:''});
  const eoAll=_readSheet(S.ETAPAS_OBRA), eo=eoAll.find(e=>e.ID===ap.EtapaObraID);
  if(!eo) return {error:'Etapa da obra não encontrada', code:'NOT_FOUND'};

  // CORREÇÃO: usar DataRealizacaoOriginal armazenada no momento da solicitação
  const dataRealizacao = ap.DataRealizacaoOriginal || _iso(new Date());
  const dataFimP=eo.DataFimProgr?new Date(eo.DataFimProgr):null;
  const dataReal=new Date(dataRealizacao);
  const diasAtraso=dataFimP?Math.max(0,Math.ceil((dataReal-dataFimP)/86400000)):0;

  _exec(u,eo,{etapaObraId:eo.ID,obraId:eo.ObraID,dataRealizacao,observacao:ap.Observacao,linkEvidencias:ap.LinkEvidencias,justificativaAtraso:diasAtraso>0?'Aprovação administrativa com atraso':'' },diasAtraso);
  _audit(eo.ObraID,u.nome,'APROVACAO_DEFERIDA',eo.EtapaNome); return {success:true};
}

function rejeitarEtapa(token, aprovId, justificativa) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  _updateFields(S.APROVACOES,'ID',aprovId,{Status:'rejeitado',AdminNome:u.nome,DataDecisao:new Date().toISOString(),JustificativaRejeicao:justificativa||'Rejeitado pelo administrador'});
  _audit(null,u.nome,'APROVACAO_INDEFERIDA',`ID:${aprovId}`); return {success:true};
}

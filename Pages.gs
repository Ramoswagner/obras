// ============================================================
// OBRAS HB v3.1 — Montagem de dados por página (controllers)
// Hospital da Baleia
// ============================================================

function _pInit(user) {
  const setores=_rc(S.SETORES,600), etapas=_rc(S.ETAPAS,600);
  etapas.sort((a,b)=>(Number(a.Ordem)||0)-(Number(b.Ordem)||0));
  // CORREÇÃO: usar cache curto em vez de _readSheet puro
  const pendAprov=user.perfil==='admin'?_rc(S.APROVACOES,60).filter(a=>a.Status==='pendente').length:0;
  const ocAbertas=_rc(S.OCORRENCIAS,60).filter(o=>o.Status==='aberta').length;
  return {setores,etapas,cfg:_getCfg(),pendAprov,ocAbertas};
}

function _pObras(user) {
  const obras=_readSheet(S.OBRAS), eoAll=_readSheet(S.ETAPAS_OBRA), hoje=new Date();
  return {obras:obras.map(o=>{
    const eo=eoAll.filter(e=>e.ObraID===o.ID);
    const em=eo.find(e=>e.Status==='em_andamento');
    return {...o,_emAtraso:!!(em&&em.DataFimProgr&&new Date(em.DataFimProgr)<hoje)};
  })};
}

function _pDetalhe(user, obraId) {
  if(!obraId) return {error:'obraId obrigatório', code:'VALIDATION'};
  const obras=_readSheet(S.OBRAS), obra=obras.find(o=>o.ID===obraId);
  if(!obra) return {error:'Obra não encontrada', code:'NOT_FOUND'};
  const etapasObra=_readSheet(S.ETAPAS_OBRA).filter(e=>e.ObraID===obraId).sort((a,b)=>(Number(a.Ordem)||0)-(Number(b.Ordem)||0));
  const historico=_readSheet(S.HISTORICO).filter(h=>h.ObraID===obraId).reverse();
  const ocorrencias=_readSheet(S.OCORRENCIAS).filter(o=>o.ObraID===obraId);
  const aprovacoes=_readSheet(S.APROVACOES).filter(a=>a.ObraID===obraId);
  return {obra,etapasObra,historico,ocorrencias,aprovacoes};
}

// MELHORIA: dashboard cacheado
function _pDash(user, params) {
  // cv muda a cada write — garante que bust funciona para todos os perfis/setores
  const cv=_dashCv();
  const cacheKey='dash_'+cv+'_'+user.perfil+(user.setorId||'')+(params.obraId||'');
  return _cache(cacheKey, ()=>_calcDash(user,params), 90);
}

function _calcDash(user, params) {
  const obras=_readSheet(S.OBRAS), eoAll=_readSheet(S.ETAPAS_OBRA);
  const hist=_readSheet(S.HISTORICO), ocorr=_readSheet(S.OCORRENCIAS), aprovs=_readSheet(S.APROVACOES);
  const hoje=new Date();
  const total=obras.length, ativas=obras.filter(o=>o.Status==='Ativa').length;
  const concluidas=obras.filter(o=>o.Status==='Concluída').length, pausadas=obras.filter(o=>o.Status==='Pausada').length;
  const ocAbertas=ocorr.filter(o=>o.Status==='aberta').length, aprovPend=aprovs.filter(a=>a.Status==='pendente').length;
  const atrasadas=obras.filter(o=>{
    if(o.Status!=='Ativa') return false;
    const eo=eoAll.find(e=>e.ObraID===o.ID&&e.Status==='em_andamento');
    return eo&&eo.DataFimProgr&&new Date(eo.DataFimProgr)<hoje;
  }).length;
  const etapasAtrasadas=eoAll.filter(e=>e.Status==='em_andamento'&&e.DataFimProgr&&new Date(e.DataFimProgr)<hoje).length;
  const pcts=obras.filter(o=>o.Status==='Ativa').map(o=>Number(o.PercConcluido)||0);
  const sla=pcts.length?Math.round(pcts.reduce((a,b)=>a+b,0)/pcts.length):0;
  const setoresMap={};
  eoAll.filter(e=>e.Status==='em_andamento').forEach(e=>{
    const s=e.SetorNome||'—'; if(!setoresMap[s]) setoresMap[s]={total:0,atrasadas:0};
    setoresMap[s].total++; if(e.DataFimProgr&&new Date(e.DataFimProgr)<hoje) setoresMap[s].atrasadas++;
  });
  const mesesMap={};
  for(let i=5;i>=0;i--){ const d=new Date(hoje); d.setMonth(d.getMonth()-i); mesesMap[_mesKey(d)]=0; }
  hist.filter(h=>h.Acao==='ETAPA_CONCLUIDA').forEach(h=>{ if(h.DataRegistro){ const k=_mesKey(new Date(h.DataRegistro)); if(mesesMap[k]!==undefined) mesesMap[k]++; }});
  const alertas=[];
  eoAll.filter(e=>e.Status==='em_andamento'&&e.DataFimProgr).forEach(e=>{
    const dias=Math.ceil((new Date(e.DataFimProgr)-hoje)/86400000);
    if(dias<=7){ const ob=obras.find(o=>o.ID===e.ObraID); alertas.push({obraNome:ob?ob.Nome:'?',etapaNome:e.EtapaNome,setor:e.SetorNome,dias,atrasada:dias<0}); }
  });
  alertas.sort((a,b)=>a.dias-b.dias);
  const porObra=obras.map(o=>{
    const em=eoAll.find(e=>e.ObraID===o.ID&&e.Status==='em_andamento');
    const diasAtraso=em&&em.DataFimProgr?Math.max(0,Math.ceil((hoje-new Date(em.DataFimProgr))/86400000)):0;
    return {id:o.ID,nome:o.Nome,status:o.Status,perc:Number(o.PercConcluido)||0,etapaAtual:o.EtapaAtualNome,setor:o.SetorAtualNome,etapaNum:Number(o.EtapaAtualNum)||0,totalEtapas:Number(o.TotalEtapas)||0,diasAtraso,dataPrevisao:o.DataPrevisaoTermino};
  });
  let obraDetail=null;
  if(params.obraId) obraDetail=_pDetalhe(user,params.obraId);
  return {kpis:{total,ativas,concluidas,pausadas,atrasadas,etapasAtrasadas,sla,ocAbertas,aprovPend},setoresMap,porObra,alertas,meses:Object.entries(mesesMap).map(([mes,v])=>({mes,total:v})),obraDetail};
}

function _bustDash() {
  // Estratégia: gravar um "cache version" que todos os _pDash leem.
  // Quando incrementado, qualquer hit de cache antigo é ignorado.
  const cv = String(Date.now());
  try { CacheService.getScriptCache().put('dash_cv', cv, 3600); } catch(_){}
}

function _dashCv() {
  return CacheService.getScriptCache().get('dash_cv') || '0';
}

function _pKanban(user) {
  const obras=_readSheet(S.OBRAS), eoAll=_readSheet(S.ETAPAS_OBRA), hoje=new Date(), cols={};
  obras.forEach(o=>{
    const em=eoAll.find(e=>e.ObraID===o.ID&&e.Status==='em_andamento');
    let colId,colNome,colSetor;
    if(o.Status==='Concluída'){colId='__c__';colNome='✓ Concluída';colSetor='';}
    else if(o.Status==='Pausada'){colId='__p__';colNome='⏸ Pausada';colSetor='';}
    else{colId=o.EtapaAtualID||'__s__';colNome=o.EtapaAtualNome||'Sem etapa';colSetor=o.SetorAtualNome||'';}
    if(!cols[colId]) cols[colId]={id:colId,nome:colNome,setor:colSetor,cards:[]};
    const diasRest=em&&em.DataFimProgr?Math.ceil((new Date(em.DataFimProgr)-hoje)/86400000):null;
    cols[colId].cards.push({id:o.ID,nome:o.Nome,status:o.Status,perc:Number(o.PercConcluido)||0,setor:o.SetorAtualNome,responsavel:em?em.Responsavel:'',etapaNum:Number(o.EtapaAtualNum)||0,totalEtapas:Number(o.TotalEtapas)||0,diasRestantes:diasRest,alerta:diasRest===null?'normal':diasRest<0?'atrasado':diasRest<=3?'critico':diasRest<=7?'urgente':'normal'});
  });
  return {colunas:Object.values(cols)};
}

function _pGantt(user) {
  const obras=_readSheet(S.OBRAS), eoAll=_readSheet(S.ETAPAS_OBRA);
  return {obras:obras.map(o=>{
    const eo=eoAll.filter(e=>e.ObraID===o.ID).sort((a,b)=>(Number(a.Ordem)||0)-(Number(b.Ordem)||0));
    return {id:o.ID,nome:o.Nome,status:o.Status,dataInicio:o.DataInicio,dataPrevisao:o.DataPrevisaoTermino,perc:Number(o.PercConcluido)||0,etapas:eo.map(e=>({id:e.ID,nome:e.EtapaNome,setor:e.SetorNome,responsavel:e.Responsavel,prazoDias:Number(e.PrazoDias)||7,status:e.Status,inicioProgr:e.DataInicioProgr,fimProgr:e.DataFimProgr,inicioReal:e.DataInicioReal,fimReal:e.DataConclusaoReal,diasAtraso:Number(e.DiasAtraso)||0}))};
  })};
}

function _pPlanilha(user) {
  const obras=_readSheet(S.OBRAS), eoAll=_readSheet(S.ETAPAS_OBRA), hoje=new Date();
  return {rows:obras.map(o=>{
    const em=eoAll.find(e=>e.ObraID===o.ID&&e.Status==='em_andamento');
    const diasAtraso=em&&em.DataFimProgr?Math.max(0,Math.ceil((hoje-new Date(em.DataFimProgr))/86400000)):0;
    return {id:o.ID,Obra:o.Nome,Status:o.Status,Perc:Number(o.PercConcluido)||0,EtapaAtual:o.EtapaAtualNome||'—',EtapaNum:`${Number(o.EtapaAtualNum)||0}/${Number(o.TotalEtapas)||0}`,SetorAtual:o.SetorAtualNome||'—',Responsavel:em?em.Responsavel||'—':'—',DataInicio:o.DataInicio,DataPrevisao:o.DataPrevisaoTermino,DataConclusao:o.DataConclusao||'—',DiasAtraso:diasAtraso,_alerta:diasAtraso>0?'atrasado':'normal'};
  })};
}

function _pPortal(user) {
  const obras=_readSheet(S.OBRAS), eoAll=_readSheet(S.ETAPAS_OBRA), tpls=_rc(S.ETAPAS,300), hoje=new Date();
  let ems=eoAll.filter(e=>e.Status==='em_andamento');
  // CORREÇÃO: filtrar por setor para não-admins (já estava implementado, garantido aqui)
  if(user.perfil!=='admin'&&user.setorId) ems=ems.filter(e=>e.SetorID===user.setorId);
  return {pendentes:ems.map(e=>{
    const obra=obras.find(o=>o.ID===e.ObraID), tpl=tpls.find(t=>t.ID===e.EtapaTemplateID);
    const diasRest=e.DataFimProgr?Math.ceil((new Date(e.DataFimProgr)-hoje)/86400000):null;
    const evid=tpl&&(tpl.EvidenciaObrigatoria===true||tpl.EvidenciaObrigatoria==='TRUE');
    const apAdm=tpl&&(tpl.AprovacaoAdmin===true||tpl.AprovacaoAdmin==='TRUE');
    return {obraId:e.ObraID,obraNome:obra?obra.Nome:'?',etapaObraId:e.ID,etapaNome:e.EtapaNome,setorId:e.SetorID,setorNome:e.SetorNome,responsavel:e.Responsavel,prazoDias:Number(e.PrazoDias)||0,dataFimProgr:e.DataFimProgr,diasRestantes:diasRest,evidenciaObrigatoria:evid,aprovacaoAdmin:apAdm,descricao:tpl?tpl.Descricao:'',alerta:diasRest===null?'normal':diasRest<0?'atrasado':diasRest<=3?'critico':diasRest<=7?'urgente':'normal'};
  }).sort((a,b)=>(a.diasRestantes??999)-(b.diasRestantes??999))};
}

function _pAprov(user) {
  if(user.perfil!=='admin') return {error:'Acesso restrito ao administrador', code:'FORBIDDEN'};
  return {aprovacoes:_readSheet(S.APROVACOES).reverse()};
}
function _pOcorr(user) {
  const ocs=_readSheet(S.OCORRENCIAS).reverse();
  return {ocorrencias:user.perfil==='admin'?ocs:ocs.filter(o=>o.Status==='aberta')};
}

// MELHORIA: paginação no histórico
function _pHist(user, params) {
  let h=_readSheet(S.HISTORICO).reverse();
  if(params.obraId) h=h.filter(x=>x.ObraID===params.obraId);
  const pageSize=50, page=Math.max(1,Number(params.page)||1);
  const total=h.length, start=(page-1)*pageSize;
  return {historico:h.slice(start,start+pageSize), total, page, pageSize, totalPages:Math.ceil(total/pageSize)};
}

// MELHORIA: paginação na auditoria
function _pAudit(user, params) {
  if(user.perfil!=='admin') return {error:'Acesso restrito', code:'FORBIDDEN'};
  const all=_readSheet(S.AUDIT).reverse();
  const pageSize=50, page=Math.max(1,Number(params.page)||1);
  const total=all.length, start=(page-1)*pageSize;
  return {audit:all.slice(start,start+pageSize), total, page, pageSize, totalPages:Math.ceil(total/pageSize)};
}

function _pEtapas(user) {
  if(user.perfil!=='admin') return {error:'Acesso restrito', code:'FORBIDDEN'};
  const et=_rc(S.ETAPAS,30); return {etapas:et.sort((a,b)=>(Number(a.Ordem)||0)-(Number(b.Ordem)||0))};
}
function _pSetores(user) { if(user.perfil!=='admin') return {error:'Acesso restrito', code:'FORBIDDEN'}; return {setores:_rc(S.SETORES,30)}; }
function _pUsuarios(user) {
  if(user.perfil!=='admin') return {error:'Acesso restrito', code:'FORBIDDEN'};
  return {usuarios:_readSheet(S.USUARIOS).map(u=>{ const{SenhaHash,Salt,...r}=u; return r; })};
}
function _pCfg(user) { if(user.perfil!=='admin') return {error:'Acesso restrito', code:'FORBIDDEN'}; return {config:_getCfg()}; }
function _getCfg() { const d=_rc(S.CONFIG,300), c={}; d.forEach(r=>{c[r.Chave]=r.Valor;}); return c; }

// MELHORIA: status do sistema
function _pSystemStatus(user) {
  if(user.perfil!=='admin') return {error:'Acesso restrito', code:'FORBIDDEN'};
  const ss=_SS();
  const tabs=Object.values(S).map(name=>({
    name, rows:Math.max(0,(ss.getSheetByName(name)?.getLastRow()||1)-1)
  }));
  const cfg=_getCfg();
  return {tabs, cfg, emailOk:!!cfg.emailAdmin, notifAtiva:cfg.notificacoesAtivas==='true', schemaVersion:cfg.schemaVersion||'?', esperado:SCHEMA_VERSION};
}

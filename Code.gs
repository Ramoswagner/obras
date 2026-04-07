// ============================================================
// OBRAS HB v3.1 — Ponto de entrada — doGet, initSystem, getPageData
// Hospital da Baleia
// ============================================================

function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Obras — Hospital da Baleia')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function initSystem() {
  try {
    const ss=_SS();
    const H={
      // MELHORIA: schemaVersion e Salt adicionados
      SETORES:     ['ID','Nome','Cor','Codigo','DataCriacao'],
      ETAPAS:      ['ID','Nome','SetorID','SetorNome','Responsavel','PrazoDias','Ordem','EvidenciaObrigatoria','AprovacaoAdmin','Descricao','DataCriacao'],
      OBRAS:       ['ID','Nome','Descricao','DataInicio','DataPrevisaoTermino','Status','EtapaAtualID','EtapaAtualNome','EtapaAtualNum','TotalEtapas','SetorAtualID','SetorAtualNome','PercConcluido','DataConclusao','DataCriacao'],
      ETAPAS_OBRA: ['ID','ObraID','EtapaTemplateID','EtapaNome','SetorID','SetorNome','Responsavel','PrazoDias','Ordem','Status','DataInicioProgr','DataFimProgr','DataInicioReal','DataConclusaoReal','DiasAtraso','JustificativaAtraso','LinkEvidencias','Observacao','DataCriacao'],
      // CORREÇÃO: coluna Salt adicionada ao USUARIOS
      USUARIOS:    ['ID','Nome','Email','SenhaHash','Salt','SetorID','SetorNome','Perfil','Ativo','EmailNotif','DataCriacao'],
      HISTORICO:   ['ID','ObraID','ObraNome','EtapaObraID','EtapaNome','SetorID','SetorNome','UsuarioID','UsuarioNome','Acao','DataRealizacao','DiasAtraso','JustificativaAtraso','Observacao','LinkEvidencias','DataRegistro'],
      OCORRENCIAS: ['ID','ObraID','ObraNome','EtapaID','EtapaNome','Tipo','Descricao','Status','UsuarioNome','DataAbertura','Resolucao','DataResolucao'],
      // MELHORIA: DataRealizacaoOriginal adicionada para aprovações
      APROVACOES:  ['ID','ObraID','ObraNome','EtapaObraID','EtapaNome','SolicitanteID','SolicitanteNome','DataSolicitacao','Status','AdminNome','DataDecisao','JustificativaRejeicao','LinkEvidencias','Observacao','DataRealizacaoOriginal'],
      AUDIT:       ['ID','ObraID','UsuarioNome','Acao','Detalhe','DataHora'],
      CONFIG:      ['Chave','Valor']
    };
    Object.entries(H).forEach(([k,cols])=>{
      let ws=ss.getSheetByName(S[k]); if(!ws) ws=ss.insertSheet(S[k]);
      if(ws.getLastRow()===0){ ws.appendRow(cols); ws.getRange(1,1,1,cols.length).setFontWeight('bold').setBackground('#0A2E4A').setFontColor('#FFFFFF'); }
    });

    // CONFIG inicial
    const cfgSh=ss.getSheetByName(S.CONFIG);
    if(cfgSh.getLastRow()<=1) {
      [
        ['emailAdmin',''],
        ['notificacoesAtivas','false'],
        ['alertaDias1','3'],
        ['alertaDias2','7'],
        ['nomeHospital','Hospital da Baleia'],
        ['schemaVersion', SCHEMA_VERSION],
        ['modoManutencao','false'],
        ['msgManutencao','Sistema em manutenção. Tente em alguns minutos.']
      ].forEach(r=>cfgSh.appendRow(r));
    }

    // CORREÇÃO: credenciais não são mais criadas automaticamente.
    // Execute setupAdmin(email, senha) manualmente no editor do GAS.
    const usuSh=ss.getSheetByName(S.USUARIOS);
    if(usuSh.getLastRow()<=1) {
      return {success:true, message:'Sistema inicializado! Execute setupAdmin("email","senha") no editor do GAS para criar o primeiro administrador.'};
    }
    return {success:true, message:'Sistema já inicializado.'};
  } catch(e){ _logError('initSystem',e,{}); return {success:false,message:e.message}; }
}

// CORREÇÃO: função separada para criar admin — executar manualmente no editor
function setupAdmin(email, senha) {
  if(!email||!senha||senha.length<8) return {error:'E-mail e senha (mín. 8 chars) obrigatórios'};
  const data=_readSheet(S.USUARIOS);
  if(data.find(u=>u.Email===email)) return {error:'Usuário já existe'};
  const salt=_genSalt(), id=_id();
  _append(S.USUARIOS,[id,'Administrador',email,_hash(senha,salt),salt,'','','admin',true,true,new Date().toISOString()]);
  return {success:true, message:'Admin criado. Remova esta função do código após o primeiro uso.'};
}

function getPageData(token, page, params) {
  const user=_sess(token);
  if(!user) return {error:'Sessão expirada. Faça login novamente.', code:'AUTH_EXPIRED'};
  params=params||{};

  // MELHORIA: modo de manutenção
  const cfg=_getCfg();
  if(cfg.modoManutencao==='true'&&user.perfil!=='admin') {
    return {error:cfg.msgManutencao||'Sistema em manutenção.', code:'MAINTENANCE'};
  }

  try {
    switch(page){
      case 'init_data':     return _pInit(user);
      case 'obras_list':    return _pObras(user);
      case 'obra_detail':   return _pDetalhe(user,params.obraId);
      case 'dashboard':     return _pDash(user,params);
      case 'kanban':        return _pKanban(user);
      case 'gantt':         return _pGantt(user);
      case 'planilha':      return _pPlanilha(user);
      case 'portal':        return _pPortal(user);
      case 'aprovacoes':    return _pAprov(user);
      case 'ocorrencias':   return _pOcorr(user);
      case 'historico':     return _pHist(user,params);
      case 'audit':         return _pAudit(user,params);
      case 'etapas_list':   return _pEtapas(user);
      case 'setores_list':  return _pSetores(user);
      case 'usuarios_list': return _pUsuarios(user);
      case 'config_data':   return _pCfg(user);
      case 'system_status': return _pSystemStatus(user);
      default: return {error:'Página inválida', code:'NOT_FOUND'};
    }
  } catch(e){ _logError('getPageData',e,{page,params}); return {error:'Erro interno: '+e.message, code:'SERVER'}; }
}

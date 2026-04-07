// ============================================================
// OBRAS HB v3.1 — Lógica de negócio — Obras
// Hospital da Baleia
// ============================================================

function createObra(token, payload) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  try {
    const obraId=_id(), dataInicio=new Date(payload.dataInicio);
    const etapas=(payload.etapas||[]).sort((a,b)=>(Number(a.ordem)||0)-(Number(b.ordem)||0));
    if(!etapas.length) return {error:'Selecione ao menos uma etapa', code:'VALIDATION'};
    let cursor=new Date(dataInicio);
    const rows=etapas.map((e,idx)=>{
      const prazo=Number(e.prazoDias)||7, ini=new Date(cursor), fim=new Date(cursor);
      fim.setDate(fim.getDate()+prazo); cursor=new Date(fim);
      let status='pendente';
      if(idx===0) status=payload.primeiraJaConcluida?'concluida':'em_andamento';
      if(idx===1&&payload.primeiraJaConcluida) status='em_andamento';
      return {id:_id(),obraId,templateId:e.id||'',nome:e.nome,setorId:e.setorId||'',setorNome:e.setorNome||'',responsavel:e.responsavel||'',prazoDias:prazo,ordem:idx+1,status,inicioProgr:_iso(ini),fimProgr:_iso(fim),inicioReal:status!=='pendente'?_iso(dataInicio):'',fimReal:(idx===0&&payload.primeiraJaConcluida)?_iso(dataInicio):''};
    });
    const emIdx=rows.findIndex(r=>r.status==='em_andamento');
    const atualIdx=emIdx>=0?emIdx:rows.length-1, atual=rows[atualIdx];
    const concl=rows.filter(r=>r.status==='concluida').length;
    const perc=Math.round((concl/rows.length)*100);
    const obraConcluida=payload.primeiraJaConcluida&&rows.length===1;
    _append(S.OBRAS,[obraId,payload.nome,payload.descricao||'',payload.dataInicio,payload.dataPrevisaoTermino||'',obraConcluida?'Concluída':'Ativa',atual.id,atual.nome,atualIdx+1,rows.length,atual.setorId,atual.setorNome,obraConcluida?100:perc,obraConcluida?payload.dataInicio:'',new Date().toISOString()]);

    // MELHORIA: batch insert das etapas com setValues em vez de N appendRows
    const eoSh=_SS().getSheetByName(S.ETAPAS_OBRA), now=new Date().toISOString();
    const matrix=rows.map(r=>[r.id,obraId,r.templateId,r.nome,r.setorId,r.setorNome,r.responsavel,r.prazoDias,r.ordem,r.status,r.inicioProgr,r.fimProgr,r.inicioReal,r.fimReal,0,'','','',now]);
    const lastRow=eoSh.getLastRow();
    eoSh.getRange(lastRow+1,1,matrix.length,matrix[0].length).setValues(matrix);

    _bust('sht_'+S.ETAPAS_OBRA,'sht_'+S.OBRAS);
    if(payload.primeiraJaConcluida&&rows[0]){
      const r0=rows[0];
      _append(S.HISTORICO,[_id(),obraId,payload.nome,r0.id,r0.nome,r0.setorId,r0.setorNome,u.id,u.nome,'ETAPA_CONCLUIDA',_iso(dataInicio),0,'',payload.obsInicio||'Marcada como concluída na criação da obra','',now]);
    }
    _audit(obraId,u.nome,'OBRA_CRIADA',`${payload.nome} — ${rows.length} etapas`);
    _bustDash();
    return {success:true,id:obraId};
  } catch(e){ _logError('createObra',e,{nome:payload.nome}); return {error:'Erro ao criar obra: '+e.message}; }
}

function updateObra(token, p) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  const r=_updateFields(S.OBRAS,'ID',p.id,{Nome:p.nome,Descricao:p.descricao||'',DataPrevisaoTermino:p.dataPrevisaoTermino||''});
  _audit(p.id,u.nome,'OBRA_EDITADA',p.nome); _bustDash(); return r;
}

function pausarObra(token, obraId, justificativa) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  if(!justificativa) return {error:'Justificativa obrigatória para pausar obra', code:'VALIDATION'};
  _updateFields(S.OBRAS,'ID',obraId,{Status:'Pausada'});
  // CORREÇÃO: buscar nome da obra antes de salvar ocorrência
  const obras=_readSheet(S.OBRAS), obra=obras.find(o=>o.ID===obraId);
  _append(S.OCORRENCIAS,[_id(),obraId,obra?obra.Nome:'','','','pausa',justificativa,'aberta',u.nome,new Date().toISOString(),'','']);
  _audit(obraId,u.nome,'OBRA_PAUSADA',justificativa); _bustDash(); return {success:true};
}

function reativarObra(token, obraId) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  _updateFields(S.OBRAS,'ID',obraId,{Status:'Ativa'});
  _audit(obraId,u.nome,'OBRA_REATIVADA',''); _bustDash(); return {success:true};
}

function deleteObra(token, obraId) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  _delete(S.OBRAS,'ID',obraId);
  // Deletar etapas vinculadas (iteração reversa para segurança de índices)
  const sh=_SS().getSheetByName(S.ETAPAS_OBRA), raw=sh.getDataRange().getValues();
  const ix=_idx(raw[0]), oiI=ix['ObraID'];
  for(let i=raw.length-1;i>=1;i--) if(raw[i][oiI]===obraId) sh.deleteRow(i+1);
  _bust('sht_'+S.ETAPAS_OBRA,'sht_'+S.OBRAS);
  _audit(obraId,u.nome,'OBRA_EXCLUIDA',''); _bustDash(); return {success:true};
}

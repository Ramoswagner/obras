// ============================================================
// OBRAS HB v3.1 — Ocorrências
// Hospital da Baleia
// ============================================================

function saveOcorrencia(token, oc) {
  const u=_sess(token); if(!u) return {error:'Não autorizado', code:'FORBIDDEN'};
  if(!oc.descricao||!oc.descricao.trim()) return {error:'Descrição obrigatória', code:'VALIDATION'};
  const id=_id();
  _append(S.OCORRENCIAS,[id,oc.obraId,oc.obraNome||'',oc.etapaId||'',oc.etapaNome||'',oc.tipo||'informacao',oc.descricao,'aberta',u.nome,new Date().toISOString(),'','']);
  _audit(oc.obraId,u.nome,'OCORRENCIA_ABERTA',`${oc.tipo}:${oc.descricao.substring(0,60)}`);
  _bust('sht_'+S.OCORRENCIAS); return {success:true,id};
}
function resolverOcorrencia(token, ocId, resolucao) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  _updateFields(S.OCORRENCIAS,'ID',ocId,{Status:'resolvida',Resolucao:resolucao,DataResolucao:new Date().toISOString()});
  _audit(null,u.nome,'OCORRENCIA_RESOLVIDA',ocId); _bust('sht_'+S.OCORRENCIAS); return {success:true};
}

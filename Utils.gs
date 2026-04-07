// ============================================================
// OBRAS HB v3.1 — Constantes e funções utilitárias puras
// Hospital da Baleia
// ============================================================

const S = {
  SETORES:     'SETORES',
  ETAPAS:      'ETAPAS',
  OBRAS:       'OBRAS',
  ETAPAS_OBRA: 'ETAPAS_OBRA',
  USUARIOS:    'USUARIOS',
  HISTORICO:   'HISTORICO',
  OCORRENCIAS: 'OCORRENCIAS',
  APROVACOES:  'APROVACOES',
  AUDIT:       'AUDIT',
  CONFIG:      'CONFIG'
};

const SCHEMA_VERSION = '3.1';

function _iso(d) {
  if(!d) return '';
  try { return (d instanceof Date?d:new Date(d)).toISOString().split('T')[0]; } catch(e){ return ''; }
}
function _mesKey(d) { return d.toLocaleString('pt-BR',{month:'short',year:'2-digit'}); }
function _id() { return Utilities.getUuid(); }
function _token() { return Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,''); }

// CORREÇÃO: hash com salt por usuário
function _hash(s, salt) {
  const saltStr = salt || 'hbLegacySalt2025';
  const b=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s+saltStr);
  return b.map(x=>('0'+(x&0xff).toString(16)).slice(-2)).join('');
}
function _genSalt() { return Utilities.getUuid().replace(/-/g,''); }

// MELHORIA: log de erros estruturado
function _logError(fn, e, ctx) {
  try {
    Logger.log(JSON.stringify({fn, msg:e.message, stack:e.stack||'', ctx:JSON.stringify(ctx||{}).slice(0,400), ts:new Date().toISOString()}));
  } catch(_){}
}

function _audit(obraId, usuNome, acao, detalhe) {
  try { _SS().getSheetByName(S.AUDIT).appendRow([_id(),obraId||'',usuNome,acao,detalhe,new Date().toISOString()]); } catch(e){}
}

// ============================================================
// OBRAS HB v3.1 — Autenticação, sessão e controle de acesso
// Hospital da Baleia
// ============================================================

function login(email, senha) {
  try {
    const data=_readSheet(S.USUARIOS);
    const u=data.find(r=>r.Email===email);
    if(!u) return {success:false, message:'E-mail ou senha incorretos.'};
    if(!u.Ativo) return {success:false, message:'Usuário inativo.'};

    // CORREÇÃO: usar salt individual do usuário
    const salt = u.Salt || '';
    // Suporte a senhas legadas (sem salt individual)
    const hashNovo = _hash(senha, salt);
    const hashLegado = _hash(senha, 'hbLegacySalt2025');
    if(u.SenhaHash !== hashNovo && u.SenhaHash !== hashLegado) {
      return {success:false, message:'E-mail ou senha incorretos.'};
    }
    // Migração automática: se usava hash legado, atualizar para salt individual
    if(u.SenhaHash === hashLegado && salt === '') {
      const novoSalt = _genSalt();
      _updateFields(S.USUARIOS,'ID',u.ID,{Salt:novoSalt, SenhaHash:_hash(senha,novoSalt)});
    }

    const token=_token();
    const user={id:u.ID,nome:u.Nome,email:u.Email,perfil:u.Perfil,setorId:u.SetorID,setorNome:u.SetorNome};
    CacheService.getScriptCache().put('tok_'+token,JSON.stringify(user),7200);
    _audit(null,u.Nome,'LOGIN','Acesso realizado');
    return {success:true,token,user};
  } catch(e){ _logError('login',e,{email}); return {success:false,message:'Erro interno.'}; }
}

function logout(token) { if(token) CacheService.getScriptCache().remove('tok_'+token); return {success:true}; }
function checkSession(token) {
  const u=_sess(token);
  if(!u) return {valid:false};
  // MELHORIA: retorna badge counts junto para polling de notificações
  const pendAprov=u.perfil==='admin'?_rc(S.APROVACOES,30).filter(a=>a.Status==='pendente').length:0;
  const ocAbertas=_rc(S.OCORRENCIAS,30).filter(o=>o.Status==='aberta').length;
  return {valid:true,user:u,pendAprov,ocAbertas};
}

// CORREÇÃO: _sess verifica Ativo a cada chamada (com cache curto de 60s)
function _sess(token) {
  if(!token) return null;
  const c=CacheService.getScriptCache().get('tok_'+token);
  if(!c) return null;
  const user=JSON.parse(c);
  // Verificar se usuário ainda está ativo (cache 60s para não sobrecarregar)
  const ativoKey='ativo_'+user.id;
  const ativoCache=CacheService.getScriptCache().get(ativoKey);
  if(ativoCache==='false') return null; // usuário foi desativado
  if(!ativoCache) {
    const data=_readSheet(S.USUARIOS);
    const u=data.find(r=>r.ID===user.id);
    const ativo = u&&u.Ativo?'true':'false';
    CacheService.getScriptCache().put(ativoKey,ativo,60);
    if(ativo==='false') return null;
  }
  return user;
}

// MELHORIA: invalidar cache de ativo ao desativar usuário
function _invalidateUserSession(userId) {
  CacheService.getScriptCache().put('ativo_'+userId,'false',60);
}

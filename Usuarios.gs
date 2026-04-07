// ============================================================
// OBRAS HB v3.1 — Gestão de usuários e setores
// Hospital da Baleia
// ============================================================

function saveSetor(token, s) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  if(s.id){
    const r=_updateFields(S.SETORES,'ID',s.id,{Nome:s.nome,Cor:s.cor||'#0A2E4A',Codigo:s.codigo||''});
    _audit(null,u.nome,'SETOR_EDITADO',s.nome); _bust('sht_'+S.SETORES); return r;
  }
  const id=_id(); _append(S.SETORES,[id,s.nome,s.cor||'#0A2E4A',s.codigo||'',new Date().toISOString()]);
  _audit(null,u.nome,'SETOR_CRIADO',s.nome); return {success:true,id};
}
function deleteSetor(token, id) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  _audit(null,u.nome,'SETOR_EXCLUIDO',id); return _delete(S.SETORES,'ID',id);
}

function saveUsuario(token, us) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};

  // CORREÇÃO: validação de e-mail e senha
  if(!us.email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(us.email)) return {error:'E-mail inválido', code:'VALIDATION'};
  if(!us.nome||us.nome.trim().length<2) return {error:'Nome deve ter ao menos 2 caracteres', code:'VALIDATION'};

  if(us.id){
    // Edição
    const fields={Nome:us.nome,Email:us.email,SetorID:us.setorId||'',SetorNome:us.setorNome||'',Perfil:us.perfil||'setor',Ativo:us.ativo!==false,EmailNotif:us.emailNotif?true:false};
    if(us.novaSenha){
      if(us.novaSenha.length<6) return {error:'Senha deve ter no mínimo 6 caracteres', code:'VALIDATION'};
      const novoSalt=_genSalt();
      fields.Salt=novoSalt; fields.SenhaHash=_hash(us.novaSenha,novoSalt);
    }
    // CORREÇÃO: invalidar cache de ativo ao desativar usuário
    if(us.ativo===false) _invalidateUserSession(us.id);
    const r=_updateFields(S.USUARIOS,'ID',us.id,fields); _bustDash(); return r;
  }

  // Criação
  if(!us.senha||us.senha.length<6) return {error:'Senha deve ter no mínimo 6 caracteres', code:'VALIDATION'};
  const salt=_genSalt(), id=_id();
  _append(S.USUARIOS,[id,us.nome,us.email,_hash(us.senha,salt),salt,us.setorId||'',us.setorNome||'',us.perfil||'setor',true,us.emailNotif?true:false,new Date().toISOString()]);
  _audit(null,u.nome,'USUARIO_CRIADO',us.nome); return {success:true,id};
}

function deleteUsuario(token, id) {
  const u=_sess(token); if(!u||u.perfil!=='admin') return {error:'Não autorizado', code:'FORBIDDEN'};
  _invalidateUserSession(id);
  _audit(null,u.nome,'USUARIO_EXCLUIDO',id); return _delete(S.USUARIOS,'ID',id);
}


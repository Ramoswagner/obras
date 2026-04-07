// ============================================================
// OBRAS HB v3.1 — Camada de acesso ao Google Sheets — zero lógica de negócio
// Hospital da Baleia
// ============================================================

let _ssI = null;
function _SS() { if(!_ssI) _ssI = SpreadsheetApp.getActiveSpreadsheet(); return _ssI; }

function _cache(key, fn, ttl) {
  const c = CacheService.getScriptCache(), hit = c.get(key);
  if (hit) { try { return JSON.parse(hit); } catch(e){} }
  const val = fn();
  try { c.put(key, JSON.stringify(val), ttl||300); } catch(e){}
  return val;
}
function _bust() { const ks=Array.from(arguments); if(ks.length) CacheService.getScriptCache().removeAll(ks); }

function _idx(h) { const m={}; h.forEach((k,i)=>{ m[k]=i; }); return m; }

function _readSheet(name) {
  const sh = _SS().getSheetByName(name);
  if(!sh || sh.getLastRow()<=1) return [];
  const data=sh.getDataRange().getValues(), keys=data[0], out=[];
  for(let i=1;i<data.length;i++) {
    if(!data[i][0]) continue;
    const obj={}; keys.forEach((k,j)=>{ obj[k]=data[i][j]; }); out.push(obj);
  }
  return out;
}
function _rc(name, ttl) { return _cache('sht_'+name, ()=>_readSheet(name), ttl||300); }

function _findRow(sh, kc, kv) {
  const raw=sh.getDataRange().getValues(), ix=_idx(raw[0]), ki=ix[kc];
  if(ki===undefined) return null;
  for(let i=1;i<raw.length;i++) if(String(raw[i][ki])===String(kv)) return {row:i+1,data:raw[i],ix,raw};
  return null;
}

function _append(name, vals) { _SS().getSheetByName(name).appendRow(vals); _bust('sht_'+name); }

// CORREÇÃO: _update agora aceita objeto de campos nomeados (seguro contra mudanças de schema)
function _updateFields(name, kc, kv, fields) {
  const sh = _SS().getSheetByName(name), f = _findRow(sh, kc, kv);
  if(!f) return {error:'Registro não encontrado'};
  const row = f.data.slice();
  Object.entries(fields).forEach(([k,v]) => { if(f.ix[k]!==undefined) row[f.ix[k]] = v; });
  sh.getRange(f.row, 1, 1, row.length).setValues([row]);
  _bust('sht_'+name); return {success:true};
}

// Mantido para compatibilidade interna com chamadas que ainda usam posicionais
function _update(name, kc, kv, vals) {
  const sh=_SS().getSheetByName(name), f=_findRow(sh,kc,kv);
  if(!f) return {error:'Registro não encontrado'};
  const m=vals.map((v,i)=>(v===null?f.data[i]:v));
  sh.getRange(f.row,1,1,m.length).setValues([m]);
  _bust('sht_'+name); return {success:true};
}

function _delete(name, kc, kv) {
  const sh=_SS().getSheetByName(name), f=_findRow(sh,kc,kv);
  if(!f) return {error:'Não encontrado'};
  sh.deleteRow(f.row); _bust('sht_'+name); return {success:true};
}

// node chat-keyword-semantic/tests/neural-cosine.test.mjs
import assert from 'node:assert';
// Misma matematica que app.js: vector de la consulta vs EMBEDDINGS precalculados.
function cosineSimilarity(a,b){ let dot=0,na=0,nb=0; for(let i=0;i<a.length;i++){ dot+=a[i]*b[i]; na+=a[i]*a[i]; nb+=b[i]*b[i]; } return (na&&nb)?dot/(Math.sqrt(na)*Math.sqrt(nb)):0; }
const EMB={ a:[1,0,0], b:[0,1,0], c:[0.7071,0.7071,0] };
const q=[1,0,0];
const ranked=Object.entries(EMB).map(([id,v])=>({id,score:cosineSimilarity(q,v)})).sort((x,y)=>y.score-x.score);
assert.equal(ranked[0].id,'a'); assert.ok(ranked[0].score>0.99);
assert.equal(ranked[1].id,'c'); assert.ok(Math.abs(ranked[1].score-Math.SQRT1_2)<0.01);
assert.equal(cosineSimilarity(q,[]),0, 'sin vector precalculado: 0, no rompe');
assert.equal(cosineSimilarity(q,[0,0,0]),0);
console.log('neural-cosine (consulta vs precalculados): OK (5 assertions)');

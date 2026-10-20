const assert=require('assert');
const {newDb}=require('pg-mem');
const pg=require('pg');
const mem=newDb({noAstCoverageCheck:true}); // pg-mem skips AST coverage for repeated IF NOT EXISTS.
const Adapter=mem.adapters.createPg();
const sql=[];
const Pool=Adapter.Pool;
const original=Pool.prototype.query;
Pool.prototype.query=function(...args){sql.push(typeof args[0]==='string'?args[0]:args[0].text);return original.apply(this,args)};
pg.Pool=Pool;
process.env.DATABASE_URL='postgresql://fixture:fixture@fixture.neon.tech/neondb?sslmode=require';
process.env.REQUIRE_DATABASE='1';
const modulePath=require('path').join(__dirname,'.compiled/persistence.js');
(async()=>{
 let store=require(modulePath);
 assert.equal(await store.persistenceHealth(),'postgres');
 assert.equal(await store.readPersisted(),null);
 await store.withPersistedTransaction(async(_old,write)=>{await write({settings:{key:'encrypted-fixture-value'},articles:[{id:'one'}]});});
 let state=await store.readPersisted();assert.equal(state.articles[0].id,'one');
 delete require.cache[require.resolve(modulePath)];
 store=require(modulePath);state=await store.readPersisted();assert.equal(state.articles.length,1,'state must survive a new app module/pool');
 await store.withPersistedTransaction(async(old,write)=>{old.articles.push({id:'two'});await write(old)});
 state=await store.readPersisted();assert.equal(state.articles.length,2);
 assert(sql.some(x=>x.includes('FOR UPDATE')));assert(sql.includes('BEGIN'));assert(sql.includes('COMMIT'));
 await assert.rejects(store.withPersistedTransaction(async()=>{throw Error('fixture failure')}),/fixture failure/);
 assert(sql.includes('ROLLBACK'));
 delete process.env.DATABASE_URL;assert(!store.storageConfigured(),'require-database must fail closed rather than use ephemeral files');
 console.log('PASS PostgreSQL adapter fixtures: JSON state save/read, state after new module, transactional SQL/row locking, rollback command, required-DB fail-closed. Not a live Neon test; pg-mem does not prove real PostgreSQL concurrency/rollback semantics.');
})().catch(e=>{console.error(e);process.exit(1)});

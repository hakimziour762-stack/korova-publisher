import {Pool, type PoolClient} from 'pg';

const TABLE='korova_publication_state';
let pool:Pool|undefined;
let initialized:Promise<void>|undefined;
export function postgresEnabled(){return !!process.env.DATABASE_URL;}
export function databaseRequired(){return process.env.REQUIRE_DATABASE==='1'||process.env.RENDER==='true';}
export function storageConfigured(){return !databaseRequired()||postgresEnabled();}
function getPool(){
 if(!process.env.DATABASE_URL)throw Error('قاعدة البيانات الدائمة غير مربوطة. اضبط DATABASE_URL؛ لن نحفظ بياناتك على قرص مؤقت.');
 if(!pool){
  const u=new URL(process.env.DATABASE_URL);
  if(!['postgres:','postgresql:'].includes(u.protocol))throw Error('DATABASE_URL يجب أن يكون رابط PostgreSQL.');
  // Enforce certificate verification. Do not inherit permissive sslmode=require parsing.
  for(const k of ['sslmode','sslcert','sslkey','sslrootcert'])u.searchParams.delete(k);
  pool=new Pool({connectionString:u.toString(),ssl:{rejectUnauthorized:true},max:3,idleTimeoutMillis:5000,connectionTimeoutMillis:12000,statement_timeout:15000,application_name:'korova-publisher'});
  pool.on('error',()=>{console.error('تعذر الاتصال بقاعدة بيانات مكتب كوروفا.');});
 }
 return pool;
}
async function schema(){
 if(!initialized){initialized=(async()=>{
  await getPool().query(`CREATE TABLE IF NOT EXISTS ${TABLE} (id TEXT PRIMARY KEY, payload JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  await getPool().query(`INSERT INTO ${TABLE} (id,payload) VALUES ($1,$2::jsonb) ON CONFLICT (id) DO NOTHING`,['main','null']);
 })().catch(e=>{initialized=undefined;throw e});}
 await initialized;
}
export async function readPersisted():Promise<unknown|null>{
 await schema();
 const out=await getPool().query(`SELECT payload FROM ${TABLE} WHERE id=$1`,['main']);
 return out.rows[0]?.payload??null;
}
export async function withPersistedTransaction<T>(fn:(payload:unknown|null,write:(data:unknown)=>Promise<void>)=>Promise<T>):Promise<T>{
 await schema();const client:PoolClient=await getPool().connect();
 try{
  await client.query('BEGIN');
  // A row lock serializes encrypted state updates across deploys/processes.
  const read=await client.query(`SELECT payload FROM ${TABLE} WHERE id=$1 FOR UPDATE`,['main']);
  const result=await fn(read.rows[0]?.payload??null,async data=>{await client.query(`UPDATE ${TABLE} SET payload=$2::jsonb, updated_at=NOW() WHERE id=$1`,['main',JSON.stringify(data)]);});
  await client.query('COMMIT');return result;
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
export async function persistenceHealth(){if(postgresEnabled()){await schema();await getPool().query('SELECT 1');return 'postgres';}if(databaseRequired())throw Error('DATABASE_URL required');return 'local-file';}

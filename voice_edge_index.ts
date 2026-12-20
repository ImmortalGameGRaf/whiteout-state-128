export {};
// Deploy as the Supabase Edge Function "state128-voice".
// This project uses its own nickname/password sessions, not Supabase Auth.
// JWT verification at the gateway may be disabled; EVERY operation here checks the custom session in SQL.
// Never put SUPABASE_SERVICE_ROLE_KEY in website files, request data, or GitHub.
const project = Deno.env.get('SUPABASE_URL')?.replace(/\/$/, '') || '';
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const origin = 'https://immortalgamegraf.github.io';
const bucket = 'state128-voice-private';
const maxBytes = 2_000_000;
const maxRequest = 2_800_000;
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Vary': 'Origin',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};
class HttpError extends Error { status:number; constructor(message:string,status=400){super(message);this.status=status;} }
const auth = () => ({apikey:service, Authorization:'Bearer '+service});
function json(value:unknown, status=200) { return new Response(JSON.stringify(value), {status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}}); }
function isObject(v:unknown): v is Record<string,unknown> {return typeof v==='object'&&v!==null&&!Array.isArray(v);}
async function boundedJSON(req:Request):Promise<Record<string,unknown>> {
  const n=Number(req.headers.get('content-length')||0);
  if(n>maxRequest) throw new HttpError('Файл слишком большой',413);
  if(!req.body)throw new HttpError('Пустой запрос');
  const reader=req.body.getReader(), chunks:Uint8Array[]=[];let total=0;
  try {while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxRequest){await reader.cancel();throw new HttpError('Файл слишком большой',413);}chunks.push(value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  let value:unknown;try{value=JSON.parse(new TextDecoder().decode(bytes));}catch{throw new HttpError('Некорректный запрос');}
  if(!isObject(value))throw new HttpError('Некорректный запрос');return value;
}
async function gate(session:string,action:string,args:Record<string,unknown>={}):Promise<any>{
  const r=await fetch(project+'/rest/v1/rpc/state128_voice_gateway',{method:'POST',headers:{...auth(),'Content-Type':'application/json'},body:JSON.stringify({session_token:session,action,args}),signal:AbortSignal.timeout(15000)});
  let j:any;try{j=await r.json();}catch{throw new HttpError('Сервер голосовых сообщений недоступен',502);}
  if(!r.ok){const known=j?.code==='P0001'&&typeof j.message==='string';throw new HttpError(known?j.message:'Ошибка сервера голосовых сообщений',known?(/Сессия истекла|Войдите в профиль/.test(j.message)?401:403):502);}
  return j;
}
const mediaExt:Record<string,string>={'audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'m4a'};
function decodeAudio(value:unknown,mime:string):Uint8Array{
  if(typeof value!=='string'||value.length>Math.ceil(maxBytes/3)*4||!(/^[A-Za-z0-9+/]+={0,2}$/).test(value))throw new HttpError('Некорректная запись');
  let raw:string;try{raw=atob(value);}catch{throw new HttpError('Некорректная запись');}
  if(raw.length<16||raw.length>maxBytes)throw new HttpError('Размер записи должен быть не более 2 МБ',413);
  const b=Uint8Array.from(raw,c=>c.charCodeAt(0));
  const magic=(start:number,seq:number[])=>seq.every((v,i)=>b[start+i]===v);
  if(!(mime==='audio/webm'&&magic(0,[0x1a,0x45,0xdf,0xa3])||mime==='audio/ogg'&&magic(0,[79,103,103,83])||mime==='audio/mp4'&&magic(4,[102,116,121,112])))throw new HttpError('Формат аудио не поддерживается');
  return b;
}
function validPath(path:unknown):path is string{return typeof path==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webm|ogg|m4a)$/.test(path);}
async function cleanup(session:string){
  // Old pending uploads and deleted messages are inaccessible; remove unreferenced files on subsequent uploads.
  try{const paths=await gate(session,'cleanup');if(!Array.isArray(paths))return;const batch=paths.filter(validPath).slice(0,20);if(!batch.length)return;
    const r=await fetch(project+'/storage/v1/object/'+bucket,{method:'DELETE',headers:{...auth(),'Content-Type':'application/json'},body:JSON.stringify({prefixes:batch}),signal:AbortSignal.timeout(8000)});
    if(r.ok)await gate(session,'forget',{paths:batch});
  }catch{/* Cleanup must not affect a successfully sent message. */}
}
Deno.serve(async (req:Request)=>{
  const requestOrigin=req.headers.get('origin');
  if(requestOrigin&&requestOrigin!==origin)return json({error:'Недопустимый источник'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return json({error:'Используйте POST'},405);
  if(!project||!service)return json({error:'Сервер не настроен'},503);
  try{
    const b=await boundedJSON(req);
    const session=b.session_token;
    if(typeof session!=='string'||!(/^[a-f0-9]{64}$/i).test(session))throw new HttpError('Войдите в профиль',401);
    if(b.action==='upload'){
      const kind=b.kind,target=b.target,mime=b.mime,seconds=b.seconds;
      if((kind!=='direct'&&kind!=='community')||typeof target!=='string'||target.length<1||target.length>100||typeof mime!=='string'||!Object.hasOwn(mediaExt,mime)||typeof seconds!=='number'||!Number.isInteger(seconds)||seconds<1||seconds>120)throw new HttpError('Некорректная запись');
      const bytes=decodeAudio(b.audio,mime);
      const path=crypto.randomUUID()+'.'+mediaExt[mime];
      await gate(session,'prepare',{kind,target,mime,seconds,bytes:bytes.byteLength,path});
      const up=await fetch(project+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{...auth(),'Content-Type':mime,'x-upsert':'false','cache-control':'0'},body:bytes,signal:AbortSignal.timeout(25000)});
      if(!up.ok)throw new HttpError('Не удалось загрузить запись. Повторите позже.',502);
      // Do not delete the file if the commit response is lost: the transaction may already have succeeded.
      const result=await gate(session,'commit',{path});
      await cleanup(session);
      return json({id:result.id});
    }
    if(b.action==='read'){
      const kind=b.kind,id=b.id;
      if(!['direct','community','direct_report','community_report'].includes(String(kind))||typeof id!=='string'||!(/^[1-9][0-9]{0,18}$/).test(id))throw new HttpError('Некорректный запрос');
      const m=await gate(session,'read',{kind,id});
      if(!validPath(m?.path)||!Object.hasOwn(mediaExt,m?.mime)||!Number.isInteger(m?.bytes)||m.bytes<1||m.bytes>maxBytes)throw new HttpError('Голосовое сообщение недоступно',404);
      const r=await fetch(project+'/storage/v1/object/authenticated/'+bucket+'/'+m.path,{headers:auth(),signal:AbortSignal.timeout(20000)});
      if(!r.ok)throw new HttpError('Запись недоступна',404);
      const bytes=await r.arrayBuffer();if(bytes.byteLength!==m.bytes||bytes.byteLength>maxBytes)throw new HttpError('Запись недоступна',404);
      return new Response(bytes,{headers:{...headers,'Content-Type':m.mime,'Content-Length':String(bytes.byteLength)}});
    }
    throw new HttpError('Неизвестное действие');
  }catch(e){if(e instanceof HttpError)return json({error:e.message},e.status);return json({error:'Не удалось связаться с сервером. Проверьте чат перед повторной отправкой.'},502);}
});

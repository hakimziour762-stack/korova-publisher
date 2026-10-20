const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');
const file=path.join(__dirname,'../lib/news-pipeline.ts');
let source=fs.readFileSync(file,'utf8').replace("import 'server-only';",'');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));mod._compile(js,file);
const {discoverNewsCandidates,writeGroundedArabicDraft}=mod.exports;
(async()=>{
 const now=Date.now();
 const xml=`<?xml version="1.0"?><rss><channel><item><title>اختبار خبر كرة قدم</title><link>https://www.bbc.co.uk/sport/football/12345</link><pubDate>${new Date(now-60_000).toUTCString()}</pubDate></item><item><title>قديم</title><link>https://www.bbc.co.uk/sport/football/old</link><pubDate>${new Date(now-100*3600_000).toUTCString()}</pubDate></item><item><title>نطاق غير موثوق</title><link>https://example.invalid/story</link><pubDate>${new Date(now).toUTCString()}</pubDate></item></channel></rss>`;
 const result=await discoverNewsCandidates(async()=>new Response(xml,{status:200}),now);
 if(result.length!==1||result[0].title!=='اختبار خبر كرة قدم'||!result[0].url.includes('bbc.co.uk'))throw new Error('RSS freshness/domain filtering failed: '+JSON.stringify(result));
 const candidate={title:'مصدر موثق',url:'https://www.bbc.co.uk/sport/football/12345',publishedAt:new Date(now).toISOString(),source:'BBC Sport'};
 const generated=await writeGroundedArabicDraft('not-a-real-key',candidate,'نص مصدر طويل ومحدد',async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({title:'عنوان دقيق',body:'فقرة أولى مدعومة من المصدر وتشرح الوقائع التي وردت فيه بوضوح ومن دون إضافة أي معلومة خارج النص الأصلي.\\n\\nفقرة ثانية توضح السياق الوارد في المصدر نفسه مع الحفاظ على نسب المعلومات إلى الجهة التي نقلها، وتجنب الجزم بما لم يرد فيه.'})}}]}),{status:200,headers:{'content-type':'application/json'}}));
 if(generated.title!=='عنوان دقيق'||!generated.body.includes('فقرة ثانية'))throw new Error('Grounded draft response parse failed.');
 console.log('PASS RSS freshness/allowlist/dedup and grounded-writer JSON handling.');
})().catch(e=>{console.error(e);process.exit(1)});

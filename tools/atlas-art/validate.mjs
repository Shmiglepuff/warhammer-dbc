import fs from 'node:fs/promises';
import {validateBytes} from 'gltf-validator';
const folder='../../assets/sector/models/';
const files=(await fs.readdir(folder,{recursive:true})).filter(f=>f.endsWith('.glb'));
let e=0,w=0,bytes=0;const issues={},reports=[];
for(let f of files){
 const bin=await fs.readFile(folder+f);
 bytes+=bin.length;
 const r=await validateBytes(bin,{uri:f,maxIssues:75,writeTimestamp:false});
 const i=r.issues;
 e+=i.numErrors;w+=i.numWarnings;
 for(const v of i.messages.filter(i=>i.severity<=1))issues[v.code]=(issues[v.code]||0)+1;
 reports.push({name:f,size:bin.length,errors:i.numErrors,warnings:i.numWarnings,first:i.messages.filter(i=>i.severity<=1).slice(0,2)});
}
const summary={count:files.length,MiB:bytes/1048576,errors:e,warnings:w,issues};
console.log(summary);if(process.argv[2])await fs.writeFile(process.argv[2],JSON.stringify({summary,reports},null,2));
if(e||files.length!==197)process.exitCode=1;

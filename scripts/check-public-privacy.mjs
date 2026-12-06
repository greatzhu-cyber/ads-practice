import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const paths=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const blocked=/^(?:content|private|private-content|tests|public\/figures|outputs|work)\/|^\.openai\/hosting\.json$|(?:^|\/)(?:\.env(?:\..*)?|\.dev\.vars.*|ads-worker\.json)$|\.(?:db|sqlite3?|pem|p12|pfx|log)$/i;
const patterns=[
 ['user-home',/\b[A-Z]:(?:\\{1,2}|\/)(?:Users|Documents and Settings)(?:\\{1,2}|\/)[^\s"<>]+/i],
 ['user-home',/\/(?:home|Users)\/[A-Za-z0-9_.-]+/],
 ['device',/\b(?:LAPTOP|DESKTOP)-[A-Z0-9]{3,30}\b/i],
 ['deployment-id',/appgprj_[a-f0-9]{20,}/i],
 ['private-key',/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
 ['credential',/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,}|AKIA[A-Z0-9]{16}|sk-(?:proj-)?[A-Za-z0-9_-]{35,})\b/],
];
const findings=[];
for(const file of paths){
 if(blocked.test(file)){findings.push(file+': blocked private path');continue;}
 if(!fs.existsSync(file))continue;
 const bytes=fs.readFileSync(file);if(bytes.subarray(0,8192).includes(0))continue;
 const text=bytes.toString('utf8');
 for(const [name,pattern] of patterns)if(pattern.test(text))findings.push(file+': '+name);
 for(const match of text.matchAll(/[A-Z0-9._%+-]+@([A-Z0-9.-]+\.[A-Z]{2,})/gi)){
  if(!/(?:^|\.)(?:invalid|test|example)$|^users\.noreply\.github\.com$|^(?:example\.com|example\.org)$/i.test(match[1]))findings.push(file+': non-placeholder email');
 }
}
const historicalPaths=execFileSync('git',['rev-list','--objects','--all'],{encoding:'utf8'}).split('\n').map(line=>line.slice(line.indexOf(' ')+1));
for(const file of historicalPaths)if(blocked.test(file))findings.push('history: blocked private path');
const commitEmails=execFileSync('git',['log','--all','--format=%ae%n%ce'],{encoding:'utf8'}).trim().split(/\s+/);
for(const email of commitEmails)if(email&&!/^[^@]+@(?:example\.invalid|users\.noreply\.github\.com|github\.com)$/i.test(email))findings.push('history: identifying commit email');
if(findings.length){console.error([...new Set(findings)].join('\n'));process.exit(1);}
console.log(`Public privacy guard passed (${paths.length} tracked files).`);

import fs from 'node:fs';
fs.mkdirSync('.openai',{recursive:true});
if(!fs.existsSync('.openai/hosting.json'))fs.copyFileSync('.openai/hosting.example.json','.openai/hosting.json');

import ts from 'typescript';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const files=['src/App.tsx','src/ActiveAccount.tsx','src/Vault.tsx','src/Blueprint.tsx','src/PlanLinks.tsx','src/ExecutionPanel.tsx','src/Positions.tsx','src/interactions.tsx','src/GameShelf.tsx'];
const components={}; const hashes={};
for(const file of files){
 const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');hashes[file]=createHash('sha256').update(source).digest('hex');
 const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 function visit(node,component='module'){
  if(ts.isFunctionDeclaration(node)&&node.name)component=node.name.text;
  if(!components[component])components[component]={text:[],attributes:[]};
  if(ts.isJsxText(node)){const text=node.text.replace(/\s+/g,' ').trim();if(text)components[component].text.push(text);}
  if(ts.isJsxAttribute(node)&&['title','subtitle','label','note','aria-label','placeholder'].includes(node.name.getText(tree))&&node.initializer){components[component].attributes.push({name:node.name.getText(tree),source:node.initializer.getText(tree),dynamic:!ts.isStringLiteral(node.initializer)});}
  ts.forEachChild(node,n=>visit(n,component));
 }
 visit(tree);
}
writeFileSync(new URL('../src/product-presentation.ts',import.meta.url),'// Generated from actual frontend source; run scripts/generate-product-presentation.mjs.\nexport const presentation = '+JSON.stringify({sourceHashes:hashes,components},null,2)+' as const;\n');

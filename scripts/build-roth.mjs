// node scripts/build-roth.mjs [offline.html]
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const dir = fileURLToPath(new URL("../public/study/roth/", import.meta.url));
const read = name => readFileSync(join(dir, name), "utf8");
const source = read("../../../docs/roth-proof-source.md");
const chapters = {};
for (const [, key, title, body] of source.matchAll(/^# ([A-M])\. (.+)\n([\s\S]*?)(?=^# |(?![\s\S]))/gm)) {
  const sections = [...body.matchAll(/^## (\w\.\d+) (.+)\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)]
    .map(([,id,name,text]) => ({id,name,text:text.trim().replace(/\n+---$/, "")}));
  if (key === "E") sections.push({id:"E",name:title,text:body.trim().replace(/\n+---$/, "")});
  chapters[key] = sections;
}
if (Object.values(chapters).flat().length !== 52) throw Error("Unexpected proof outline");
// The editorial checklist remains in the source document only.
chapters.M = chapters.M.slice(0,2);
writeFileSync(join(dir, "proof-data.mjs"), "export const proof = " + JSON.stringify(chapters, null, 2) + ";\n");

if (process.argv[2]) {
  const css = read("katex/katex.min.css").replace(/url\((fonts\/[^)]+)\)/g, (_,file) =>
    "url(data:font/woff2;base64," + readFileSync(join(dir,"katex",file)).toString("base64") + ")");
  // Isolate each local ES module so identically named helpers stay private.
  const script = "const modules={};\n"+["proof-data","lesson","units","model","labs","stepper","app"].map(name=>{
    const code=read(name+".mjs");
    const exports=[...code.matchAll(/^export (?:const|function|class) (\w+)/gm)].map(m=>m[1]);
    const body=code.replace(/^import (\{.*\}) from "\.\/([\w-]+)\.mjs";$/gm,'const $1=modules["$2"];').replace(/^export /gm,"");
    return 'modules["'+name+'"]=(()=>{\n'+body+'\nreturn {'+exports.join(",")+'};})();';
  }).join("\n");
  const inline = js => "<script>" + js.replace(/<\/script/gi,"<\\/script") + "</script>";
  const html = read("index.html")
    .replace(/<link rel="stylesheet".*$/gm,"")
    .replace("</head>", () => "<style>"+css+"\n"+read("roth.css")+"</style></head>")
    .replace(/<script src=.*$/m, () => inline(read("katex/katex.min.js")))
    .replace(/<script type="module".*$/m, () => inline("(()=>{\n"+script+"\n})()"))
    .replaceAll("./course-qr.svg", "data:image/svg+xml;base64,"+readFileSync(join(dir,"course-qr.svg")).toString("base64"))
    .replaceAll("/favicon.png", "data:image/png;base64,"+readFileSync(join(dir,"../../favicon.png")).toString("base64"))
    .replace('href="/study/" aria-label="学习工具"', 'href="#A" aria-label="返回开头"')
    .replace("</body>", () => "<!-- KaTeX 0.16.22\n"+read("katex/LICENSE.txt")+" -->\n</body>");
  writeFileSync(process.argv[2], html);
}

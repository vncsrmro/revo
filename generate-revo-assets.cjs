const fs = require('fs'); const path = require('path');
const {Resvg}=require('../brand-tools/node_modules/@resvg/resvg-js');
async function main(){
 const pngToIco=(await import('../brand-tools/node_modules/png-to-ico/index.js')).default;
 const svg=fs.readFileSync('apps/client/public/revo-icon.svg','utf8');
 fs.mkdirSync('brand/revo',{recursive:true});
 for(const size of [16,24,32,48,64,128,192,256,512,1024]){ const png=new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng();fs.writeFileSync(`brand/revo/revo-${size}.png`,png); }
 fs.copyFileSync('brand/revo/revo-192.png','apps/client/public/icon-192.png');fs.copyFileSync('brand/revo/revo-512.png','apps/client/public/icon-512.png');fs.copyFileSync('brand/revo/revo-512.png','apps/desktop/build/icon.png');
 const ico=await pngToIco([16,24,32,48,64,128,256].map(s=>`brand/revo/revo-${s}.png`));
 for(const f of ['brand/revo/revo.ico','apps/client/public/favicon.ico','apps/desktop/build/icon.ico'])fs.writeFileSync(f,ico);
 fs.copyFileSync('apps/client/public/revo-icon.svg','brand/revo/revo-icon.svg');
 const wordmark=`<svg xmlns="http://www.w3.org/2000/svg" width="540" height="160" viewBox="0 0 540 160"><rect width="540" height="160" rx="24" fill="#15141d"/><g transform="translate(24 24) scale(.21875)">${svg.replace(/<svg[^>]*>|<\/svg>/g,'')}</g><text x="158" y="109" font-family="Segoe UI,Arial,sans-serif" font-weight="800" font-size="98" letter-spacing="-7" fill="#f5f2ff">revo<tspan fill="#a78bfa">.</tspan></text></svg>`;
 fs.writeFileSync('brand/revo/revo-wordmark.svg',wordmark);fs.writeFileSync('brand/revo/revo-wordmark.png',new Resvg(wordmark).render().asPng());
 const sidebar=`<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314"><rect width="164" height="314" fill="#15141d"/><path d="M-50 260L200 10M-50 310L200 60M-50 360L200 110" stroke="#8b5cf6" stroke-width="24" opacity=".13"/><g transform="translate(40 36) scale(.164)">${svg.replace(/<svg[^>]*>|<\/svg>/g,'')}</g><text x="82" y="158" text-anchor="middle" font-family="Segoe UI,Arial" font-size="34" font-weight="800" fill="white">revo<tspan fill="#a78bfa">.</tspan></text><text x="82" y="275" text-anchor="middle" font-family="Segoe UI,Arial" font-size="9" letter-spacing="2" fill="#c4b5fd">PLAY. TALK. REVO.</text></svg>`;
 fs.writeFileSync('brand/revo/installer-sidebar.png',new Resvg(sidebar).render().asPng());
 console.log('Generated SVG, 10 PNG sizes, multi-resolution ICO and installer artwork.');
} main().catch(e=>{console.error(e);process.exit(1)});

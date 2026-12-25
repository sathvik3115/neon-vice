import { chromium } from 'playwright-core'
export async function withPage(url,fn,vp={width:1800,height:1250}){
 const b=await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome',headless:true,args:['--use-angle=gl','--enable-gpu','--ignore-gpu-blocklist']})
 try{const p=await b.newPage({viewport:vp});p.on('console',m=>['error','warning'].includes(m.type())&&console.log('[page]',m.text().slice(0,300)));p.on('pageerror',e=>console.log('[err]',e.message));await p.goto(url);await p.waitForFunction('window.ready',null,{timeout:90000});return await fn(p)}finally{await b.close()}
}

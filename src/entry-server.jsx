// Used only at build time (see prerender.js) to write each page's real content into its HTML file.
import {renderToString} from 'react-dom/server';
import {StaticRouter} from "react-router-dom";
import App from './App.jsx';
import {articles} from './data.js';
// No visitor choice exists at build time: treat cookies as already answered so the cookie notice is not baked into the HTML.
globalThis.localStorage=globalThis.localStorage||{getItem:()=>null,setItem(){},removeItem(){}};
globalThis.sessionStorage=globalThis.sessionStorage||{getItem:()=>'n',setItem(){},removeItem(){}};
export * as data from './data.js';
export const routes=['/','/about','/services','/approach','/industries','/insights','/contact','/privacy','/terms',...articles.map(a=>'/insights/'+a.slug)];
export function render(url){globalThis.__seo=null;const html=renderToString(<StaticRouter location={url}><App/></StaticRouter>);return {html,seo:globalThis.__seo}}

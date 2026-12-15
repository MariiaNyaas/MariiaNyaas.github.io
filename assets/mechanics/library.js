(()=>{
 const node=id=>document.getElementById(id),menu=node('menu-button'),nav=node('nav');
 function showMenu(open){menu.setAttribute('aria-expanded',String(open));nav.classList.toggle('opened',open)}
 menu.onclick=()=>showMenu(menu.getAttribute('aria-expanded')!=='true');
 nav.addEventListener('click',()=>showMenu(false));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('opened')){showMenu(false);menu.focus()}});
 document.addEventListener('click',e=>{if(!e.target.closest('header'))showMenu(false)});
 node('consult').onclick=()=>node('swan-ask').click();
 const catalog=JSON.parse(node('catalog').textContent);
 const report=node('report'),list=node('study-list'),category=node('area'),input=node('query'),prev=node('prev'),next=node('next'),clear=node('reset'),pagePicker=node('page');
 const norm=v=>String(v).toLocaleLowerCase('en').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const areas=new Map(catalog.map(({domain,key,short})=>[domain,{key,short}]));
 const dashboardPaths=new Set([...document.querySelectorAll('.instrument')].map(a=>new URL(a.href).pathname.replace(/\/$/,'')));
 // Use the specialist collection for art filters. Some older studies predate the general index.
 const artIndex=JSON.parse(node('art-catalog').textContent);
 const canonical=url=>new URL(url).pathname.replace(/\/index\.html$/,'').replace(/\/+$/,'');
 function artStudies(rows){
   const byPath=new Map(rows.map(d=>[canonical(d.url),d]));
   const seen=new Set();
   const collection=artIndex.map(d=>{
     const path=canonical(d.url),record=byPath.get(path);
     seen.add(path);
     return {...d,key:'art-'+d.theme,published:record?.published,
       search:norm([d.title,d.summary,d.keywords,d.short,'Art & Capital',record?.search||''].join(' '))};
   });
   const extra=rows.filter(d=>d.art&&!seen.has(canonical(d.url))).map(d=>{
     const text=d.title+' '+d.summary;
     const theme=/museum|subsid|dealer|galler|institution|digital/i.test(text)?'institutions':
       /royalt|resale|ownership|fees|holding period/i.test(text)?'ownership':
       /auction|liquidity|hammer/i.test(text)?'auctions':'markets';
     const short=artIndex.find(row=>row.theme===theme).short;
     return {...d,key:'art-'+theme,short,search:d.search+' '+norm(short)};
   });
   return [...extra,...collection];
 }

 const perPage=4;
 let items=[],start=0;
 function prepare(rows){
  const seen=new Set(),updated=[];
  for(const row of rows){
   if(!row?.title||!row.url||(row.status && !/^published(?:-exploratory)?$/.test(row.status)))continue;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(row.published)||!Number.isFinite(Date.parse(row.published)))continue;
   let u;
   try{u=new URL(row.url,'https://mariianyaas.github.io/')}catch{continue}
   if(u.origin!=='https://mariianyaas.github.io'||u.username||u.password||seen.has(u.href)||dashboardPaths.has(u.pathname.replace(/\/$/,'')))continue;
   seen.add(u.href);
   const domain=areas.get(row.domain)||{key:'other',short:row.domain||'Research'};
   let summary=String(row.summary||'').replace(' Transparent empirical limits and an interactive scenario playground.','').trim();
   if(summary&&!/[.?!…]$/.test(summary))summary+='.';
   const art=domain.key==='art-capital'||u.pathname.startsWith('/art-capital/');
   const search=norm([row.title,summary,row.domain,domain.short,art?'Art & Capital':'',row.topic||''].join(' '));
   updated.push({...row,...domain,url:u.href,summary,art,search});
  }
  return updated.sort((a,b)=>b.published.localeCompare(a.published)||a.title.localeCompare(b.title,'en'))
 }
 const format=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 function el(tag,txt,cls){const a=document.createElement(tag);a.textContent=txt;if(cls)a.className=cls;return a}
 function display(){
   const parts=norm(input.value).split(' ').filter(Boolean),selected=category.value;
   const artSelection=selected.startsWith('art-');
   const collection=artStudies(items);
   node('art-count').textContent=collection.length;
   const source=artSelection?collection:items;
   const rows=source.filter(item=>(!selected||selected==='art-capital'||selected===item.key)&&parts.every(piece=>item.search.includes(piece)));
   const count=rows.length,pages=Math.ceil(count/perPage);
   start=Math.min(start,Math.max(0,pages-1)*perPage);
   const end=Math.min(start+perPage,count),frag=document.createDocumentFragment();
   rows.slice(start,end).forEach((d,i)=>{
    const row=el('article','','paper'),link=el('a',d.title),title=el('h3',''),meta=el('div','','paper-meta');
    link.href=d.url;link.target='_blank';link.rel='noopener';
    meta.append(el('span',d.short));
    if(d.published){
     const time=el('time',format.format(new Date(d.published+'T12:00:00Z')));
     time.dateTime=d.published;meta.append(time)
    }
    title.append(link);row.append(meta,title);
    if(d.summary){
     const more=el('button','','more'),abstract=el('p',d.summary);
     more.type='button';more.setAttribute('aria-label','Summary of '+d.title);
     more.setAttribute('aria-expanded','false');abstract.hidden=true;abstract.id='abstract-'+(start+i);
     more.setAttribute('aria-controls',abstract.id);
     more.onclick=()=>{const expand=abstract.hidden;abstract.hidden=!expand;more.setAttribute('aria-expanded',String(expand))};
     row.append(more,abstract)
    }
    frag.append(row)
   });
   if(!count)frag.append(el('p','No studies found. Try another search or clear the filters.','empty'));
   list.replaceChildren(frag);
   report.textContent=count===1?'1 study':count?(start+1)+'–'+end+' of '+count+' studies':'No results';
   clear.hidden=!input.value&&!selected;
   prev.disabled=start===0;next.disabled=end>=count;
   prev.parentElement.hidden=pages<=1;
   pagePicker.replaceChildren();
   for(let n=1;n<=pages;n++)pagePicker.add(new Option('Page '+n+' of '+pages,n));
   pagePicker.value=String(start/perPage+1);
 }
 const filter=()=>{start=0;display()};
  const selection=new Map([['#research',''],['#art-studies','art-capital'],...artIndex.map(({theme})=>['#art-'+theme,'art-'+theme])]);
 function navigate(hash){
   if(!selection.has(hash))return false;
   category.value=selection.get(hash);input.value='';filter();return true;
 }
 function syncFilter(){
   const hash=category.value==='art-capital'?'#art-studies':category.value.startsWith('art-')?'#'+category.value:'#research';
   if(location.hash!==hash)history.replaceState(null,'',hash);
   filter();
 }
 input.oninput=filter;category.onchange=syncFilter;
 clear.onclick=()=>{input.value='';category.value='';syncFilter();input.focus()};
 document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]');
  if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!navigate(a.hash))return;
  e.preventDefault();
  if(location.hash!==a.hash) history.pushState(null,'',a.hash);
  node('pub-title').focus({preventScroll:true});
  node('research').scrollIntoView({block:'start'});
 });
 window.addEventListener('hashchange',()=>navigate(location.hash));

 function page(n){
  start=n*perPage;display();
  const dest=node('catalogue-start');
  dest.focus({preventScroll:true});
  if(dest.getBoundingClientRect().top<0)dest.scrollIntoView({block:'start'})
 }
 prev.onclick=()=>page(start/perPage-1);next.onclick=()=>page(start/perPage+1);
 pagePicker.onchange=()=>page(Number(pagePicker.value)-1);
 items=prepare(catalog);if(!navigate(location.hash))display();
 fetch('/research.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(rows=>{
  const latest=prepare(rows);
  if(latest.length && JSON.stringify(latest.map(i=>[i.url,i.title,i.summary,i.domain,i.published]))!==JSON.stringify(items.map(i=>[i.url,i.title,i.summary,i.domain,i.published]))){items=latest;display()}
 }).catch(()=>{ /* Keep the verified catalogue available offline. */ });
})();

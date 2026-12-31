(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const all = s => Array.from(document.querySelectorAll(s));
  const fmt = n => n.toLocaleString('en-GB',{maximumFractionDigits:1});
  const icon = window.QueenMarieIcon;
  const pages = {overview:['Site','overview'],links:['Link','performance'],audience:['Your','audience'],wishlist:['Wishlist','activity']};
  const metrics = {visits:'Total visits', clicks:'Outbound clicks',rate:'Click-through rate',gifts:'Amazon clicks'};
  const titles = {visits:'Visits',clicks:'Outbound clicks',rate:'Click-through rate',gifts:'Amazon clicks'};
  const themes = dashboardThemes;
  const date = (s,year=false) => new Date(s+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:year?'numeric':undefined,timeZone:'UTC'});
  const span = p => date(p.start)+' – '+date(p.end,true);
  let days=30, page, data, metric='visits', compare=true, dispose, noticeTimer;
  const content=$('#content');
  const gaPanel=$('#ga-panel');
  let signedIn=false, reportRequest=0;
  all('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,el.dataset.icon==='monogram'?33:18));
  function closeMenus(except) {
    all('.picker > button').forEach(btn=>{
      if(btn===except)return;
      btn.setAttribute('aria-expanded','false');
      btn.nextElementSibling.hidden=true;
    });
  }
  document.addEventListener('click',e=>{
    const btn=e.target.closest('.picker > button');
    closeMenus(btn);
    if(!btn)return;
    const menu=btn.nextElementSibling;
    btn.setAttribute('aria-expanded',String(menu.hidden));
    menu.hidden=!menu.hidden;
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      $('.picker > button[aria-expanded="true"]')?.focus();
      closeMenus();
    }
  });
  document.addEventListener('focusin',e=>{
    if(!e.target.closest('.picker'))closeMenus();
  });
  function options(parent, options, active, choose){
    parent.replaceChildren();
    for(const [key,label] of Object.entries(options)){
      const b=document.createElement('button');
      b.innerHTML=label+icon('check',16);
      b.setAttribute('aria-pressed',String(key===String(active)));
      b.onclick=()=>{
        closeMenus();
        parent.previousElementSibling.focus({preventScroll:true});
        choose(key);
      };
      parent.append(b);
    }
  }
  function themePicker(){
    const button = $('#theme');
    const keys = Object.keys(themes);
    const key = document.documentElement.dataset.theme;
    const next = keys[(keys.indexOf(key)+1)%keys.length];
    button.title = 'Current theme: '+themes[key]+'. Switch to '+themes[next];
    button.setAttribute('aria-label',button.title);
    button.onclick = () => {
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('queenmarie-dashboard-theme',next); } catch {}
      themePicker();
    };
  }
  function panelMessage(title,copy,action){
    gaPanel.replaceChildren();
    const heading=document.createElement('h2'); heading.textContent=title;
    const text=document.createElement('p'); text.textContent=copy;
    gaPanel.append(heading,text);
    if(action){const link=document.createElement('a');link.className='pill';link.href=action.href;link.textContent=action.label;gaPanel.append(link)}
    gaPanel.hidden=false;
  }
  function renderGAReport(report){
    gaPanel.replaceChildren();
    const head=document.createElement('div');head.className='ga-head';
    const intro=document.createElement('div');
    const eyebrow=document.createElement('div');eyebrow.className='eyebrow';eyebrow.textContent='Private Google Analytics';
    const title=document.createElement('h2');title.textContent='Site activity';
    const period=document.createElement('p');period.className='sub';period.textContent='Last '+report.days+' days · refreshed '+new Date(report.generatedAt).toLocaleString('en-GB');
    intro.append(eyebrow,title,period);
    const logout=document.createElement('button');logout.className='pill';logout.type='button';logout.textContent='Sign out';
    logout.addEventListener('click',async()=>{logout.disabled=true;try{await fetch('/api/logout',{method:'POST',credentials:'same-origin'});}finally{location.reload()}});
    head.append(intro,logout);gaPanel.append(head);
    const cards=document.createElement('div');cards.className='ga-metrics';
    const items=[['Active users',report.totals?.activeUsers],['Sessions',report.totals?.sessions],['Page views',report.totals?.screenPageViews],['Events',report.totals?.eventCount]];
    for(const [label,value] of items){const card=document.createElement('div');card.className='ga-metric';const name=document.createElement('span');name.textContent=label;const number=document.createElement('strong');number.textContent=Number(value||0).toLocaleString('en-GB');card.append(name,number);cards.append(card)}
    gaPanel.append(cards);
    const breakdowns=document.createElement('div');
    breakdowns.className='ga-columns';
    gaPanel.append(breakdowns);
    function breakdown(title,rows,event,labels){
      const section=document.createElement('section');
      section.className='ga-breakdown';
      const heading=document.createElement('h3');
      heading.textContent=title;
      section.append(heading);
      breakdowns.append(section);
      const counts=new Map((rows||[]).filter(r=>r.event===event).map(r=>[r.key,r.count]));
      if(!labels.some(([key])=>counts.has(key))){
        const note=document.createElement('p');
        note.className='sub';
        note.textContent=rows?'No matching activity in this period.':'Breakdown unavailable. Check GA4 custom dimensions.';
        section.append(note);
        return;
      }
      for(const [key,label] of labels){
        const line=document.createElement('div');
        line.className='ga-line';
        const name=document.createElement('span'),count=document.createElement('b');
        name.textContent=label;
        count.textContent=fmt(counts.get(key)||0);
        line.append(name,count);
        section.append(line);
      }
    }
    const palettes=Object.values(themes).map(name=>[name,name]);
    breakdown('Theme at entry',report.themes,'site_enter',palettes);
    breakdown('Theme switches',report.themes,'theme_change',palettes);
    breakdown('Outbound clicks',report.destinations,'external_link_click',data.current.platforms.map(p=>[p.id,p.name]));
    if(Array.isArray(report.topPages)&&report.topPages.length){
      const section=document.createElement('div');section.className='ga-breakdown';const h=document.createElement('h3');h.textContent='Top pages';section.append(h);
      for(const row of report.topPages.slice(0,5)){const line=document.createElement('div');line.className='ga-line';const path=document.createElement('span');path.textContent=row.path||'(not set)';const count=document.createElement('b');count.textContent=Number(row.screenPageViews||0).toLocaleString('en-GB');line.append(path,count);section.append(line)}gaPanel.append(section);
    }
  }
  async function loadGAReport(){
    if(!signedIn)return;
    const request=++reportRequest;
    panelMessage('Private Google Analytics','Loading your report…');
    try{
      const response=await fetch('/api/report?days='+days,{credentials:'same-origin',headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error(response.status===401?'Your sign-in expired. Sign in again.':'The report could not be loaded.');
      const report=await response.json();if(request===reportRequest)renderGAReport(report);
    }catch(error){if(request===reportRequest)panelMessage('Google Analytics unavailable',error.message||'Please try signing in again.',{href:'/api/login',label:'Sign in again'})}
  }
  async function initAuth(){
    const action=$('#auth-action');
    try{
      const response=await fetch('/api/session',{credentials:'same-origin',headers:{Accept:'application/json'}});
      signedIn=response.ok && !!(await response.json()).authenticated;
    }catch{signedIn=false}
    action.hidden=signedIn;
    if(signedIn){
      const sample=document.createElement('h2');
      sample.textContent='Sample reports · fictional data';
      gaPanel.after(sample);
      $('#export').setAttribute('aria-label','Export sample report as CSV');
      $('footer .end').textContent='Sample reports use fictional data';
      loadGAReport();
    }
  }
  function sparkline(key){
    const samples=data.current.daily.map(row=>row[key]);
    const values=days===90?Array.from({length:30},(_,i)=>samples.slice(i*3,i*3+3).reduce((a,b)=>a+b,0)/3):samples;
    const min=Math.min(...values),max=Math.max(...values);
    const dots=values.map((v,i)=>[2+108*i/(values.length-1),35-30*(v-min)/(max-min||1)]);
    let path='M'+dots[0].join(' ');
    for(let i=1;i<dots.length;i++){
      const [x,y]=dots[i], [a,b]=dots[i-1], dx=(x-a)*.4;
      path+=' C'+(a+dx)+' '+b+' '+(x-dx)+' '+y+' '+x+' '+y;
    }
    return '<svg class="mini" aria-hidden="true" viewBox="0 0 112 44" preserveAspectRatio="none"><defs><linearGradient id="f-'+key+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="'+path+' L110 44H2Z" fill="url(#f-'+key+')"/><path d="'+path+'" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.65" vector-effect="non-scaling-stroke"/></svg>';
  }
  function stat(key){
    const value=data.current[key],old=data.previous[key],rate=key==='rate';
    const diff=rate?value-old:100*(value-old)/old;
    const badge='<span class="delta '+(diff<0?'loss':'')+'">'+icon('up',14)+Math.abs(diff).toFixed(1)+(rate?' pp':'%')+'</span>';
    return '<button class="stat panel" aria-label="'+metrics[key]+', '+fmt(value)+(rate?'%':'')+', '+(diff<0?'down ':'up ')+Math.abs(diff).toFixed(1)+(rate?' percentage points':'%')+' vs previous period. Show chart" data-stat="'+key+'" aria-pressed="'+(key===metric)+'"><span class="stat-label">'+icon(key==='gifts'?'gift':key,19)+(rate?'<span>Click<span class="qualifier">-through</span> rate</span>':metrics[key])+'</span><strong>'+fmt(value)+(rate?'%':'')+'</strong><span class="stat-foot">'+badge+'<span>vs prior</span></span>'+sparkline(key)+'</button>';
  }
  function trend(){
    dispose?.();
    all('.stat').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.stat===metric)));
    $('#trend').textContent=titles[metric]+' over time';
    $('#comparison').setAttribute('aria-pressed',String(compare));
    $('#legend').innerHTML='<span>Current period</span>'+(compare?'<span>Prior · '+span(data.previous)+'</span>':'');
    $('#description').textContent=metric==='rate'?'Share of visits with at least one outbound click. Changes are in percentage points.':'';
    dispose=QueenMariePlot($('#plot'),data,metric,compare);
  }
  function overview(){
    const p=data.current;
    const platforms=p.platforms.slice(0,5).map((r,i)=>'<a class="destination" href="#links/'+encodeURIComponent(r.name)+'"><span class="logo">'+icon(r.name,20)+'</span><span class="destination-main"><span>'+r.name+'<b>'+fmt(r.count)+'</b></span><i><i style="width:'+100*r.count/p.platforms[0].count+'%"></i></i></span></a>').join('');
    const rows=p.sources.map(r=>'<tr><td>'+r.name+'</td><td>'+fmt(r.count)+'</td><td>'+ (100*r.count/p.visits).toFixed(1)+'%</td></tr>').join('');
    let offset=0;
    const ring=p.devices.map((r,i)=>{
      const pct=100*r.count/p.visits;
      const seg='<circle cx="60" cy="60" r="50" fill="none" stroke="var(--seg'+i+')" pathLength="100" stroke-width="12" stroke-dasharray="'+Math.max(0,pct-.7)+' 100" stroke-dashoffset="'+(-offset)+'"/>';
      offset+=pct;
      return seg;
    }).join('');
    const deviceLabels=p.devices.map((r,i)=>'<div><i style="background:var(--seg'+i+')"></i>'+r.name+'<b>'+(100*r.count/p.visits).toFixed(1)+'%</b></div>').join('');
    content.innerHTML='<div class="stats">'+Object.keys(metrics).map(stat).join('')+'</div>'+
      '<div class="layout"><section class="panel time"><div class="row"><h2 id="trend"></h2><button class="pill compare" id="comparison"><i></i> Compare</button></div><div id="legend"></div><div id="plot"></div><p id="description"></p></section>'+
      '<section class="panel destinations"><div class="row"><h2>Top links</h2><a class="more" href="#links">View all '+icon('right',16)+'</a></div><div class="sub">Outbound clicks by platform</div><div class="list">'+platforms+'</div></section>'+
      '<section class="panel"><div class="row"><h2>Traffic sources</h2><a class="more" href="#audience">Audience '+icon('right',16)+'</a></div><table><thead><tr><th>Source</th><th>Visits</th><th>Share</th></tr></thead><tbody>'+rows+'</tbody></table></section>'+
      '<section class="panel"><h2>Devices</h2><div class="devices"><div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true">'+ring+'</svg><span>'+fmt(p.visits)+'<small>visits</small></span></div><div class="device-list">'+deviceLabels+'</div></div></section></div>';
    const themeRows=p.themes.map(t=>'<tr><td>'+t.name+'</td><td>'+fmt(t.count)+'</td><td>'+fmt(t.count*100/p.visits)+'%</td></tr>').join('');
    content.insertAdjacentHTML('beforeend','<section class="panel theme-summary"><h2>Theme at entry</h2><table><thead><tr><th>Palette</th><th>Visits</th><th>Share</th></tr></thead><tbody>'+themeRows+'</tbody></table></section>');
    all('.stat').forEach(b=>b.onclick=()=>{metric=b.dataset.stat;trend()});
    $('#comparison').onclick=()=>{compare=!compare;trend()};
    trend();
  }
  function render(){
    dispose?.(); dispose=null;
    closeMenus();
    const [key,destination]=location.hash.slice(1).split('/');
    page=Object.hasOwn(pages,key)?key:'overview';
    data=QueenMarieData.get(days);
    $('#dates').textContent=span(data.current);
    options($('#ranges'),Object.fromEntries([7,14,30,90].map(n=>[n,'Last '+n+' days'])),days,n=>{days=Number(n);render();loadGAReport()});
    all('nav a').forEach(a=>a.hash==='#'+page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
    const [a,b]=pages[page];
    document.body.dataset.page=page;
    document.title=a+' '+b+' · Queen Marie · Sample data';
    $('#title').innerHTML=a+' <em>'+b+icon('spark',18)+'</em>';
    if(page==='overview') overview();
    else {
      QueenMarieReport(content,page,data);
      if(page==='wishlist'){
        const summary=$('.report-wishlist-summary');
        summary.insertAdjacentHTML('beforeend','<div class="report-divider"></div><h3>Daily Amazon clicks</h3><div class="wishlist-chart"></div>');
        dispose=QueenMariePlot($('.wishlist-chart'),data,'gifts',false);
      }
      if(page==='links'){
        const index=data.current.platforms.findIndex(p=>encodeURIComponent(p.name)===destination);
        if(index>=0) $('[data-report-index="'+index+'"]').click();
        all('[data-report-index]').forEach(btn=>btn.addEventListener('click',()=>{
          const name=data.current.platforms[Number(btn.dataset.reportIndex)].name;
          history.replaceState(null,'','#links/'+encodeURIComponent(name));
        }));
      }
    }
  }
  $('#export').onclick=()=>{
    const rows=[['Sample data','Report','Period','Start','End','Breakdown','Name','Metric','Value']];
    for(const [period,p] of Object.entries(data)){
      function add(group,name,label,value){rows.push(['Fictional',page,period,p.start,p.end,group,name,label,value])}
      if(page==='overview')for(const day of p.daily)for(const [key,label] of Object.entries(metrics))add('Daily',day.date,label+(key==='rate'?' (%)':''),+day[key].toFixed(2));
      const groups={overview:['platforms','sources','devices','themes'],links:['platforms'],wishlist:['items'],audience:['sources','countries','devices']};
      for(const group of groups[page])for(const item of p[group]){
        add(group,item.name,['platforms','items'].includes(group)?'Clicks':'Visits',item.count);
        if(page==='links')for(const place of item.placements)add(item.name,place.name,'Clicks',place.count);
      }
    }
    const csv=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='Queen-Marie-sample-'+page+'-'+days+'d.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
    clearTimeout(noticeTimer);
    $('#notice').textContent='Sample CSV prepared';
    noticeTimer=setTimeout(()=>$('#notice').textContent='',2500);
  };
  themePicker();
  initAuth();
  window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});
  render();
})();

const traceRoot = document.body.dataset.apiRoot || '';
const traceFetch = (path, options) => fetch(traceRoot + path, options);
const palette = ['#2e7650','#e8aa48','#598cba','#d77a58','#7d6d9e','#a7b75b','#d46f7b'];
const fmt = n => new Intl.NumberFormat('vi-VN').format(n || 0);
const money = n => `${fmt(n)} ₫`;
const chartRefs = {};
const query = () => new URLSearchParams({from:fromDate.value,to:toDate.value,category:category.value,channel:channel.value});

async function loadBatches() {
  const result = await traceFetch('/api/batches').then(r=>r.json());
  const grid = document.querySelector('#batchGrid');
  if (!result.items.length) { grid.innerHTML='<div class="empty-state">Chưa có lô truy xuất thật trong database.</div>'; return; }
  grid.innerHTML = result.items.slice(0,8).map((b,i)=>`<a class="batch-card" data-product-id="${escapeHtml(b.product_id)}" href="${traceRoot}/trace/${encodeURIComponent(b.id)}"><div class="produce-art art-${i%5}"><span>${['🥬','🍊','🌾','🍅','🍃'][i%5]}</span><img src="${traceRoot}/api/batches/${encodeURIComponent(b.id)}/qr.svg" alt="QR ${escapeHtml(b.id)}" loading="lazy"></div><div class="batch-card-content"><div class="card-meta"><span>${escapeHtml(b.category || "Chưa phân loại")}</span><span class="status status-${b.status}">${statusLabel(b.status)}</span></div><h3>${escapeHtml(b.product_name)}</h3><p>${escapeHtml(b.farm_name)} · ${escapeHtml(b.region)}</p><div class="batch-bottom"><span>Mã lô <b>${escapeHtml(b.id)}</b></span><span>HSD ${b.expires_at}</span></div></div></a>`).join('');
  [...grid.querySelectorAll('.batch-card')].forEach(card=>card.addEventListener('click',()=>track('product_view',{product_id:card.dataset.productId,batch_id:card.href.split('/').pop()})));
}
async function loadProducts() {
  const result = await traceFetch('/api/products').then(r=>r.json());
  const grid = document.querySelector('#productGrid');
  if (!result.items.length) { grid.innerHTML='<div class="empty-state">Chưa có sản phẩm từ nguồn dữ liệu.</div>'; return; }
  grid.innerHTML = result.items.map(p => '<article class="source-card" data-product-id="' + escapeHtml(p.id) + '"><div class="source-card-top"><span>OCOP · NGUỒN CÔNG KHAI</span><b>' + escapeHtml(p.id) + '</b></div><h3>' + escapeHtml(p.name) + '</h3><p class="producer">' + escapeHtml(p.producer_name || 'Chưa có chủ thể trong nguồn') + '</p><p>' + escapeHtml(p.region || 'Chưa có địa chỉ') + '</p><div class="source-meta">Dữ liệu cập nhật ' + escapeHtml(p.source_as_of || 'không rõ') + '<br><a href="' + escapeHtml(p.source_url) + '" target="_blank" rel="noopener">Xem nguồn ↗</a></div></article>').join('');
  const cards=Array.from(grid.querySelectorAll('.source-card'));
  const search=document.getElementById('sourceSearch');
  const filterCards=()=>{
    const term=search.value.trim().toLocaleLowerCase('vi');
    let count=0;
    for(const card of cards){
      const visible=card.textContent.toLocaleLowerCase('vi').includes(term);
      card.style.display=visible?'':'none';
      if(visible) count++;
    }
    document.getElementById('sourceCount').textContent=count+' / '+cards.length;
  };
  search.addEventListener('input',filterCards);
  filterCards();
  grid.querySelectorAll('.source-card').forEach(card=>card.addEventListener('click',()=>track('product_view',{product_id:card.dataset.productId})));
}
function statusLabel(s){return ({active:'Đang hoạt động',recalled:'Đã thu hồi',expired:'Hết hạn'})[s]||s;}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function track(event_name, extra={}) {
  const params = new URLSearchParams(location.search);
  const device_type = matchMedia('(max-width:700px)').matches ? 'mobile' : 'desktop';
  traceFetch('/api/events',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({event_name,device_type,utm_source:params.get('utm_source'),utm_campaign:params.get('utm_campaign'),article_id:params.get('article_id'),...extra})}).catch(()=>{});
}
function paint(id,type,labels,sets,opts={}) {
  if(chartRefs[id]) chartRefs[id].destroy();
  const canvas=document.getElementById(id); if(!canvas)return;
  chartRefs[id]=new Chart(canvas,{type,data:{labels,datasets:sets.map((s,i)=>({label:s.label,data:s.data,backgroundColor:s.color||palette[i%palette.length],borderColor:s.color||palette[i%palette.length],borderRadius:type==='bar'?5:0,borderWidth:type==='line'?2:0,fill:type==='line'?{target:'origin',above:'rgba(46,118,80,.08)'}:false,tension:.35,pointRadius:type==='line'?3:0}))},options:{responsive:true,maintainAspectRatio:false,cutout:opts.cutout,plugins:{legend:{display:type==='doughnut'||sets.length>1,position:type==='doughnut'?'bottom':'top',labels:{usePointStyle:true,boxWidth:8,font:{family:'Inter, sans-serif',size:10}}},tooltip:{callbacks:{label:c=>`${c.dataset.label||''}: ${opts.money?money(c.raw):fmt(c.raw)}`}}},scales:type==='doughnut'?{}:{x:{grid:{display:false},ticks:{font:{size:10}}},y:{beginAtZero:true,grid:{color:'#edf0eb'},ticks:{font:{size:10},callback:v=>opts.money?`${fmt(v/1e6)}tr`:fmt(v)}}},onClick:opts.onClick}});
}
async function loadDashboard(){
  const q=query(); const d=await traceFetch(`/api/dashboard?${q}`).then(r=>r.json());
  kpiOrders.textContent=fmt(d.totals.orders); kpiRevenue.textContent=money(d.totals.revenue); kpiAov.textContent=money(d.totals.average_order_value); kpiExpiry.textContent=fmt(d.expiry.within_30_days);
  for(const name of d.categories || []) {
    if(!Array.from(category.options).some(o=>o.value===name)) category.add(new Option(name,name));
  }
  const drill=(records,key,field=key)=> (event,points)=>{
    if(!points.length || d.data_source!=='kiet_dashboard') return;
    const value=records[points[0].index][field];
    if(value!=null) showOrders(null,null,{[key]:value});
  };
  businessInsight.textContent=d.totals.orders?'Các chỉ số dưới đây được tổng hợp từ đơn hàng thật trong database.':'Chưa có đơn hàng thật trong database; không hiển thị doanh thu hoặc nhận xét kinh doanh.'
  const monthNames=d.revenue_by_month.map(x=>x.month);
  paint('revenueChart','bar',monthNames,[{label:'Doanh thu',data:d.revenue_by_month.map(x=>x.revenue),color:palette[0]}],{money:true,onClick:(e,els)=>els.length&&showOrders(monthNames[els[0].index])});
  paint('categoryChart','doughnut',d.category_performance.map(x=>x.category),[{label:'Doanh thu',data:d.category_performance.map(x=>x.revenue)}],{money:true,onClick:drill(d.category_performance,'category')});
  paint('articleChart','bar',d.article_performance.map(x=>x.article_id),[{label:'Đơn hoàn tất',data:d.article_performance.map(x=>x.order_count),color:palette[2]}],{onClick:drill(d.article_performance,'article_id')});
  paint('productsChart','bar',d.top_products.map(x=>x.name),[{label:'Số lượng',data:d.top_products.map(x=>x.units),color:palette[1]}],{onClick:drill(d.top_products,'product_id')});
  paint('opsChart','doughnut',d.operations.map(x=>statusName(x.status)),[{label:'Đơn',data:d.operations.map(x=>x.count),color:palette[3]}],{onClick:drill(d.operations,'status')});
  const riskTypes=['payment_failure','suspicious_login','cancelled_order','suspicious_click'];
  paint('riskChart','bar',riskTypes.map(riskName),[{label:'Đã ghi nhận',data:riskTypes.map(k=>(d.risks.find(x=>x.event_type===k)||{}).count||0),color:'#2e7650'}]);
  const near=d.expiry.within_30_days,total=d.expiry.total;
  paint('expiryChart','doughnut',['Cận hạn','Còn lại'],[{label:'Lô hàng',data:[near,Math.max(0,total-near)],color:'#e8aa48'}],{cutout:'78%'});
  chartRefs.expiryChart.options.rotation=-90;chartRefs.expiryChart.options.circumference=180;chartRefs.expiryChart.update();
  expiryCaption.textContent=`${fmt(near)} / ${fmt(total)} lô sắp hết hạn trong 30 ngày (${total?Math.round(100*near/total):0}%).`;
  drawMap(d.region_map); drawFunnel(d.funnel);
  await showOrders();
}
function statusName(s){return ({completed:'Hoàn tất',processing:'Đang xử lý',cancelled:'Đã hủy',refunded:'Hoàn tiền'})[s]||s;}
function riskName(s){return ({payment_failure:'Thanh toán lỗi',suspicious_login:'Đăng nhập lạ',cancelled_order:'Đơn bị hủy',suspicious_click:'Click đáng ngờ'})[s]||s;}
let map;
function drawMap(rows){
  if(!window.L)return;
  if(!map){map=L.map('ordersMap',{scrollWheelZoom:false}).setView([16.1,107.5],5);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map);}
  map.eachLayer(l=>{if(l instanceof L.CircleMarker)L.layerGroup().addLayer(l)});
  map.eachLayer(l=>{if(l instanceof L.CircleMarker)map.removeLayer(l)});
  rows.forEach(x=>{if(x.latitude&&x.longitude){const mark=L.circleMarker([x.latitude,x.longitude],{radius:Math.min(18,6+x.orders/8),color:'#fff',weight:2,fillColor:'#2e7650',fillOpacity:.8}).addTo(map);mark.bindPopup(`<b>${escapeHtml(x.region)}</b><br>${fmt(x.orders)} đơn<br>${money(x.revenue)}`);mark.on('click',()=>showOrders(null,x.region));}});
  setTimeout(()=>map.invalidateSize(),100);
}
function drawFunnel(f){
  const steps=[['page_view','Lượt xem trang'],['product_view','Xem sản phẩm'],['add_to_cart','Thêm vào giỏ'],['begin_checkout','Bắt đầu thanh toán'],['purchase','Đơn mua']];
  const max=Math.max(1,...steps.map(x=>f[x[0]]||0));
  funnel.innerHTML=steps.map(([key,label],i)=>`<div class="funnel-row"><span>${label}</span><div class="funnel-track"><i style="width:${Math.max(0,100*(f[key]||0)/max)}%;background:${palette[i]}"></i></div><b>${fmt(f[key])}</b></div>`).join('')+'<p class="funnel-foot">Chỉ tính event thực được ghi vào database; chưa có event thì giữ nguyên 0.</p>';
}
async function showOrders(month=null, region=null, filters={}){
  const q=query();
  if(month){
    const [y,m]=month.split('-').map(Number);
    const last=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
    if(q.get('from')<month+'-01') q.set('from',month+'-01');
    if(q.get('to')>last) q.set('to',last);
  }
  if(region) q.set('region',region);
  if(month || filters.product_id || filters.category || filters.article_id) q.set('completed','1');
  for(const [key,value] of Object.entries(filters)) q.set(key,value);
  const d=await traceFetch('/api/dashboard/orders?'+q).then(r=>r.json());
  const rows=region?d.items.filter(x=>x.region===region):d.items;
  drillTitle.textContent=month?'Tháng '+month:region?'Khu vực '+region:Object.keys(filters).length?'Đơn liên quan · '+Object.values(filters)[0]:'100 đơn mới nhất';
  ordersBody.innerHTML=rows.map(x=>`<tr><td>${escapeHtml(x.id)}</td><td>${x.ordered_at.slice(0,10)}</td><td>${escapeHtml(x.region)}</td><td>${escapeHtml(x.channel)}</td><td>${escapeHtml(x.article_id)}</td><td><span class="status status-${x.status}">${statusName(x.status)}</span></td><td>${money(x.total)}</td></tr>`).join('')||'<tr><td colspan="7">Chưa có đơn thật phù hợp.</td></tr>';
  if (!rows.length && !month && !region && !Object.keys(filters).length) { drilldown.classList.add('hidden'); return; }
  drilldown.classList.remove('hidden');
  if(month || region || Object.keys(filters).length) drilldown.scrollIntoView({behavior:'smooth'});
}
async function init(){
  const now=new Date(), start=new Date(now);start.setDate(start.getDate()-179);
  fromDate.value=start.toISOString().slice(0,10);toDate.value=now.toISOString().slice(0,10);
  const products=await traceFetch('/api/products').then(r=>r.json());
  [...new Set(products.items.map(x=>x.category).filter(Boolean))].forEach(c=>category.add(new Option(c,c)));
  await Promise.all([loadBatches(),loadProducts()]);track('page_view');await loadDashboard();
}
applyFilters.addEventListener('click',loadDashboard);closeDrill.addEventListener('click',()=>drilldown.classList.add('hidden'));
document.addEventListener('DOMContentLoaded',()=>init().catch(err=>{console.error(err);document.querySelector('#batchGrid').innerHTML='<p>Không tải được dữ liệu. Hãy khởi động lại dịch vụ và thử làm mới.</p>';}));

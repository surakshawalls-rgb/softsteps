import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { environment } from '../src/environments/environment.prod.ts';

const origin = 'https://www.softstepscarpets.com';
const brand = 'Soft Steps Carpets & Rugs';
const output = 'dist/soft-steps-carpet/browser';
const shell = await readFile(join(output, 'index.csr.html'), 'utf8');
const fallback = origin + '/Trending%20rugs/ss_trending1_1.jpg';
const pages = new Map();

async function catalogue(table, params) {
  const rows = [];
  for (;;) {
    const url = new URL('/rest/v1/' + table, environment.supabase.url);
    url.search = new URLSearchParams({ ...params, order: 'id', offset: String(rows.length), limit: '250' });
    const response = await fetch(url, { headers: { apikey: environment.supabase.publishableKey }, signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(table + ' returned HTTP ' + response.status);
    const batch = await response.json();
    if (!batch.length) return rows;
    rows.push(...batch);
  }
}

function add(path, name, description, image, title) {
  let imageUrl = fallback;
  if (image) {
    const candidate = new URL(image, origin);
    if (['https:', 'http:'].includes(candidate.protocol)) imageUrl = candidate.href;
  }
  pages.set(path, { name, title: title || name + ' | ' + brand, description, image: imageUrl, links: [] });
}

const staticPages = [
  ['/', brand, 'Explore handcrafted carpets from Bhadohi, India. Browse rug styles, collections and custom carpet options.'],
  ['/shop','Shop Carpets and Rugs','Browse the Soft Steps catalogue and explore designs, materials and available sizes.'],
  ['/categories','Rug Categories','Explore carpets by weaving technique and style.'],
  ['/collections','Rug Collections','Discover rug collections from Soft Steps Carpets & Rugs.'],
  ['/about','About Soft Steps','Learn about Soft Steps and carpet craftsmanship in Bhadohi.'],
  ['/contact','Contact Soft Steps','Contact Soft Steps about rug designs, sizes and orders.'],
  ['/enquiries','Project Enquiry','Enquire about carpets for your next interiors project.'],
  ['/custom-requirement','Custom Carpets','Share your preferred dimensions, colours and design for a custom rug.'],
  ['/privacy-policy','Privacy Policy','Read the Soft Steps privacy policy.'],
  ['/terms','Terms and Conditions','Read the terms for using Soft Steps Carpets & Rugs.']
];
for (const page of staticPages) add(...page);
pages.get('/').links = staticPages.slice(1).map(([path]) => path);
const groups = new Map();
function pathFor(group, slug) {
  if (!slug || /[/\\?#\x00-\x1f]/.test(slug) || /^\.{1,2}$/.test(slug)) throw new Error('Invalid catalogue slug in ' + group);
  return '/' + group + '/' + encodeURIComponent(slug);
}
for (const group of ['categories', 'collections']) {
  const rows = await catalogue(group, {select:'id,slug,name,description,image_url', is_active:'eq.true'});
  for (const row of rows) {
    const path = pathFor(group, row.slug);
    groups.set(group + row.id, path);
    add(path, row.name, row.description || 'Browse ' + row.name + ' from ' + brand + '.', row.image_url);
    pages.get('/' + group).links.push(path);
  }
}
const products = await catalogue('products', {
  select:'slug,name,short_description,meta_title,meta_description,category_id,collection_id,images:product_images(image_url,is_primary,sort_order)',
  status:'eq.active', verification_status:'eq.verified'
});
for (const row of products) {
  const path = pathFor('products', row.slug);
  const images = row.images.filter(i => i.image_url).sort((a,b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
  let image = images[0]?.image_url;
  if (image && !/^(https?:\/\/|\/)/i.test(image)) image = environment.supabase.url + '/storage/v1/object/public/product-images/' + image.replace(/^product-images\//,'');
  add(path, row.name, row.meta_description || row.short_description || 'Explore ' + row.name + ' from ' + brand + '.', image, row.meta_title);
  for (const parent of ['/shop',groups.get('categories'+row.category_id),groups.get('collections'+row.collection_id)]) {
    if (parent) pages.get(parent).links.push(path);
  }
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
const metadata = {};
for (const [path, {name, title, description, image, links}] of pages) {
  metadata[path] = {title, description, image};
  const url = origin + path;
  const tags = [['og:title', title],['og:description', description],['og:image',image],['og:url',url],['og:type','website'],['og:site_name',brand],['twitter:card','summary_large_image'],['twitter:title',title],['twitter:description',description],['twitter:image',image]];
  const head = '<title>'+escape(title)+'</title><meta name="description" content="'+escape(description)+'"><link rel="canonical" href="'+escape(url)+'">' +
    tags.map(([key,val]) => '<meta '+(key.startsWith('og:')?'property':'name')+'="'+key+'" content="'+escape(val)+'">').join('\n');
  const body = '<main><h1>'+escape(name)+'</h1><p>'+escape(description)+'</p>'+links.map(link => '<a href="'+escape(link)+'">'+escape(pages.get(link).name)+'</a>').join(' ')+'</main>';
  const html = shell.replace(/<title>.*?<\/title>/is,'').replace(/<meta\s+name="description"[^>]*>/i,'').replace('</head>',() => head+'</head>').replace(/(<app-root\b[^>]*>)(<\/app-root>)/,(_,open,close)=>open+body+close);
  const file = join(output, path === '/' ? 'index.html' : path.slice(1)+'.html');
  await mkdir(dirname(file),{recursive:true});
  await writeFile(file,html);
}
await writeFile(join(output,'seo-pages.json'),JSON.stringify(metadata));
await writeFile(join(output,'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[...pages.keys()].map(p=>'<url><loc>'+escape(origin+p)+'</loc></url>').join('\n')+'</urlset>');
await writeFile(join(output,'robots.txt'),'User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n');
console.log('Generated '+pages.size+' public pages including '+products.length+' verified products.');

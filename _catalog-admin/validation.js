const text = v => typeof v === 'string' && v.length <= 16000 && !/[<>"\x00-\x08]/.test(v);
const slug = v => typeof v === 'string' && /^[a-zA-Z0-9-]{1,240}$/.test(v);
const image = v => v === '' || typeof v === 'string' && /^images\/[\w.-]+\.(?:webp|png|jpe?g)$/i.test(v);
const list = check => v => Array.isArray(v) && v.every(check);
function shape(obj, rules) {
  return obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.entries(obj).every(([k,v]) => Object.hasOwn(rules,k) && rules[k](v));
}
const fields = {name:text,slug,image,images:list(image),ingredientsImage:image,price:text,weight:text,
  brand:text,tags:list(text),description:text,ingredients:text,shelfLife:text,allergenStatement:text,
  productSource:v=>text(v) && (!v || /^https?:\/\//.test(v)),verified:v=>typeof v==='boolean'};
const product = p => shape(p,fields) && p.name?.trim() && slug(p.slug);
const category = c => shape(c,{name:text,slug,image:v=>image(v) || typeof v==="string" && /^https:\/\/www\.wheafree\.com\/cdn\/shop\/files\/[\w.-]+\.webp(?:\?v=\d+)?$/.test(v),products:list(product)}) && c.name?.trim() && slug(c.slug) && Array.isArray(c.products);
export const validateCatalog = d => Boolean(shape(d,{categories:list(category)}) && Array.isArray(d.categories));

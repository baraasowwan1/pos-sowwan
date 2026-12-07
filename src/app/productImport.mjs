const aliases = {
  nameAr: ['product name (arabic)','arabic name','الاسم العربي','اسم المنتج بالعربي','product name ar','الاسم','اسم المنتج'],
  nameEn: ['product name','name','item name','product name (english)','الاسم الإنجليزي'],
  barcode: ['barcode','bar code','upc','ean','باركود','الباركود'],
  sku: ['product code','sku','code','item code','كود المنتج'],
  category: ['category','categories','group','الفئة','التصنيف'],
  costPrice: ['purchase cost','cost','buy price','purchase price','سعر الشراء','سعر التكلفة'],
  sellPrice: ['sales cost','sell price','price','retail price','selling price','sales price','سعر البيع'],
  stock: ['qty','qty.','quantity','stock','الكمية','المخزون'],
  minStock: ['reorder point','min stock','reorder','نقطة إعادة الطلب','الحد الأدنى'],
  unit: ['sales unit','unit','وحدة البيع','الوحدة','purchase unit'],
};
export function parseCSV(source) {
  source = source.replace(/^\uFEFF/, '');
  const rows = []; let row = [], value = '', quoted = false, closed = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else value += char;
    } else if (char === ',' || char === '\n' || char === '\r') {
      row.push(value); value = ''; closed = false;
      if (char !== ',') { rows.push(row); row = []; if (char === '\r' && source[i + 1] === '\n') i++; }
    } else if (char === '"' && value === '' && !closed) quoted = true;
    else if (closed) { if (!/\s/.test(char)) throw new Error('حرف غير صالح بعد إغلاق الاقتباس'); }
    else if (char === '"') throw new Error('علامة اقتباس غير صالحة داخل حقل CSV');
    else value += char;
  }
  if (quoted) throw new Error('علامات اقتباس غير مغلقة في CSV');
  if (value !== '' || row.length || closed) { row.push(value); rows.push(row); }
  return rows;
}
export function csvText(rows) { return '\uFEFF' + rows.map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n'); }
function number(value) {
  const text = String(value).trim().replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776)).replace(/٫/g,'.').replace(/٬/g,',');
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(text)) throw new Error('قيمة رقمية غير صالحة');
  const result = Number(text.replace(/,/g,''));
  if (!Number.isFinite(result) || result > 1e9) throw new Error('قيمة رقمية خارج النطاق');
  return result;
}
export function previewRows(rows) {
  if (rows.length < 2) throw new Error('الملف لا يحتوي على منتجات');
  if (rows.length - 1 > 10000) throw new Error('الحد الأقصى 10,000 صف منتج');
  const headers = rows[0].map(value => String(value ?? '').replace(/^\uFEFF/,'').trim().toLowerCase());
  const columns = Object.fromEntries(Object.entries(aliases).map(([field,names]) => [field, headers.findIndex(header => names.includes(header))]));
  if (columns.nameAr < 0 && columns.nameEn < 0) throw new Error('عمود اسم المنتج مطلوب');
  if (columns.sellPrice < 0) throw new Error('عمود سعر البيع مطلوب');
  const products = [], errors = [], seen = new Set();
  for (let index = 1; index < rows.length; index++) {
    const row = rows[index]; if (!row.some(value => String(value ?? '').trim())) continue;
    try {
      if (row.length > headers.length) throw new Error('عدد الحقول يتجاوز عدد الأعمدة — تحقق من الفواصل والاقتباس');
      const product = {};
      for (const [field, column] of Object.entries(columns)) {
        const value = column < 0 ? '' : String(row[column] ?? '').trim();
        if (value !== '') product[field] = ['costPrice','sellPrice','stock','minStock'].includes(field) ? number(value) : value;
      }
      if (!product.nameAr) product.nameAr = product.nameEn;
      if (!product.nameAr) throw new Error('اسم المنتج مفقود');
      if (product.sellPrice === undefined) throw new Error('سعر البيع مفقود');
      const key = product.barcode ? `barcode:${product.barcode}` : product.sku ? `sku:${product.sku}` : `name:${product.nameAr}`;
      if (seen.has(key)) throw new Error('منتج مكرر داخل الملف');
      seen.add(key); products.push({ rowNumber: index + 1, product });
    } catch (error) { errors.push({ rowNumber: index + 1, message: error.message }); }
  }
  return { products, errors, total: rows.length - 1 };
}
export async function parseProductFile(file) {
  if (file.size > 30 * 1024 * 1024) throw new Error('حجم الملف يتجاوز 30 ميغابايت');
  if (/\.csv$/i.test(file.name)) return previewRows(parseCSV(await file.text()));
  if (!/\.xlsx?$/i.test(file.name)) throw new Error('صيغة ملف غير مدعومة');
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellText: true, cellNF: true, sheetRows: 10002 });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet?.['!ref']) throw new Error('ورقة العمل فارغة');
  const range = XLSX.utils.decode_range(sheet['!fullref'] || sheet['!ref']);
  if (range.e.r > 10000) throw new Error('الحد الأقصى 10,000 صف منتج');
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: true });
  const preview = previewRows(rows);
  // Formatted text preserves barcode zero padding. Never accept cached formula results as product values.
  const invalid = new Set();
  for (const [address, cell] of Object.entries(sheet)) if (!address.startsWith('!') && cell.f) invalid.add(XLSX.utils.decode_cell(address).r + 1);
  for (const rowNumber of invalid) preview.errors.push({ rowNumber, message: 'خلايا المعادلات غير مقبولة — صدّر القيم أولًا' });
  preview.products = preview.products.filter(row => !invalid.has(row.rowNumber));
  return preview;
}

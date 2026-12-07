import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseCSV, csvText, previewRows, parseProductFile } from '../src/app/productImport.mjs';
test('CSV round trips Arabic, quotes, newlines, commas and barcode zeroes', () => {
  const rows = [['اسم المنتج','باركود','سعر البيع'],['قهوة، "خاصة"\nكبيرة','00123','1.250']];
  assert.deepEqual(parseCSV(csvText(rows)), rows);
  const result = previewRows(rows);
  assert.equal(result.products[0].product.barcode, '00123');
  assert.equal(result.products[0].product.costPrice, undefined);
});
test('invalid and duplicate rows are reported before saving', () => {
  const result = previewRows([['name','barcode','price','stock'],['A','01','2','1.5'],['B','01','2','1'],['C','02','-1','2']]);
  assert.equal(result.products.length, 1); assert.equal(result.errors.length, 2);
  assert.equal(result.products[0].product.stock, 1.5);
});
for (const bookType of ['xlsx','xls']) test(`${bookType} loads locally with formatted leading zeros`, async () => {
  const sheet = XLSX.utils.aoa_to_sheet([['name','barcode','price'],['A',123,2]]);
  sheet.B2.z = '000000';
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,sheet,'Products');
  const file = new File([XLSX.write(wb,{ type:'buffer', bookType })],`products.${bookType}`);
  const result = await parseProductFile(file);
  assert.equal(result.products[0].product.barcode,'000123');
});
test('ten thousand rows accepted, excess rejected', () => {
  const rows = [['name','barcode','price'], ...Array.from({length:10000},(_,i)=>[`P${i}`,`00${i}`,'1'])];
  assert.equal(previewRows(rows).products.length,10000);
  assert.throws(()=>previewRows([...rows,['extra','extra','1']]),/10,000/);
});

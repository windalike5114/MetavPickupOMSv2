export const MAX_PUTBACK_SKU_ROWS = 500;
export const MAX_PUTBACK_SKU_LENGTH = 200;

export interface PutbackLocationRow {
  sku: string;
  location: string;
}

export function parsePutbackSkuColumn(text: string): string[] {
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.at(-1) === '') lines.pop();
  if (lines.some(line => line.includes('\t'))) {
    throw new Error('Paste just one SKU column from Excel.');
  }

  const skus = lines.map(line => line.trim());
  const header = skus.findIndex(Boolean);
  if (header !== -1 && /^(SKU|Code\s*\(Unique\))$/i.test(skus[header])) {
    skus.splice(header, 1);
  }

  if (!skus.some(Boolean)) throw new Error('Paste at least one SKU.');
  if (skus.length > MAX_PUTBACK_SKU_ROWS) {
    throw new Error(`Paste up to ${MAX_PUTBACK_SKU_ROWS} rows at a time.`);
  }
  if (skus.some(sku => sku.length > MAX_PUTBACK_SKU_LENGTH)) {
    throw new Error(`Each SKU must be ${MAX_PUTBACK_SKU_LENGTH} characters or fewer.`);
  }
  return skus;
}

export function formatPutbackLocationTable(rows: PutbackLocationRow[]): string {
  const spreadsheetCell = (value: string) => {
    const text = value.replace(/[\t\r\n]+/g, ' ');
    return /^[=+@-]|^0\d/.test(text) ? `'${text}` : text;
  };

  return ['SKU\tLocation', ...rows.map(({ sku, location }) =>
    `${spreadsheetCell(sku)}\t${spreadsheetCell(location)}`
  )].join('\r\n');
}

import React, { useEffect, useRef, useState } from 'react';
import { Clock, Copy, Search } from 'lucide-react';
import { WAREHOUSE_NAMES } from '../constants';
import {
  formatPutbackLocationTable,
  MAX_PUTBACK_SKU_ROWS,
  parsePutbackSkuColumn,
  type PutbackLocationRow,
} from '../lib/putbackLocations';

interface Props {
  token: string;
  activeWarehouse: string | null;
  allowedWarehouses: string[];
}

export function PutbackLocationLookup({ token, activeWarehouse, allowedWarehouses }: Props) {
  const warehouses = Object.keys(WAREHOUSE_NAMES)
    .filter(id => allowedWarehouses.includes('*') || allowedWarehouses.includes(id));
  const fixedWarehouse = warehouses.includes(activeWarehouse ?? '') ? activeWarehouse
    : warehouses.length === 1 ? warehouses[0] : null;
  const [selectedWarehouse, setSelectedWarehouse] = useState('');
  const warehouseId = fixedWarehouse || selectedWarehouse;
  const [text, setText] = useState('');
  const [rows, setRows] = useState<PutbackLocationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => () => requestRef.current?.abort(), []);

  function clearResult() {
    setRows([]);
    setError('');
    setCopyStatus('');
  }

  async function lookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!warehouseId || requestRef.current) return;
    clearResult();

    let skus: string[];
    try {
      skus = parsePutbackSkuColumn(text);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Invalid SKU column.');
      return;
    }

    const request = new AbortController();
    requestRef.current = request;
    setLoading(true);
    try {
      const response = await fetch('/api/counter-pickups/putback-locations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-v2-auth-token': `Bearer ${token}`,
        },
        body: JSON.stringify({ warehouseId, skus }),
        signal: request.signal,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success || !Array.isArray(data.rows)) {
        throw new Error(data?.error || 'Could not look up SKU locations. Try again.');
      }
      setRows(data.rows);
    } catch (error) {
      if (!request.signal.aborted) {
        setError(error instanceof Error ? error.message : 'Could not look up SKU locations. Try again.');
      }
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setLoading(false);
    }
  }

  async function copyTable() {
    try {
      await navigator.clipboard.writeText(formatPutbackLocationTable(rows));
      setCopyStatus('Copied to clipboard.');
    } catch {
      setCopyStatus('Could not copy automatically. Select the table to copy it.');
    }
  }

  return (
    <section id="putback-location-lookup" aria-labelledby="putback-location-heading"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 id="putback-location-heading" className="text-lg font-semibold text-slate-900">SKU Location Lookup</h2>
      <form onSubmit={lookup} className="space-y-3">
        {fixedWarehouse ? (
          <p className="text-sm text-slate-600">Warehouse: {WAREHOUSE_NAMES[fixedWarehouse]}</p>
        ) : (
          <label className="block text-sm font-medium text-slate-700">
            Warehouse
            <select
              value={selectedWarehouse}
              disabled={loading}
              onChange={event => {
                setSelectedWarehouse(event.target.value);
                clearResult();
              }}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 sm:w-56"
              required
            >
              <option value="">Select warehouse</option>
              {warehouses.map(id => <option key={id} value={id}>{WAREHOUSE_NAMES[id]}</option>)}
            </select>
          </label>
        )}
        <label htmlFor="putback-sku-column" className="block text-sm font-medium text-slate-700">SKU column</label>
        <textarea
          id="putback-sku-column"
          aria-describedby="putback-sku-help"
          value={text}
          onChange={event => {
            setText(event.target.value);
            clearResult();
          }}
          autoFocus
          readOnly={loading}
          rows={5}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <p id="putback-sku-help" className="text-sm text-slate-500">
          Paste one column from Excel, up to {MAX_PUTBACK_SKU_ROWS} rows.
        </p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={loading || !warehouseId || !text.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? <Clock className="size-4 animate-spin" /> : <Search className="size-4" />}
          {loading ? 'Looking up locations…' : 'Find Locations'}
        </button>
      </form>

      {rows.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span role="status" className="text-sm text-slate-600">
              {copyStatus || `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`}
            </span>
            <button type="button" onClick={copyTable}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <Copy className="size-4" />
              Copy Table
            </button>
          </div>
          <div className="max-h-96 overflow-auto rounded-xl border border-slate-200" tabIndex={0} role="region" aria-label="SKU location results">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="w-1/2 px-4 py-2">SKU</th>
                  <th scope="col" className="px-4 py-2">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-900">
                {rows.map(({ sku, location }, index) => (
                  <tr key={index}>
                    <td className="break-all px-4 py-2 font-mono">{sku}</td>
                    <td className="whitespace-pre-line break-words px-4 py-2">{location}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import DragScrollTable from './DragScrollTable';

/**
 * DataTable Component
 * Standardized table with Desktop Table View and Mobile Card View.
 * Includes integrated pagination footer.
 *
 * Extra props:
 *   isLoading    – when true, renders skeletonRows instead of data
 *   skeletonRows – <tr> elements to render while loading (desktop)
 */
const DataTable = ({
  headers,
  data,
  renderRow,
  renderCard,
  minWidth = "1000px",
  currentPage,
  totalPages,
  itemsPerPage,
  onPageChange,
  onItemsPerPageChange,
  totalResults,
  isLoading = false,
  skeletonRows = null,
}) => {

  /* ── Mobile skeleton cards ─────────────────────────────── */
  const MobileSkeletonCards = () => (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="bg-white rounded-lg border border-gray-100 p-3 flex flex-col gap-2 shadow-sm">
          <div className="flex justify-between">
            <div className="space-y-1.5 flex-1 pr-4">
              <div className="h-2.5 bg-gray-200 rounded animate-pulse w-1/3" style={{ animationDelay: `${i * 0.06}s` }} />
              <div className="h-3.5 bg-gray-200 rounded animate-pulse w-3/4" style={{ animationDelay: `${i * 0.08}s` }} />
              <div className="h-2.5 bg-gray-200 rounded animate-pulse w-1/2" style={{ animationDelay: `${i * 0.10}s` }} />
            </div>
            <div className="space-y-1.5 w-20">
              <div className="h-2.5 bg-gray-200 rounded animate-pulse" style={{ animationDelay: `${i * 0.07}s` }} />
              <div className="h-5 bg-gray-200 rounded animate-pulse mt-2" style={{ animationDelay: `${i * 0.09}s` }} />
            </div>
          </div>
          <div className="bg-gray-50 rounded p-2 grid grid-cols-2 gap-2 mt-1">
            {[0, 1, 2].map(j => (
              <div key={j} className={j === 2 ? 'col-span-2 border-t border-gray-200 pt-2' : ''}>
                <div className="h-2 bg-gray-200 rounded animate-pulse w-1/3 mb-1" />
                <div className="h-3 bg-gray-200 rounded animate-pulse w-2/3" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );

  return (
    <div className="flex flex-col h-full min-h-0 bg-white">

      {/* ── Mobile Card View ─────────────────────────────── */}
      <div className="md:hidden flex flex-col gap-3 p-3 overflow-y-auto flex-1 bg-slate-50/50 scrollbar-hide">
        {isLoading ? (
          <MobileSkeletonCards />
        ) : data.length > 0 ? (
          data.map((item, index) => renderCard(item, index))
        ) : (
          <div className="p-8 text-center text-gray-500 bg-white rounded-lg border border-gray-100 shadow-sm text-xs font-medium">
            No records found.
          </div>
        )}
      </div>

      {/* ── Desktop Table View ───────────────────────────── */}
      <div className="hidden md:flex flex-col flex-1 min-h-0 overflow-hidden">
        <DragScrollTable className="w-full flex-1 min-h-0">
          <table className={`w-full relative border-collapse ${minWidth}`}>
            <thead className="bg-emerald-50/50 border-b-2 border-amber-500/50 sticky top-0 z-10 shadow-sm backdrop-blur-sm">
              <tr>
                {headers.map((header, index) => (
                  <th
                    key={index}
                    className="px-4 py-3 text-center text-sm font-semibold text-gray-900 whitespace-nowrap uppercase tracking-wider"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {isLoading
                ? skeletonRows
                : data.length > 0
                  ? data.map((item, index) => renderRow(item, index))
                  : (
                    <tr>
                      <td colSpan={headers.length} className="px-4 py-12 text-center text-gray-400 text-sm font-medium">
                        No records found.
                      </td>
                    </tr>
                  )
              }
            </tbody>
          </table>
        </DragScrollTable>
      </div>

      {/* ── Footer ──────────────────────────────────────── */}
      <div className="px-4 py-2 border-t border-gray-200 bg-gray-50 flex items-center justify-between gap-4 rounded-b-lg">
        <div className="flex items-center gap-2">
          <select
            value={itemsPerPage}
            onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
            className="border border-gray-300 rounded-md px-2 py-1 focus:outline-none focus:border-emerald-500 bg-white font-medium text-xs md:text-sm shadow-sm"
          >
            {[10, 15, 20, 50, 100].map(val => (
              <option key={val} value={val}>{val}</option>
            ))}
          </select>
          <span className="text-[10px] md:text-sm text-gray-500 whitespace-nowrap font-medium hidden sm:inline">
            {isLoading
              ? 'Loading…'
              : `${totalResults > 0 ? ((currentPage - 1) * itemsPerPage) + 1 : 0}–${Math.min(currentPage * itemsPerPage, totalResults)} of ${totalResults}`
            }
          </span>
        </div>

        <div className="flex items-center gap-2 md:gap-4 text-gray-700">
          <button
            onClick={() => onPageChange(currentPage - 1)}
            disabled={isLoading || currentPage === 1}
            className="p-1.5 md:px-2 md:py-1 border border-gray-300 rounded-md bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition shadow-sm flex items-center justify-center text-emerald-600"
          >
            <ChevronLeft size={16} strokeWidth={2.5} />
          </button>
          <div className="flex items-center text-xs md:text-sm font-semibold text-gray-600">
            {isLoading ? '…' : `${currentPage} / ${totalPages || 1}`}
          </div>
          <button
            onClick={() => onPageChange(currentPage + 1)}
            disabled={isLoading || currentPage === totalPages || totalPages === 0}
            className="p-1.5 md:px-2 md:py-1 border border-gray-300 rounded-md bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition shadow-sm flex items-center justify-center text-emerald-600"
          >
            <ChevronRight size={16} strokeWidth={2.5} />
          </button>
        </div>
      </div>

    </div>
  );
};

export default DataTable;

import React, { useState, useMemo, useEffect } from 'react';
import { Users, UserCheck, XCircle, Clock, Search, Filter, PhoneCall } from 'lucide-react';
import { fetchMultiSheetData, invalidateCache } from '../utils/api';
import { formatFullTimestamp } from '../utils/helpers';
import DataTable from '../components/DataTable';

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [filters, setFilters] = useState({
    searchQuery: '',
    status: '', // 'Received' or 'Cancelled' or ''
    dateFrom: '',
    dateTo: ''
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);
  const [leads, setLeads] = useState([]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const fmsSheet = import.meta.env.VITE_FMS_SHEET || 'FMS';
        // Always bust cache on dashboard mount to ensure fresh stats
        invalidateCache(fmsSheet);
        const sheets = await fetchMultiSheetData([fmsSheet]);
        const fmsData = sheets[fmsSheet] ?? [];
        
        // Skip header rows (starts at row 7)
        const allLeads = fmsData.slice(6).map((row, idx) => ({
          timestamp:        row[0],
          leadNo:           String(row[1] || '').trim(),
          receivedBy:       row[2],
          source:           row[3],
          companyName:      row[4],
          contactPerson:    row[5],
          phoneNumber:      row[6],
          email:            row[7],
          location:         row[8],
          state:            row[9],
          fullAddress:      row[10],
          natureOfBusiness: row[11],
          fmsRemarks:       row[12],
          colN:             row[13],
          colO:             row[14],
          leadStatus:       row[16] || '', // Column Q
          nextFollowUpDate: row[17] || '', // Column R
          flwRemarks:       row[18] || '', // Column S
          rowIndex:         idx + 7
        })).filter(l => l.leadNo)
           .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        
        setLeads(allLeads);
      } catch (error) {
        console.error('Failed to load dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };
    
    loadData();
  }, []);

  // ── Statistics ──
  const totalLeads = leads.length;
  const receivedLeads = leads.filter(l => String(l.leadStatus).toUpperCase() === 'RECEIVED').length;
  const cancelledLeads = leads.filter(l => String(l.leadStatus).toUpperCase() === 'CANCELLED').length;
  // Let's define Pending as those that are neither Received nor Cancelled
  const pendingLeads = totalLeads - receivedLeads - cancelledLeads;

  // ── Filtered Table Data ──
  // The user requested to see "Received" and "Cancelled" data in the table
  const tableData = useMemo(() => {
    // Only show Received and Cancelled leads in this dashboard table
    let data = leads.filter(l => {
      const status = String(l.leadStatus).toUpperCase();
      return status === 'RECEIVED' || status === 'CANCELLED';
    });

    return data.filter(item => {
      if (filters.status && String(item.leadStatus).toUpperCase() !== filters.status.toUpperCase()) return false;
      
      if (filters.dateFrom || filters.dateTo) {
        const d = new Date(item.timestamp).getTime();
        if (filters.dateFrom && d < new Date(filters.dateFrom).getTime()) return false;
        if (filters.dateTo  && d > new Date(filters.dateTo).getTime() + 86400000) return false;
      }
      
      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        return (
          item.leadNo?.toLowerCase().includes(q) ||
          item.companyName?.toLowerCase().includes(q) ||
          item.contactPerson?.toLowerCase().includes(q) ||
          item.phoneNumber?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [leads, filters]);

  const totalPages = Math.ceil(tableData.length / itemsPerPage);
  const paginatedData = tableData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const StatusBadge = ({ status }) => {
    const s = String(status).toUpperCase();
    if (s === 'RECEIVED') return <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-bold tracking-widest uppercase">Received</span>;
    if (s === 'CANCELLED') return <span className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded-full text-[10px] font-bold tracking-widest uppercase">Cancelled</span>;
    return <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded-full text-[10px] font-bold tracking-widest uppercase">{status || 'PENDING'}</span>;
  };

  const SkeletonRows = (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <tr key={i} className="border-b border-gray-100">
          {Array.from({ length: 8 }).map((_, j) => (
            <td key={j} className="px-4 py-3">
              <div className="h-3 bg-gray-200 rounded animate-pulse"
                style={{ width: `${50 + ((i * 3 + j * 7) % 40)}%`, animationDelay: `${(i + j) * 0.04}s` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );

  return (
    <div className="p-0 sm:p-2 md:p-6 space-y-4 md:space-y-6 flex flex-col h-full overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      
      {/* ── Statistics Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
        {/* Total Leads */}
        <div className="bg-white rounded-lg p-4 lg:p-6 border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-gray-500 text-xs font-bold uppercase tracking-wider">Total Leads</p>
            <p className="text-2xl lg:text-3xl font-black text-gray-900 mt-1">{loading ? '-' : totalLeads}</p>
          </div>
          <div className="bg-emerald-50 p-3 rounded-lg"><Users className="text-emerald-600" size={24} /></div>
        </div>

        {/* Pending Follow-Ups */}
        <div className="bg-white rounded-lg p-4 lg:p-6 border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-gray-500 text-xs font-bold uppercase tracking-wider">Pending</p>
            <p className="text-2xl lg:text-3xl font-black text-amber-600 mt-1">{loading ? '-' : pendingLeads}</p>
          </div>
          <div className="bg-amber-50 p-3 rounded-lg"><Clock className="text-amber-600" size={24} /></div>
        </div>

        {/* Received */}
        <div className="bg-white rounded-lg p-4 lg:p-6 border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-gray-500 text-xs font-bold uppercase tracking-wider">Received</p>
            <p className="text-2xl lg:text-3xl font-black text-emerald-600 mt-1">{loading ? '-' : receivedLeads}</p>
          </div>
          <div className="bg-emerald-50 p-3 rounded-lg"><UserCheck className="text-emerald-600" size={24} /></div>
        </div>

        {/* Cancelled */}
        <div className="bg-white rounded-lg p-4 lg:p-6 border border-gray-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-gray-500 text-xs font-bold uppercase tracking-wider">Cancelled</p>
            <p className="text-2xl lg:text-3xl font-black text-rose-600 mt-1">{loading ? '-' : cancelledLeads}</p>
          </div>
          <div className="bg-rose-50 p-3 rounded-lg"><XCircle className="text-rose-600" size={24} /></div>
        </div>
      </div>

      {/* ── Table Section ── */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm flex flex-col flex-1 min-h-[400px]">
        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <h3 className="font-bold text-gray-800 flex items-center gap-2">
            <PhoneCall size={18} className="text-emerald-600" /> Received & Cancelled Leads
          </h3>
          
          <div className="flex w-full sm:w-auto items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-2.5 top-[9px] text-gray-400" size={14} />
              <input
                type="text"
                placeholder="Search leads..."
                value={filters.searchQuery}
                onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                className="w-full bg-gray-50 border border-gray-300 rounded pl-8 pr-2 py-1.5 focus:outline-none focus:border-emerald-500 text-sm h-[32px]"
              />
            </div>
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="bg-gray-50 border border-gray-300 rounded px-2 py-1.5 text-sm h-[32px] focus:outline-none focus:border-emerald-500"
            >
              <option value="">All Statuses</option>
              <option value="RECEIVED">Received Only</option>
              <option value="CANCELLED">Cancelled Only</option>
            </select>
          </div>
        </div>

        <DataTable
          headers={['Lead No.', 'Lead Received Name', 'Lead Source', 'Company Name', 'Phone Number', 'Person Name', 'Email Address', 'Location', 'State', 'Address', 'NOB', 'Lead Status']}
          data={paginatedData}
          totalResults={tableData.length}
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(val) => { setItemsPerPage(val); setCurrentPage(1); }}
          minWidth="min-w-full"
          isLoading={loading}
          skeletonRows={SkeletonRows}
          
          renderRow={(item, idx) => (
            <tr key={idx} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 text-center text-xs font-bold text-emerald-600 whitespace-nowrap">{item.leadNo}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.receivedBy}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.source}</td>
              <td className="px-4 py-3 text-center text-xs font-semibold text-gray-900 whitespace-nowrap uppercase">{item.companyName}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.phoneNumber}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.contactPerson}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.email}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.location}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap uppercase">{item.state}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap max-w-xs truncate" title={item.fullAddress}>{item.fullAddress}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.natureOfBusiness}</td>
              <td className="px-4 py-3 text-center whitespace-nowrap"><StatusBadge status={item.leadStatus} /></td>
            </tr>
          )}

          renderCard={(item, idx) => (
            <div key={idx} className="bg-white rounded-lg border border-gray-100 p-3 shadow-sm flex flex-col gap-2">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest block">{item.leadNo}</span>
                  <h3 className="font-bold text-gray-900 text-sm uppercase mt-0.5">{item.companyName}</h3>
                  <p className="text-xs text-gray-500">{item.contactPerson} • {item.phoneNumber}</p>
                </div>
                <StatusBadge status={item.leadStatus} />
              </div>
              <div className="text-[11px] text-gray-600 italic bg-gray-50 p-2 rounded border border-gray-100">
                {item.flwRemarks || 'No remarks provided'}
              </div>
              <div className="flex justify-between items-center text-[9px] text-gray-400 mt-1">
                <span>{formatFullTimestamp(item.timestamp)}</span>
                {item.nextFollowUpDate && <span className="font-bold text-amber-600">Next: {item.nextFollowUpDate}</span>}
              </div>
            </div>
          )}
        />
      </div>

    </div>
  );
}

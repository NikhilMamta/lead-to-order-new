import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { Search, PhoneCall, History as HistoryIcon, Clock, Filter } from 'lucide-react';
import { fetchMultiSheetData, postToSheet, invalidateCache, fetchSWR } from '../utils/api';
import { formatFullTimestamp } from '../utils/helpers';
import DataTable from '../components/DataTable';
import ModalForm from '../components/ModalForm';
import SearchableDropdown from '../components/SearchableDropdown';

export default function CallTracker() {
  const [activeTab, setActiveTab] = useState('pending');
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const [leads, setLeads] = useState([]);
  const [followUps, setFollowUps] = useState([]);

  const [showActionModal, setShowActionModal] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [actionData, setActionData] = useState({ status: '', nextFollowUpDate: '', remarks: '' });

  const [filters, setFilters] = useState({ 
    searchQuery: '', dateFrom: '', dateTo: '', status: '',
    receivedBy: '', natureOfBusiness: '', state: ''
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  const fmsSheet   = import.meta.env.VITE_FMS_SHEET    || 'FMS';
  const flwUpSheet = import.meta.env.VITE_FLW_UP_SHEET || 'Flw-Up';

  // ── Process raw sheet data ─────────────────────────────────
  const applySheetData = (sheets) => {
    const fmsData = sheets[fmsSheet]  ?? [];
    const flwData = sheets[flwUpSheet] ?? [];

    const allFmsLeads = fmsData.slice(6).map((row, idx) => ({
      timestamp:        row[0],               // A
      leadNo:           String(row[1] || '').trim(), // B
      receivedBy:       row[2],               // C
      source:           row[3],               // D
      companyName:      row[4],               // E
      contactPerson:    row[5],               // F
      phoneNumber:      row[6],               // G
      email:            row[7],               // H
      location:         row[8],               // I
      state:            row[9],               // J
      fullAddress:      row[10],              // K
      natureOfBusiness: row[11],              // L
      fmsRemarks:       row[12],              // M
      colN:             row[13],              // N
      colO:             row[14],              // O
      leadStatus:       row[16] || '',        // Q
      nextFollowUpDate: row[17] || '',        // R
      flwRemarks:       row[18] || '',        // S
      rowIndex:         idx + 7
    }));

    // Pending: Col N (idx 13) NOT NULL AND Col O (idx 14) IS NULL
    // Also exclude leads that are already 'Received' or 'Cancelled'
    const pendingLeads = allFmsLeads.filter(l => {
      if (!l.leadNo || !l.colN || l.colO) return false;
      const status = String(l.leadStatus).toUpperCase();
      if (status === 'RECEIVED' || status === 'CANCELLED') return false;
      return true;
    }).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    setLeads(pendingLeads);

    // Dictionary to look up FMS data for History tab
    const fmsDict = {};
    allFmsLeads.forEach(l => { if (l.leadNo) fmsDict[l.leadNo] = l; });

    // History: all rows from Flw-Up sheet (Data starts at row 2)
    const allFollowUps = flwData.slice(1).map((row, idx) => {
      const leadNo = String(row[1] || '').trim();
      const fmsLead = fmsDict[leadNo] || {};
      return {
        timestamp:        row[0],               // A
        leadNo:           leadNo,               // B
        status:           row[2],               // C
        nextFollowUpDate: row[3],               // D
        remarks:          row[4],               // E
        receivedBy:       fmsLead.receivedBy || '',
        natureOfBusiness: fmsLead.natureOfBusiness || '',
        state:            fmsLead.state || '',
        rowIndex:         idx + 2
      };
    }).filter(f => f.leadNo)
       .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    setFollowUps(allFollowUps);
  };

  // ── Load data (optimized with SWR — instant cache + background refresh) ──
  const loadData = () => {
    const sheetsToFetch = [fmsSheet, flwUpSheet];
    const { stale, isStale } = fetchSWR(sheetsToFetch, (fresh) => {
      applySheetData(fresh);
      setFetchingData(false);
    });

    if (isStale) {
      applySheetData(stale);
      setFetchingData(false);
    } else {
      setFetchingData(true);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => { setCurrentPage(1); }, [filters, activeTab]);

  // ── Open action modal ──────────────────────────────────────
  const handleOpenAction = (lead) => {
    setSelectedLead(lead);
    setActionData({ status: '', nextFollowUpDate: '', remarks: '' });
    setShowActionModal(true);
  };

  // ── Submit action ──────────────────────────────────────────
  const handleSubmitAction = async (e) => {
    e.preventDefault();
    if (!actionData.status) { toast.error('Please select a status'); return; }
    if (actionData.status === 'Next-Follow-Up' && !actionData.nextFollowUpDate) {
      toast.error('Please select a follow-up date'); return;
    }
    if (!actionData.remarks) { toast.error('Please enter remarks'); return; }

    try {
      setLoading(true);
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const timestamp = `${now.getFullYear()}/${pad(now.getMonth()+1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

      // Next Follow-Up date formatted as DD/MM/YYYY
      let formattedDate = '-';
      if (actionData.nextFollowUpDate) {
        const [y, m, d] = actionData.nextFollowUpDate.split('-');
        formattedDate = `${d}/${m}/${y}`;
      }

      // Row saved to Flw-Up: A=Timestamp, B=LeadNo, C=Status, D=NextDate, E=Remarks
      const rowData = [
        timestamp,
        selectedLead.leadNo,
        actionData.status,
        formattedDate,
        actionData.remarks
      ];

      const result = await postToSheet(flwUpSheet, 'insert', {
        rowData: JSON.stringify(rowData)
      });

      if (result.success) {
        toast.success('Record saved successfully!');
        setActionData({ status: '', nextFollowUpDate: '', remarks: '' });

        // Close modal after 2s → show skeleton → reload fresh data
        setTimeout(async () => {
          setShowActionModal(false);
          setLoading(false);
          invalidateCache(fmsSheet);
          invalidateCache(flwUpSheet);
          setFetchingData(true);
          try {
            const sheets = await fetchMultiSheetData([fmsSheet, flwUpSheet]);
            applySheetData(sheets);
          } finally {
            setFetchingData(false);
          }
        }, 2000);

      } else {
        throw new Error(result.error || 'Failed to save');
      }
    } catch (err) {
      toast.error('Error saving: ' + err.message);
      setLoading(false);
    }
  };

  // ── Filter data ────────────────────────────────────────────
  const uniqueReceivedBy = useMemo(() => [...new Set((activeTab === 'pending' ? leads : followUps).map(i => i.receivedBy).filter(Boolean))], [leads, followUps, activeTab]);
  const uniqueNOB = useMemo(() => [...new Set((activeTab === 'pending' ? leads : followUps).map(i => i.natureOfBusiness).filter(Boolean))], [leads, followUps, activeTab]);
  const uniqueState = useMemo(() => [...new Set((activeTab === 'pending' ? leads : followUps).map(i => i.state).filter(Boolean))], [leads, followUps, activeTab]);

  const filteredData = useMemo(() => {
    const src = activeTab === 'pending' ? leads : followUps;
    return src.filter(item => {
      // Dropdown Filters
      if (filters.status) {
        const itemStatus = activeTab === 'pending' ? item.leadStatus : item.status;
        if (String(itemStatus).toUpperCase() !== String(filters.status).toUpperCase()) return false;
      }
      if (filters.receivedBy && item.receivedBy !== filters.receivedBy) return false;
      if (filters.natureOfBusiness && item.natureOfBusiness !== filters.natureOfBusiness) return false;
      if (filters.state && item.state !== filters.state) return false;
      
      // Date Filter
      if (filters.dateFrom || filters.dateTo) {
        const d = new Date(item.timestamp).getTime();
        if (filters.dateFrom && d < new Date(filters.dateFrom).getTime()) return false;
        if (filters.dateTo  && d > new Date(filters.dateTo).getTime() + 86400000) return false;
      }
      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        return (
          item.leadNo?.toLowerCase().includes(q) ||
          (item.companyName   && item.companyName.toLowerCase().includes(q)) ||
          (item.contactPerson && item.contactPerson.toLowerCase().includes(q)) ||
          (item.remarks       && item.remarks.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [leads, followUps, filters, activeTab]);

  const totalPages    = Math.ceil(filteredData.length / itemsPerPage);
  const paginatedData = filteredData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // ── Skeleton rows ──────────────────────────────────────────
  const pendingColCount = 17; // all pending columns
  const historyColCount = 5;
  const colCount = activeTab === 'pending' ? pendingColCount : historyColCount;

  const SkeletonRows = (
    <>
      {Array.from({ length: 8 }).map((_, i) => (
        <tr key={i} className="border-b border-gray-100">
          {Array.from({ length: colCount }).map((_, j) => (
            <td key={j} className="px-4 py-3">
              <div className="h-3 bg-gray-200 rounded animate-pulse"
                style={{ width: `${50 + ((i * 3 + j * 7) % 40)}%`, animationDelay: `${(i + j) * 0.04}s` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );

  // ── Status badge helper ────────────────────────────────────
  const StatusBadge = ({ status }) => {
    if (!status) return <span className="text-gray-300 text-xs">—</span>;
    const colors =
      status === 'Next-Follow-Up' ? 'bg-amber-100 text-amber-700' :
      status === 'Received'       ? 'bg-emerald-100 text-emerald-700' :
                                    'bg-rose-100 text-rose-700';
    return (
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${colors}`}>
        {status}
      </span>
    );
  };

  return (
    <div className="p-0 sm:p-2 md:p-6 space-y-2 md:space-y-6 flex flex-col h-full min-h-0">

      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center gap-2 lg:gap-3 w-full pb-2 border-b border-gray-100">
        <div className="flex flex-col lg:flex-row w-full gap-2 lg:gap-3 items-center flex-1">
          <div className="flex items-center gap-2 w-full lg:w-auto lg:flex-[1.5]">
            <div className="flex-1 w-full relative">
              <Search className="absolute left-2.5 top-[9px] lg:top-[11px] text-gray-400" size={14} />
              <input
                type="text"
                placeholder={activeTab === 'pending' ? 'Search pending leads...' : 'Search history...'}
                value={filters.searchQuery}
                onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                className="w-full bg-white border border-gray-300 rounded-lg lg:rounded pl-8 pr-2 py-1.5 focus:outline-none focus:border-emerald-500 text-xs md:text-sm h-[32px] md:h-[38px]"
              />
            </div>
            <button
              onClick={() => setShowMobileFilters(!showMobileFilters)}
              className={`lg:hidden flex items-center justify-center rounded-lg shadow-sm h-[32px] w-[32px] flex-shrink-0 transition ${showMobileFilters ? 'bg-emerald-100 text-emerald-700' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'}`}
            >
              <Filter size={14} />
            </button>
          </div>
          <div className={`${showMobileFilters ? 'grid' : 'hidden'} lg:flex grid-cols-2 lg:flex-row gap-2 w-full lg:w-auto items-center flex-wrap lg:flex-nowrap`}>
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="w-full bg-white border border-gray-300 rounded-lg lg:rounded px-2 py-1.5 focus:outline-none focus:border-emerald-500 text-[11px] md:text-sm h-[32px] md:h-[38px]"
            >
              <option value="">All Statuses</option>
              <option value="Next-Follow-Up">Next-Follow-Up</option>
              <option value="Received">Received</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <select value={filters.receivedBy} onChange={(e) => setFilters({ ...filters, receivedBy: e.target.value })} className="w-full bg-white border border-gray-300 rounded-lg lg:rounded px-2 py-1.5 focus:outline-none focus:border-emerald-500 text-[11px] md:text-sm h-[32px] md:h-[38px]">
              <option value="">All Received By</option>
              {uniqueReceivedBy.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
            <select value={filters.natureOfBusiness} onChange={(e) => setFilters({ ...filters, natureOfBusiness: e.target.value })} className="w-full bg-white border border-gray-300 rounded-lg lg:rounded px-2 py-1.5 focus:outline-none focus:border-emerald-500 text-[11px] md:text-sm h-[32px] md:h-[38px]">
              <option value="">All Business Types</option>
              {uniqueNOB.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
            <select value={filters.state} onChange={(e) => setFilters({ ...filters, state: e.target.value })} className="w-full bg-white border border-gray-300 rounded-lg lg:rounded px-2 py-1.5 focus:outline-none focus:border-emerald-500 text-[11px] md:text-sm h-[32px] md:h-[38px]">
              <option value="">All States</option>
              {uniqueState.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
            <input type="date" value={filters.dateFrom}
              onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
              className="w-full bg-white border border-gray-300 rounded-lg lg:rounded px-2 py-1.5 focus:outline-none focus:border-emerald-500 text-[11px] md:text-sm h-[32px] md:h-[38px] lg:w-32" title="From Date" />
            <input type="date" value={filters.dateTo}
              onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
              className="w-full bg-white border border-gray-300 rounded-lg lg:rounded px-2 py-1.5 focus:outline-none focus:border-emerald-500 text-[11px] md:text-sm h-[32px] md:h-[38px] lg:w-32" title="To Date" />
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-gray-100 p-1 rounded-lg w-full lg:w-auto">
          <button onClick={() => setActiveTab('pending')}
            className={`flex-1 lg:flex-none px-4 py-1.5 rounded-md text-xs md:text-sm font-bold transition-all flex items-center justify-center gap-2 ${activeTab === 'pending' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            <Clock size={16} /> Pending
          </button>
          <button onClick={() => setActiveTab('history')}
            className={`flex-1 lg:flex-none px-4 py-1.5 rounded-md text-xs md:text-sm font-bold transition-all flex items-center justify-center gap-2 ${activeTab === 'history' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            <HistoryIcon size={16} /> History
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm flex flex-col flex-1 min-h-0 overflow-hidden">
        <DataTable
          headers={activeTab === 'pending'
            ? ['Action', 'Timestamp', 'Lead No', 'Received By', 'Lead Status', 'Next FollowUpDate', 'Follow-Up Remarks', 'Source', 'Company Name', 'Contact Person', 'Phone Number', 'Email', 'Location', 'State', 'Full Address', 'Nature Of Business', 'Remarks']
            : ['Timestamp', 'Lead No', 'Lead Status', 'Next FollowUpDate', 'Remarks']
          }
          data={paginatedData}
          totalResults={filteredData.length}
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(val) => { setItemsPerPage(val); setCurrentPage(1); }}
          minWidth="w-full"
          isLoading={fetchingData}
          skeletonRows={SkeletonRows}

          renderRow={(item, idx) => activeTab === 'pending' ? (
            <tr key={idx} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 text-center">
                <button onClick={() => handleOpenAction(item)}
                  className="p-1.5 bg-emerald-600 text-white rounded hover:bg-emerald-700 transition shadow-sm active:scale-95">
                  <PhoneCall size={14} />
                </button>
              </td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap">{formatFullTimestamp(item.timestamp)}</td>
              <td className="px-4 py-3 text-center text-xs font-bold text-emerald-600 whitespace-nowrap">{item.leadNo}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.receivedBy}</td>
              <td className="px-4 py-3 text-center whitespace-nowrap"><StatusBadge status={item.leadStatus} /></td>
              <td className="px-4 py-3 text-center text-xs font-semibold text-amber-700 whitespace-nowrap">{item.nextFollowUpDate || '—'}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-500 italic whitespace-nowrap max-w-[160px] truncate">{item.flwRemarks || '—'}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.source}</td>
              <td className="px-4 py-3 text-center text-xs font-semibold text-gray-900 whitespace-nowrap uppercase">{item.companyName}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.contactPerson}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.phoneNumber}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.email}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.location}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap uppercase">{item.state}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap max-w-xs truncate" title={item.fullAddress}>{item.fullAddress}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.natureOfBusiness}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-500 whitespace-nowrap max-w-xs truncate">{item.fmsRemarks || '—'}</td>
            </tr>
          ) : (
            <tr key={idx} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap">{formatFullTimestamp(item.timestamp)}</td>
              <td className="px-4 py-3 text-center text-xs font-bold text-emerald-600 whitespace-nowrap">{item.leadNo}</td>
              <td className="px-4 py-3 text-center whitespace-nowrap"><StatusBadge status={item.status} /></td>
              <td className="px-4 py-3 text-center text-xs font-bold text-gray-700 whitespace-nowrap">{item.nextFollowUpDate}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-500 italic max-w-sm truncate">{item.remarks || '—'}</td>
            </tr>
          )}

          renderCard={(item, idx) => activeTab === 'pending' ? (
            <div key={idx} className="bg-white rounded-lg border border-emerald-50 shadow-sm p-3 flex flex-col gap-2">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">{item.leadNo}</span>
                  <h3 className="font-bold text-gray-900 text-sm uppercase">{item.companyName}</h3>
                  <p className="text-xs text-gray-500">{item.contactPerson} • {item.phoneNumber}</p>
                </div>
                <button onClick={() => handleOpenAction(item)} className="p-2 bg-emerald-600 text-white rounded-full shadow-md">
                  <PhoneCall size={16} />
                </button>
              </div>
              {item.leadStatus && (
                <div className="flex items-center gap-2">
                  <StatusBadge status={item.leadStatus} />
                  {item.nextFollowUpDate && <span className="text-[10px] text-amber-600 font-bold">Next: {item.nextFollowUpDate}</span>}
                </div>
              )}
              <p className="text-[10px] text-gray-400">{item.timestamp}</p>
            </div>
          ) : (
            <div key={idx} className="bg-white rounded-lg border border-gray-100 p-3 shadow-sm">
              <div className="flex justify-between items-center mb-1">
                <span className="font-bold text-emerald-600 text-xs">{item.leadNo}</span>
                <StatusBadge status={item.status} />
              </div>
              <p className="text-xs text-gray-600 italic truncate">{item.remarks}</p>
              <div className="flex justify-between text-[9px] text-gray-400 mt-2">
                <span>{item.timestamp}</span>
                {item.nextFollowUpDate !== '-' && <span className="font-bold text-amber-600">Next: {item.nextFollowUpDate}</span>}
              </div>
            </div>
          )}
        />
      </div>

      {/* Action Modal */}
      <ModalForm
        isOpen={showActionModal}
        onClose={() => setShowActionModal(false)}
        title="Update Call Status"
        onSubmit={handleSubmitAction}
        submitText={loading ? 'Saving...' : 'Save Status'}
        cancelText="Cancel"
        maxWidth="max-w-2xl"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Lead No.</label>
            <input type="text" value={selectedLead?.leadNo || ''} readOnly
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-500 cursor-not-allowed" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Lead Receiver Name</label>
            <input type="text" value={selectedLead?.receivedBy || ''} readOnly
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-500 cursor-not-allowed" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Lead Source</label>
            <input type="text" value={selectedLead?.source || ''} readOnly
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-500 cursor-not-allowed" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Company Name</label>
            <input type="text" value={selectedLead?.companyName || ''} readOnly
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-500 cursor-not-allowed" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Person Name</label>
            <input type="text" value={selectedLead?.contactPerson || ''} readOnly
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-500 cursor-not-allowed" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status Update *</label>
            <SearchableDropdown
              options={[
                { value: 'Next-Follow-Up', label: 'Next-Follow-Up' },
                { value: 'Received',       label: 'Received' },
                { value: 'Cancelled',      label: 'Cancelled' }
              ]}
              value={actionData.status}
              onChange={(val) => setActionData({ status: val, nextFollowUpDate: '', remarks: '' })}
              placeholder="Select Status"
              className="h-[42px]"
            />
          </div>

          {/* Next Follow-Up date — only for Next-Follow-Up */}
          {actionData.status === 'Next-Follow-Up' && (
            <div className="animate-in slide-in-from-top-1 duration-200">
              <label className="block text-sm font-medium text-gray-700 mb-1">Next Follow-Up Date *</label>
              <input type="date" value={actionData.nextFollowUpDate}
                onChange={(e) => setActionData({ ...actionData, nextFollowUpDate: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required />
            </div>
          )}

          {/* Remarks — shown once a status is selected */}
          {actionData.status && (
            <div className={`${actionData.status === 'Next-Follow-Up' ? '' : 'md:col-span-2'} animate-in slide-in-from-top-1 duration-200`}>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Remarks * {actionData.status === 'Next-Follow-Up' ? '(Follow Type Remarks)' : ''}
              </label>
              <textarea value={actionData.remarks}
                onChange={(e) => setActionData({ ...actionData, remarks: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 min-h-[80px]"
                placeholder={actionData.status === 'Next-Follow-Up' ? 'Enter follow-up remarks...' : 'Enter remarks...'}
                required />
            </div>
          )}
        </div>
      </ModalForm>
    </div>
  );
}

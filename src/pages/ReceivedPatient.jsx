import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { Search, CheckCircle, Clock, History as HistoryIcon, Filter } from 'lucide-react';
import { fetchMultiSheetData, postToSheet, invalidateCache, fetchSWR } from '../utils/api';
import { formatFullTimestamp } from '../utils/helpers';
import DataTable from '../components/DataTable';
import ModalForm from '../components/ModalForm';
import SearchableDropdown from '../components/SearchableDropdown';

export default function ReceivedPatient() {
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' or 'history'
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  
  const [allData, setAllData] = useState([]);

  // Modal State
  const [showActionModal, setShowActionModal] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [actionData, setActionData] = useState({ status: '' });

  // Filter State
  const [filters, setFilters] = useState({ 
    searchQuery: '', dateFrom: '', dateTo: '', status: '',
    receivedBy: '', natureOfBusiness: '', state: ''
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  const fmsSheet = import.meta.env.VITE_FMS_SHEET || 'FMS';

  const applySheetData = (sheets) => {
    const fmsData = sheets[fmsSheet] ?? [];
    
    const processed = fmsData.slice(6).map((row, index) => ({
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
      remarks:          row[12],              // M
      colT:             row[19],              // T
      colU:             row[20],              // U
      colW:             row[22],              // W
      rowIndex:         index + 7
    })).filter(p => p.leadNo)
       .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    setAllData(processed);
  };

  // ── Load data (optimized with SWR — instant cache + background refresh) ──
  const loadData = () => {
    const { stale, isStale } = fetchSWR([fmsSheet], (fresh) => {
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

  const uniqueReceivedBy = useMemo(() => [...new Set(allData.map(i => i.receivedBy).filter(Boolean))], [allData]);
  const uniqueNOB = useMemo(() => [...new Set(allData.map(i => i.natureOfBusiness).filter(Boolean))], [allData]);
  const uniqueState = useMemo(() => [...new Set(allData.map(i => i.state).filter(Boolean))], [allData]);

  const filteredPatients = useMemo(() => {
    return allData.filter(p => {
      // Logic for Pending vs History
      // Pending: T is Not Null AND U is Null
      // History: T is Not Null AND U is Not Null
      if (activeTab === 'pending') {
        if (!p.colT || p.colU) return false;
      } else {
        if (!p.colT || !p.colU) return false;
      }

      // Dropdown Filters
      if (filters.status) {
        if (String(p.colW).toUpperCase() !== String(filters.status).toUpperCase()) return false;
      }
      if (filters.receivedBy && p.receivedBy !== filters.receivedBy) return false;
      if (filters.natureOfBusiness && p.natureOfBusiness !== filters.natureOfBusiness) return false;
      if (filters.state && p.state !== filters.state) return false;

      // Date filter (on timestamp)
      if (filters.dateFrom || filters.dateTo) {
        const itemDate = new Date(p.timestamp).getTime();
        if (filters.dateFrom && itemDate < new Date(filters.dateFrom).getTime()) return false;
        if (filters.dateTo && itemDate > new Date(filters.dateTo).getTime() + 86400000) return false;
      }

      // Search query
      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        return (
          p.leadNo?.toLowerCase().includes(q) ||
          p.companyName?.toLowerCase().includes(q) ||
          p.contactPerson?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allData, filters, activeTab]);

  const totalPages = Math.ceil(filteredPatients.length / itemsPerPage);
  const paginatedData = filteredPatients.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleOpenAction = (patient) => {
    setSelectedPatient(patient);
    setActionData({ status: patient.colW || '' });
    setShowActionModal(true);
  };

  const handleSubmitAction = async (e) => {
    e.preventDefault();
    if (!actionData.status) { toast.error('Please select a status'); return; }

    try {
      setLoading(true);
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const timestamp = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

      // Only store data in exactly 2 columns: Timestamp in U (21) and Status in W (23)
      const updates = {
        21: timestamp,       // Column U
        23: actionData.status // Column W
      };

      const result = await postToSheet(fmsSheet, 'updateByLeadNo', {
        leadNo: selectedPatient.leadNo,
        updates: JSON.stringify(updates)
      });

      if (result.success) {
        toast.success('Patient status updated successfully!');
        
        // 2-second delay → close modal → show skeleton → fetch fresh data
        setTimeout(async () => {
          setShowActionModal(false);
          setLoading(false);
          invalidateCache(fmsSheet);
          setFetchingData(true);
          try {
            const sheets = await fetchMultiSheetData([fmsSheet]);
            applySheetData(sheets);
          } finally {
            setFetchingData(false);
          }
        }, 2000);

      } else {
        throw new Error(result.error || 'Failed to update sheet');
      }
    } catch (error) {
      toast.error('Error updating patient: ' + error.message);
      setLoading(false);
    }
  };

  const pendingColCount = 14;
  const historyColCount = 15;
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

  return (
    <div className="p-0 sm:p-2 md:p-6 space-y-2 md:space-y-6 flex flex-col h-full min-h-0">
      
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center gap-2 lg:gap-3 w-full pb-2 border-b border-gray-100">
        <div className="flex flex-col lg:flex-row w-full gap-2 lg:gap-3 items-center flex-1">
          <div className="flex items-center gap-2 w-full lg:w-auto lg:flex-[1.5]">
            <div className="flex-1 w-full relative">
              <Search className="absolute left-2.5 top-[9px] lg:top-[11px] text-gray-400" size={14} />
              <input type="text"
                placeholder={activeTab === 'pending' ? 'Search pending patients...' : 'Search history...'}
                value={filters.searchQuery}
                onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                className="w-full bg-white border border-gray-300 rounded-lg lg:rounded pl-8 pr-2 py-1.5 focus:outline-none focus:border-emerald-500 text-xs md:text-sm h-[32px] md:h-[38px]" />
            </div>
            <button onClick={() => setShowMobileFilters(!showMobileFilters)}
              className={`lg:hidden flex items-center justify-center rounded-lg shadow-sm h-[32px] w-[32px] flex-shrink-0 transition ${showMobileFilters ? 'bg-emerald-100 text-emerald-700' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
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
              <option value="Done">Done</option>
              <option value="Not Done">Not Done</option>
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
            ? ['Action', 'Timestamp', 'Lead No', 'Received By', 'Source', 'Company Name', 'Contact Person', 'Phone Number', 'Email', 'Location', 'State', 'Full Address', 'Nature Of Business', 'Remarks']
            : ['Timestamp', 'Date Received', 'Lead No', 'Received By', 'Source', 'Company Name', 'Contact Person', 'Phone Number', 'Email', 'Location', 'State', 'Full Address', 'Nature Of Business', 'Remarks', 'Save']
          }
          data={paginatedData}
          totalResults={filteredPatients.length}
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
                  <CheckCircle size={14} />
                </button>
              </td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap">{formatFullTimestamp(item.timestamp)}</td>
              <td className="px-4 py-3 text-center text-xs font-bold text-emerald-600 whitespace-nowrap">{item.leadNo}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.receivedBy}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.source}</td>
              <td className="px-4 py-3 text-center text-xs font-semibold text-gray-900 whitespace-nowrap uppercase">{item.companyName}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.contactPerson}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.phoneNumber}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.email}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.location}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap uppercase">{item.state}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap max-w-xs truncate" title={item.fullAddress}>{item.fullAddress}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.natureOfBusiness}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-500 whitespace-nowrap max-w-xs truncate">{item.remarks || '—'}</td>
            </tr>
          ) : (
            <tr key={idx} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap">{formatFullTimestamp(item.timestamp)}</td>
              <td className="px-4 py-3 text-center text-xs font-bold text-emerald-600 whitespace-nowrap">{item.colU?.split(' ')[0] || item.colU}</td>
              <td className="px-4 py-3 text-center text-xs font-bold text-emerald-600 whitespace-nowrap">{item.leadNo}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.receivedBy}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.source}</td>
              <td className="px-4 py-3 text-center text-xs font-semibold text-gray-900 whitespace-nowrap uppercase">{item.companyName}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.contactPerson}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.phoneNumber}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.email}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.location}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap uppercase">{item.state}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap max-w-xs truncate" title={item.fullAddress}>{item.fullAddress}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{item.natureOfBusiness}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-500 whitespace-nowrap max-w-xs truncate">{item.remarks || '—'}</td>
              <td className="px-4 py-3 text-center whitespace-nowrap">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  item.colW === 'Done' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                }`}>
                  {item.colW || '—'}
                </span>
              </td>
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
                  <CheckCircle size={16} />
                </button>
              </div>
              <p className="text-[10px] text-gray-400">{item.timestamp}</p>
            </div>
          ) : (
            <div key={idx} className="bg-white rounded-lg border border-gray-100 p-3 shadow-sm">
              <div className="flex justify-between items-center mb-1">
                <span className="font-bold text-emerald-600 text-xs">{item.leadNo}</span>
                <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                  item.colW === 'Done' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                }`}>{item.colW || '—'}</span>
              </div>
              <h3 className="font-bold text-gray-900 text-sm uppercase">{item.companyName}</h3>
              <p className="text-xs text-gray-600">{item.contactPerson} • {item.phoneNumber}</p>
              <div className="flex justify-between text-[9px] text-gray-400 mt-2">
                <span>Created: {item.timestamp}</span>
                <span className="font-bold text-emerald-600">Received: {item.colU?.split(' ')[0] || item.colU}</span>
              </div>
            </div>
          )}
        />
      </div>

      {/* Action Modal */}
      <ModalForm
        isOpen={showActionModal}
        onClose={() => setShowActionModal(false)}
        title="Update Patient Status"
        onSubmit={handleSubmitAction}
        submitText={loading ? 'Saving...' : 'Save'}
        cancelText="Cancel"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status Update *</label>
            <SearchableDropdown
              options={[
                { value: 'Done',     label: 'Done' },
                { value: 'Not Done', label: 'Not Done' }
              ]}
              value={actionData.status}
              onChange={(val) => setActionData({ status: val })}
              placeholder="Select Status"
              className="h-[42px]"
            />
          </div>
        </div>
      </ModalForm>
    </div>
  );
}

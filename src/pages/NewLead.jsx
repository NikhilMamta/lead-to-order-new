import React, { useState, useMemo, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Plus, Search, ChevronLeft, ChevronRight, Calendar, Filter, X, Edit2, Trash2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { fetchMultiSheetData, postToSheet, invalidateCache, fetchSWR } from '../utils/api';
import {
  getTodayDate,
  formatFullTimestamp
} from '../utils/helpers';
import DataTable from '../components/DataTable';
import ModalForm from '../components/ModalForm';
import SearchableDropdown from '../components/SearchableDropdown';

export default function NewLead() {
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [editingLead, setEditingLead] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    receivedBy: '',
    source: '',
    companyName: '',
    contactPerson: '',
    phoneNumber: '',
    email: '',
    location: '',
    state: '',
    fullAddress: '',
    natureOfBusiness: '',
    remarks: ''
  });

  // Data State
  const [leads, setLeads] = useState([]);
  const [dropdowns, setDropdowns] = useState({
    sources: [],
    natureOfBusinesses: [],
    users: []
  });

  // Filter State
  const [filters, setFilters] = useState({
    dateFrom: '',
    dateTo: '',
    searchQuery: '',
    source: '',
    natureOfBusiness: ''
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  const fmsSheet      = import.meta.env.VITE_FMS_SHEET      || 'FMS';
  const dropdownSheet  = import.meta.env.VITE_DROPDOWN_SHEET || 'Dropdown';
  const loginSheet     = import.meta.env.VITE_LOGIN_SHEET     || 'Login';

  // ── Process raw sheet arrays into state ─────────────────────
  const applySheetData = (sheets) => {
    const fmsData  = sheets[fmsSheet]  ?? [];
    const dropData = sheets[dropdownSheet] ?? [];
    const loginData = sheets[loginSheet] ?? [];

    const allLeads = fmsData.slice(6).map((row, index) => ({
      timestamp:         row[0],
      leadNo:            row[1],
      receivedBy:        row[2],
      source:            row[3],
      companyName:       row[4],
      contactPerson:     row[5],
      phoneNumber:       row[6],
      email:             row[7],
      location:          row[8],
      state:             row[9],
      fullAddress:       row[10],
      natureOfBusiness:  row[11],
      remarks:           row[12],
      rowIndex:          index + 7
    })).filter(lead => lead.leadNo)
       .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    setLeads(allLeads);

    const sources    = dropData.slice(1).map(row => row[0]).filter(Boolean);
    const businesses = dropData.slice(1).map(row => row[1]).filter(Boolean);
    const users      = loginData.slice(1).map(row => row[2]).filter(Boolean);
    
    setDropdowns({ sources, natureOfBusinesses: businesses, users });
  };

  // ── Load data (optimized with SWR — instant cache + background refresh) ──
  const loadData = () => {
    // If we have some cached data, show it immediately (silent background refresh)
    // If no cache at all, show the skeleton loader
    const { stale, isStale } = fetchSWR([fmsSheet, dropdownSheet, loginSheet], (fresh) => {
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

  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  const filteredLeads = useMemo(() => {
    return leads.filter(lead => {
      // Date filter (on timestamp)
      if (filters.dateFrom || filters.dateTo) {
        const leadDate = new Date(lead.timestamp).getTime();
        if (filters.dateFrom && leadDate < new Date(filters.dateFrom).getTime()) return false;
        if (filters.dateTo && leadDate > new Date(filters.dateTo).getTime() + 86400000) return false;
      }

      // Source filter
      if (filters.source && lead.source !== filters.source) return false;

      // Nature of Business filter
      if (filters.natureOfBusiness && lead.natureOfBusiness !== filters.natureOfBusiness) return false;

      // Search query
      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        return (
          lead.leadNo?.toLowerCase().includes(q) ||
          lead.companyName?.toLowerCase().includes(q) ||
          lead.contactPerson?.toLowerCase().includes(q) ||
          lead.phoneNumber?.toString().includes(q) ||
          lead.receivedBy?.toLowerCase().includes(q) ||
          lead.location?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [leads, filters]);

  const totalPages = Math.ceil(filteredLeads.length / itemsPerPage);
  const paginatedLeads = filteredLeads.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const formatTimestamp = () => {
    const now = new Date();
    const YYYY = now.getFullYear();
    const MM = String(now.getMonth() + 1).padStart(2, '0');
    const DD = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return `${YYYY}/${MM}/${DD} ${hh}:${mm}:${ss}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Phone validation
    if (formData.phoneNumber.length !== 10) {
      toast.error('Phone number must be 10 digits');
      return;
    }

    try {
      setLoading(true);
      const fmsSheet = import.meta.env.VITE_FMS_SHEET || 'FMS';

      const timestamp = formatTimestamp();

      // Lead No (index 1) is intentionally left as '' when inserting —
      // the server generates a unique one inside a LockService lock,
      // preventing duplicate serial numbers under concurrent submissions.
      const rowData = [
        editingLead ? editingLead.timestamp : timestamp,
        editingLead ? editingLead.leadNo : '',                           // ← server fills this in atomically if insert
        formData.receivedBy,
        formData.source,
        formData.companyName,
        formData.contactPerson,
        formData.phoneNumber,
        formData.email,
        formData.location,
        formData.state,
        formData.fullAddress,
        formData.natureOfBusiness,
        formData.remarks
      ];

      const action = editingLead ? 'update' : 'insert';
      const payload = { rowData: JSON.stringify(rowData) };
      if (editingLead) payload.rowIndex = editingLead.rowIndex;

      const result = await postToSheet(fmsSheet, action, payload);

      if (result.success) {
        // Use the server-assigned lead number (guaranteed unique)
        const assignedLeadNo = editingLead ? editingLead.leadNo : (result.leadNo || 'New Lead');
        toast.success(`Lead ${assignedLeadNo} ${editingLead ? 'updated' : 'saved'} successfully!`);
        setFormData({
          receivedBy: '',
          source: '',
          companyName: '',
          contactPerson: '',
          phoneNumber: '',
          email: '',
          location: '',
          state: '',
          fullAddress: '',
          natureOfBusiness: '',
          remarks: ''
        });

        // Close modal after 2s, then show DataTable skeleton until fresh data arrives
        setTimeout(async () => {
          setShowFormModal(false);
          setEditingLead(null);
          setLoading(false);              // Reset loading only when modal closes
          invalidateCache(fmsSheet);
          setFetchingData(true);          // show skeleton
          try {
            const sheets = await fetchMultiSheetData([fmsSheet, dropdownSheet]);
            applySheetData(sheets);
          } finally {
            setFetchingData(false);       // hide skeleton
          }
        }, 2000);

      } else {
        throw new Error(result.error || `Failed to ${editingLead ? 'update' : 'save'} lead`);
      }
    } catch (error) {
      console.error(error);
      toast.error(`Error ${editingLead ? 'updating' : 'saving'} lead: ` + error.message);
      setLoading(false);                  // Reset on error
    }
  };

  const handleEditClick = (lead) => {
    setEditingLead(lead);
    setFormData({
      receivedBy: lead.receivedBy || '',
      source: lead.source || '',
      companyName: lead.companyName || '',
      contactPerson: lead.contactPerson || '',
      phoneNumber: lead.phoneNumber || '',
      email: lead.email || '',
      location: lead.location || '',
      state: lead.state || '',
      fullAddress: lead.fullAddress || '',
      natureOfBusiness: lead.natureOfBusiness || '',
      remarks: lead.remarks || ''
    });
    setShowFormModal(true);
  };

  const handleAddNewLead = () => {
    setEditingLead(null);
    setFormData({
      receivedBy: user?.name || '',
      source: '',
      companyName: '',
      contactPerson: '',
      phoneNumber: '',
      email: '',
      location: '',
      state: '',
      fullAddress: '',
      natureOfBusiness: '',
      remarks: ''
    });
    setShowFormModal(true);
  };

  const handleDeleteClick = async (lead) => {
    if (!window.confirm(`Are you sure you want to delete lead "${lead.leadNo}"?`)) return;

    try {
      setFetchingData(true);
      const result = await postToSheet(fmsSheet, 'delete', { rowIndex: lead.rowIndex });
      if (result.success) {
        toast.success('Lead deleted successfully!');
        loadData(); // Reload to reflect deletion
      } else {
        throw new Error(result.error || 'Failed to delete lead');
      }
    } catch (error) {
      toast.error('Error deleting lead: ' + error.message);
      setFetchingData(false);
    }
  };

  /* ── Skeleton row helper ────────────────────────────────── */
  const SkeletonRows = () => (
    <>
      {Array.from({ length: 8 }).map((_, i) => (
        <tr key={i} className="border-b border-gray-100">
          {Array.from({ length: 13 }).map((_, j) => (
            <td key={j} className="px-4 py-3">
              <div
                className="h-3 bg-gray-200 rounded animate-pulse"
                style={{ width: `${50 + ((i * 3 + j * 7) % 40)}%`, animationDelay: `${(i + j) * 0.04}s` }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );

  return (
    <div className="p-0 sm:p-2 md:p-6 space-y-2 md:space-y-6 flex flex-col h-full min-h-0">
      {/* Header Row: Filters + Add Button */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center gap-2 lg:gap-3 w-full pb-2 border-b border-gray-100">
        
        {/* Search Container */}
        <div className="flex flex-col lg:flex-row w-full gap-2 lg:gap-3 items-center flex-1">
          <div className="flex items-center gap-2 w-full lg:w-auto lg:flex-[1.5]">
            <div className="flex-1 w-full relative">
              <Search className="absolute left-2.5 top-[9px] lg:top-[11px] text-gray-400" size={14} />
              <input
                type="text"
                placeholder="Search leads..."
                value={filters.searchQuery}
                onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                className="w-full bg-white border border-gray-300 rounded-lg lg:rounded pl-8 pr-2 py-1.5 focus:outline-none focus:border-emerald-500 text-xs md:text-sm h-[32px] md:h-[38px]"
              />
            </div>
            {/* Mobile Filter Button */}
            <button
               onClick={() => setShowMobileFilters(!showMobileFilters)}
               className={`lg:hidden flex items-center justify-center rounded-lg shadow-sm h-[32px] w-[32px] flex-shrink-0 transition ${showMobileFilters ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'}`}
            >
              <Filter size={14} />
            </button>
            {/* Mobile Add Button */}
            <button
               onClick={handleAddNewLead}
               className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center justify-center lg:hidden h-[32px] w-[32px] flex-shrink-0 shadow-sm transition"
            >
              <Plus size={16} />
            </button>
          </div>

          {/* Date Filters */}
          <div className={`${showMobileFilters ? 'grid' : 'hidden'} lg:flex grid-cols-2 gap-2 w-full lg:w-auto items-center`}>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
              className="w-full bg-white border border-gray-300 rounded-lg lg:rounded px-2 py-1.5 focus:outline-none focus:border-emerald-500 text-[11px] md:text-sm h-[32px] md:h-[38px]"
            />
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
              className="w-full bg-white border border-gray-300 rounded-lg lg:rounded px-2 py-1.5 focus:outline-none focus:border-emerald-500 text-[11px] md:text-sm h-[32px] md:h-[38px]"
            />
            
            <SearchableDropdown
              options={dropdowns.sources.map(src => ({ value: src, label: src }))}
              value={filters.source}
              onChange={(val) => setFilters({ ...filters, source: val })}
              placeholder="All Sources"
              className="w-full xl:w-40"
            />
            <SearchableDropdown
              options={dropdowns.natureOfBusinesses.map(nob => ({ value: nob, label: nob }))}
              value={filters.natureOfBusiness}
              onChange={(val) => setFilters({ ...filters, natureOfBusiness: val })}
              placeholder="All Business Types"
              className="w-full xl:w-48"
            />
          </div>
        </div>

        {/* Desktop Add Button */}
        <button
           onClick={handleAddNewLead}
           className="hidden lg:flex bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 h-[38px] rounded-lg font-semibold items-center justify-center gap-2 transition shadow-sm w-full lg:w-auto flex-shrink-0 whitespace-nowrap"
        >
          <Plus size={16} /> Add New Lead
        </button>
      </div>

      {/* Form Modal */}
      <ModalForm
        isOpen={showFormModal}
        onClose={() => setShowFormModal(false)}
        title={editingLead ? "Edit Lead" : "Add New Lead"}
        onSubmit={handleSubmit}
        submitText={loading ? 'Saving...' : (editingLead ? 'Update Lead' : 'Save Lead')}
        cancelText="Cancel"
        maxWidth="max-w-2xl"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-sm font-semibold text-emerald-900">Received By <span className="text-rose-500">*</span></label>
            {user?.role === 'ADMIN' ? (
              <SearchableDropdown
                options={dropdowns.users.map(u => ({ value: u, label: u }))}
                value={formData.receivedBy}
                onChange={(val) => setFormData({ ...formData, receivedBy: val })}
                placeholder="Select name..."
              />
            ) : (
              <input
                type="text"
                required
                value={formData.receivedBy}
                readOnly
                className="w-full bg-gray-50 border border-emerald-100 rounded-lg px-3 py-2 text-sm text-gray-500 cursor-not-allowed"
              />
            )}
          </div>
          <div className="space-y-1">
            <label className="text-sm font-semibold text-emerald-900">Lead Source <span className="text-rose-500">*</span></label>
            <SearchableDropdown
              options={dropdowns.sources.map(src => ({ value: src, label: src }))}
              value={formData.source}
              onChange={(val) => setFormData({ ...formData, source: val })}
              placeholder="Select source..."
            />
          </div>

          {/* Company Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Company Name *</label>
            <input
              type="text"
              value={formData.companyName}
              onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {/* Contact Person */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Contact Person *</label>
            <input
              type="text"
              value={formData.contactPerson}
              onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {/* Phone Number */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number *</label>
            <input
              type="text"
              maxLength="10"
              value={formData.phoneNumber}
              onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value.replace(/\D/g, '') })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              placeholder="10 digit number"
              required
            />
          </div>

          {/* Email */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {/* Location */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Location *</label>
            <input
              type="text"
              value={formData.location}
              onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {/* State */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">State *</label>
            <input
              type="text"
              value={formData.state}
              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {/* Full Address */}
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Address *</label>
            <textarea
              value={formData.fullAddress}
              onChange={(e) => setFormData({ ...formData, fullAddress: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              rows="2"
              required
            />
          </div>

          {/* Nature of Business Dropdown */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nature of Business *</label>
            <SearchableDropdown
              options={dropdowns.natureOfBusinesses.map(nob => ({ value: nob, label: nob }))}
              value={formData.natureOfBusiness}
              onChange={(val) => setFormData({ ...formData, natureOfBusiness: val })}
              placeholder="Select Nature"
              className="h-[42px]"
            />
          </div>

          {/* Remarks */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
            <input
              type="text"
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      </ModalForm>


      {/* Leads Table Container */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm flex flex-col flex-1 min-h-0 overflow-hidden">
        <DataTable
          headers={[
            'Action', 'Timestamp', 'Lead No', 'Received By', 'Source', 'Company Name',
            'Contact Person', 'Phone Number', 'Email', 'Location',
            'State', 'Full Address', 'Nature of Business', 'Remarks'
          ]}
          isLoading={fetchingData}
          skeletonRows={<SkeletonRows />}
          data={paginatedLeads}
          totalResults={filteredLeads.length}
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(val) => {
            setItemsPerPage(val);
            setCurrentPage(1);
          }}
          minWidth="w-full"
          renderRow={(lead, idx) => (
            <tr key={idx} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 text-center whitespace-nowrap">
                <div className="flex items-center justify-center gap-2">
                  <button onClick={() => handleEditClick(lead)} className="p-1.5 bg-emerald-100 text-emerald-600 hover:bg-emerald-200 rounded transition" title="Edit">
                    <Edit2 size={14} />
                  </button>
                  <button onClick={() => handleDeleteClick(lead)} className="p-1.5 bg-rose-100 text-rose-600 hover:bg-rose-200 rounded transition" title="Delete">
                    <Trash2 size={14} />
                  </button>
                </div>
              </td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap">{formatFullTimestamp(lead.timestamp)}</td>
              <td className="px-4 py-3 text-center text-xs font-bold text-emerald-600 whitespace-nowrap">{lead.leadNo}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{lead.receivedBy}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{lead.source}</td>
              <td className="px-4 py-3 text-center text-xs font-semibold text-gray-900 whitespace-nowrap">{lead.companyName}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{lead.contactPerson}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{lead.phoneNumber}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{lead.email}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{lead.location}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{lead.state}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap max-w-xs truncate" title={lead.fullAddress}>{lead.fullAddress}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-700 whitespace-nowrap">{lead.natureOfBusiness}</td>
              <td className="px-4 py-3 text-center text-xs text-gray-500 whitespace-nowrap max-w-xs truncate" title={lead.remarks}>{lead.remarks || '-'}</td>
            </tr>
          )}
          renderCard={(lead, idx) => (
            <div key={idx} className="bg-white rounded-lg border border-emerald-50 shadow-[0_2px_10px_-4px_rgba(79,70,229,0.1)] p-3 relative flex flex-col gap-2 transition-all">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] font-medium text-gray-400 uppercase tracking-widest block mb-1"># {lead.leadNo}</span>
                  <h3 className="font-bold text-gray-900 text-sm uppercase tracking-tight leading-tight">{lead.companyName}</h3>
                  <p className="text-xs text-emerald-600 font-medium mt-1">{lead.contactPerson} • {lead.phoneNumber}</p>
                </div>
                <div className="text-right flex flex-col items-end">
                  <div className="flex items-center gap-2 mb-2">
                    <button onClick={() => handleEditClick(lead)} className="p-1.5 bg-emerald-100 text-emerald-600 hover:bg-emerald-200 rounded transition" title="Edit">
                      <Edit2 size={12} />
                    </button>
                    <button onClick={() => handleDeleteClick(lead)} className="p-1.5 bg-rose-100 text-rose-600 hover:bg-rose-200 rounded transition" title="Delete">
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <p className="text-[10px] text-gray-400 font-medium">{lead.timestamp}</p>
                  <span className="inline-block mt-2 px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded uppercase tracking-wider">{lead.source}</span>
                </div>
              </div>
              <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 grid grid-cols-2 gap-2 mt-1">
                <div>
                  <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">Location</p>
                  <p className="text-xs text-gray-700 font-medium">{lead.location}, {lead.state}</p>
                </div>
                <div>
                  <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">Business Type</p>
                  <p className="text-xs text-gray-700 font-medium">{lead.natureOfBusiness}</p>
                </div>
                <div className="col-span-2 border-t border-slate-200 pt-2">
                  <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">Remarks</p>
                  <p className="text-xs text-gray-600 italic">{lead.remarks || 'No remarks provided.'}</p>
                </div>
              </div>
            </div>
          )}
        />
      </div>
    </div>
  );
}

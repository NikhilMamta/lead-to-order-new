import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { Users, Plus, Search, Edit2, Trash2 } from 'lucide-react';
import { fetchMultiSheetData, postToSheet, invalidateCache } from '../utils/api';
import DataTable from '../components/DataTable';
import ModalForm from '../components/ModalForm';

export default function Settings() {
  const [loading, setLoading] = useState(true);
  const [fetchingData, setFetchingData] = useState(true);
  const [allUsers, setAllUsers] = useState([]);
  
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingUser, setEditingUser] = useState(null); // Tracks the user being edited
  
  const [formData, setFormData] = useState({
    name: '',
    userId: '',
    password: '',
    phone: '',
    gmail: '',
    role: 'User'
  });

  const [filters, setFilters] = useState({ searchQuery: '' });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  const loginSheet = import.meta.env.VITE_LOGIN_SHEET || 'Login';

  const loadData = async () => {
    setFetchingData(true);
    try {
      invalidateCache(loginSheet);
      const sheets = await fetchMultiSheetData([loginSheet]);
      const data = sheets[loginSheet] ?? [];
      
      // Skip header row (starts at row 2)
      const parsedUsers = data.slice(1).map((row, idx) => ({
        timestamp: row[0] || '',
        serialNo: row[1] || '',
        name: row[2] || '',
        userId: row[3] || '',
        password: row[4] || '',
        phone: row[5] || '',
        gmail: row[6] || '',
        role: row[7] || '',
        rowIndex: idx + 2
      })).filter(u => u.name || u.userId)
         .sort((a, b) => b.rowIndex - a.rowIndex);
      
      setAllUsers(parsedUsers);
    } catch (error) {
      console.error('Failed to load users:', error);
      toast.error('Failed to load user data');
    } finally {
      setFetchingData(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredUsers = useMemo(() => {
    return allUsers.filter(u => {
      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        return (
          u.name.toLowerCase().includes(q) ||
          u.userId.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allUsers, filters]);

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const paginatedData = filteredUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.userId || !formData.password || !formData.role) {
      toast.error('Please fill all required fields');
      return;
    }

    try {
      setIsSaving(true);
      
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const timestamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      const serialNo = allUsers.length + 1;

      // Row Data: A=Timestamp, B=Serial No, C=Name, D=User ID, E=Password, F=Phone, G=Gmail, H=Role
      const rowData = [
        editingUser ? editingUser.timestamp : timestamp, // Preserve original timestamp if editing
        editingUser ? editingUser.serialNo : serialNo,   // Preserve original serial no if editing
        formData.name,
        formData.userId,
        formData.password,
        formData.phone,
        formData.gmail,
        formData.role
      ];

      const action = editingUser ? 'update' : 'insert';
      const payload = { rowData: JSON.stringify(rowData) };
      if (editingUser) payload.rowIndex = editingUser.rowIndex;

      const result = await postToSheet(loginSheet, action, payload);

      if (result.success) {
        toast.success(`User ${editingUser ? 'updated' : 'added'} successfully!`);
        setFormData({ name: '', userId: '', password: '', phone: '', gmail: '', role: 'User' });
        
        // 2-second UI loading pattern
        setTimeout(async () => {
          setShowAddModal(false);
          setEditingUser(null);
          setIsSaving(false);
          loadData();
        }, 2000);

      } else {
        throw new Error(result.error || `Failed to ${editingUser ? 'update' : 'add'} user`);
      }
    } catch (error) {
      toast.error(`Error ${editingUser ? 'updating' : 'adding'} user: ` + error.message);
      setIsSaving(false);
    }
  };

  const handleEditClick = (user) => {
    setEditingUser(user);
    setFormData({
      name: user.name,
      userId: user.userId,
      password: user.password,
      phone: user.phone,
      gmail: user.gmail,
      role: user.role || 'User'
    });
    setShowAddModal(true);
  };

  const handleDeleteClick = async (user) => {
    if (!window.confirm(`Are you sure you want to delete user "${user.name}"?`)) return;

    try {
      setFetchingData(true);
      const result = await postToSheet(loginSheet, 'delete', { rowIndex: user.rowIndex });
      if (result.success) {
        toast.success('User deleted successfully!');
        loadData(); // Reload to reflect deletion
      } else {
        throw new Error(result.error || 'Failed to delete user');
      }
    } catch (error) {
      toast.error('Error deleting user: ' + error.message);
      setFetchingData(false);
    }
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
    <div className="p-0 sm:p-2 md:p-6 space-y-4 md:space-y-6 flex flex-col h-full min-h-0 overflow-hidden">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-2 border-b border-gray-100">
        <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
          <Users size={24} className="text-emerald-600" /> User Management
        </h1>
        
        <div className="flex w-full sm:w-auto items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-2.5 top-[9px] text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search users..."
              value={filters.searchQuery}
              onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
              className="w-full bg-white border border-gray-300 rounded-lg pl-8 pr-2 py-1.5 focus:outline-none focus:border-emerald-500 text-sm h-[36px]"
            />
          </div>
          <button
            onClick={() => {
              setEditingUser(null);
              setFormData({ name: '', userId: '', password: '', phone: '', gmail: '', role: 'User' });
              setShowAddModal(true);
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 h-[36px] rounded-lg font-semibold flex items-center gap-2 transition shadow-sm whitespace-nowrap"
          >
            <Plus size={18} /> Add User
          </button>
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm flex flex-col flex-1 min-h-0 overflow-hidden">
        <DataTable
          headers={['Action', 'Timestamp', 'Serial No', 'Name', 'User ID', 'Password', 'Phone No', 'Gmail', 'Role']}
          data={paginatedData}
          totalResults={filteredUsers.length}
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(val) => { setItemsPerPage(val); setCurrentPage(1); }}
          minWidth="min-w-full"
          isLoading={fetchingData}
          skeletonRows={SkeletonRows}
          
          renderRow={(item, idx) => (
            <tr key={idx} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 text-center whitespace-nowrap">
                <div className="flex items-center justify-center gap-2">
                  <button onClick={() => handleEditClick(item)} className="p-1.5 bg-emerald-100 text-emerald-600 hover:bg-emerald-200 rounded transition" title="Edit">
                    <Edit2 size={14} />
                  </button>
                  <button onClick={() => handleDeleteClick(item)} className="p-1.5 bg-rose-100 text-rose-600 hover:bg-rose-200 rounded transition" title="Delete">
                    <Trash2 size={14} />
                  </button>
                </div>
              </td>
              <td className="px-4 py-3 text-center text-xs text-gray-600 whitespace-nowrap">{item.timestamp}</td>
              <td className="px-4 py-3 text-center text-xs font-bold text-gray-700 whitespace-nowrap">{item.serialNo}</td>
              <td className="px-4 py-3 text-center text-sm font-semibold text-gray-900 whitespace-nowrap">{item.name}</td>
              <td className="px-4 py-3 text-center text-sm text-emerald-600 font-bold whitespace-nowrap">{item.userId}</td>
              <td className="px-4 py-3 text-center text-sm text-gray-600 whitespace-nowrap">{item.password}</td>
              <td className="px-4 py-3 text-center text-sm text-gray-700 whitespace-nowrap">{item.phone || '-'}</td>
              <td className="px-4 py-3 text-center text-sm text-gray-700 whitespace-nowrap">{item.gmail || '-'}</td>
              <td className="px-4 py-3 text-center whitespace-nowrap">
                <span className={`px-2 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase ${
                  String(item.role).toUpperCase() === 'ADMIN' ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {item.role}
                </span>
              </td>
            </tr>
          )}

          renderCard={(item, idx) => (
            <div key={idx} className="bg-white rounded-lg border border-gray-100 p-3 shadow-sm flex flex-col gap-2">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">{item.name}</h3>
                  <p className="text-xs text-emerald-600 font-bold">{item.userId}</p>
                </div>
                <span className={`px-2 py-1 rounded-full text-[9px] font-bold tracking-widest uppercase ${
                  String(item.role).toUpperCase() === 'ADMIN' ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {item.role}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-gray-600 bg-gray-50 p-2 rounded mt-1">
                <div><span className="font-semibold block text-gray-400">Phone</span> {item.phone || '-'}</div>
                <div><span className="font-semibold block text-gray-400">Gmail</span> {item.gmail || '-'}</div>
                <div className="col-span-2"><span className="font-semibold block text-gray-400">Password</span> {item.password}</div>
              </div>
              <div className="flex justify-between items-center text-[9px] text-gray-400 mt-1">
                <span>Created: {item.timestamp}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleEditClick(item)} className="p-1 bg-emerald-100 text-emerald-600 hover:bg-emerald-200 rounded">
                    <Edit2 size={12} />
                  </button>
                  <button onClick={() => handleDeleteClick(item)} className="p-1 bg-rose-100 text-rose-600 hover:bg-rose-200 rounded">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          )}
        />
      </div>

      {/* Add/Edit User Modal */}
      <ModalForm
        isOpen={showAddModal}
        onClose={() => !isSaving && setShowAddModal(false)}
        title={editingUser ? "Edit User" : "Add New User"}
        onSubmit={handleAddUser}
        submitText={isSaving ? 'Saving...' : (editingUser ? 'Update User' : 'Save User')}
        cancelText="Cancel"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
            <input type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" required />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">User ID *</label>
            <input type="text" value={formData.userId} onChange={(e) => setFormData({ ...formData, userId: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" required />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password *</label>
            <input type="text" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" required />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone No</label>
            <input type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Gmail</label>
            <input type="email" value={formData.gmail} onChange={(e) => setFormData({ ...formData, gmail: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Role *</label>
            <select
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 h-[42px]"
            >
              <option value="User">User</option>
              <option value="Admin">Admin</option>
            </select>
          </div>
        </div>
      </ModalForm>
    </div>
  );
}

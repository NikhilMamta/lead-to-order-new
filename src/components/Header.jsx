import React from 'react';
import { Bell, Search, User, Menu, Settings } from 'lucide-react';

const Header = ({ onMenuClick, user }) => {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-emerald-200">
      <div className="flex justify-between items-center h-16 px-4 lg:px-6">
        
        {/* Left Section: Mobile Menu & Search */}
        <div className="flex items-center gap-4 flex-1">
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 text-emerald-600 hover:bg-emerald-100 rounded-lg transition-colors"
          >
            <Menu size={24} />
          </button>
        </div>

        {/* Right Section: Actions & Profile */}
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="h-8 w-px bg-emerald-200 mx-1 hidden sm:block"></div>

          {/* User Profile Summary (Desktop) */}
          <div className="flex items-center gap-3 pl-2 group cursor-pointer">
            <div className="hidden md:block text-right">
              <p className="text-sm font-bold text-emerald-900 group-hover:text-amber-600 transition-colors">
                {user?.name || 'User'}
              </p>
              <p className="text-[10px] font-black text-amber-500">
                ID: {user?.id || '-'}
              </p>
            </div>
            <div className="w-9 h-9 rounded-full bg-emerald-50 flex items-center justify-center group-hover:border-amber-400 transition-all overflow-hidden shadow-sm border border-emerald-200">
              <User size={20} className="text-emerald-700" />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
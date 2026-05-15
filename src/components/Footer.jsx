import React from 'react';

const Footer = () => {
    return (
        <>
            {/* Original Footer */}
      <footer className="fixed bottom-0 left-0 lg:left-56 2xl:left-60 right-0 py-3 border-t border-gray-200 bg-white/80 backdrop-blur-md z-40 transition-all duration-300">
        <div className="max-w-[1800px] mx-auto px-6 flex justify-center items-center">
          <p className="text-[10px] font-bold text-gray-400 tracking-[0.2em] uppercase flex items-center gap-2">
            Powered By 
            <a 
              href="https://www.botivate.in" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-emerald-600 hover:text-emerald-700 font-black tracking-normal flex items-center gap-1 transition-all"
            >
              <span className="w-1 h-1 bg-emerald-600 rounded-full"></span>
              Botivate
            </a>
          </p>
        </div>
      </footer>
        </>
    );
};

export default Footer;

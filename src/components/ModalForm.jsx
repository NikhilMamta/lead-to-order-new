import { X } from 'lucide-react';

const ModalForm = ({ 
  isOpen, 
  onClose, 
  title, 
  children, 
  onSubmit, 
  submitText = 'Submit', 
  cancelText = 'Cancel',
  maxWidth = 'max-w-2xl',
  zIndex = 'z-[999]',
  extraFooterAction = null
}) => {
  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 bg-black/60 backdrop-blur-[1px] flex items-center justify-center ${zIndex} p-3 md:p-4 animate-in fade-in duration-200`}>
      <div 
        className={`bg-white rounded-xl shadow-2xl w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-gray-200`}
      >
        {/* Header - With Close Icon */}
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-white flex-shrink-0 z-20">
          <h2 className="text-sm md:text-base font-bold text-gray-800">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-red-500 transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto bg-white min-h-0 z-10 no-scrollbar">
          <div className="px-3 py-2 md:px-6 md:py-4">
            <form id="modal-form" onSubmit={onSubmit} className="space-y-4">
              {children}
            </form>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-gray-100 bg-gray-50 flex gap-3 items-center flex-shrink-0 z-20">
          <button 
            type="button" 
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-semibold hover:bg-gray-100 transition-all text-xs md:text-sm"
          >
            {cancelText}
          </button>
          {extraFooterAction}
          <button 
            type="submit" 
            form="modal-form"
            className="flex-[1.5] bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-lg transition-all shadow-sm text-xs md:text-sm"
          >
            {submitText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ModalForm;

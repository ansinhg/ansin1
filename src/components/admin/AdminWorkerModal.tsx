import React from 'react';
import { Edit3, Check, X } from 'lucide-react';
import { ResponsiveModal } from '../ui/ResponsiveModal';

interface AdminWorkerModalProps {
  isOpen: boolean;
  isAddingNewWorker: boolean;
  workerNameInput: string;
  setWorkerNameInput: (v: string) => void;
  workerNumberInput: string;
  setWorkerNumberInput: (v: string) => void;
  workerEmailInput: string;
  setWorkerEmailInput: (v: string) => void;
  workerRoleInput: 'worker' | 'admin';
  setWorkerRoleInput: (v: 'worker' | 'admin') => void;
  isSavingWorker: boolean;
  workerSaveSuccess: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const AdminWorkerModal: React.FC<AdminWorkerModalProps> = ({
  isOpen,
  isAddingNewWorker,
  workerNameInput,
  setWorkerNameInput,
  workerNumberInput,
  setWorkerNumberInput,
  workerEmailInput,
  setWorkerEmailInput,
  workerRoleInput,
  setWorkerRoleInput,
  isSavingWorker,
  workerSaveSuccess,
  onClose,
  onSubmit,
}) => {
  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-md"
      zClass="z-60"
      closeOnBackdropClick={true}
    >
      <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 bg-linear-to-r from-slate-50 to-indigo-50/40 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <Edit3 className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {isAddingNewWorker ? '作業員の新規登録' : '作業員情報の変更・登録'}
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">氏名・社員番号・役割の管理</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer shrink-0"
          aria-label="閉じる"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form id="admin-worker-form" onSubmit={onSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 min-h-0">
        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">
            作業員氏名 <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            value={workerNameInput}
            onChange={(e) => setWorkerNameInput(e.target.value)}
            placeholder="例: 佐藤 太郎"
            className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">
            社員番号 / 作業員コード
          </label>
          <input
            type="text"
            value={workerNumberInput}
            onChange={(e) => setWorkerNumberInput(e.target.value)}
            placeholder="例: 00032"
            className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
          <span className="text-[11px] text-slate-400 mt-1 block">
            ※作業員の打刻時や日報出力時に自動紐付けされます
          </span>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">
            Googleアカウント（メールアドレス）
          </label>
          <input
            type="email"
            value={workerEmailInput}
            onChange={(e) => setWorkerEmailInput(e.target.value)}
            placeholder="例: worker@gmail.com (Googleアカウント)"
            className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
          <span className="text-[11px] text-slate-400 mt-1 block">
            ※作業員がGoogleログインした際に、登録された氏名・社員番号が自動で紐付けられ引き継がれます
          </span>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">権限区分</label>
          <div className="flex items-center flex-wrap gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="workerRole"
                checked={workerRoleInput === 'worker'}
                onChange={() => setWorkerRoleInput('worker')}
                className="text-indigo-600 focus:ring-indigo-500"
              />
              <span>作業員（通常打刻）</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="workerRole"
                checked={workerRoleInput === 'admin'}
                onChange={() => setWorkerRoleInput('admin')}
                className="text-indigo-600 focus:ring-indigo-500"
              />
              <span>管理者（ダッシュボード閲覧可）</span>
            </label>
          </div>
        </div>
      </form>

      <div className="px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
        >
          キャンセル
        </button>
        <button
          type="submit"
          form="admin-worker-form"
          disabled={isSavingWorker}
          className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
        >
          {workerSaveSuccess ? (
            <>
              <Check className="w-4 h-4" />
              <span>登録・保存完了！</span>
            </>
          ) : isSavingWorker ? (
            '保存中...'
          ) : (
            '変更を保存'
          )}
        </button>
      </div>
    </ResponsiveModal>
  );
};

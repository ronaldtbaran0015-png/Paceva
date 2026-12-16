import React from 'react';
import {Check, Database, KeyRound, ShieldCheck, X} from 'lucide-react';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const SetupGuideModal: React.FC<SetupGuideModalProps> = ({open, onClose}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Supabase Configuration Guide"
    >
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-zinc-950">
              Connect Supabase Backend
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Configure your environment variables and apply the included PostgreSQL migrations to enable live Auth, Storage, and Realtime.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
            aria-label="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 space-y-5 text-sm text-zinc-700">
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200">
            <div className="flex items-center gap-2 font-semibold text-zinc-950">
              <KeyRound className="w-4 h-4 text-[#FC4C02]" />
              <span>1. Add Frontend Environment Variables</span>
            </div>
            <p className="mt-1.5 text-zinc-600">
              Set these in your deployment Secrets or local <code className="font-mono text-xs bg-zinc-200/70 px-1.5 py-0.5 rounded">.env</code> file (never expose your service role key):
            </p>
            <pre className="mt-3 p-3 rounded-lg bg-zinc-950 text-zinc-100 font-mono text-xs overflow-x-auto">
{`VITE_SUPABASE_URL="https://your-project-id.supabase.co"
VITE_SUPABASE_ANON_KEY="your-supabase-anon-or-publishable-key"`}
            </pre>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200">
            <div className="flex items-center gap-2 font-semibold text-zinc-950">
              <Database className="w-4 h-4 text-[#FC4C02]" />
              <span>2. Run SQL Migrations & Seed</span>
            </div>
            <p className="mt-1.5 text-zinc-600">
              Execute the files in <code className="font-mono text-xs bg-zinc-200/70 px-1.5 py-0.5 rounded">supabase/migrations/</code> in order inside the Supabase SQL Editor:
            </p>
            <ul className="mt-2.5 space-y-1.5 text-xs font-mono text-zinc-700">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>supabase/migrations/001_initial_schema.sql</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>supabase/migrations/002_rls_and_storage.sql</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>supabase/migrations/003_functions_and_triggers.sql</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>supabase/migrations/004_grants_and_permissions.sql</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>supabase/seed.sql</span>
              </li>
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200">
            <div className="flex items-center gap-2 font-semibold text-zinc-950">
              <ShieldCheck className="w-4 h-4 text-[#FC4C02]" />
              <span>3. Included Security & Realtime</span>
            </div>
            <p className="mt-1.5 text-zinc-600 leading-relaxed">
              Row Level Security policies, storage folder restrictions, server-calculated challenge progress triggers, and Realtime channels are all pre-configured in the migrations.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 min-h-[44px] rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

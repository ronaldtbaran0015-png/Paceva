import React from 'react';
import { Check, Database, KeyRound, ShieldCheck, X } from 'lucide-react';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const SetupGuideModal: React.FC<SetupGuideModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Supabase & Maps Configuration Guide"
    >
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
              Backend & Maps Configuration
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              Configure your environment variables and apply all PostgreSQL migrations for Auth, PostGIS route discovery, Storage, and Realtime.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 space-y-5 text-sm text-zinc-700 dark:text-zinc-300">
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700">
            <div className="flex items-center gap-2 font-semibold text-zinc-950 dark:text-white">
              <KeyRound className="w-4 h-4 text-[#FC4C02]" />
              <span>1. Environment Variables</span>
            </div>
            <p className="mt-1.5 text-zinc-600 dark:text-zinc-400">
              Configure these in AI Studio Secrets or your local{' '}
              <code className="font-mono text-xs bg-zinc-200/70 dark:bg-zinc-700 px-1.5 py-0.5 rounded">
                .env
              </code>{' '}
              file:
            </p>
            <pre className="mt-3 p-3 rounded-lg bg-zinc-950 text-zinc-100 font-mono text-xs overflow-x-auto">
{`VITE_SUPABASE_URL="https://your-project-id.supabase.co"
VITE_SUPABASE_ANON_KEY="your-supabase-anon-or-publishable-key"
VITE_GOOGLE_MAPS_API_KEY="your-google-maps-api-key"
SUPABASE_SERVICE_ROLE_KEY="optional-server-only-service-role-key"`}
            </pre>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700">
            <div className="flex items-center gap-2 font-semibold text-zinc-950 dark:text-white">
              <Database className="w-4 h-4 text-[#FC4C02]" />
              <span>2. Run SQL Migrations</span>
            </div>
            <p className="mt-1.5 text-zinc-600 dark:text-zinc-400">
              Execute these SQL files in order inside your Supabase SQL Editor:
            </p>
            <ul className="mt-2.5 space-y-1.5 text-xs font-mono text-zinc-700 dark:text-zinc-300">
              {[
                'supabase/migrations/001_initial_schema.sql',
                'supabase/migrations/002_rls_and_storage.sql',
                'supabase/migrations/003_functions_and_triggers.sql',
                'supabase/migrations/004_grants_and_permissions.sql',
                'supabase/migrations/005_upgrade_locations_routes_privacy.sql',
                'supabase/migrations/006_upgrade_rls_triggers_rpcs.sql',
              ].map((file) => (
                <li key={file} className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{file}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700">
            <div className="flex items-center gap-2 font-semibold text-zinc-950 dark:text-white">
              <ShieldCheck className="w-4 h-4 text-[#FC4C02]" />
              <span>3. Account Deletion & Privacy</span>
            </div>
            <p className="mt-1.5 text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Row Level Security, PostGIS nearby route search, follow-request approvals, user blocking, and notification preferences are enforced in PostgreSQL. Deploy{' '}
              <code className="font-mono text-xs">supabase/functions/delete-account</code> or configure{' '}
              <code className="font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</code> on the server for permanent account deletion.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 min-h-[44px] rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-[#E04402] transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

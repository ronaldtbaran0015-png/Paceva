import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  Heart,
  MessageSquare,
  Trophy,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Avatar } from '../components/Avatar';
import { NotificationWithSender } from '../types/database';
import { formatRelativeDate } from '../utils/format';

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    incomingFollowRequests,
    respondFollowRequestAction,
    markNotificationAsRead,
    markAllNotificationsAsRead,
  } = useApp();

  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);

  const handleRequestAction = async (
    requestId: string,
    action: 'accept' | 'decline'
  ) => {
    setBusyRequestId(requestId);
    try {
      await respondFollowRequestAction(requestId, action);
    } finally {
      setBusyRequestId(null);
    }
  };

  const getIcon = (type: NotificationWithSender['notification_type']) => {
    switch (type) {
      case 'kudo':
        return Heart;
      case 'comment':
        return MessageSquare;
      case 'follow':
      case 'follow_request':
        return UserPlus;
      case 'follow_accepted':
        return UserCheck;
      case 'achievement_earned':
        return Award;
      default:
        return Trophy;
    }
  };

  const getLink = (n: NotificationWithSender): string => {
    if (
      (n.notification_type === 'kudo' || n.notification_type === 'comment') &&
      n.reference_id
    ) {
      return `/activity/${n.reference_id}`;
    }
    if (
      (n.notification_type === 'follow' ||
        n.notification_type === 'follow_request' ||
        n.notification_type === 'follow_accepted') &&
      n.sender_id
    ) {
      return `/athlete/${n.sender_id}`;
    }
    if (
      n.notification_type === 'challenge_joined' ||
      n.notification_type === 'challenge_completed' ||
      n.notification_type === 'achievement_earned'
    ) {
      return '/challenges';
    }
    return '/home';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/home'))}
            aria-label="Go back"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-white leading-none">
              Notifications
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Live updates for follow requests, kudos, comments, challenges, and achievements
            </p>
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsAsRead()}
            className="min-h-[42px] px-4 rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-[#E04402] inline-flex items-center gap-2"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {/* Pending Follow Requests */}
      {incomingFollowRequests.length > 0 && (
        <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
              Follow Requests ({incomingFollowRequests.length})
            </h2>
            <Link
              to="/settings"
              className="text-xs font-semibold text-[#FC4C02] hover:underline"
            >
              Manage Privacy
            </Link>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {incomingFollowRequests.map((req) => {
              const requester = req.requester;
              const name = requester?.full_name || requester?.username || 'Athlete';
              return (
                <div
                  key={req.id}
                  className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3"
                >
                  <Link
                    to={`/athlete/${req.requester_id}`}
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    <Avatar src={requester?.avatar_url} name={name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-950 dark:text-white truncate group-hover:text-[#FC4C02]">
                        {name}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        @{requester?.username || 'athlete'} ·{' '}
                        {formatRelativeDate(req.created_at)}
                      </p>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyRequestId === req.id}
                      onClick={() => void handleRequestAction(req.id, 'accept')}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyRequestId === req.id}
                      onClick={() => void handleRequestAction(req.id, 'decline')}
                      className="min-h-[38px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {notifications.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-10 text-center">
          <Bell className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-zinc-900 dark:text-white">All caught up</p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            New kudos, comments, followers, and earned badges will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {notifications.map((n) => {
            const Icon = getIcon(n.notification_type);
            const senderName = n.sender?.full_name || n.sender?.username;
            return (
              <Link
                key={n.id}
                to={getLink(n)}
                onClick={() => {
                  if (!n.is_read) void markNotificationAsRead(n.id);
                }}
                className={`p-4 sm:p-5 flex items-start justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors ${
                  !n.is_read ? 'bg-orange-50/40 dark:bg-orange-950/20' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  {n.sender ? (
                    <Avatar src={n.sender.avatar_url} name={senderName || 'A'} size="sm" />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[#FC4C02]/10 text-[#FC4C02] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-snug">
                      {senderName && n.sender_id !== n.recipient_id && (
                        <span className="font-semibold text-zinc-950 dark:text-white mr-1">
                          {senderName}
                        </span>
                      )}
                      <span>{n.message || 'Activity update'}</span>
                    </p>
                    <p className="text-xs text-zinc-400 mt-1">
                      {formatRelativeDate(n.created_at)}
                    </p>
                  </div>
                </div>

                {!n.is_read && (
                  <span className="text-[11px] font-semibold text-[#FC4C02] shrink-0">
                    Unread
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

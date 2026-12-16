import React from 'react';
import {Link} from 'react-router-dom';
import {Award, Bell, CheckCheck, Heart, MessageSquare, Trophy, UserPlus} from 'lucide-react';
import {useApp} from '../contexts/AppContext';
import {Avatar} from '../components/Avatar';
import {NotificationWithSender} from '../types/database';
import {formatRelativeDate} from '../utils/format';

export const NotificationsPage: React.FC = () => {
  const {
    notifications,
    unreadCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
  } = useApp();

  const getIcon = (type: NotificationWithSender['notification_type']) => {
    switch (type) {
      case 'kudo':
        return Heart;
      case 'comment':
        return MessageSquare;
      case 'follow':
        return UserPlus;
      case 'achievement_earned':
        return Award;
      default:
        return Trophy;
    }
  };

  const getLink = (n: NotificationWithSender): string => {
    if ((n.notification_type === 'kudo' || n.notification_type === 'comment') && n.reference_id) {
      return `/activity/${n.reference_id}`;
    }
    if (n.notification_type === 'follow' && n.sender_id) {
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
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950">
            Notifications
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Live updates for kudos, comments, followers, challenges, and achievements
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsAsRead()}
            className="min-h-[42px] px-4 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 inline-flex items-center gap-2"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-10 text-center">
          <Bell className="w-8 h-8 text-zinc-300 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-zinc-900">All caught up</p>
          <p className="mt-1 text-xs text-zinc-500">
            New kudos, comments, followers, and earned badges will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-zinc-200 divide-y divide-zinc-100 overflow-hidden">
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
                className={`p-4 sm:p-5 flex items-start justify-between gap-4 hover:bg-zinc-50 transition-colors ${
                  !n.is_read ? 'bg-orange-50/40' : ''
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
                    <p className="text-sm text-zinc-800 leading-snug">
                      {senderName && n.sender_id !== n.recipient_id && (
                        <span className="font-semibold text-zinc-950 mr-1">{senderName}</span>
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

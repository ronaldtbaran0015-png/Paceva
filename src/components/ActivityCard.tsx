import React, {useState} from 'react';
import {Link} from 'react-router-dom';
import {Heart, MessageSquare, Share2, ChevronRight} from 'lucide-react';
import {ActivityWithDetails} from '../types/database';
import {Avatar} from './Avatar';
import {RouteMap} from './RouteMap';
import {
  activityTypeLabel,
  extractErrorMessage,
  formatDistanceKm,
  formatDuration,
  formatElevation,
  formatPrimaryMetric,
  formatRelativeDate,
  sanitizeImageUrl,
} from '../utils/format';
import {useApp} from '../contexts/AppContext';

interface ActivityCardProps {
  activity: ActivityWithDetails;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({activity}) => {
  const {toggleKudo, postComment, showToast} = useApp();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [photoError, setPhotoError] = useState(false);

  const safePhoto = sanitizeImageUrl(activity.photo_url);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/activity/${activity.id}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('success', 'Activity link copied to clipboard.');
      }
    } catch {
      showToast('info', 'Copy link from your browser address bar on the detail page.');
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || submittingComment) return;
    setSubmittingComment(true);
    try {
      await postComment(activity.id, commentText);
      setCommentText('');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to post comment.'));
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <article className="bg-white rounded-2xl border border-zinc-200 overflow-hidden transition-colors">
      {/* Header */}
      <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
        <Link
          to={`/athlete/${activity.athlete.id}`}
          className="flex items-center gap-3 min-w-0 group"
        >
          <Avatar
            src={activity.athlete.avatar_url}
            name={activity.athlete.full_name || activity.athlete.username}
            size="md"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-950 truncate group-hover:text-[#FC4C02] transition-colors">
              {activity.athlete.full_name || activity.athlete.username}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-zinc-500 truncate">
              <span>{activityTypeLabel(activity.activity_type)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeDate(activity.start_time)}</span>
              {activity.athlete.location && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{activity.athlete.location}</span>
                </>
              )}
            </div>
          </div>
        </Link>

        <Link
          to={`/activity/${activity.id}`}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors shrink-0"
          aria-label={`View ${activity.title}`}
        >
          <ChevronRight className="w-5 h-5" />
        </Link>
      </div>

      {/* Title */}
      <div className="px-4 sm:px-5 pb-3">
        <Link
          to={`/activity/${activity.id}`}
          className="block font-display text-xl sm:text-2xl font-bold text-zinc-950 hover:text-[#FC4C02] transition-colors leading-tight"
        >
          {activity.title}
        </Link>
      </div>

      {/* Key Metrics */}
      <div className="px-4 sm:px-5 pb-4 grid grid-cols-4 gap-3">
        <div>
          <p className="text-[11px] font-medium text-zinc-500">Distance</p>
          <p className="font-mono-num text-sm sm:text-base font-semibold text-zinc-950 mt-0.5">
            {formatDistanceKm(activity.distance_meters)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-zinc-500">Duration</p>
          <p className="font-mono-num text-sm sm:text-base font-semibold text-zinc-950 mt-0.5">
            {formatDuration(activity.moving_time_seconds)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-zinc-500">
            {activity.activity_type === 'cycling' ? 'Avg Speed' : 'Avg Pace'}
          </p>
          <p className="font-mono-num text-sm sm:text-base font-semibold text-zinc-950 mt-0.5">
            {formatPrimaryMetric(
              activity.activity_type,
              activity.average_pace,
              activity.average_speed
            )}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-zinc-500">Elevation</p>
          <p className="font-mono-num text-sm sm:text-base font-semibold text-zinc-950 mt-0.5">
            {formatElevation(activity.elevation_gain)}
          </p>
        </div>
      </div>

      {/* Route Map / Photo Media */}
      <Link to={`/activity/${activity.id}`} className="block border-y border-zinc-100">
        {activity.route_geometry.length >= 2 ? (
          <div className="grid grid-cols-1 sm:grid-cols-12">
            <div className={safePhoto && !photoError ? 'sm:col-span-7' : 'sm:col-span-12'}>
              <RouteMap
                points={activity.route_geometry}
                mode="thumbnail"
                className="h-44 sm:h-48 w-full"
              />
            </div>
            {safePhoto && !photoError && (
              <div className="hidden sm:block sm:col-span-5 h-48 bg-zinc-100 border-l border-zinc-100">
                <img
                  src={safePhoto}
                  alt={activity.title}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoError(true)}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>
        ) : safePhoto && !photoError ? (
          <img
            src={safePhoto}
            alt={activity.title}
            referrerPolicy="no-referrer"
            onError={() => setPhotoError(true)}
            className="w-full h-48 object-cover bg-zinc-100"
          />
        ) : (
          <div className="h-28 bg-zinc-50 flex items-center justify-center text-xs text-zinc-400">
            Indoor / Manual Activity Session
          </div>
        )}
      </Link>

      {/* Social Action Bar */}
      <div className="px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void toggleKudo(activity.id)}
            className={`min-h-[44px] px-3 rounded-xl inline-flex items-center gap-2 text-xs font-semibold transition-colors ${
              activity.has_kudoed
                ? 'text-[#FC4C02] bg-orange-50'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950'
            }`}
            aria-pressed={activity.has_kudoed}
          >
            <Heart
              className={`w-4 h-4 ${activity.has_kudoed ? 'fill-[#FC4C02] text-[#FC4C02]' : ''}`}
            />
            <span className="font-mono-num">{activity.kudos_count}</span>
            <span>Kudos</span>
          </button>

          <button
            type="button"
            onClick={() => setCommentsOpen((prev) => !prev)}
            className="min-h-[44px] px-3 rounded-xl inline-flex items-center gap-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 transition-colors"
            aria-expanded={commentsOpen}
          >
            <MessageSquare className="w-4 h-4" />
            <span className="font-mono-num">{activity.comments_count}</span>
            <span>Comment</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleShare()}
          className="min-h-[44px] min-w-[44px] px-3 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 transition-colors"
          aria-label="Share activity"
        >
          <Share2 className="w-4 h-4" />
          <span className="hidden sm:inline">Share</span>
        </button>
      </div>

      {/* Expandable Inline Comments */}
      {commentsOpen && (
        <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-zinc-100 bg-zinc-50/70 space-y-3">
          {(activity.comments ?? []).length > 0 ? (
            <div className="space-y-2.5 max-h-48 overflow-y-auto">
              {(activity.comments ?? []).map((comment) => (
                <div key={comment.id} className="flex items-start gap-2.5">
                  <Avatar
                    src={comment.author.avatar_url}
                    name={comment.author.full_name || comment.author.username}
                    size="xs"
                  />
                  <div className="flex-1 min-w-0 text-xs">
                    <span className="font-semibold text-zinc-950 mr-1.5">
                      {comment.author.full_name || comment.author.username}
                    </span>
                    <span className="text-zinc-700 break-words">{comment.content}</span>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {formatRelativeDate(comment.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">No comments yet. Leave the first note.</p>
          )}

          <form onSubmit={handleCommentSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add a comment..."
              maxLength={500}
              className="flex-1 min-h-[40px] px-3 py-2 text-xs rounded-xl bg-white border border-zinc-200 focus:outline-none focus:border-[#FC4C02]"
            />
            <button
              type="submit"
              disabled={!commentText.trim() || submittingComment}
              className="min-h-[40px] px-3.5 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              Post
            </button>
          </form>
        </div>
      )}
    </article>
  );
};

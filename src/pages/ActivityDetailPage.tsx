import React, {useEffect, useMemo, useState} from 'react';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {
  ArrowLeft,
  Edit3,
  Flame,
  Heart,
  MessageSquare,
  Share2,
  Trash2,
} from 'lucide-react';
import {useApp} from '../contexts/AppContext';
import {ActivityVisibility, ActivityWithDetails, CommentWithAuthor, RoutePoint} from '../types/database';
import {RouteMap} from '../components/RouteMap';
import {ElevationProfileChart} from '../components/WeeklyVolumeChart';
import {Avatar} from '../components/Avatar';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {computeKilometerSplits} from '../utils/geo';
import {
  activityTypeLabel,
  formatDistanceKm,
  formatDuration,
  formatElevation,
  formatFullDateTime,
  formatPace,
  formatPrimaryMetric,
  formatRelativeDate,
  sanitizeImageUrl,
} from '../utils/format';
import * as activityService from '../services/supabase/activities';
import * as commentService from '../services/supabase/comments';

export const ActivityDetailPage: React.FC = () => {
  const {id} = useParams<{id: string}>();
  const navigate = useNavigate();
  const {
    profile,
    activities,
    isDemoMode,
    isSupabaseConfigured,
    toggleKudo,
    postComment,
    removeComment,
    editActivity,
    removeActivity,
    showToast,
  } = useApp();

  const [activity, setActivity] = useState<ActivityWithDetails | null>(null);
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([]);
  const [comments, setComments] = useState<CommentWithAuthor[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editVisibility, setEditVisibility] = useState<ActivityVisibility>('public');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;

    const fromCache = activities.find((a) => a.id === id) ?? null;

    if (isDemoMode || !isSupabaseConfigured) {
      setActivity(fromCache);
      setRoutePoints(fromCache?.route_geometry ?? []);
      setComments(fromCache?.comments ?? []);
      setEditTitle(fromCache?.title ?? '');
      setEditVisibility(fromCache?.visibility ?? 'public');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([
      activityService.fetchActivityById(id, profile?.id),
      commentService.fetchCommentsForActivity(id),
    ])
      .then(([res, commentRows]) => {
        if (cancelled) return;
        const resolved = res.activity ?? fromCache;
        setActivity(resolved);
        const pts: RoutePoint[] =
          res.points.length > 0
            ? res.points.map((p) => ({
                lat: p.latitude,
                lng: p.longitude,
                alt: p.altitude,
                accuracy: p.accuracy,
                timestamp: p.recorded_at,
              }))
            : resolved?.route_geometry ?? [];
        setRoutePoints(pts);
        setComments(commentRows);
        if (resolved) {
          setEditTitle(resolved.title);
          setEditVisibility(resolved.visibility);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          showToast('error', err instanceof Error ? err.message : 'Unable to load activity.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activities, id, isDemoMode, isSupabaseConfigured, profile?.id, showToast]);

  const splits = useMemo(() => computeKilometerSplits(routePoints), [routePoints]);
  const isOwner = Boolean(profile && activity && profile.id === activity.user_id);

  const handleToggleKudo = async () => {
    if (!activity) return;
    await toggleKudo(activity.id);
    setActivity((prev) =>
      prev
        ? {
            ...prev,
            has_kudoed: !prev.has_kudoed,
            kudos_count: Math.max(0, prev.kudos_count + (prev.has_kudoed ? -1 : 1)),
          }
        : null
    );
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activity || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const created = await postComment(activity.id, commentText);
      setComments((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [...prev, created]
      );
      setCommentText('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to add comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activity || !editTitle.trim()) return;
    setSavingEdit(true);
    try {
      await editActivity(activity.id, {
        title: editTitle.trim(),
        visibility: editVisibility,
      });
      setActivity((prev) =>
        prev ? {...prev, title: editTitle.trim(), visibility: editVisibility} : null
      );
      setEditing(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!activity) return;
    setDeleting(true);
    try {
      await removeActivity(activity.id);
      navigate('/home');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to delete activity.');
      setDeleting(false);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('success', 'Activity URL copied.');
    } catch {
      showToast('info', 'Copy the page URL from your browser address bar.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-40 bg-zinc-200 rounded-lg" />
        <div className="h-72 bg-zinc-200 rounded-2xl" />
        <div className="h-44 bg-zinc-100 rounded-2xl" />
      </div>
    );
  }

  if (!activity) {
    return (
      <div className="bg-white rounded-2xl border border-zinc-200 p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-950">Activity not found</h1>
        <p className="mt-2 text-sm text-zinc-600">
          This workout may have been removed or set to private.
        </p>
        <Link
          to="/home"
          className="mt-5 min-h-[44px] px-5 rounded-xl bg-zinc-950 text-white text-sm font-semibold inline-flex items-center"
        >
          Back to Home Feed
        </Link>
      </div>
    );
  }

  const safePhoto = sanitizeImageUrl(activity.photo_url);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/home"
          className="min-h-[40px] inline-flex items-center gap-2 text-sm font-semibold text-zinc-600 hover:text-zinc-950"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Feed</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="min-h-[40px] px-3.5 rounded-xl bg-white border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1.5"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>

          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => setEditing((prev) => !prev)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
        {/* Athlete & Title */}
        <div className="p-5 sm:p-6 border-b border-zinc-100">
          <Link to={`/athlete/${activity.athlete.id}`} className="inline-flex items-center gap-3 group">
            <Avatar
              src={activity.athlete.avatar_url}
              name={activity.athlete.full_name || activity.athlete.username}
              size="md"
            />
            <div>
              <p className="text-sm font-semibold text-zinc-950 group-hover:text-[#FC4C02]">
                {activity.athlete.full_name || activity.athlete.username}
              </p>
              <p className="text-xs text-zinc-500">
                {activityTypeLabel(activity.activity_type)} · {formatFullDateTime(activity.start_time)} ·{' '}
                <span className="capitalize">{activity.visibility}</span>
              </p>
            </div>
          </Link>

          {editing ? (
            <form onSubmit={handleSaveEdit} className="mt-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-white border border-zinc-300 text-sm"
                  required
                />
                <select
                  value={editVisibility}
                  onChange={(e) => setEditVisibility(e.target.value as ActivityVisibility)}
                  className="min-h-[42px] px-3 rounded-xl bg-white border border-zinc-300 text-sm"
                >
                  <option value="public">Public</option>
                  <option value="followers">Followers</option>
                  <option value="private">Private</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="min-h-[38px] px-4 rounded-xl text-xs font-semibold text-zinc-700 bg-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[38px] px-4 rounded-xl text-xs font-semibold text-white bg-[#FC4C02]"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          ) : (
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950 mt-4">
              {activity.title}
            </h1>
          )}

          {/* Metrics Grid */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-6 gap-4">
            <div>
              <p className="text-xs text-zinc-500">Distance</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {formatDistanceKm(activity.distance_meters)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Moving Time</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {formatDuration(activity.moving_time_seconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Elapsed Time</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {formatDuration(activity.duration_seconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">
                {activity.activity_type === 'cycling' ? 'Avg Speed' : 'Avg Pace'}
              </p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {formatPrimaryMetric(
                  activity.activity_type,
                  activity.average_pace,
                  activity.average_speed
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Elevation</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5">
                {formatElevation(activity.elevation_gain)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Calories</p>
              <p className="font-mono-num text-xl font-bold text-zinc-950 mt-0.5 inline-flex items-center gap-1">
                <Flame className="w-4 h-4 text-[#FC4C02]" />
                <span>{activity.calories}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Large Route Map */}
        {routePoints.length >= 2 && (
          <RouteMap points={routePoints} mode="detail" className="h-80 sm:h-96 w-full" />
        )}

        {safePhoto && (
          <div className="border-t border-zinc-100">
            <img
              src={safePhoto}
              alt={activity.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-96 object-cover"
            />
          </div>
        )}

        {/* Social Bar */}
        <div className="px-5 py-3 border-t border-zinc-100 flex items-center gap-4">
          <button
            type="button"
            onClick={() => void handleToggleKudo()}
            className={`min-h-[44px] px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold transition-colors ${
              activity.has_kudoed
                ? 'bg-orange-50 text-[#FC4C02]'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <Heart
              className={`w-4 h-4 ${activity.has_kudoed ? 'fill-[#FC4C02] text-[#FC4C02]' : ''}`}
            />
            <span className="font-mono-num">{activity.kudos_count}</span>
            <span>Kudos</span>
          </button>

          <div className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-600">
            <MessageSquare className="w-4 h-4" />
            <span className="font-mono-num">{comments.length}</span>
            <span>Comments</span>
          </div>
        </div>
      </div>

      {/* Elevation & Splits Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-zinc-200 p-5">
          <h2 className="text-sm font-bold text-zinc-950 mb-3">Elevation Profile</h2>
          <ElevationProfileChart points={routePoints} />
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-zinc-200 p-5">
          <h2 className="text-sm font-bold text-zinc-950 mb-3">Kilometer Splits</h2>
          {splits.length === 0 ? (
            <div className="h-32 flex items-center justify-center rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-500">
              Complete at least 1.0 km with GPS points to view kilometer splits.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500">
                    <th className="py-2 text-left font-medium">KM</th>
                    <th className="py-2 text-right font-medium">Split Time</th>
                    <th className="py-2 text-right font-medium">Pace</th>
                    <th className="py-2 text-right font-medium">Elev Δ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 font-mono-num">
                  {splits.map((s) => (
                    <tr key={s.kilometer}>
                      <td className="py-2 font-semibold text-zinc-950">{s.kilometer}</td>
                      <td className="py-2 text-right text-zinc-700">
                        {formatDuration(s.splitTimeSeconds)}
                      </td>
                      <td className="py-2 text-right text-zinc-950 font-semibold">
                        {formatPace(s.paceMinPerKm)}
                      </td>
                      <td className="py-2 text-right text-zinc-600">
                        {s.elevationDelta >= 0 ? `+${s.elevationDelta} m` : `${s.elevationDelta} m`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Comments Section */}
      <section className="bg-white rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-4">
        <h2 className="text-sm font-bold text-zinc-950">Comments</h2>

        {comments.length === 0 ? (
          <p className="text-xs text-zinc-500">No comments yet. Share encouragement or route notes.</p>
        ) : (
          <div className="space-y-3">
            {comments.map((c) => (
              <div key={c.id} className="flex items-start justify-between gap-3 py-2 border-b border-zinc-100 last:border-0">
                <div className="flex items-start gap-3">
                  <Avatar
                    src={c.author.avatar_url}
                    name={c.author.full_name || c.author.username}
                    size="sm"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/athlete/${c.author.id}`}
                        className="text-xs font-semibold text-zinc-950 hover:text-[#FC4C02]"
                      >
                        {c.author.full_name || c.author.username}
                      </Link>
                      <span className="text-[11px] text-zinc-400">
                        {formatRelativeDate(c.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-700 mt-0.5 break-words">{c.content}</p>
                  </div>
                </div>

                {(profile?.id === c.user_id || isOwner) && (
                  <button
                    type="button"
                    onClick={() => {
                      void removeComment(activity.id, c.id).then(() => {
                        setComments((prev) => prev.filter((item) => item.id !== c.id));
                      });
                    }}
                    className="text-xs text-zinc-400 hover:text-red-600 px-2 py-1"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleCommentSubmit} className="flex items-center gap-2 pt-2">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Write a comment..."
            maxLength={500}
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
          />
          <button
            type="submit"
            disabled={!commentText.trim() || postingComment}
            className="min-h-[44px] px-5 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-zinc-800 disabled:opacity-40"
          >
            {postingComment ? 'Posting...' : 'Post'}
          </button>
        </form>
      </section>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete this activity?"
        description="This action permanently deletes the workout, GPS points, kudos, and comments."
        confirmLabel="Delete Activity"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
};

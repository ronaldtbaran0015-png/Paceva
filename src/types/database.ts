export type ActivityType = 'running' | 'walking' | 'cycling' | 'hiking';
export type ActivityVisibility = 'public' | 'followers' | 'private';
export type ChallengeType = 'distance' | 'duration' | 'activities';
export type ChallengeActivityFilter = ActivityType | 'all';
export type ChallengeCadence = 'daily' | 'weekly' | 'monthly' | 'custom';
export type UnitSystem = 'km' | 'mi';
export type PaceUnit = 'per_km' | 'per_mi';
export type MapTypePreference = 'roadmap' | 'terrain' | 'satellite' | 'hybrid';
export type ThemePreference = 'light' | 'dark';
export type RouteDifficulty = 'easy' | 'moderate' | 'hard';
export type RouteReportReason =
  | 'unsafe'
  | 'inaccurate_distance'
  | 'closed_trail'
  | 'private_property'
  | 'other';
export type UserReportReason =
  | 'harassment'
  | 'spam'
  | 'fake_activities'
  | 'impersonation'
  | 'other';

export type NotificationType =
  | 'follow'
  | 'follow_request'
  | 'follow_accepted'
  | 'kudo'
  | 'comment'
  | 'challenge_joined'
  | 'challenge_completed'
  | 'achievement_earned';

export interface RoutePoint {
  lat: number;
  lng: number;
  alt?: number | null;
  accuracy?: number | null;
  timestamp: string;
}

export interface ProfileVisibilityDetails {
  show_location: boolean;
  show_bio: boolean;
  show_stats: boolean;
}

export interface Profile {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string;
  location: string;
  date_of_birth: string | null;
  preferred_activities: ActivityType[];
  is_private: boolean;
  phone?: string | null;
  is_deactivated?: boolean;
  deactivated_at?: string | null;
  preferred_latitude?: number | null;
  preferred_longitude?: number | null;
  preferred_location_label?: string | null;
  profile_visibility_details?: ProfileVisibilityDetails | null;
  home_privacy_radius_meters?: 0 | 200 | 500 | 1000;
  last_active_at?: string;
  created_at: string;
  updated_at: string;
}

export interface ProfilePreview {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  is_private: boolean;
  is_deactivated: boolean;
}

export interface Activity {
  id: string;
  user_id: string;
  title: string;
  description?: string;
  activity_type: ActivityType;
  distance_meters: number;
  duration_seconds: number;
  moving_time_seconds: number;
  average_pace: number; // min per km
  average_speed: number; // km per hour
  elevation_gain: number; // meters
  calories: number;
  photo_url?: string | null;
  start_time: string;
  end_time: string;
  route_geometry: RoutePoint[];
  visibility: ActivityVisibility;
  is_hidden?: boolean;
  route_id?: string | null;
  start_latitude?: number | null;
  start_longitude?: number | null;
  location_name?: string | null;
  created_at: string;
}

export interface ActivityPoint {
  id: string;
  activity_id: string;
  latitude: number;
  longitude: number;
  altitude: number | null;
  accuracy: number | null;
  recorded_at: string;
  sequence_number: number;
}

export interface Follow {
  id: string;
  follower_id: string;
  following_id: string;
  created_at: string;
}

export interface FollowRequest {
  id: string;
  requester_id: string;
  target_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  updated_at: string;
  requester?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'location'>;
}

export interface BlockedUser {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
  blocked_profile?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
}

export interface Kudo {
  id: string;
  activity_id: string;
  user_id: string;
  created_at: string;
}

export interface Comment {
  id: string;
  activity_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CommentWithAuthor extends Comment {
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
}

export interface ActivityWithDetails extends Activity {
  athlete: Pick<
    Profile,
    'id' | 'username' | 'full_name' | 'avatar_url' | 'location' | 'home_privacy_radius_meters'
  >;
  kudos_count: number;
  comments_count: number;
  has_kudoed: boolean;
  comments?: CommentWithAuthor[];
}

export interface Challenge {
  id: string;
  creator_id?: string | null;
  title: string;
  description: string;
  challenge_type: ChallengeType;
  cadence?: ChallengeCadence;
  target_value: number;
  activity_type: ChallengeActivityFilter;
  start_date: string;
  end_date: string;
  badge_image: string | null;
  created_at: string;
}

export interface ChallengeParticipant {
  id: string;
  challenge_id: string;
  user_id: string;
  progress: number;
  joined_at: string;
  completed_at: string | null;
  athlete?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'location'>;
}

export interface ChallengeWithDetails extends Challenge {
  participant_count: number;
  my_participation: ChallengeParticipant | null;
  leaderboard: ChallengeParticipant[];
}

export interface Notification {
  id: string;
  recipient_id: string;
  sender_id: string | null;
  notification_type: NotificationType;
  reference_id: string | null;
  message: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationWithSender extends Notification {
  sender?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  requirement_type:
    | 'total_distance_meters'
    | 'single_activity_meters'
    | 'total_activities'
    | 'total_elevation_meters'
    | 'challenges_completed';
  requirement_value: number;
}

export interface UserAchievement {
  id: string;
  user_id: string;
  achievement_id: string;
  earned_at: string;
  achievement?: Achievement;
}

export interface RouteRecord {
  id: string;
  creator_id: string | null;
  activity_id: string | null;
  title: string;
  description: string;
  activity_type: ActivityType;
  distance_meters: number;
  estimated_duration_seconds: number;
  elevation_gain: number;
  difficulty: RouteDifficulty;
  start_latitude: number;
  start_longitude: number;
  location_label: string;
  route_geometry: RoutePoint[];
  encoded_polyline?: string | null;
  is_public: boolean;
  popularity_score: number;
  created_at: string;
  updated_at?: string;
  distance_from_user_meters?: number;
  is_saved?: boolean;
  creator?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null;
  source?: 'pulsera' | 'community' | 'google_maps';
}

export interface UserSettings {
  user_id: string;
  distance_unit: UnitSystem;
  pace_unit: PaceUnit;
  preferred_activity: ActivityType;
  map_type: MapTypePreference;
  theme: ThemePreference;
  language: string;
  default_activity_visibility: ActivityVisibility;
  weekly_distance_goal_meters: number;
  weekly_duration_goal_seconds: number;
  notify_new_followers: boolean;
  notify_follow_requests: boolean;
  notify_kudos: boolean;
  notify_comments: boolean;
  notify_challenges: boolean;
  notify_achievements: boolean;
  notify_announcements: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface LocationMetadata {
  formattedAddress: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  locality: string;
  displayLabel: string;
}

export type LocationPermissionStatus =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'unavailable';

export interface GlobalSearchResults {
  athletes: Profile[];
  activities: ActivityWithDetails[];
  routes: RouteRecord[];
  challenges: Challenge[];
}

export type RecordingStatus =
  | 'idle'
  | 'requesting_permission'
  | 'recording'
  | 'paused'
  | 'completed'
  | 'error';

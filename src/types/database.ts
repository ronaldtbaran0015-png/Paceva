export type ActivityType = 'running' | 'walking' | 'cycling' | 'hiking';
export type ActivityVisibility = 'public' | 'followers' | 'private';
export type ChallengeType = 'distance' | 'duration' | 'activities';
export type ChallengeActivityFilter = ActivityType | 'all';

export type NotificationType =
  | 'follow'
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
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  user_id: string;
  title: string;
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
  athlete: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'location'>;
  kudos_count: number;
  comments_count: number;
  has_kudoed: boolean;
  comments?: CommentWithAuthor[];
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  challenge_type: ChallengeType;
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

export interface PopularRoute {
  id: string;
  title: string;
  location: string;
  activity_type: ActivityType;
  distance_meters: number;
  elevation_gain: number;
  estimated_minutes: number;
  popularity_count: number;
  segment_name: string;
  route_geometry: RoutePoint[];
}

export type RecordingStatus =
  | 'idle'
  | 'requesting_permission'
  | 'recording'
  | 'paused'
  | 'completed'
  | 'error';

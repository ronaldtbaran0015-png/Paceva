-- =============================================================================
-- PULSERA Seed Data: Challenges and Achievements
-- =============================================================================

insert into public.challenges (id, title, description, challenge_type, target_value, activity_type, start_date, end_date, badge_image)
values
  (
    '11111111-1111-4111-8111-111111111101',
    'Monthly 100K Running Club',
    'Log 100 kilometers of running across the month to earn the Apex Endurance crest.',
    'distance',
    100000,
    'running',
    date_trunc('month', now()),
    date_trunc('month', now()) + interval '1 month' - interval '1 second',
    '/src/assets/images/challenge_badge_summit_1797387480937.jpg'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Gran Fondo 250K Cycling',
    'Accumulate 250 km in the saddle this month across road, gravel, or climb sessions.',
    'distance',
    250000,
    'cycling',
    date_trunc('month', now()),
    date_trunc('month', now()) + interval '1 month' - interval '1 second',
    '/src/assets/images/challenge_badge_summit_1797387480937.jpg'
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'Weekly 30K Stride Streak',
    'Hit 30 kilometers on foot this week across runs, walks, or trail hikes.',
    'distance',
    30000,
    'all',
    date_trunc('week', now()),
    date_trunc('week', now()) + interval '7 days' - interval '1 second',
    '/src/assets/images/challenge_badge_summit_1797387480937.jpg'
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'Daily Step & Walk Consistency',
    'Complete 40 kilometers of dedicated walking sessions this month.',
    'distance',
    40000,
    'walking',
    date_trunc('month', now()),
    date_trunc('month', now()) + interval '1 month' - interval '1 second',
    '/src/assets/images/challenge_badge_summit_1797387480937.jpg'
  ),
  (
    '11111111-1111-4111-8111-111111111105',
    'Alpine Ridge 5-Hour Endurance',
    'Accumulate 5 hours of moving time across any sport this week.',
    'duration',
    18000,
    'all',
    date_trunc('week', now()),
    date_trunc('week', now()) + interval '7 days' - interval '1 second',
    '/src/assets/images/challenge_badge_summit_1797387480937.jpg'
  )
on conflict (id) do nothing;

insert into public.achievements (id, title, description, icon, requirement_type, requirement_value)
values
  ('22222222-2222-4222-8222-222222222201', 'First Pulse', 'Record and save your first GPS-tracked workout on PULSERA.', 'zap', 'total_activities', 1),
  ('22222222-2222-4222-8222-222222222202', '10K Finisher', 'Complete a single activity covering at least 10 kilometers.', 'award', 'single_activity_meters', 10000),
  ('22222222-2222-4222-8222-222222222203', 'Half Marathon Mark', 'Cover 21.1 km in a single endurance effort.', 'flame', 'single_activity_meters', 21100),
  ('22222222-2222-4222-8222-222222222204', 'Century Distance', 'Log 100 km of cumulative tracked distance.', 'compass', 'total_distance_meters', 100000),
  ('22222222-2222-4222-8222-222222222205', 'Vertical Climber', 'Climb 1,500 meters of cumulative elevation gain.', 'mountain', 'total_elevation_meters', 1500),
  ('22222222-2222-4222-8222-222222222206', 'Consistency Five', 'Complete 5 tracked activities.', 'trophy', 'total_activities', 5)
on conflict (title) do nothing;

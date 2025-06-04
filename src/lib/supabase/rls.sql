-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view their own profile"
    ON profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
    ON profiles FOR UPDATE
    USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile"
    ON profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

-- Workers can view all profiles (for search)
CREATE POLICY "Workers can view all profiles"
    ON profiles FOR SELECT
    USING (true);

-- Workers_details policies
CREATE POLICY "Workers can view their own details"
    ON workers_details FOR SELECT
    USING (profile_id = auth.uid());

CREATE POLICY "Workers can update their own details"
    ON workers_details FOR UPDATE
    USING (profile_id = auth.uid());

-- Taskers can view all worker details
CREATE POLICY "Taskers can view all worker details"
    ON workers_details FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND user_type = 'TASKER'
        )
    );

-- Categories and skills policies (public read)
CREATE POLICY "Anyone can view categories"
    ON categories FOR SELECT
    USING (true);

CREATE POLICY "Anyone can view skills"
    ON skills FOR SELECT
    USING (true);

-- Worker_skills policies
CREATE POLICY "Workers can manage their own skills"
    ON worker_skills FOR ALL
    USING (worker_profile_id = auth.uid());

CREATE POLICY "Taskers can view worker skills"
    ON worker_skills FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND user_type = 'TASKER'
        )
    );

-- Availability policies
CREATE POLICY "Workers can manage their own availability"
    ON availability FOR ALL
    USING (worker_profile_id = auth.uid());

CREATE POLICY "Taskers can view worker availability"
    ON availability FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND user_type = 'TASKER'
        )
    );

-- Bookings policies
CREATE POLICY "Taskers can view their own bookings"
    ON bookings FOR SELECT
    USING (tasker_id = auth.uid());

CREATE POLICY "Workers can view their own bookings"
    ON bookings FOR SELECT
    USING (
        worker_id IN (
            SELECT profile_id FROM workers_details
            WHERE profile_id = auth.uid()
        )
    );

CREATE POLICY "Taskers can create bookings"
    ON bookings FOR INSERT
    WITH CHECK (
        tasker_id = auth.uid()
        AND EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND user_type = 'TASKER'
        )
    );

CREATE POLICY "Workers can update their bookings"
    ON bookings FOR UPDATE
    USING (
        worker_id IN (
            SELECT profile_id FROM workers_details
            WHERE profile_id = auth.uid()
        )
    );

-- Payments policies
CREATE POLICY "Users can view their own payments"
    ON payments FOR SELECT
    USING (
        booking_id IN (
            SELECT id FROM bookings
            WHERE tasker_id = auth.uid()
            OR worker_id IN (
                SELECT profile_id FROM workers_details
                WHERE profile_id = auth.uid()
            )
        )
    );

-- Reviews policies
CREATE POLICY "Users can view reviews"
    ON reviews FOR SELECT
    USING (true);

CREATE POLICY "Users can create reviews for their bookings"
    ON reviews FOR INSERT
    WITH CHECK (
        reviewer_id = auth.uid()
        AND booking_id IN (
            SELECT id FROM bookings
            WHERE tasker_id = auth.uid()
            OR worker_id IN (
                SELECT profile_id FROM workers_details
                WHERE profile_id = auth.uid()
            )
        )
    ); 
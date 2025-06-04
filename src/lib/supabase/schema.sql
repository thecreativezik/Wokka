-- Create profiles table
CREATE TABLE profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id),
    user_type TEXT NOT NULL CHECK (user_type IN ('TASKER', 'WORKER')),
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone_number TEXT,
    profile_picture_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create workers_details table
CREATE TABLE workers_details (
    profile_id UUID PRIMARY KEY REFERENCES profiles(id),
    bio TEXT,
    location_area TEXT NOT NULL,
    base_rate NUMERIC,
    is_verified BOOLEAN DEFAULT FALSE,
    average_rating NUMERIC DEFAULT 0,
    completed_tasks_count INTEGER DEFAULT 0
);

-- Create categories table
CREATE TABLE categories (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL
);

-- Create skills table
CREATE TABLE skills (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    category_id INTEGER REFERENCES categories(id)
);

-- Create worker_skills table
CREATE TABLE worker_skills (
    worker_profile_id UUID REFERENCES workers_details(profile_id),
    skill_id INTEGER REFERENCES skills(id),
    PRIMARY KEY (worker_profile_id, skill_id)
);

-- Create availability table
CREATE TABLE availability (
    id SERIAL PRIMARY KEY,
    worker_profile_id UUID REFERENCES workers_details(profile_id),
    day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL
);

-- Create bookings table
CREATE TABLE bookings (
    id SERIAL PRIMARY KEY,
    tasker_id UUID REFERENCES profiles(id),
    worker_id UUID REFERENCES workers_details(profile_id),
    task_description TEXT NOT NULL,
    task_location TEXT NOT NULL,
    booking_time TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING_APPROVAL', 'CONFIRMED', 'CANCELLED', 'IN_PROGRESS', 'PENDING_CONFIRMATION', 'COMPLETED')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create payments table
CREATE TABLE payments (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER REFERENCES bookings(id),
    amount NUMERIC NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'HELD_IN_ESCROW', 'RELEASED', 'REFUNDED')),
    wokka_fee NUMERIC,
    payout_amount NUMERIC,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create reviews table
CREATE TABLE reviews (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER REFERENCES bookings(id),
    reviewer_id UUID REFERENCES profiles(id),
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert initial categories
INSERT INTO categories (name) VALUES
    ('Household Chores'),
    ('Errands'),
    ('Repairs & Maintenance'),
    ('Professional Services'),
    ('Education & Tutoring');

-- Insert initial skills
INSERT INTO skills (name, category_id) VALUES
    ('Home Cleaning', 1),
    ('Laundry', 1),
    ('Cooking', 1),
    ('Grocery Shopping', 2),
    ('Package Delivery', 2),
    ('Basic Plumbing', 3),
    ('Basic Electrical', 3),
    ('Carpentry', 3),
    ('Graphic Design', 4),
    ('Content Writing', 4),
    ('Math Tutoring', 5),
    ('English Tutoring', 5);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add updated_at triggers
CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_bookings_updated_at
    BEFORE UPDATE ON bookings
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_payments_updated_at
    BEFORE UPDATE ON payments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column(); 
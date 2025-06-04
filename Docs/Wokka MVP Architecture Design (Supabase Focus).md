

## Wokka MVP Architecture Design (Supabase Focus)

This section outlines the proposed architecture for the Wokka MVP, leveraging Supabase for backend services.

**1. Technology Stack:**
   - **Frontend:** React / Next.js (Recommended for component-based UI, SSR/SSG benefits, and good community support).
   - **Backend-as-a-Service (BaaS):** Supabase
     - Authentication: Supabase Auth (Email/Password, potentially social logins later).
     - Database: Supabase Postgres Database.
     - Realtime: Supabase Realtime Subscriptions (for notifications, chat features later).
     - Storage: Supabase Storage (for profile pictures, potentially task-related images later).
     - Edge Functions: Supabase Edge Functions (for secure backend logic, payment gateway webhooks, escrow management).
   - **Payment Gateway:** Placeholder - Paystack or Flutterwave (Requires API integration via Supabase Edge Functions).
   - **Styling:** Tailwind CSS or a component library like Material UI / Chakra UI.

**2. Supabase Database Schema (Core Tables):**

   *   `profiles` (Linked to `auth.users` via UUID)
        *   `id` (uuid, primary key, references auth.users.id)
        *   `user_type` (enum: 'TASKER', 'WORKER')
        *   `full_name` (text)
        *   `email` (text, unique)
        *   `phone_number` (text, optional)
        *   `profile_picture_url` (text, optional, links to Supabase Storage)
        *   `created_at` (timestampz)
        *   `updated_at` (timestampz)

   *   `workers_details` (One-to-one with `profiles` where `user_type` = 'WORKER')
        *   `profile_id` (uuid, primary key, references profiles.id)
        *   `bio` (text, optional)
        *   `location_area` (text, e.g., 'Accra - East Legon')
        *   `base_rate` (numeric, optional, e.g., hourly rate)
        *   `is_verified` (boolean, default: false) - Basic for MVP
        *   `average_rating` (numeric, default: 0) - Basic for MVP
        *   `completed_tasks_count` (integer, default: 0)

   *   `skills`
        *   `id` (serial, primary key)
        *   `name` (text, unique, e.g., 'Home Cleaning', 'Plumbing', 'Graphic Design')
        *   `category_id` (integer, references `categories.id`)

   *   `categories`
        *   `id` (serial, primary key)
        *   `name` (text, unique, e.g., 'Household Chores', 'Errands', 'Repairs & Maintenance')

   *   `worker_skills` (Many-to-many relationship)
        *   `worker_profile_id` (uuid, references `workers_details.profile_id`)
        *   `skill_id` (integer, references `skills.id`)
        *   Primary Key (`worker_profile_id`, `skill_id`)

   *   `availability`
        *   `id` (serial, primary key)
        *   `worker_profile_id` (uuid, references `workers_details.profile_id`)
        *   `day_of_week` (integer, 0-6 for Sun-Sat)
        *   `start_time` (time)
        *   `end_time` (time)

   *   `bookings`
        *   `id` (serial, primary key)
        *   `tasker_profile_id` (uuid, references `profiles.id`)
        *   `worker_profile_id` (uuid, references `workers_details.profile_id`)
        *   `task_description` (text)
        *   `task_location` (text, simplified for MVP)
        *   `booking_time` (timestampz)
        *   `estimated_duration_hours` (numeric, optional)
        *   `agreed_price` (numeric)
        *   `status` (enum: 'PENDING_APPROVAL', 'CONFIRMED', 'IN_PROGRESS', 'PENDING_CONFIRMATION', 'COMPLETED', 'CANCELLED', 'DISPUTED')
        *   `payment_id` (integer, references `payments.id`, nullable)
        *   `created_at` (timestampz)
        *   `updated_at` (timestampz)

   *   `payments`
        *   `id` (serial, primary key)
        *   `booking_id` (integer, references `bookings.id`)
        *   `tasker_profile_id` (uuid, references `profiles.id`)
        *   `worker_profile_id` (uuid, references `workers_details.profile_id`)
        *   `amount` (numeric)
        *   `currency` (text, e.g., 'GHS')
        *   `status` (enum: 'PENDING', 'HELD_IN_ESCROW', 'RELEASED', 'REFUNDED', 'FAILED')
        *   `payment_gateway_ref` (text, optional)
        *   `wokka_fee` (numeric)
        *   `payout_amount` (numeric)
        *   `created_at` (timestampz)
        *   `updated_at` (timestampz)

   *   `reviews` (Basic for MVP)
        *   `id` (serial, primary key)
        *   `booking_id` (integer, references `bookings.id`)
        *   `reviewer_profile_id` (uuid, references `profiles.id`)
        *   `reviewee_profile_id` (uuid, references `profiles.id`)
        *   `rating` (integer, 1-5)
        *   `comment` (text, optional)
        *   `created_at` (timestampz)

**3. Supabase Edge Functions (Examples):**
   - `handle-payment-webhook`: Listens for events from the payment gateway (e.g., successful payment) to update payment status to `HELD_IN_ESCROW`.
   - `release-escrow`: Triggered when both Tasker and Worker confirm task completion. Calculates commission, updates payment status to `RELEASED`, and potentially initiates payout via payment gateway API.
   - `create-booking`: Handles booking creation logic, checks worker availability, creates initial payment record with `PENDING` status.
   - `update-profile`: Securely handles profile updates.
   - `search-workers`: Implements search logic based on skills, name, category, potentially location (future).

**4. Frontend Components (High-Level):**
   - Authentication (Signup/Login Forms)
   - Profile Management (Tasker/Worker views, Edit forms)
   - Worker Availability Calendar/Setter
   - Worker Search Interface (Search bar, Filters, Results list)
   - Worker Card (Summary display in search results)
   - Worker Profile Page (Detailed view)
   - Booking Modal/Form
   - Dashboard (Tasker: My Bookings; Worker: My Schedule, My Requests)
   - Payment Integration Form
   - Notification Component

**5. High-Level Interaction Flow (Booking & Payment):**
   1.  **Tasker:** Searches/finds Worker -> Views Profile -> Selects time slot -> Fills booking details -> Submits Request (Calls `create-booking` Edge Function).
   2.  **Backend:** `create-booking` function checks availability, creates `bookings` record (status `PENDING_APPROVAL`), creates `payments` record (status `PENDING`), sends notification to Worker.
   3.  **Worker:** Receives notification -> Views request -> Accepts (Updates booking status to `CONFIRMED`).
   4.  **Backend:** Sends notification to Tasker -> Prompts Tasker for payment.
   5.  **Tasker:** Initiates payment via Frontend -> Frontend interacts with Payment Gateway SDK.
   6.  **Payment Gateway:** Processes payment -> Sends webhook event to `handle-payment-webhook` Edge Function.
   7.  **Backend:** `handle-payment-webhook` verifies event -> Updates `payments` status to `HELD_IN_ESCROW`.
   8.  **Task Completion:** Worker marks complete -> Tasker confirms complete (Updates booking status via Frontend calls).
   9.  **Backend:** Trigger `release-escrow` Edge Function -> Calculates fees -> Updates `payments` status to `RELEASED` -> Initiates payout (via Payment Gateway API) -> Sends notifications.

This architecture provides a solid foundation using Supabase, focusing on the core MVP requirements while allowing for future expansion.

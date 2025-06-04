# Wokka MVP: Development Prompts (Supabase Integration)

**Version:** 1.0
**Date:** June 1, 2025

## Introduction

This document provides a series of detailed prompts designed to guide the development of the Wokka MVP, specifically focusing on the implementation using Next.js for the frontend and Supabase for the backend. These prompts align with the Wokka MVP PRD (v1.0), Architecture Design, and Development Plan. They are intended to be used sequentially or as needed to build out specific features.

## Phase 0: Foundation and Setup

**Prompt 0.1: Initialize Supabase Project and Schema**
"Set up a new Supabase project for Wokka. Using the Supabase dashboard or SQL editor, create the initial database schema based on the `wokka_mvp_architecture.md` document. This includes creating the following tables with their specified columns, types, relationships, and constraints: `profiles` (linking to `auth.users`), `workers_details`, `skills`, `categories`, `worker_skills`, `availability`, `bookings`, `payments`, and `reviews`. Ensure foreign key relationships are correctly established. Seed the `categories` and `skills` tables with some initial sample data relevant to common tasks in Ghana (e.g., Cleaning, Errands, Basic Repairs)."

**Prompt 0.2: Configure Basic Row Level Security (RLS)**
"Implement initial Row Level Security (RLS) policies for the Supabase tables created in the previous step. Focus on basic security for the MVP: Users should only be able to view/edit their own `profiles` data. Workers should only be able to manage their own `workers_details`, `worker_skills`, and `availability`. Taskers should be able to view public worker details but not modify them. Logged-in users should be able to view `categories` and `skills`. Access to `bookings` and `payments` should be restricted to the involved Tasker and Worker. Define policies ensuring these basic access controls."

**Prompt 0.3: Set Up Next.js Project and Supabase Client**
"Initialize a new Next.js project using `create-next-app`. Install the necessary Supabase client libraries (`@supabase/supabase-js`, `@supabase/auth-helpers-nextjs`). Configure the Supabase client within the Next.js application using environment variables for the Supabase URL and anon key. Set up the Supabase Auth Helper to manage user sessions and authentication state throughout the application."

**Prompt 0.4: Implement Basic Authentication UI and Logic**
"Create the UI components for user signup and login using Next.js and a chosen styling library (e.g., Tailwind CSS). Implement the frontend logic to interact with Supabase Auth for: 
1.  **Signup:** Capture full name, email, password, and user type (Tasker/Worker). Call Supabase `signUp` function. Upon successful signup, also insert a corresponding record into the `profiles` table using the returned user ID and selected `user_type`.
2.  **Login:** Capture email and password. Call Supabase `signInWithPassword` function.
Implement appropriate state management to handle loading states, errors, and redirect users upon successful signup/login based on their `user_type`."

## Phase 1: User Profile Management

**Prompt 1.1: Implement Tasker Profile View/Edit**
"Create a profile page component for logged-in Taskers. This page should fetch and display the Tasker's data (full name, email) from the `profiles` table using their authenticated user ID. Implement an inline editing feature or a separate form allowing the Tasker to update their `full_name`. Ensure the update operation securely modifies the correct record in the `profiles` table using Supabase client."

**Prompt 1.2: Implement Worker Profile Setup/Edit Form**
"Develop a comprehensive profile management page for logged-in Workers. This page should allow Workers to:
1.  View and edit their basic profile info (`full_name`, `email` from `profiles`).
2.  View and edit their worker-specific details (`bio`, `location_area`, optional `base_rate` from `workers_details`).
3.  Select/deselect skills they offer. Fetch available skills grouped by category from `skills` and `categories` tables. Save selections to the `worker_skills` join table.
4.  Define their weekly availability using a visual interface (e.g., checkboxes for days, time inputs for start/end). Save availability slots to the `availability` table, associated with their profile ID.
5.  Optionally upload/update a profile picture using Supabase Storage. Store the public URL in `profiles.profile_picture_url`.
Ensure all data fetching and updates interact securely with the respective Supabase tables."

**Prompt 1.3: Create Public Worker Profile Page**
"Create a dynamic Next.js page (e.g., `/worker/[profileId]`) that displays the public profile of a Worker. This page should fetch data for a specific Worker based on the provided `profileId` from the `profiles` and `workers_details` tables, including name, bio, location, skills, availability (formatted clearly, e.g., a weekly calendar view), and basic rating/task count placeholders. Ensure only public information is displayed."

## Phase 2: Worker Discovery and Booking Flow

**Prompt 2.1: Implement Worker Search and Category Browsing**
"Develop the UI for worker discovery on the Tasker dashboard. Include:
1.  A search bar allowing Taskers to input keywords.
2.  A list of clickable categories.
Implement the search logic: When a Tasker searches or clicks a category, query Supabase (potentially via an Edge Function `search-workers` for complex logic) to find matching Workers based on name, skills (`worker_skills` join), or category. Display the results as a list of Worker Cards, showing essential info (name, picture, primary skill/category) and linking to their public profile page."

**Prompt 2.2: Implement Booking Request UI**
"On the public Worker Profile page (`/worker/[profileId]`), integrate a booking request section. This section should:
1.  Display the Worker's availability visually (e.g., calendar).
2.  Allow the Tasker to select an available date and time slot.
3.  Provide input fields for a brief task description and location (simplified).
4.  Include a 'Request Booking' button."

**Prompt 2.3: Create `create-booking` Edge Function**
"Develop a Supabase Edge Function named `create-booking`. This function should:
1.  Accept `worker_profile_id`, `task_description`, `task_location`, `booking_time`, and potentially `agreed_price` (or calculate based on worker rate) as input from the authenticated Tasker.
2.  Verify the requested `booking_time` slot is valid based on the Worker's `availability` data and doesn't conflict with existing confirmed bookings.
3.  If valid, insert a new record into the `bookings` table with status `PENDING_APPROVAL`.
4.  Insert a corresponding record into the `payments` table with status `PENDING` and the calculated `agreed_price`.
5.  Return success or error status to the frontend.
Ensure the function performs necessary authorization checks."

**Prompt 2.4: Implement Booking Management (Worker & Tasker Views)**
"Create dashboard sections for both Workers and Taskers to manage bookings:
1.  **Worker View:** Display a list of `PENDING_APPROVAL` bookings. Provide 'Accept' and 'Decline' buttons. Implement logic to call Supabase (directly or via function) to update the booking status to `CONFIRMED` or `CANCELLED`.
2.  **Tasker View:** Display a list of their requested bookings and their current statuses (`PENDING_APPROVAL`, `CONFIRMED`, `CANCELLED`, etc.).
3.  **Both Views:** Display upcoming `CONFIRMED` bookings and potentially a history of past bookings."

## Phase 3: Payment Gateway Integration and Escrow Initiation

**Prompt 3.1: Integrate Payment Gateway Frontend**
"Integrate the chosen payment gateway's (e.g., Paystack, Flutterwave) frontend SDK into the Next.js application. On the Tasker's booking details page for a `CONFIRMED` booking, add a 'Pay Now' button. Clicking this button should initiate the payment flow using the gateway's SDK, passing the `agreed_price` and necessary booking references."

**Prompt 3.2: Create `handle-payment-webhook` Edge Function**
"Develop a Supabase Edge Function named `handle-payment-webhook` to securely receive webhook notifications from the payment gateway upon successful payment. This function should:
1.  Verify the authenticity of the webhook request (using gateway-provided signatures/secrets).
2.  Parse the webhook payload to identify the relevant booking/payment.
3.  Update the corresponding record in the `payments` table, setting the status to `HELD_IN_ESCROW` and storing any relevant gateway transaction reference.
4.  Implement robust error handling and logging."

## Phase 4: Task Completion and Escrow Release

**Prompt 4.1: Implement Task Completion Flow**
"Add functionality to the booking details page for both users:
1.  **Worker:** Add a 'Mark as Complete' button, visible for `CONFIRMED` or `IN_PROGRESS` bookings after the scheduled time. Clicking this should update the booking status (e.g., to `PENDING_CONFIRMATION`).
2.  **Tasker:** Add a 'Confirm Completion' button, visible only when the booking status is `PENDING_CONFIRMATION`. Clicking this should trigger the payment release process."

**Prompt 4.2: Create `release-escrow` Edge Function**
"Develop a Supabase Edge Function named `release-escrow`. This function should be triggered when a Tasker confirms completion. It must:
1.  Verify the booking status allows for release.
2.  Fetch the corresponding `payments` record.
3.  Calculate the platform commission (`wokka_fee`) based on the `amount` (e.g., 10-15%).
4.  Calculate the final `payout_amount` (amount - wokka_fee).
5.  Update the `payments` record status to `RELEASED`, storing the calculated fees.
6.  Update the `bookings` record status to `COMPLETED`.
7.  (Optional Post-MVP): Initiate the payout to the Worker via the payment gateway's API.
Ensure proper authorization and error handling."

**Prompt 4.3: Implement Basic Notifications**
"Set up a basic notification system. For MVP, this could involve writing to a `notifications` table in Supabase, which the frontend polls or subscribes to using Supabase Realtime Subscriptions. Alternatively, trigger emails using Supabase Edge Functions (e.g., via Resend or SendGrid integration). Implement notifications for the key events specified in the PRD (new request, confirmation, payment required, escrow secured, completion steps, payment released)."

## Phase 5: Testing and Refinement

**Prompt 5.1: End-to-End Testing**
"Perform comprehensive end-to-end testing of all core user flows defined in the PRD: Signup -> Login -> Profile Setup (Worker) -> Search (Tasker) -> View Profile -> Book -> Accept Booking -> Pay -> Mark Complete -> Confirm Complete -> Verify Payment Release. Test edge cases and error handling, especially around booking conflicts and payment failures. Use the payment gateway's sandbox environment extensively."

**Prompt 5.2: Deployment Preparation**
"Prepare the Next.js application for production deployment (e.g., using Vercel or Netlify). Ensure all environment variables are correctly configured for production (Supabase keys, payment gateway live keys). Optimize the build for performance. Set up the production Supabase project and migrate the schema and RLS policies."


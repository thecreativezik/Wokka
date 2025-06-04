# Wokka MVP: Product Requirements Document

**Version:** 1.0
**Date:** June 1, 2025

## 1. Introduction

Wokka is envisioned as an on-demand digital marketplace designed specifically for the Ghanaian market, connecting individuals needing assistance with everyday chores and tasks (Taskers) with vetted local professionals (Workers) capable of fulfilling those needs. The platform aims to address the common challenge faced by busy individuals in Ghana who lack the time or energy for various household chores, errands, repairs, and other menial tasks. Wokka differentiates itself by emphasizing convenience, reliability, cultural relevance, and trust, leveraging local expertise to build a strong community-focused marketplace. The long-term vision extends beyond Ghana to encompass the broader African continent and eventually achieve global reach.

This document outlines the requirements for the Minimum Viable Product (MVP) of the Wokka platform. The primary goal of the MVP is to validate the core hypothesis: that there is a demand in Ghana for a platform connecting Taskers and Workers for common tasks, and that users will engage with the core functionalities of searching for workers, booking services, and completing transactions through a secure escrow system. The MVP will focus exclusively on delivering these fundamental capabilities to test the market fit and gather user feedback for future iterations. It will establish the foundational technology using Supabase as the backend-as-a-service provider, enabling rapid development and scalability.

The scope of this MVP is intentionally limited to the essential features required to facilitate the primary user journey: user registration and authentication for both Taskers and Workers, the ability for Taskers to search for and discover Workers based on specific criteria, a system for booking available Workers, and an integrated escrow payment mechanism to ensure secure transactions. Features such as advanced task posting mechanisms (beyond simple description during booking), complex dispute resolution, in-app chat, sophisticated profile verification, subscription models, or featured listings are considered out of scope for this initial release but are noted as potential future enhancements.



## 2. Goals and Objectives

The primary goal of the Wokka MVP is to validate the core value proposition in the Ghanaian market. This involves confirming user interest in a localized task marketplace and testing the viability of the core user journey from worker discovery to task completion and payment. Specific objectives include:

*   **Market Validation:** Determine if there is sufficient demand from both Taskers and Workers in Ghana for an on-demand service platform like Wokka.
*   **Core Functionality Testing:** Assess the usability and effectiveness of the essential features: user authentication, worker search, booking based on availability, and the escrow payment system.
*   **User Feedback Collection:** Gather initial user feedback on the platform's concept, user experience, and specific features to inform future development iterations and prioritize enhancements.
*   **Technical Feasibility Assessment:** Validate the chosen technology stack, particularly the integration with Supabase for backend services and a selected payment gateway suitable for Ghana, ensuring it can support the core functionalities reliably.
*   **Establish Initial User Base:** Attract a small cohort of early adopters (both Taskers and Workers) to begin building network effects and understand user acquisition dynamics in the target market.

Achieving these objectives will provide critical insights into product-market fit and guide the strategic direction for subsequent development phases beyond the MVP.

## 3. User Roles and Personas

The Wokka MVP caters to two primary user roles:

*   **Tasker:** This user represents individuals in Ghana who need assistance with various tasks due to time constraints, lack of skills, or preference. They are looking for a convenient, reliable, and trustworthy way to find local professionals to handle chores, errands, repairs, or other specific needs. For the MVP, the Tasker persona is someone comfortable using web applications, likely possesses a smartphone or computer with internet access, and is willing to pay for services through online payment methods. They value clear communication, predictable scheduling, and secure transactions.

*   **Worker:** This user represents local professionals or individuals in Ghana possessing specific skills (e.g., cleaning, plumbing, electrical work, delivery, tutoring) who are seeking flexible work opportunities to earn income. They are looking for a platform that connects them with potential clients reliably and manages the booking and payment process efficiently. For the MVP, the Worker persona is someone who can define their services, set their availability, manage bookings through a web interface, and receive payments electronically. They value a steady stream of work requests, prompt payments, and a system that builds their reputation through ratings and reviews (though rating display will be basic in the MVP).

Understanding the distinct needs and motivations of these two roles is crucial for designing user flows and features that effectively serve both sides of the marketplace.



## 4. Feature Requirements

This section details the specific features required for the Wokka MVP, broken down by core functionality. Each feature description includes user stories and acceptance criteria to ensure clarity on expected behavior.

### 4.1 User Authentication and Profiles

This feature set covers the registration, login, and basic profile management for both Tasker and Worker user types, leveraging Supabase Auth.

**4.1.1 User Signup:**
*   **User Story (Tasker/Worker):** As a new user, I want to create an account using my email and a password so that I can access the Wokka platform.
*   **Requirements:** The platform must provide a signup form requesting full name, email address, and password. Users must select their intended role (Tasker or Worker) during signup. Upon submission, the system should validate the email format, check for uniqueness, and securely store the credentials using Supabase Auth. A confirmation email might be considered for future iterations but is optional for MVP to reduce friction. Successful signup should create corresponding entries in the `auth.users` table and the `profiles` table, linking them via UUID and storing the selected `user_type`.
*   **Acceptance Criteria:**
    *   A user can navigate to a signup page.
    *   The signup form includes fields for full name, email, password, and role selection (Tasker/Worker).
    *   Email validation (format and uniqueness) is performed.
    *   Password strength indicators are desirable but optional for MVP.
    *   Upon successful submission, a user account is created in Supabase Auth.
    *   A corresponding record is created in the `profiles` table with the correct `user_type` and linked UUID.
    *   The user is automatically logged in or redirected to the login page upon successful signup.
    *   Appropriate error messages are displayed for invalid input or existing email addresses.

**4.1.2 User Login:**
*   **User Story (Tasker/Worker):** As a registered user, I want to log in using my email and password so that I can access my account and the platform's features.
*   **Requirements:** The platform must provide a login form requesting email and password. Upon submission, the system should authenticate the user against Supabase Auth. Successful login should grant access to the platform features corresponding to the user's role (Tasker or Worker).
*   **Acceptance Criteria:**
    *   A user can navigate to a login page.
    *   The login form includes fields for email and password.
    *   Upon successful authentication, the user is redirected to their respective dashboard (Tasker or Worker).
    *   Appropriate error messages are displayed for incorrect credentials.
    *   Session management should persist the user's logged-in state.

**4.1.3 Basic Profile Management (Tasker):**
*   **User Story (Tasker):** As a Tasker, I want to view and update my basic profile information (name, contact) so that Workers have my correct details.
*   **Requirements:** Logged-in Taskers must have access to a profile section displaying their name and email. An option to edit the name should be available. Contact number editing is optional for MVP. Changes should update the corresponding `profiles` record.
*   **Acceptance Criteria:**
    *   A logged-in Tasker can access their profile page.
    *   The profile page displays the Tasker's full name and email.
    *   An edit function allows the Tasker to update their full name.
    *   Changes are saved successfully to the `profiles` table.

**4.1.4 Profile Setup & Management (Worker):**
*   **User Story (Worker):** As a Worker, I want to set up and manage my profile, including my skills, availability, and basic information, so that Taskers can find me and understand my services.
*   **Requirements:** Logged-in Workers must access a profile section to manage details stored in `profiles` and `workers_details`. This includes editing name, adding/editing a bio, specifying a general location area, and potentially setting a base rate (optional for MVP). Workers must be able to select the skills they offer from a predefined list (managed via `skills`, `categories`, `worker_skills` tables). Crucially, Workers must be able to define their weekly availability using a simple interface (e.g., selecting days and time slots, stored in the `availability` table).
*   **Acceptance Criteria:**
    *   A logged-in Worker can access their profile management page.
    *   Workers can edit their full name, bio, and location area.
    *   Workers can select multiple skills from a categorized list; selections are saved in `worker_skills`.
    *   Workers can define their recurring weekly availability (days, start/end times); selections are saved in `availability`.
    *   All changes are successfully saved to the respective database tables (`profiles`, `workers_details`, `worker_skills`, `availability`).
    *   The Worker's public profile accurately reflects the saved information.

### 4.2 Worker Search and Discovery

This feature allows Taskers to find suitable Workers based on their needs.

*   **User Story (Tasker):** As a Tasker, I want to search for Workers by the type of task I need help with, or by their name, so that I can find relevant professionals.
*   **Requirements:** The platform must provide a search interface (e.g., a search bar on the main dashboard). Taskers should be able to input keywords related to tasks (e.g., 

'cleaning', 'plumbing'), skills, or Worker names. The search should query the `profiles`, `workers_details`, and `worker_skills` tables. Search results should display a list of matching Workers, showing their name, profile picture (if available), primary skills/categories, and potentially average rating (basic display for MVP). Taskers should also be able to browse workers by predefined categories.
*   **Acceptance Criteria:**
    *   A search bar is available to logged-in Taskers.
    *   Taskers can input keywords and initiate a search.
    *   Search results are displayed, matching keywords against worker names, skills, or categories.
    *   Each result shows Worker name, picture (placeholder if none), and key skills/category.
    *   Taskers can browse workers by clicking on predefined categories.
    *   Clicking on a Worker in the results list navigates to their detailed profile page.
    *   An appropriate message is shown if no workers match the search criteria.

**4.2.1 Worker Profile View:**
*   **User Story (Tasker):** As a Tasker, I want to view a Worker's detailed profile, including their bio, full list of skills, availability, and ratings, so I can decide if they are suitable for my task.
*   **Requirements:** When a Tasker selects a Worker from the search results, they should be directed to the Worker's profile page. This page must display all relevant information from the `profiles` and `workers_details` tables, including full name, bio, location area, skills (grouped by category), a visual representation of their availability (e.g., a weekly calendar view derived from the `availability` table), and their average rating and number of completed tasks (basic display for MVP).
*   **Acceptance Criteria:**
    *   Taskers can navigate to a Worker's profile page from search results.
    *   The profile page displays the Worker's name, bio, location area, and skills.
    *   The Worker's availability is clearly displayed (e.g., weekly calendar format).
    *   Basic rating and task count are displayed.
    *   A button or link to initiate the booking process is present.

### 4.3 Booking and Scheduling

This feature set enables Taskers to book Workers based on their availability and manage the booking lifecycle.

**4.3.1 Create Booking Request:**
*   **User Story (Tasker):** As a Tasker, after viewing a Worker's profile and availability, I want to request a booking for a specific date and time, providing task details, so I can hire the Worker.
*   **Requirements:** From the Worker's profile page, the Tasker must be able to select an available date and time slot based on the Worker's defined availability. The Tasker needs to provide a brief description of the task and confirm the location (simplified for MVP, potentially pre-filled or basic input). Upon submission, a booking request is created in the `bookings` table with a status of `PENDING_APPROVAL`. The system should trigger a notification to the Worker.
*   **Acceptance Criteria:**
    *   Taskers can select a date/time from the Worker's available slots.
    *   A form allows Taskers to input task description and location details.
    *   Submitting the form creates a `bookings` record with status `PENDING_APPROVAL` and links Tasker, Worker, and details.
    *   The Worker receives a notification about the new request.
    *   Tasker receives confirmation that the request has been sent.
    *   Taskers cannot book slots marked as unavailable.

**4.3.2 Manage Booking Requests (Worker):**
*   **User Story (Worker):** As a Worker, I want to view incoming booking requests and accept or decline them so that I can manage my schedule.
*   **Requirements:** Workers must have a dashboard section displaying pending booking requests, showing Tasker name, task description, requested date/time, and location. Workers must have options to 'Accept' or 'Decline' each request. Accepting a request updates the `bookings` status to `CONFIRMED` and triggers notifications to both parties. Declining updates the status to `CANCELLED` (or a specific 'DECLINED' status if preferred) and notifies the Tasker.
*   **Acceptance Criteria:**
    *   Workers can view a list of pending booking requests.
    *   Each request displays relevant details (Tasker, task, time, location).
    *   Workers can accept a pending request.
    *   Accepting updates the booking status to `CONFIRMED` and notifies the Tasker.
    *   Workers can decline a pending request.
    *   Declining updates the booking status appropriately and notifies the Tasker.

**4.3.3 View Bookings (Tasker & Worker):**
*   **User Story (Tasker/Worker):** As a Tasker/Worker, I want to view my upcoming and past bookings so that I can keep track of my schedule and history.
*   **Requirements:** Both Taskers and Workers need a dashboard section listing their confirmed upcoming bookings and potentially a history of completed or cancelled bookings. The list should show key details like the other party's name, task description, date/time, and status.
*   **Acceptance Criteria:**
    *   Taskers can view a list of their bookings (upcoming, past) with relevant details and statuses.
    *   Workers can view a list of their bookings (upcoming, past) with relevant details and statuses.

### 4.4 Payment and Escrow System

This core feature handles the financial transaction securely, holding payment until task completion is confirmed.

**4.4.1 Initiate Payment (Tasker):**
*   **User Story (Tasker):** As a Tasker, once my booking is confirmed, I want to pay for the service securely, knowing the money will be held until the task is done, so I can ensure commitment and security.
*   **Requirements:** After a booking status changes to `CONFIRMED`, the Tasker should be prompted (via notification and UI element on the booking details) to make the payment. The payment amount should be clearly displayed (based on `agreed_price` in the `bookings` table - for MVP, this might be derived from worker's rate or a simple fixed price). Clicking 'Pay' should integrate with the chosen payment gateway (e.g., Paystack, Flutterwave) to process the payment. Successful payment should trigger a webhook or callback handled by a Supabase Edge Function (`handle-payment-webhook`). This function updates the `payments` record status to `HELD_IN_ESCROW` and potentially the `bookings` status if needed.
*   **Acceptance Criteria:**
    *   Taskers are prompted to pay for confirmed bookings.
    *   The correct payment amount is displayed.
    *   Integration with the payment gateway allows the Tasker to complete payment securely.
    *   Upon successful payment notification from the gateway, the corresponding `payments` record status is updated to `HELD_IN_ESCROW`.
    *   Both Tasker and Worker are notified that payment is secured.

**4.4.2 Confirm Task Completion:**
*   **User Story (Worker):** As a Worker, after completing a task, I want to mark it as complete in the system so that I can initiate the payment release process.
*   **User Story (Tasker):** As a Tasker, after a Worker completes the task, I want to confirm its completion in the system so that the payment can be released to the Worker.
*   **Requirements:** Once a task is performed, the Worker must have an option within the booking details to mark the task as 'Complete'. This might update the booking status to `PENDING_CONFIRMATION`. The Tasker then receives a notification and must also confirm completion via a similar option in their view of the booking. Mutual confirmation (Worker marks complete AND Tasker confirms) is required to trigger the payment release.
*   **Acceptance Criteria:**
    *   Workers can mark a booked task as complete after the scheduled time.
    *   Taskers receive a notification prompting them to confirm completion.
    *   Taskers can confirm task completion for a booking marked complete by the Worker.
    *   The booking status reflects these stages (e.g., `IN_PROGRESS`, `PENDING_CONFIRMATION`, `COMPLETED`).

**4.4.3 Release Payment (Escrow Release):**
*   **User Story (Worker):** As a Worker, once the Tasker confirms completion, I want the payment held in escrow to be released to my account promptly, minus the platform fee.
*   **Requirements:** When both the Worker and Tasker have confirmed task completion, the system (likely via the `release-escrow` Supabase Edge Function) must be triggered. This function calculates the platform commission based on the `agreed_price`, determines the final `payout_amount`, updates the `payments` record status to `RELEASED`, and updates the `bookings` status to `COMPLETED`. Ideally, it should also initiate the payout process via the payment gateway's API if supported, or flag it for manual payout processing.
*   **Acceptance Criteria:**
    *   Upon mutual confirmation of task completion, the payment release process is triggered.
    *   The platform commission is correctly calculated and stored (`wokka_fee`).
    *   The final payout amount is calculated (`payout_amount`).
    *   The `payments` status is updated to `RELEASED`.
    *   The `bookings` status is updated to `COMPLETED`.
    *   The Worker is notified of the successful payment release.
    *   (Post-MVP): Integration with payment gateway initiates actual fund transfer.

### 4.5 Basic Notifications

*   **User Story (Tasker/Worker):** As a user, I want to receive timely notifications about important events related to my bookings and payments so that I stay informed.
*   **Requirements:** The system must implement basic notifications for key events. For the MVP, these can be simple in-app indicators or emails. Events requiring notifications include: New booking request (Worker), Booking confirmed (Both), Booking declined/cancelled (Tasker), Payment required (Tasker), Payment secured in escrow (Both), Task marked complete by Worker (Tasker), Task completion confirmed by Tasker (Worker), Payment released (Worker).
*   **Acceptance Criteria:**
    *   Users receive notifications for all specified key events.
    *   Notifications are delivered in a timely manner (via chosen mechanism - email or basic in-app for MVP).
    *   Notifications contain relevant context (e.g., booking ID, Tasker/Worker name).

## 5. Non-Functional Requirements

*   **Usability:** The MVP interface should be intuitive and easy to navigate for both Tasker and Worker personas, considering potential variations in digital literacy within the Ghanaian market. Key flows (search, booking, payment) must be straightforward.
*   **Performance:** The application should load reasonably fast, especially the search results and profile pages. Database queries should be optimized.
*   **Scalability:** While the MVP targets an initial user base, the architecture using Supabase should provide a foundation for scaling users and features in the future.
*   **Security:** User authentication must be secure (handled by Supabase Auth). Payment processing must be handled securely via the chosen payment gateway integration. Sensitive data should be protected.
*   **Reliability:** Core functionalities (booking, payment escrow) must be reliable. Supabase provides backend reliability, but frontend and Edge Function logic must be robust.
*   **Compatibility:** The web application MVP should be responsive and function correctly on common desktop and mobile web browsers.

## 6. Future Considerations (Out of Scope for MVP)

*   Advanced Task Posting (Tasker posts task, Workers bid/offer)
*   In-App Chat/Messaging between Taskers and Workers
*   Advanced Worker Verification (ID checks, background checks)
*   Complex Dispute Resolution Workflow
*   More Granular Availability Settings (e.g., blocking specific hours)
*   Service Packages and Add-ons
*   Mileage/Travel Cost Calculation
*   Native Mobile Applications (iOS/Android)
*   Subscription Plans / Featured Listings for Workers
*   Admin Panel for Platform Management
*   Integration with Mapping Services for Location Accuracy
*   Push Notifications

## 7. Release Criteria

The Wokka MVP can be considered ready for initial release (e.g., closed beta) when the following criteria are met:
*   All features defined in Section 4 are implemented and functional.
*   Core user flows (Signup, Login, Worker Search, Profile View, Booking Request, Booking Acceptance, Payment, Completion Confirmation, Payment Release) are tested end-to-end.
*   Integration with Supabase (Auth, DB, Functions, Storage) is working correctly.
*   Integration with the chosen payment gateway for escrow payment processing is functional and tested (in a sandbox environment at minimum).
*   Major bugs identified during testing have been resolved.
*   Basic security measures are in place.
*   The application meets basic usability and performance standards on target browsers.
*   Essential legal requirements (e.g., Privacy Policy, Terms of Service) are in place.


# Wokka MVP: Development Plan

**Version:** 1.0
**Date:** June 1, 2025

## 1. Introduction

This document outlines the development plan for building the Minimum Viable Product (MVP) of the Wokka platform. It serves as a roadmap for the implementation phase, translating the requirements detailed in the Wokka MVP Product Requirements Document (PRD v1.0) and the technical specifications from the Wokka MVP Architecture Design document into actionable development phases and tasks. The goal is to deliver a functional MVP that validates the core user journey – connecting Taskers and Workers in Ghana through search, booking, and secure escrow payments – using the defined Supabase-centric technology stack.

## 2. Methodology

An agile development methodology, likely organized into sprints (e.g., two-week iterations), is recommended for the MVP build. This approach allows for flexibility, iterative progress, regular review, and adaptation based on challenges encountered or feedback received (even if internal during the build process). Each sprint will focus on delivering a specific set of features or functionalities outlined in the phases below, culminating in a potentially shippable increment, even if only for internal testing initially.

## 3. Development Phases & Tasks

The development process is broken down into logical phases, roughly corresponding to sprints. Each phase builds upon the previous one, focusing on delivering core components of the MVP.

**Phase 0: Foundation and Setup (Estimated: 1 Sprint)**
This initial phase focuses on establishing the project infrastructure and core authentication.
*   **Tasks:**
    *   Initialize frontend project repository (e.g., Next.js) with basic project structure and version control (Git).
    *   Set up the Supabase project, including database initialization.
    *   Implement the core database schema in Supabase based on the architecture document (`profiles`, `workers_details`, `skills`, `categories`, `worker_skills`, `availability`, `bookings`, `payments`, `reviews`).
    *   Configure initial Row Level Security (RLS) policies in Supabase for basic data protection.
    *   Set up basic UI theme/styling foundation (e.g., Tailwind CSS configuration, core layout components).
    *   Implement user signup and login UI components.
    *   Integrate frontend authentication components with Supabase Auth (email/password).
*   **Deliverables:** Basic project structure, configured Supabase project with schema, functional user signup and login.

**Phase 1: User Profile Management (Estimated: 1 Sprint)**
This phase focuses on building out the profile functionalities for both user types.
*   **Tasks:**
    *   Implement Tasker profile view and basic edit functionality (e.g., update name).
    *   Implement Worker profile setup/edit form (bio, location, skills selection, availability setting).
    *   Develop backend logic (Supabase queries/functions) to save Worker profile details, skills (`worker_skills`), and availability (`availability`).
    *   Create the public-facing Worker profile page, displaying the information saved.
    *   Implement Supabase Storage integration for optional profile picture uploads.
*   **Deliverables:** Functional profile viewing and editing for Taskers; comprehensive profile setup and management for Workers; public Worker profile pages.

**Phase 2: Worker Discovery and Booking Flow (Estimated: 1.5 Sprints)**
This phase implements the core interaction flow for Taskers finding and booking Workers.
*   **Tasks:**
    *   Develop the Worker search interface (search bar, category browsing).
    *   Implement search logic (Supabase query or Edge Function) to filter workers based on name, skills, categories.
    *   Display search results effectively.
    *   Implement the booking request UI on the Worker profile page, integrating with the displayed availability.
    *   Develop the `create-booking` Supabase Edge Function to handle request logic, availability checks, and initial record creation (`bookings`, `payments`).
    *   Implement the Worker dashboard section for viewing and managing incoming booking requests (Accept/Decline actions).
    *   Implement backend logic to update booking status upon acceptance/decline.
    *   Implement the Tasker dashboard section for viewing booking statuses.
*   **Deliverables:** Functional worker search and browsing; ability for Taskers to request bookings based on availability; ability for Workers to accept/decline requests; basic dashboards for viewing bookings.

**Phase 3: Payment Gateway Integration and Escrow Initiation (Estimated: 1.5 Sprints)**
This phase focuses on integrating the payment system for securing funds.
*   **Tasks:**
    *   Finalize selection of payment gateway suitable for Ghana (e.g., Paystack, Flutterwave) and set up sandbox/developer accounts (Requires User Input/Action).
    *   Implement the payment initiation flow on the Tasker side for confirmed bookings.
    *   Integrate the payment gateway's frontend SDK for capturing payment details.
    *   Develop the `handle-payment-webhook` Supabase Edge Function to securely receive and process payment success notifications from the gateway.
    *   Implement logic within the webhook handler to update the `payments` status to `HELD_IN_ESCROW`.
    *   Ensure booking and payment statuses are correctly linked and updated.
*   **Deliverables:** Integration with payment gateway sandbox; Taskers can initiate and complete payments for bookings; payment status updated to `HELD_IN_ESCROW` upon successful payment.

**Phase 4: Task Completion and Escrow Release (Estimated: 1 Sprint)**
This phase completes the core transaction loop by handling task completion and payment release.
*   **Tasks:**
    *   Implement UI and logic for Workers to mark a task as complete.
    *   Implement UI and logic for Taskers to confirm task completion.
    *   Develop the `release-escrow` Supabase Edge Function to handle payment release upon mutual confirmation.
    *   Implement commission calculation logic within the release function.
    *   Update `payments` and `bookings` statuses to `RELEASED` and `COMPLETED` respectively.
    *   Implement basic notification system (email or simple in-app) for key events defined in the PRD.
*   **Deliverables:** Functional task completion flow for both users; automated escrow release upon mutual confirmation; platform commission calculation; basic user notifications for key workflow events.

**Phase 5: Testing, Refinement, and Deployment Preparation (Estimated: 1 Sprint)**
This final phase focuses on quality assurance and preparing for launch.
*   **Tasks:**
    *   Conduct thorough end-to-end testing of all user flows.
    *   Perform usability testing and gather initial feedback (internal or limited beta).
    *   Address identified bugs and refine UI/UX based on testing.
    *   Write basic user documentation or help guides.
    *   Prepare frontend application for deployment (build optimization).
    *   Configure production environment settings (Supabase production project, payment gateway live keys - Requires User Input/Action).
    *   Set up deployment pipeline (e.g., via Vercel, Netlify).
*   **Deliverables:** Tested and refined MVP application; basic documentation; deployment configuration; application ready for limited beta or initial launch.

## 4. Estimated Timeline

Based on the phased approach and estimated sprint durations, the core MVP development is projected to take approximately **6 Sprints**, translating to roughly **12 weeks**, assuming two-week sprint cycles. This timeline is an estimate and can be influenced by factors such as payment gateway integration complexity, unforeseen technical challenges, and the efficiency of the development process.

## 5. Tools and Technologies

*   **Frontend:** React / Next.js
*   **Backend:** Supabase (Auth, Postgres DB, Realtime, Storage, Edge Functions)
*   **Payment Gateway:** TBD (e.g., Paystack, Flutterwave)
*   **Styling:** Tailwind CSS (or chosen component library)
*   **Version Control:** Git (e.g., GitHub, GitLab)
*   **Deployment:** Vercel / Netlify (for Frontend), Supabase Cloud

## 6. Dependencies and Risks

*   **Dependencies:**
    *   Final selection and setup of a Ghana-compatible payment gateway account (Requires User Action).
    *   Availability of clear API documentation for the chosen payment gateway.
    *   Stable internet connectivity for Supabase interactions.
*   **Risks:**
    *   Complexity in implementing secure escrow logic and payment gateway integration.
    *   Potential challenges in accurately reflecting worker availability and preventing double-bookings.
    *   Ensuring robust error handling, particularly around payment flows.
    *   Scope creep – resisting the addition of non-MVP features.
    *   Underestimation of testing effort required for financial transactions.

## 7. Deliverables Summary

Upon completion of this development plan, the key deliverables will be:
*   A deployed, functional Wokka MVP web application meeting the requirements outlined in the PRD.
*   Complete source code for the frontend application and Supabase Edge Functions.
*   Wokka MVP Product Requirements Document (PRD v1.0).
*   Wokka MVP Architecture Design document.
*   This Wokka MVP Development Plan document.


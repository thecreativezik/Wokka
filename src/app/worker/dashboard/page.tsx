import React from 'react';
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export default async function WorkerDashboard() {
  const supabase = createServerComponentClient({ cookies });

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    redirect('/auth/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*, workers_details(*)')
    .eq('id', session.user.id)
    .single();

  // Redirect to profile completion if incomplete
  if (!profile?.user_type || !profile?.full_name) {
    redirect('/auth/complete-profile');
  }

  if (profile?.user_type !== 'WORKER') {
    redirect('/tasker/dashboard');
  }

  // Fetch bookings for this worker
  const { data: bookings } = await supabase
    .from('bookings')
    .select('*, tasker:tasker_id(full_name)')
    .eq('worker_id', session.user.id)
    .order('created_at', { ascending: false });

  // Helper to send email to tasker
  async function notifyTasker(booking: any, status: string) {
    if (booking.tasker?.email) {
      let subject = '';
      let html = '';
      if (status === 'CONFIRMED') {
        subject = 'Your booking has been approved!';
        html = `<p>Hello,</p><p>Your booking for "${booking.task_description}" has been approved by the worker. Please check your dashboard for details.</p>`;
      } else if (status === 'CANCELLED') {
        subject = 'Your booking was rejected';
        html = `<p>Hello,</p><p>Your booking for "${booking.task_description}" was rejected by the worker.</p>`;
      } else if (status === 'COMPLETED') {
        subject = 'Your booking is completed!';
        html = `<p>Hello,</p><p>Your booking for "${booking.task_description}" has been marked as completed by the worker.</p>`;
      }
      await fetch('/api/booking-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: booking.tasker.email, subject, html }),
      });
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <main className="py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold text-gray-900">Worker Dashboard</h1>
          <div className="mt-6">
            <div className="bg-white shadow rounded-lg p-6 mb-8">
              <h2 className="text-xl font-semibold text-gray-900">Welcome, {profile.full_name}!</h2>
              <p className="mt-2 text-gray-600">Manage your tasks and availability.</p>
              {profile.workers_details && (
                <div className="mt-4">
                  <p className="text-sm text-gray-500">
                    Location: {profile.workers_details.location_area}
                  </p>
                  <p className="text-sm text-gray-500">
                    Base Rate: ${profile.workers_details.base_rate}/hour
                  </p>
                </div>
              )}
            </div>
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-lg font-semibold mb-4">Your Bookings</h2>
              {bookings && bookings.length > 0 ? (
                <div className="space-y-4">
                  {bookings.map((booking: any) => (
                    <div key={booking.id} className="border rounded p-4 flex flex-col md:flex-row md:items-center md:justify-between">
                      <div>
                        <div className="font-bold">Tasker: {booking.tasker?.full_name}</div>
                        <div className="text-sm">Task: {booking.task_description}</div>
                        <div className="text-sm">Location: {booking.task_location}</div>
                        <div className="text-sm">Time: {new Date(booking.booking_time).toLocaleString()}</div>
                        <div className="text-sm">Status: <span className="font-semibold">{booking.status}</span></div>
                      </div>
                      <div className="flex flex-col gap-2 mt-4 md:mt-0">
                        {booking.status === 'PENDING_APPROVAL' && (
                          <>
                            <form
                              action={async () => {
                                'use server';
                                await supabase
                                  .from('bookings')
                                  .update({ status: 'CONFIRMED' })
                                  .eq('id', booking.id);
                                await notifyTasker(booking, 'CONFIRMED');
                              }}
                            >
                              <button type="submit" className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700">Approve</button>
                            </form>
                            <form
                              action={async () => {
                                'use server';
                                await supabase
                                  .from('bookings')
                                  .update({ status: 'CANCELLED' })
                                  .eq('id', booking.id);
                                await notifyTasker(booking, 'CANCELLED');
                              }}
                            >
                              <button type="submit" className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700">Reject</button>
                            </form>
                          </>
                        )}
                        {booking.status === 'CONFIRMED' && (
                          <form
                            action={async () => {
                              'use server';
                              await supabase
                                .from('bookings')
                                .update({ status: 'COMPLETED' })
                                .eq('id', booking.id);
                              await notifyTasker(booking, 'COMPLETED');
                            }}
                          >
                            <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">Mark as Completed</button>
                          </form>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div>No bookings found.</div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
} 